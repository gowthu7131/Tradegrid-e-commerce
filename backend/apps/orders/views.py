from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsVendorOwner, IsVerifiedVendor
from apps.products.models import Product, ProductVariant

from .models import MasterOrder, SubOrder
from .serializers import (
    CheckoutSerializer,
    MasterOrderSerializer,
    SubOrderSerializer,
    SubOrderStatusUpdateSerializer,
)
from .services import LOW_STOCK_THRESHOLD, execute_atomic_checkout, transition_sub_order_status


class CheckoutView(APIView):
    """Atomic multi-vendor checkout converting the active user cart into MasterOrder + SubOrders."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = CheckoutSerializer

    @extend_schema(request=CheckoutSerializer, responses={201: MasterOrderSerializer})
    def post(self, request: Request) -> Response:
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        guest_token = serializer.validated_data.get("guest_token") or request.headers.get("X-Guest-Cart-Token")
        master_order = execute_atomic_checkout(
            user=request.user,
            shipping_address=serializer.validated_data["shipping_address"],
            guest_token=guest_token,
        )
        return Response(MasterOrderSerializer(master_order).data, status=status.HTTP_201_CREATED)


class CustomerOrderListView(generics.ListAPIView):
    """Lists all MasterOrders belonging to the authenticated customer with vendor SubOrders."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = MasterOrderSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return MasterOrder.objects.none()
        return (
            MasterOrder.objects.filter(customer=self.request.user)
            .select_related("customer")
            .prefetch_related("sub_orders__vendor", "sub_orders__items")
            .order_by("-created_at")
        )


class CustomerOrderDetailView(generics.RetrieveAPIView):
    """Retrieves a single MasterOrder belonging to the authenticated customer."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = MasterOrderSerializer
    lookup_field = "id"

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return MasterOrder.objects.none()
        return (
            MasterOrder.objects.filter(customer=self.request.user)
            .select_related("customer")
            .prefetch_related("sub_orders__vendor", "sub_orders__items")
        )


class VendorSubOrderListView(generics.ListAPIView):
    """Lists all SubOrders assigned to the verified vendor."""

    permission_classes = (IsVerifiedVendor,)
    serializer_class = SubOrderSerializer
    filterset_fields = ("status",)

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return SubOrder.objects.none()
        return (
            SubOrder.objects.filter(vendor=self.request.user.vendor_profile)
            .select_related("master_order", "master_order__customer", "vendor")
            .prefetch_related("items")
            .order_by("-created_at")
        )


class VendorSubOrderStatusUpdateView(APIView):
    """Advances a vendor SubOrder along valid fulfillment transitions."""

    permission_classes = (IsVerifiedVendor, IsVendorOwner)
    serializer_class = SubOrderStatusUpdateSerializer

    @extend_schema(request=SubOrderStatusUpdateSerializer, responses={200: SubOrderSerializer})
    def patch(self, request: Request, sub_order_id) -> Response:
        sub_order = get_object_or_404(
            SubOrder.objects.select_related("master_order", "master_order__customer", "vendor", "vendor__user")
            .prefetch_related("items"),
            id=sub_order_id,
        )
        self.check_object_permissions(request, sub_order)

        serializer = SubOrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = transition_sub_order_status(
            sub_order=sub_order,
            target_status=serializer.validated_data["status"],
            tracking_id=serializer.validated_data.get("tracking_id"),
        )
        return Response(SubOrderSerializer(updated).data, status=status.HTTP_200_OK)


class VendorAnalyticsView(APIView):
    """Bento analytics KPIs, 7-day revenue sparkline series, and low-stock pulse alerts."""

    permission_classes = (IsVerifiedVendor,)

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request: Request) -> Response:
        vendor = request.user.vendor_profile
        non_cancelled = SubOrder.objects.filter(vendor=vendor).exclude(status=SubOrder.Status.CANCELLED)

        revenue_agg = non_cancelled.aggregate(
            total_revenue=Sum("total_amount"),
            total_orders=Count("id"),
        )
        pending_orders = non_cancelled.filter(
            status__in=[SubOrder.Status.PENDING, SubOrder.Status.CONFIRMED]
        ).count()
        active_products = Product.objects.filter(vendor=vendor, is_active=True).count()

        low_stock_qs = (
            ProductVariant.objects.filter(
                product__vendor=vendor,
                product__is_active=True,
                stock_quantity__lte=LOW_STOCK_THRESHOLD,
            )
            .select_related("product")
            .order_by("stock_quantity", "sku")
        )
        low_stock_variants = [
            {
                "id": str(v.id),
                "sku": v.sku,
                "product_id": str(v.product_id),
                "product_title": v.product.title,
                "stock_quantity": v.stock_quantity,
                "retail_price": str(v.retail_price),
                "bulk_price": str(v.bulk_price),
            }
            for v in low_stock_qs[:15]
        ]

        today = timezone.localdate()
        start_date = today - timedelta(days=6)
        daily_rows = (
            non_cancelled.filter(created_at__date__gte=start_date)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(revenue=Sum("total_amount"), orders=Count("id"))
            .order_by("day")
        )
        by_day = {row["day"]: row for row in daily_rows}
        daily_revenue = []
        for offset in range(7):
            day = start_date + timedelta(days=offset)
            row = by_day.get(day)
            daily_revenue.append(
                {
                    "date": day.isoformat(),
                    "revenue": str((row["revenue"] if row and row["revenue"] else Decimal("0.00"))),
                    "orders": row["orders"] if row else 0,
                }
            )

        return Response(
            {
                "total_revenue": str(revenue_agg["total_revenue"] or Decimal("0.00")),
                "total_orders": revenue_agg["total_orders"] or 0,
                "pending_orders": pending_orders,
                "active_products": active_products,
                "low_stock_count": low_stock_qs.count(),
                "daily_revenue": daily_revenue,
                "low_stock_variants": low_stock_variants,
            },
            status=status.HTTP_200_OK,
        )
