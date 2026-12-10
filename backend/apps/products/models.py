import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils.text import slugify

from apps.accounts.models import VendorProfile


def _generate_unique_slug(model_cls, value: str, instance_pk, max_length: int) -> str:
    base_slug = slugify(value)[: max_length - 12] or "item"
    candidate = base_slug
    counter = 1
    while model_cls.objects.filter(slug=candidate).exclude(pk=instance_pk).exists():
        suffix = f"-{counter}"
        candidate = f"{base_slug[: max_length - len(suffix)]}{suffix}"
        counter += 1
    return candidate


class Category(models.Model):
    """Self-referential category tree for B2B & Retail catalog taxonomy."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120)
    slug = models.SlugField(max_length=140, unique=True, db_index=True)
    parent = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="children",
    )
    icon_name = models.CharField(max_length=64, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "Category"
        verbose_name_plural = "Categories"

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = _generate_unique_slug(Category, self.name, self.pk, 140)
        super().save(*args, **kwargs)

    @classmethod
    def get_descendant_ids(cls, root_category_id: uuid.UUID) -> list[uuid.UUID]:
        """Breadth-first traversal across active categories using a single category query."""
        rows = list(cls.objects.filter(is_active=True).values_list("id", "parent_id"))
        children_by_parent: dict[uuid.UUID | None, list[uuid.UUID]] = {}
        for cat_id, parent_id in rows:
            children_by_parent.setdefault(parent_id, []).append(cat_id)

        collected: list[uuid.UUID] = []
        queue: list[uuid.UUID] = [root_category_id]
        visited: set[uuid.UUID] = set()
        while queue:
            current = queue.pop(0)
            if current in visited:
                continue
            visited.add(current)
            collected.append(current)
            queue.extend(children_by_parent.get(current, []))
        return collected

    def __str__(self) -> str:
        return self.name


class Product(models.Model):
    """Vendor catalog item supporting GST metadata and variant-level retail/bulk pricing."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    vendor = models.ForeignKey(
        VendorProfile,
        on_delete=models.CASCADE,
        related_name="products",
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
    )
    title = models.CharField(max_length=200, db_index=True)
    slug = models.SlugField(max_length=220, unique=True, db_index=True)
    description = models.TextField(blank=True)
    gst_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("18.00"),
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("28.00"))],
    )
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["is_active", "created_at"]),
            models.Index(fields=["vendor", "is_active"]),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = _generate_unique_slug(Product, self.title, self.pk, 220)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.title


class ProductVariant(models.Model):
    """Sellable SKU with dual-tier retail/bulk pricing and atomic stock tracking."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="variants",
    )
    sku = models.CharField(max_length=64, unique=True, db_index=True)
    attributes = models.JSONField(default=dict, blank=True)
    retail_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    bulk_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    min_bulk_qty = models.PositiveIntegerField(
        default=10,
        validators=[MinValueValidator(2)],
    )
    stock_quantity = models.PositiveIntegerField(default=0)
    is_default = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_default", "retail_price", "sku"]
        indexes = [
            models.Index(fields=["product", "is_default"]),
            models.Index(fields=["stock_quantity"]),
        ]

    def clean(self) -> None:
        super().clean()
        if self.sku:
            self.sku = self.sku.strip().upper()
        if self.bulk_price is not None and self.retail_price is not None:
            if self.bulk_price > self.retail_price:
                raise ValidationError(
                    {"bulk_price": "Bulk price cannot exceed retail price."}
                )

    def save(self, *args, **kwargs) -> None:
        if self.sku:
            self.sku = self.sku.strip().upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def price_for_quantity(self, quantity: int) -> tuple[Decimal, str]:
        if quantity >= self.min_bulk_qty:
            return self.bulk_price, "BULK"
        return self.retail_price, "RETAIL"

    def __str__(self) -> str:
        return f"{self.sku} ({self.product.title})"


class ProductImage(models.Model):
    """Ordered image gallery entry for a Product."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image_url = models.URLField(max_length=500)
    alt_text = models.CharField(max_length=200, blank=True)
    display_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["display_order", "id"]

    def __str__(self) -> str:
        return f"Image {self.display_order} for {self.product.title}"
