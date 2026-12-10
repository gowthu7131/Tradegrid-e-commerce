import uuid
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.products.models import ProductVariant

from .models import Cart, CartItem

TWO_PLACES = Decimal("0.01")
HUNDRED = Decimal("100.00")


@dataclass(frozen=True)
class LinePricing:
    unit_price: Decimal
    tier_applied: str
    gst_rate: Decimal
    line_subtotal: Decimal
    line_gst: Decimal
    line_total: Decimal
    savings_vs_retail: Decimal
    units_to_bulk_tier: int


def calculate_line_pricing(variant: ProductVariant, quantity: int) -> LinePricing:
    """Computes Retail vs. Bulk tier unit price, GST breakdown, and bulk savings."""
    unit_price, tier_applied = variant.price_for_quantity(quantity)
    gst_rate = variant.product.gst_rate

    line_subtotal = (unit_price * quantity).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    line_gst = (line_subtotal * gst_rate / HUNDRED).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    line_total = (line_subtotal + line_gst).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    retail_subtotal = (variant.retail_price * quantity).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    savings_vs_retail = max(Decimal("0.00"), (retail_subtotal - line_subtotal).quantize(TWO_PLACES))
    units_to_bulk_tier = max(0, variant.min_bulk_qty - quantity)

    return LinePricing(
        unit_price=unit_price,
        tier_applied=tier_applied,
        gst_rate=gst_rate,
        line_subtotal=line_subtotal,
        line_gst=line_gst,
        line_total=line_total,
        savings_vs_retail=savings_vs_retail,
        units_to_bulk_tier=units_to_bulk_tier,
    )


def parse_guest_token(raw_token: str | None) -> uuid.UUID | None:
    if not raw_token:
        return None
    cleaned = str(raw_token).strip()
    if not cleaned or cleaned.lower() in {"null", "none", "undefined"}:
        return None
    try:
        return uuid.UUID(cleaned)
    except ValueError as exc:
        raise ValidationError({"guest_token": "Invalid X-Guest-Cart-Token UUID format."}) from exc


def resolve_cart(request, create: bool = False) -> Cart | None:
    """Resolves the active Cart from authenticated user or X-Guest-Cart-Token header."""
    user = getattr(request, "user", None)
    if user and user.is_authenticated:
        if create:
            cart, _ = Cart.objects.get_or_create(user=user)
            return cart
        return Cart.objects.filter(user=user).first()

    guest_uuid = parse_guest_token(request.headers.get("X-Guest-Cart-Token"))
    if guest_uuid is not None:
        if create:
            cart, _ = Cart.objects.get_or_create(guest_token=guest_uuid, defaults={"user": None})
            return cart
        return Cart.objects.filter(guest_token=guest_uuid, user__isnull=True).first()

    if create:
        return Cart.objects.create(user=None, guest_token=uuid.uuid4())
    return None


@transaction.atomic
def merge_guest_cart(user, guest_token_raw: str | uuid.UUID | None) -> Cart:
    """
    Merges items from a guest cart into the authenticated user's cart,
    summing quantities safely up to available variant stock and deleting the guest cart.
    """
    user_cart, _ = Cart.objects.select_for_update().get_or_create(user=user)
    guest_uuid = parse_guest_token(str(guest_token_raw) if guest_token_raw else None)
    if guest_uuid is None:
        return user_cart

    guest_cart = (
        Cart.objects.select_for_update()
        .filter(guest_token=guest_uuid, user__isnull=True)
        .first()
    )
    if guest_cart is None:
        return user_cart

    guest_items = list(
        CartItem.objects.select_related("variant", "variant__product")
        .filter(cart=guest_cart)
    )
    existing_by_variant = {
        item.variant_id: item
        for item in CartItem.objects.select_for_update().filter(cart=user_cart)
    }

    for guest_item in guest_items:
        variant = guest_item.variant
        if not variant.product.is_active or variant.stock_quantity <= 0:
            continue

        if guest_item.variant_id in existing_by_variant:
            target_item = existing_by_variant[guest_item.variant_id]
            merged_qty = min(target_item.quantity + guest_item.quantity, variant.stock_quantity)
            if merged_qty > 0:
                target_item.quantity = merged_qty
                target_item.save(update_fields=["quantity", "updated_at"])
        else:
            capped_qty = min(guest_item.quantity, variant.stock_quantity)
            if capped_qty > 0:
                CartItem.objects.create(cart=user_cart, variant=variant, quantity=capped_qty)

    guest_cart.delete()
    return user_cart


