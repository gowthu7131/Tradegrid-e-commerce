import uuid

from rest_framework import serializers

from apps.accounts.serializers import VendorProfileSummarySerializer

from .models import MasterOrder, OrderItem, SubOrder


class ShippingAddressSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=20)
    line1 = serializers.CharField(max_length=255)
    line2 = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=80)
    state = serializers.CharField(max_length=80)
    pincode = serializers.CharField(max_length=12)


class CheckoutSerializer(serializers.Serializer):
    shipping_address = ShippingAddressSerializer()
    guest_token = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, default=None
    )

    def validate_guest_token(self, value: str | None) -> uuid.UUID | None:
        if not value or str(value).strip().lower() in {"", "null", "none", "undefined"}:
            return None
        try:
            return uuid.UUID(str(value).strip())
        except ValueError as exc:
            raise serializers.ValidationError("Invalid guest_token UUID format.") from exc


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = (
            "id",
            "variant",
            "product_title_snapshot",
            "sku_snapshot",
            "attributes_snapshot",
            "quantity",
            "unit_price_applied",
            "tier_applied",
            "gst_rate_applied",
            "line_subtotal",
            "line_gst",
            "line_total",
        )


class SubOrderSerializer(serializers.ModelSerializer):
    vendor = VendorProfileSummarySerializer(read_only=True)
    items = OrderItemSerializer(many=True, read_only=True)
    master_order_number = serializers.CharField(source="master_order.order_number", read_only=True)
    payment_status = serializers.CharField(source="master_order.payment_status", read_only=True)
    shipping_address = serializers.JSONField(source="master_order.shipping_address", read_only=True)
    customer_email = serializers.EmailField(source="master_order.customer.email", read_only=True)

    class Meta:
        model = SubOrder
        fields = (
            "id",
            "sub_order_number",
            "master_order_number",
            "payment_status",
            "customer_email",
            "shipping_address",
            "vendor",
            "subtotal_amount",
            "gst_amount",
            "total_amount",
            "status",
            "tracking_id",
            "items",
            "created_at",
            "updated_at",
        )


class MasterOrderSerializer(serializers.ModelSerializer):
    sub_orders = SubOrderSerializer(many=True, read_only=True)
    customer_email = serializers.EmailField(source="customer.email", read_only=True)

    class Meta:
        model = MasterOrder
        fields = (
            "id",
            "order_number",
            "customer_email",
            "shipping_address",
            "subtotal_amount",
            "gst_amount",
            "total_amount",
            "payment_status",
            "sub_orders",
            "created_at",
            "updated_at",
        )


class SubOrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=SubOrder.Status.choices)
    tracking_id = serializers.CharField(max_length=100, required=False, allow_blank=True)
