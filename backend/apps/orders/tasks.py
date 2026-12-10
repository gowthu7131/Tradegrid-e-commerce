import logging
from io import BytesIO
from pathlib import Path

from celery import shared_task
from django.conf import settings
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from apps.products.models import ProductVariant

from .models import MasterOrder, SubOrder

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_order_confirmation_task(self, master_order_id: str) -> dict:
    """Dispatches async order confirmation notification for a MasterOrder."""
    master_order = (
        MasterOrder.objects.select_related("customer")
        .prefetch_related("sub_orders__vendor", "sub_orders__items")
        .filter(id=master_order_id)
        .first()
    )
    if master_order is None:
        logger.warning("Order confirmation skipped; MasterOrder %s not found.", master_order_id)
        return {"status": "missing", "master_order_id": master_order_id}

    sub_count = master_order.sub_orders.count()
    logger.info(
        "Order confirmation dispatched for %s (%s) across %d vendor sub-orders. Total: %s",
        master_order.order_number,
        master_order.customer.email,
        sub_count,
        master_order.total_amount,
    )
    return {
        "status": "dispatched",
        "order_number": master_order.order_number,
        "recipient": master_order.customer.email,
        "sub_order_count": sub_count,
    }


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_low_stock_alert_task(self, variant_id: str) -> dict:
    """Alerts the owning vendor when a variant drops to or below low-stock threshold (5 units)."""
    variant = (
        ProductVariant.objects.select_related("product", "product__vendor", "product__vendor__user")
        .filter(id=variant_id)
        .first()
    )
    if variant is None:
        return {"status": "missing", "variant_id": variant_id}

    logger.warning(
        "LOW STOCK ALERT [%s]: SKU %s (%s) has %d units left.",
        variant.product.vendor.store_name,
        variant.sku,
        variant.product.title,
        variant.stock_quantity,
    )
    return {
        "status": "alerted",
        "sku": variant.sku,
        "vendor_email": variant.product.vendor.user.email,
        "stock_quantity": variant.stock_quantity,
    }


@shared_task(bind=True, max_retries=2, default_retry_delay=15)
def generate_suborder_invoice_pdf_task(self, sub_order_id: str) -> str | None:
    """Generates a GST tax invoice PDF for a vendor SubOrder under MEDIA_ROOT/invoices/."""
    sub_order = (
        SubOrder.objects.select_related("master_order", "master_order__customer", "vendor")
        .prefetch_related("items")
        .filter(id=sub_order_id)
        .first()
    )
    if sub_order is None:
        return None

    invoices_dir = Path(settings.MEDIA_ROOT) / "invoices"
    invoices_dir.mkdir(parents=True, exist_ok=True)
    output_path = invoices_dir / f"{sub_order.sub_order_number}.pdf"

    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4

    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(48, height - 56, "TRADEGRID TAX INVOICE")

    pdf.setFont("Helvetica", 10)
    pdf.drawString(48, height - 78, f"Sub-Order: {sub_order.sub_order_number}")
    pdf.drawString(48, height - 94, f"Master Order: {sub_order.master_order.order_number}")
    pdf.drawString(48, height - 110, f"Supplier: {sub_order.vendor.store_name} (GSTIN: {sub_order.vendor.gstin})")
    pdf.drawString(48, height - 126, f"Buyer: {sub_order.master_order.customer.email}")

    y = height - 160
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(48, y, "SKU")
    pdf.drawString(160, y, "Item")
    pdf.drawString(360, y, "Qty / Tier")
    pdf.drawString(450, y, "Total (INR)")
    y -= 18

    pdf.setFont("Helvetica", 9)
    for item in sub_order.items.all():
        pdf.drawString(48, y, item.sku_snapshot[:16])
        pdf.drawString(160, y, item.product_title_snapshot[:34])
        pdf.drawString(360, y, f"{item.quantity} ({item.tier_applied})")
        pdf.drawString(450, y, str(item.line_total))
        y -= 16
        if y < 90:
            pdf.showPage()
            y = height - 60

    y -= 14
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(360, y, f"Subtotal: INR {sub_order.subtotal_amount}")
    y -= 16
    pdf.drawString(360, y, f"GST: INR {sub_order.gst_amount}")
    y -= 16
    pdf.drawString(360, y, f"Grand Total: INR {sub_order.total_amount}")

    pdf.save()
    output_path.write_bytes(buffer.getvalue())
    return str(output_path)
