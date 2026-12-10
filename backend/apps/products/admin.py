from django.contrib import admin

from .models import Category, Product, ProductImage, ProductVariant


class ProductVariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 0


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 0


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "parent", "icon_name", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("title", "vendor", "category", "gst_rate", "is_active", "created_at")
    list_filter = ("is_active", "gst_rate", "category")
    search_fields = ("title", "slug", "vendor__store_name", "variants__sku")
    prepopulated_fields = {"slug": ("title",)}
    inlines = (ProductVariantInline, ProductImageInline)
