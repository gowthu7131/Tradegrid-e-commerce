import hashlib
import hmac
import json
import secrets
from decimal import Decimal

from django.conf import settings
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import MasterOrder

from .models import PaymentTransaction
from .serializers import (
    CreatePaymentOrderSerializer,
    SimulatePaymentSuccessSerializer,
    VerifyPaymentSerializer,
)
from .services import (
    create_razorpay_order_for_master,
    mark_payment_captured,
    process_webhook_event,
    verify_webhook_signature,
)


class CreateRazorpayOrderView(APIView):
    """Creates a Razorpay payment order for an authenticated customer's MasterOrder."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = CreatePaymentOrderSerializer

    @extend_schema(request=CreatePaymentOrderSerializer, responses={201: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        serializer = CreatePaymentOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        master_order = get_object_or_404(
            MasterOrder,
            id=serializer.validated_data["master_order_id"],
            customer=request.user,
        )
        tx = create_razorpay_order_for_master(master_order)
        return Response(
            {
                "payment_transaction_id": str(tx.id),
                "master_order_id": str(master_order.id),
                "order_number": master_order.order_number,
                "razorpay_order_id": tx.razorpay_order_id,
                "amount_paise": tx.amount_paise,
                "currency": tx.currency,
                "key_id": getattr(settings, "RAZORPAY_KEY_ID", ""),
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyRazorpayPaymentView(APIView):
    """Verifies checkout handler HMAC-SHA256 payment signature and marks order paid."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = VerifyPaymentSerializer

    @extend_schema(request=VerifyPaymentSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        serializer = VerifyPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        tx = get_object_or_404(
            PaymentTransaction.objects.select_related("master_order"),
            razorpay_order_id=data["razorpay_order_id"],
            master_order__customer=request.user,
        )

        key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or ""
        if not key_secret:
            raise ValidationError({"detail": "Razorpay key secret is not configured."})

        message = f"{data['razorpay_order_id']}|{data['razorpay_payment_id']}".encode("utf-8")
        expected = hmac.new(key_secret.encode("utf-8"), message, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, data["razorpay_signature"].strip()):
            raise AuthenticationFailed("Invalid Razorpay payment signature.")

        captured = mark_payment_captured(
            payment_tx=tx,
            payment_id=data["razorpay_payment_id"],
            signature=data["razorpay_signature"],
        )
        return Response(
            {
                "status": captured.status,
                "master_order_id": str(captured.master_order_id),
                "payment_status": MasterOrder.PaymentStatus.PAID,
            },
            status=status.HTTP_200_OK,
        )


class RazorpayWebhookView(APIView):
    """
    Idempotent Razorpay webhook receiver verifying X-Razorpay-Signature via HMAC-SHA256.
    """

    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    @extend_schema(request=OpenApiTypes.OBJECT, responses={200: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        raw_body = request.body
        signature = request.headers.get("X-Razorpay-Signature")
        verify_webhook_signature(raw_body, signature)

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValidationError({"detail": "Invalid JSON webhook payload."}) from exc

        event_type = payload.get("event", "unknown")
        event_id = (
            request.headers.get("X-Razorpay-Event-Id")
            or payload.get("id")
            or hashlib.sha256(raw_body).hexdigest()
        )

        result = process_webhook_event(event_id=event_id, event_type=event_type, payload=payload)
        return Response(result, status=status.HTTP_200_OK)


class SimulatePaymentSuccessView(APIView):
    """
    Dev/test simulated payment confirmation endpoint gated behind DEBUG=True.
    Allows end-to-end checkout testing without live Razorpay credentials.
    """

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = SimulatePaymentSuccessSerializer

    @extend_schema(request=SimulatePaymentSuccessSerializer, responses={200: OpenApiTypes.OBJECT})
    def post(self, request: Request) -> Response:
        if not settings.DEBUG:
            return Response(
                {"detail": "Simulated payments are disabled outside DEBUG mode."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = SimulatePaymentSuccessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        master_order = get_object_or_404(
            MasterOrder,
            id=serializer.validated_data["master_order_id"],
            customer=request.user,
        )

        tx = PaymentTransaction.objects.filter(master_order=master_order).first()
        if tx is None:
            amount_paise = int((master_order.total_amount * Decimal("100")).to_integral_value())
            tx = PaymentTransaction.objects.create(
                master_order=master_order,
                razorpay_order_id=f"order_sim_{secrets.token_hex(8)}",
                amount_paise=amount_paise,
                currency="INR",
            )

        captured = mark_payment_captured(
            payment_tx=tx,
            payment_id=f"pay_sim_{secrets.token_hex(8)}",
            raw_payload={"simulated": True},
        )
        return Response(
            {
                "status": "captured",
                "master_order_id": str(master_order.id),
                "order_number": master_order.order_number,
                "payment_status": MasterOrder.PaymentStatus.PAID,
                "razorpay_order_id": captured.razorpay_order_id,
                "razorpay_payment_id": captured.razorpay_payment_id,
            },
            status=status.HTTP_200_OK,
        )
