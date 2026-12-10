import uuid

from django.db import models

from apps.orders.models import MasterOrder


class PaymentTransaction(models.Model):
    """Tracks Razorpay order creation and payment capture/failure lifecycle."""

    class Status(models.TextChoices):
        CREATED = "CREATED", "Created"
        CAPTURED = "CAPTURED", "Captured"
        FAILED = "FAILED", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    master_order = models.ForeignKey(
        MasterOrder,
        on_delete=models.CASCADE,
        related_name="payments",
    )
    provider = models.CharField(max_length=32, default="RAZORPAY")
    razorpay_order_id = models.CharField(max_length=100, unique=True, db_index=True)
    razorpay_payment_id = models.CharField(max_length=100, blank=True, db_index=True)
    razorpay_signature = models.CharField(max_length=255, blank=True)
    amount_paise = models.PositiveBigIntegerField()
    currency = models.CharField(max_length=8, default="INR")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.CREATED,
        db_index=True,
    )
    raw_payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.razorpay_order_id} [{self.status}]"


class WebhookEvent(models.Model):
    """Stores processed webhook event IDs to guarantee strict idempotency."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event_id = models.CharField(max_length=120, unique=True, db_index=True)
    event_type = models.CharField(max_length=80)
    payload = models.JSONField(default=dict)
    processed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-processed_at"]

    def __str__(self) -> str:
        return f"{self.event_type} ({self.event_id})"
