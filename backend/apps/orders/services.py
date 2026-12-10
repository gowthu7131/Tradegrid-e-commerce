import logging
from decimal import Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.cart.models import Cart, CartItem
from apps.cart.services import TWO_PLACES, calculate_line_pricing, merge_guest_cart
from apps.products.cache import bump_catalog_cache_version
from apps.products.models import ProductVariant

from .models import MasterOrder, OrderItem, SubOrder, generate_master_order_number
from .tasks import send_low_stock_alert_task, send_order_confirmation_task

logger = logging.getLogger(__name__)
LOW_STOCK_THRESHOLD = 5


def _dispatch_celery_task(task_fn, *args) -> None:
    try:
        task_fn.delay(*args)
    except Exception as exc:
        logger.warning("Celery broker unavailable while dispatching %s: %s", task_fn.name, exc)


def _generate_unique_master_order_number() -> str:
    candidate = generate_master_order_number()
    while MasterOrder.objects.filter(order_number=candidate).exists():
        candidate = generate_master_order_number()
    return candidate


@transaction.atomic
def execute_atomic_checkout(user, shipping_address: dict, guest_token=None) -> MasterOrder:
    """
    Atomically validates and deducts variant stock using row-level select_for_update()
    locks in deterministic UUID order, splits cart items into per-vendor SubOrders,
    records immutable OrderItem snapshots, and clears the user's cart.
    """
    if guest_token:
        merge_guest_cart(user, guest_token)

    cart = Cart.objects.select_for_update().filter(user=user).first()
    if cart is None:
        raise ValidationError({"cart": "Your cart is empty."})

    cart_items = list(
        CartItem.objects.select_for_update()
        .filter(cart=cart)
        .order_by("variant_id")
    )
    if not cart_items:
        raise ValidationError({"cart": "Your cart is empty."})

    variant_ids = sorted({item.variant_id for item in cart_items})
    locked_variants = {
        variant.id: variant
        for variant in (
            ProductVariant.objects.select_for_update()
            .select_related("product", "product__vendor")
            .filter(id__in=variant_ids)
            .order_by("id")
        )
    }

    low_stock_variant_ids: list[str] = []
    vendor_buckets: dict = {}
    master_subtotal = Decimal("0.00")
    master_gst = Decimal("0.00")
    master_total = Decimal("0.00")

    for cart_item in cart_items:
        variant = locked_variants.get(cart_item.variant_id)
        if variant is None or not variant.product.is_active or not variant.product.vendor.is_verified:
            raise ValidationError({"cart": "One or more items in your cart are no longer available."})

        if cart_item.quantity > variant.stock_quantity:
            raise ValidationError(
                {
                    "stock": (
                        f"Insufficient stock for SKU {variant.sku}. "
                        f"Requested {cart_item.quantity}, available {variant.stock_quantity}."
                    )
                }
            )

        variant.stock_quantity -= cart_item.quantity
        variant.save(update_fields=["stock_quantity", "updated_at"])
        if variant.stock_quantity <= LOW_STOCK_THRESHOLD:
            low_stock_variant_ids.append(str(variant.id))

        pricing = calculate_line_pricing(variant, cart_item.quantity)
        vendor = variant.product.vendor
        bucket = vendor_buckets.setdefault(
            vendor.id,
            {
                "vendor": vendor,
                "items": [],
                "subtotal": Decimal("0.00"),
                "gst": Decimal("0.00"),
                "total": Decimal("0.00"),
            },
        )
        bucket["items"].append((cart_item, variant, pricing))
        bucket["subtotal"] += pricing.line_subtotal
        bucket["gst"] += pricing.line_gst
        bucket["total"] += pricing.line_total

        master_subtotal += pricing.line_subtotal
        master_gst += pricing.line_gst
        master_total += pricing.line_total

    master_order = MasterOrder.objects.create(
        order_number=_generate_unique_master_order_number(),
        customer=user,
        shipping_address=shipping_address,
        subtotal_amount=master_subtotal.quantize(TWO_PLACES),
        gst_amount=master_gst.quantize(TWO_PLACES),
        total_amount=master_total.quantize(TWO_PLACES),
        payment_status=MasterOrder.PaymentStatus.PENDING,
    )

    sorted_buckets = sorted(vendor_buckets.values(), key=lambda b: b["vendor"].store_name)
    for idx, bucket in enumerate(sorted_buckets, start=1):
        sub_order = SubOrder.objects.create(
            master_order=master_order,
            vendor=bucket["vendor"],
            sub_order_number=f"{master_order.order_number}-V{idx:02d}",
            subtotal_amount=bucket["subtotal"].quantize(TWO_PLACES),
            gst_amount=bucket["gst"].quantize(TWO_PLACES),
            total_amount=bucket["total"].quantize(TWO_PLACES),
            status=SubOrder.Status.PENDING,
        )
        OrderItem.objects.bulk_create(
            [
                OrderItem(
                    sub_order=sub_order,
                    variant=variant,
                    product_title_snapshot=variant.product.title,
                    sku_snapshot=variant.sku,
                    attributes_snapshot=variant.attributes,
                    quantity=cart_item.quantity,
                    unit_price_applied=pricing.unit_price,
                    tier_applied=pricing.tier_applied,
                    gst_rate_applied=pricing.gst_rate,
                    line_subtotal=pricing.line_subtotal,
                    line_gst=pricing.line_gst,
                    line_total=pricing.line_total,
                )
                for cart_item, variant, pricing in bucket["items"]
            ]
        )

    cart.items.all().delete()

    def _post_commit_hooks() -> None:
        bump_catalog_cache_version()
        _dispatch_celery_task(send_order_confirmation_task, str(master_order.id))
        for vid in low_stock_variant_ids:
            _dispatch_celery_task(send_low_stock_alert_task, vid)

    transaction.on_commit(_post_commit_hooks)
    return (
        MasterOrder.objects.select_related("customer")
        .prefetch_related("sub_orders__vendor", "sub_orders__items")
        .get(pk=master_order.pk)
    )


@transaction.atomic
def transition_sub_order_status(sub_order: SubOrder, target_status: str, tracking_id: str | None = None) -> SubOrder:
    """Transitions a vendor SubOrder along valid state edges and restores stock on cancellation."""
    locked_sub = (
        SubOrder.objects.select_for_update()
        .select_related("master_order", "vendor")
        .prefetch_related("items")
        .get(pk=sub_order.pk)
    )

    if not locked_sub.can_transition_to(target_status):
        raise ValidationError(
            {
                "status": f"Cannot transition SubOrder from {locked_sub.status} to {target_status}."
            }
        )

    if target_status == SubOrder.Status.CANCELLED:
        items = list(locked_sub.items.all())
        variant_ids = sorted({item.variant_id for item in items if item.variant_id is not None})
        variants_by_id = {
            v.id: v
            for v in ProductVariant.objects.select_for_update()
            .filter(id__in=variant_ids)
            .order_by("id")
        }
        for item in items:
            if item.variant_id in variants_by_id:
                variant = variants_by_id[item.variant_id]
                variant.stock_quantity += item.quantity
                variant.save(update_fields=["stock_quantity", "updated_at"])
        transaction.on_commit(bump_catalog_cache_version)

    locked_sub.status = target_status
    update_fields = ["status", "updated_at"]
    if tracking_id is not None:
        locked_sub.tracking_id = tracking_id.strip()
        update_fields.append("tracking_id")

    locked_sub.save(update_fields=update_fields)
    return locked_sub
