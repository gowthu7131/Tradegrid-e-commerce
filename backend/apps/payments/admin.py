from django.contrib import admin

from .models import PaymentTransaction, WebhookEvent


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = ("razorpay_order_id", "master_order", "amount_paise", "status", "created_at")
    list_filter = ("status", "provider", "created_at")
    search_fields = ("razorpay_order_id", "razorpay_payment_id", "master_order__order_number")


@admin.register(WebhookEvent)
class WebhookEventAdmin(admin.ModelAdmin):
    list_display = ("event_id", "event_type", "processed_at")
    list_filter = ("event_type",)
    search_fields = ("event_id",)