def build_cart_payload(cart: Cart | None, fallback_guest_token: str | None = None) -> dict:
    """Serializes the cart grouped by Vendor with dynamic Retail/Bulk pricing and GST breakdown."""
    if cart is None:
        return {
            "id": None,
            "guest_token": fallback_guest_token,
            "vendor_groups": [],
            "summary": {
                "vendor_count": 0,
                "item_count": 0,
                "total_units": 0,
                "subtotal_amount": "0.00",
                "gst_amount": "0.00",
                "total_amount": "0.00",
                "bulk_savings": "0.00",
            },
        }

    items = list(
        CartItem.objects.filter(cart=cart)
        .select_related(
            "variant",
            "variant__product",
            "variant__product__vendor",
            "variant__product__category",
        )
        .prefetch_related("variant__product__images")
        .order_by("variant__product__vendor__store_name", "id")
    )

    groups_by_vendor: dict[str, dict] = {}
    grand_subtotal = Decimal("0.00")
    grand_gst = Decimal("0.00")
    grand_total = Decimal("0.00")
    grand_savings = Decimal("0.00")
    total_units = 0

    for item in items:
        variant = item.variant
        product = variant.product
        vendor = product.vendor
        pricing = calculate_line_pricing(variant, item.quantity)

        vendor_key = str(vendor.id)
        if vendor_key not in groups_by_vendor:
            groups_by_vendor[vendor_key] = {
                "vendor": {
                    "id": str(vendor.id),
                    "store_name": vendor.store_name,
                    "slug": vendor.slug,
                    "gstin": vendor.gstin,
                    "is_verified": vendor.is_verified,
                },
                "items": [],
                "_subtotal": Decimal("0.00"),
                "_gst": Decimal("0.00"),
                "_total": Decimal("0.00"),
            }

        thumbnail = next((img.image_url for img in product.images.all()), None)
        groups_by_vendor[vendor_key]["items"].append(
            {
                "id": str(item.id),
                "variant_id": str(variant.id),
                "product_id": str(product.id),
                "product_title": product.title,
                "product_slug": product.slug,
                "thumbnail_url": thumbnail,
                "sku": variant.sku,
                "attributes": variant.attributes,
                "quantity": item.quantity,
                "stock_quantity": variant.stock_quantity,
                "retail_price": str(variant.retail_price),
                "bulk_price": str(variant.bulk_price),
                "min_bulk_qty": variant.min_bulk_qty,
                "unit_price_applied": str(pricing.unit_price),
                "tier_applied": pricing.tier_applied,
                "gst_rate": str(pricing.gst_rate),
                "line_subtotal": str(pricing.line_subtotal),
                "line_gst": str(pricing.line_gst),
                "line_total": str(pricing.line_total),
                "savings_vs_retail": str(pricing.savings_vs_retail),
                "units_to_bulk_tier": pricing.units_to_bulk_tier,
            }
        )

        groups_by_vendor[vendor_key]["_subtotal"] += pricing.line_subtotal
        groups_by_vendor[vendor_key]["_gst"] += pricing.line_gst
        groups_by_vendor[vendor_key]["_total"] += pricing.line_total

        grand_subtotal += pricing.line_subtotal
        grand_gst += pricing.line_gst
        grand_total += pricing.line_total
        grand_savings += pricing.savings_vs_retail
        total_units += item.quantity

    vendor_groups = [
        {
            "vendor": grp["vendor"],
            "items": grp["items"],
            "subtotal_amount": str(grp["_subtotal"].quantize(TWO_PLACES)),
            "gst_amount": str(grp["_gst"].quantize(TWO_PLACES)),
            "total_amount": str(grp["_total"].quantize(TWO_PLACES)),
        }
        for grp in groups_by_vendor.values()
    ]

    return {
        "id": str(cart.id),
        "guest_token": str(cart.guest_token) if cart.guest_token else fallback_guest_token,
        "vendor_groups": vendor_groups,
        "summary": {
            "vendor_count": len(vendor_groups),
            "item_count": len(items),
            "total_units": total_units,
            "subtotal_amount": str(grand_subtotal.quantize(TWO_PLACES)),
            "gst_amount": str(grand_gst.quantize(TWO_PLACES)),
            "total_amount": str(grand_total.quantize(TWO_PLACES)),
            "bulk_savings": str(grand_savings.quantize(TWO_PLACES)),
        },
    }
