import hashlib
import hmac
import secrets
from decimal import Decimal

import razorpay
from django.conf import settings
from django.db import transaction
from rest_framework.exceptions import AuthenticationFailed, ValidationError

from apps.orders.models import MasterOrder, SubOrder

from .models import PaymentTransaction, WebhookEvent


def _has_live_razorpay_keys() -> bool:
    key_id = getattr(settings, "RAZORPAY_KEY_ID", "") or ""
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", "") or ""
    placeholders = {"", "rzp_test_placeholder", "rzp_test_secret_placeholder"}
    return key_id not in placeholders and key_secret not in placeholders


def create_razorpay_order_for_master(master_order: MasterOrder) -> PaymentTransaction:
    """Creates a Razorpay order (or local test-mode order when live keys are absent)."""
    if master_order.payment_status == MasterOrder.PaymentStatus.PAID:
        raise ValidationError({"master_order_id": "This order is already paid."})

    amount_paise = int((master_order.total_amount * Decimal("100")).to_integral_value())
    if amount_paise <= 0:
        raise ValidationError({"master_order_id": "Order total must be greater than zero."})

    existing = PaymentTransaction.objects.filter(
        master_order=master_order,
        status=PaymentTransaction.Status.CREATED,
        amount_paise=amount_paise,
    ).first()
    if existing is not None:
        return existing

    if _has_live_razorpay_keys():
        client = razorpay.Client(auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET))
        rzp_order = client.order.create(
            {
                "amount": amount_paise,
                "currency": "INR",
                "receipt": master_order.order_number,
                "payment_capture": 1,
                "notes": {"master_order_id": str(master_order.id)},
            }
        )
        rzp_order_id = rzp_order["id"]
        raw_payload = rzp_order
    else:
        rzp_order_id = f"order_tg_{secrets.token_hex(8)}"
        raw_payload = {
            "id": rzp_order_id,
            "amount": amount_paise,
            "currency": "INR",
            "receipt": master_order.order_number,
            "mode": "test_fallback",
        }

    return PaymentTransaction.objects.create(
        master_order=master_order,
        razorpay_order_id=rzp_order_id,
        amount_paise=amount_paise,
        currency="INR",
        status=PaymentTransaction.Status.CREATED,
        raw_payload=raw_payload,
    )


def verify_webhook_signature(raw_body: bytes, signature: str | None) -> None:
    """Verifies X-Razorpay-Signature header using constant-time HMAC-SHA256 comparison."""
    secret = getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or ""
    if not secret:
        raise ValidationError({"detail": "Razorpay webhook secret is not configured."})
    if not signature:
        raise AuthenticationFailed("Missing X-Razorpay-Signature header.")

    expected = hmac.new(
        secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(expected, signature.strip()):
        raise AuthenticationFailed("Invalid Razorpay webhook signature.")


@transaction.atomic
def mark_payment_captured(
    payment_tx: PaymentTransaction,
    payment_id: str = "",
    signature: str = "",
    raw_payload: dict | None = None,
) -> PaymentTransaction:
    locked_tx = PaymentTransaction.objects.select_for_update().select_related("master_order").get(pk=payment_tx.pk)
    locked_order = MasterOrder.objects.select_for_update().get(pk=locked_tx.master_order_id)

    if locked_tx.status != PaymentTransaction.Status.CAPTURED:
        locked_tx.status = PaymentTransaction.Status.CAPTURED
        if payment_id:
            locked_tx.razorpay_payment_id = payment_id
        if signature:
            locked_tx.razorpay_signature = signature
        if raw_payload is not None:
            locked_tx.raw_payload = raw_payload
        locked_tx.save(
            update_fields=[
                "status",
                "razorpay_payment_id",
                "razorpay_signature",
                "raw_payload",
                "updated_at",
            ]
        )

    if locked_order.payment_status != MasterOrder.PaymentStatus.PAID:
        locked_order.payment_status = MasterOrder.PaymentStatus.PAID
        locked_order.save(update_fields=["payment_status", "updated_at"])

    SubOrder.objects.filter(
        master_order=locked_order,
        status=SubOrder.Status.PENDING,
    ).update(status=SubOrder.Status.CONFIRMED)

    return locked_tx


@transaction.atomic
def process_webhook_event(event_id: str, event_type: str, payload: dict) -> dict:
    """Idempotently processes Razorpay webhook events."""
    if WebhookEvent.objects.filter(event_id=event_id).exists():
        return {"status": "already_processed", "event_id": event_id}

    WebhookEvent.objects.create(
        event_id=event_id,
        event_type=event_type,
        payload=payload,
    )

    payment_entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
    order_entity = payload.get("payload", {}).get("order", {}).get("entity", {})

    razorpay_order_id = payment_entity.get("order_id") or order_entity.get("id")
    razorpay_payment_id = payment_entity.get("id", "")

    if not razorpay_order_id:
        return {"status": "ignored", "reason": "No razorpay_order_id in payload", "event_id": event_id}

    payment_tx = PaymentTransaction.objects.select_for_update().filter(
        razorpay_order_id=razorpay_order_id
    ).first()
    if payment_tx is None:
        return {"status": "ignored", "reason": "Unknown razorpay_order_id", "event_id": event_id}

    if event_type in {"payment.captured", "order.paid"}:
        mark_payment_captured(
            payment_tx=payment_tx,
            payment_id=razorpay_payment_id,
            raw_payload=payload,
        )
        return {"status": "captured", "event_id": event_id, "order_id": razorpay_order_id}

    if event_type == "payment.failed":
        if payment_tx.status == PaymentTransaction.Status.CREATED:
            payment_tx.status = PaymentTransaction.Status.FAILED
            payment_tx.razorpay_payment_id = razorpay_payment_id
            payment_tx.raw_payload = payload
            payment_tx.save(update_fields=["status", "razorpay_payment_id", "raw_payload", "updated_at"])

            master_order = MasterOrder.objects.select_for_update().get(pk=payment_tx.master_order_id)
            if master_order.payment_status == MasterOrder.PaymentStatus.PENDING:
                master_order.payment_status = MasterOrder.PaymentStatus.FAILED
                master_order.save(update_fields=["payment_status", "updated_at"])
        return {"status": "failed", "event_id": event_id, "order_id": razorpay_order_id}

    return {"status": "acknowledged", "event_id": event_id, "event_type": event_type}
