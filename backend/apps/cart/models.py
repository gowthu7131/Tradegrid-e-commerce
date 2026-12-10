import uuid

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.products.models import ProductVariant


class Cart(models.Model):
    """Persistent cart bound either to an authenticated user or a guest UUID token."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="cart",
    )
    guest_token = models.UUIDField(null=True, blank=True, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        owner = self.user.email if self.user else f"guest:{self.guest_token}"
        return f"Cart({owner})"


class CartItem(models.Model):
    """Line item referencing a specific ProductVariant SKU inside a Cart."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    variant = models.ForeignKey(
        ProductVariant,
        on_delete=models.CASCADE,
        related_name="cart_items",
    )
    quantity = models.PositiveIntegerField(default=1, validators=[MinValueValidator(1)])
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["cart", "variant"], name="unique_cart_variant"),
        ]

    def __str__(self) -> str:
        return f"{self.quantity} x {self.variant.sku}"
