from django.db import transaction
from rest_framework import serializers

from apps.accounts.serializers import VendorProfileSummarySerializer

from .models import Category, Product, ProductImage, ProductVariant


class CategoryFlatSerializer(serializers.ModelSerializer):
    """Compact category representation embedded in products and spotlight search."""

    parent_slug = serializers.SlugRelatedField(source="parent", slug_field="slug", read_only=True)

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "icon_name", "parent", "parent_slug", "is_active")


class CategoryTreeSerializer(serializers.ModelSerializer):
    """Recursive category tree node populated from pre-grouped in-memory children."""

    children = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ("id", "name", "slug", "icon_name", "is_active", "children")

    def get_children(self, obj: Category) -> list[dict]:
        children_map: dict = self.context.get("children_map", {})
        child_nodes = children_map.get(obj.id, [])
        return CategoryTreeSerializer(child_nodes, many=True, context=self.context).data


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ("id", "image_url", "alt_text", "display_order")
        read_only_fields = ("id",)


class ProductVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = (
            "id",
            "sku",
            "attributes",
            "retail_price",
            "bulk_price",
            "min_bulk_qty",
            "stock_quantity",
            "is_default",
            "updated_at",
        )
        read_only_fields = ("id", "updated_at")

    def validate(self, attrs: dict) -> dict:
        retail = attrs.get("retail_price", getattr(self.instance, "retail_price", None))
        bulk = attrs.get("bulk_price", getattr(self.instance, "bulk_price", None))
        if retail is not None and bulk is not None and bulk > retail:
            raise serializers.ValidationError({"bulk_price": "Bulk price cannot exceed retail price."})
        return attrs


class VariantQuickUpdateSerializer(serializers.ModelSerializer):
    """Inline vendor quick-edit serializer for stock and pricing without full product payload."""

    class Meta:
        model = ProductVariant
        fields = ("id", "sku", "retail_price", "bulk_price", "min_bulk_qty", "stock_quantity", "is_default")
        read_only_fields = ("id", "sku")

    def validate(self, attrs: dict) -> dict:
        retail = attrs.get("retail_price", self.instance.retail_price)
        bulk = attrs.get("bulk_price", self.instance.bulk_price)
        if bulk > retail:
            raise serializers.ValidationError({"bulk_price": "Bulk price cannot exceed retail price."})
        return attrs


class ProductListSerializer(serializers.ModelSerializer):
    """Catalog product representation with nested variants, images, category, and vendor."""

    vendor = VendorProfileSummarySerializer(read_only=True)
    category = CategoryFlatSerializer(read_only=True)
    variants = ProductVariantSerializer(many=True, read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    starting_retail_price = serializers.DecimalField(
        source="min_retail_price",
        max_digits=12,
        decimal_places=2,
        read_only=True,
        required=False,
    )

    class Meta:
        model = Product
        fields = (
            "id",
            "title",
            "slug",
            "description",
            "gst_rate",
            "is_active",
            "vendor",
            "category",
            "variants",
            "images",
            "starting_retail_price",
            "created_at",
            "updated_at",
        )


class VendorProductWriteSerializer(serializers.ModelSerializer):
    """Create/update serializer for verified vendors managing products, variants, and images."""

    variants = ProductVariantSerializer(many=True, required=False)
    images = ProductImageSerializer(many=True, required=False)
    category_id = serializers.PrimaryKeyRelatedField(
        source="category",
        queryset=Category.objects.filter(is_active=True),
    )

    class Meta:
        model = Product
        fields = (
            "id",
            "title",
            "slug",
            "description",
            "category_id",
            "gst_rate",
            "is_active",
            "variants",
            "images",
        )
        read_only_fields = ("id", "slug")

    def validate_variants(self, variants_data: list[dict]) -> list[dict]:
        if self.instance is None and not variants_data:
            raise serializers.ValidationError("At least one variant is required when creating a product.")
        seen_skus: set[str] = set()
        for entry in variants_data:
            sku = entry["sku"].strip().upper()
            if sku in seen_skus:
                raise serializers.ValidationError(f"Duplicate SKU '{sku}' in payload.")
            seen_skus.add(sku)
        return variants_data

    def _sync_default_variant(self, product: Product) -> None:
        variants = list(product.variants.all())
        if variants and not any(v.is_default for v in variants):
            first = variants[0]
            first.is_default = True
            first.save(update_fields=["is_default"])

    @transaction.atomic
    def create(self, validated_data: dict) -> Product:
        variants_data = validated_data.pop("variants", [])
        images_data = validated_data.pop("images", [])
        vendor = self.context["request"].user.vendor_profile
        product = Product.objects.create(vendor=vendor, **validated_data)

        for idx, variant_data in enumerate(variants_data):
            if idx == 0 and not any(v.get("is_default") for v in variants_data):
                variant_data["is_default"] = True
            ProductVariant.objects.create(product=product, **variant_data)

        for idx, image_data in enumerate(images_data):
            image_data.setdefault("display_order", idx)
            ProductImage.objects.create(product=product, **image_data)

        return (
            Product.objects.select_related("vendor", "vendor__user", "category", "category__parent")
            .prefetch_related("variants", "images")
            .get(pk=product.pk)
        )

    @transaction.atomic
    def update(self, instance: Product, validated_data: dict) -> Product:
        variants_data = validated_data.pop("variants", None)
        images_data = validated_data.pop("images", None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if variants_data is not None:
            incoming_skus = {item["sku"].strip().upper() for item in variants_data}
            existing_by_sku = {v.sku: v for v in instance.variants.all()}

            instance.variants.exclude(sku__in=incoming_skus).delete()
            for variant_data in variants_data:
                sku = variant_data["sku"].strip().upper()
                if sku in existing_by_sku:
                    variant = existing_by_sku[sku]
                    for field, val in variant_data.items():
                        setattr(variant, field, val)
                    variant.save()
                else:
                    ProductVariant.objects.create(product=instance, **variant_data)
            self._sync_default_variant(instance)

        if images_data is not None:
            instance.images.all().delete()
            for idx, image_data in enumerate(images_data):
                image_data.setdefault("display_order", idx)
                ProductImage.objects.create(product=instance, **image_data)

        return (
            Product.objects.select_related("vendor", "vendor__user", "category", "category__parent")
            .prefetch_related("variants", "images")
            .get(pk=instance.pk)
        )

    def to_representation(self, instance: Product) -> dict:
        return ProductListSerializer(instance, context=self.context).data
