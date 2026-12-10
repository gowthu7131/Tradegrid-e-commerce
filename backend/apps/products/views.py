from django.conf import settings
from django.core.cache import cache
from django.db.models import Min, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import VendorProfile
from apps.accounts.permissions import IsVendorOwner, IsVerifiedVendor

from .cache import get_catalog_cache_version
from .filters import ProductFilter
from .models import Category, Product, ProductVariant
from .serializers import (
    CategoryTreeSerializer,
    ProductListSerializer,
    VariantQuickUpdateSerializer,
    VendorProductWriteSerializer,
)


def _base_product_queryset():
    return (
        Product.objects.select_related("vendor", "vendor__user", "category", "category__parent")
        .prefetch_related("variants", "images")
        .annotate(min_retail_price=Min("variants__retail_price"))
    )


class CategoryTreeListView(APIView):
    """Returns active hierarchical categories with zero N+1 queries, cached in Redis."""

    permission_classes = (permissions.AllowAny,)

    @extend_schema(responses={200: CategoryTreeSerializer(many=True)})
    def get(self, request: Request) -> Response:
        version = get_catalog_cache_version()
        cache_key = f"products:categories:v{version}"
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached, status=status.HTTP_200_OK)

        categories = list(Category.objects.filter(is_active=True).order_by("name"))
        children_map: dict = {}
        roots: list[Category] = []
        for cat in categories:
            if cat.parent_id is None:
                roots.append(cat)
            else:
                children_map.setdefault(cat.parent_id, []).append(cat)

        serializer = CategoryTreeSerializer(roots, many=True, context={"children_map": children_map})
        data = serializer.data
        cache.set(cache_key, data, timeout=300)
        return Response(data, status=status.HTTP_200_OK)


class PublicProductListView(generics.ListAPIView):
    """
    Public B2B & Retail product catalog with hierarchical category filtering,
    price range, verified-vendor/in-stock toggles, search, and deterministic sorting.
    """

    permission_classes = (permissions.AllowAny,)
    serializer_class = ProductListSerializer
    filterset_class = ProductFilter
    ordering_fields = ("created_at", "min_retail_price", "title")

    def get_queryset(self):
        queryset = _base_product_queryset().filter(
            is_active=True,
            vendor__user__is_active=True,
        )
        # Default to verified vendors unless explicitly overridden with verified_only=false
        verified_param = self.request.query_params.get("verified_only")
        if verified_param is None or verified_param.lower() not in {"false", "0", "no"}:
            queryset = queryset.filter(vendor__is_verified=True)

        search_query = (self.request.query_params.get("search") or "").strip()
        if search_query:
            queryset = self._apply_search(queryset, search_query)

        sort_param = (self.request.query_params.get("sort") or "").strip().lower()
        sort_mapping = {
            "newest": "-created_at",
            "price_asc": "min_retail_price",
            "price_desc": "-min_retail_price",
        }
        if sort_param in sort_mapping:
            queryset = queryset.order_by(sort_mapping[sort_param], "-created_at")
        elif not self.request.query_params.get("ordering"):
            queryset = queryset.order_by("-created_at")

        return queryset

    def _apply_search(self, queryset, query: str):
        db_engine = settings.DATABASES["default"]["ENGINE"]
        text_q = (
            Q(title__icontains=query)
            | Q(description__icontains=query)
            | Q(variants__sku__icontains=query)
            | Q(vendor__store_name__icontains=query)
            | Q(category__name__icontains=query)
        )
        if "postgresql" in db_engine:
            from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector

            vector = (
                SearchVector("title", weight="A")
                + SearchVector("description", weight="B")
                + SearchVector("vendor__store_name", weight="B")
            )
            sq = SearchQuery(query)
            return (
                queryset.annotate(search_rank=SearchRank(vector, sq))
                .filter(text_q | Q(search_rank__gte=0.05))
                .order_by("-search_rank", "-created_at")
                .distinct()
            )
        return queryset.filter(text_q).distinct()


class PublicProductDetailView(generics.RetrieveAPIView):
    """Public product detail lookup by slug with prefetched variants & images."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = ProductListSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return _base_product_queryset().filter(
            is_active=True,
            vendor__is_verified=True,
            vendor__user__is_active=True,
        )


class SpotlightSearchView(APIView):
    """
    Fast grouped search endpoint for the Cmd/Ctrl + K Global Spotlight modal.
    Returns grouped matches across Products, SKUs, Categories, and Verified Vendors.
    """

    permission_classes = (permissions.AllowAny,)

    @extend_schema(
        parameters=[OpenApiParameter(name="q", type=str, required=False, description="Search term")],
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request: Request) -> Response:
        query = (request.query_params.get("q") or "").strip()
        version = get_catalog_cache_version()
        cache_key = f"products:spotlight:v{version}:{query.lower()}"
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached, status=status.HTTP_200_OK)

        products_qs = (
            Product.objects.filter(
                is_active=True,
                vendor__is_verified=True,
                vendor__user__is_active=True,
            )
            .select_related("vendor", "category")
            .prefetch_related("variants", "images")
            .annotate(min_retail_price=Min("variants__retail_price"))
        )
        variants_qs = ProductVariant.objects.filter(
            product__is_active=True,
            product__vendor__is_verified=True,
            product__vendor__user__is_active=True,
        ).select_related("product", "product__vendor")
        categories_qs = Category.objects.filter(is_active=True).select_related("parent")
        vendors_qs = VendorProfile.objects.filter(is_verified=True, user__is_active=True)

        if query:
            products_qs = products_qs.filter(
                Q(title__icontains=query) | Q(description__icontains=query) | Q(category__name__icontains=query)
            )
            variants_qs = variants_qs.filter(Q(sku__icontains=query) | Q(product__title__icontains=query))
            categories_qs = categories_qs.filter(Q(name__icontains=query) | Q(slug__icontains=query))
            vendors_qs = vendors_qs.filter(
                Q(store_name__icontains=query) | Q(city__icontains=query) | Q(gstin__icontains=query)
            )

        products_data = [
            {
                "id": str(p.id),
                "title": p.title,
                "slug": p.slug,
                "vendor_name": p.vendor.store_name,
                "category_name": p.category.name,
                "starting_price": str(p.min_retail_price) if p.min_retail_price is not None else None,
                "gst_rate": str(p.gst_rate),
                "thumbnail_url": next((img.image_url for img in p.images.all()), None),
            }
            for p in products_qs[:6]
        ]

        skus_data = [
            {
                "id": str(v.id),
                "sku": v.sku,
                "product_title": v.product.title,
                "product_slug": v.product.slug,
                "vendor_name": v.product.vendor.store_name,
                "retail_price": str(v.retail_price),
                "bulk_price": str(v.bulk_price),
                "min_bulk_qty": v.min_bulk_qty,
                "stock_quantity": v.stock_quantity,
            }
            for v in variants_qs[:6]
        ]

        categories_data = [
            {
                "id": str(c.id),
                "name": c.name,
                "slug": c.slug,
                "icon_name": c.icon_name,
                "parent_name": c.parent.name if c.parent else None,
            }
            for c in categories_qs[:5]
        ]

        vendors_data = [
            {
                "id": str(v.id),
                "store_name": v.store_name,
                "slug": v.slug,
                "gstin": v.gstin,
                "city": v.city,
                "rating": str(v.rating),
            }
            for v in vendors_qs[:5]
        ]

        payload = {
            "query": query,
            "products": products_data,
            "skus": skus_data,
            "categories": categories_data,
            "vendors": vendors_data,
        }
        cache.set(cache_key, payload, timeout=120)
        return Response(payload, status=status.HTTP_200_OK)


class VendorProductListCreateView(generics.ListCreateAPIView):
    """Verified vendor endpoint to list or create their own products."""

    permission_classes = (IsVerifiedVendor,)

    def get_serializer_class(self):
        if self.request.method == "POST":
            return VendorProductWriteSerializer
        return ProductListSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Product.objects.none()
        return (
            _base_product_queryset()
            .filter(vendor=self.request.user.vendor_profile)
            .order_by("-created_at")
        )


class VendorProductDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Verified vendor endpoint to retrieve, update, or delete an owned product."""

    permission_classes = (IsVerifiedVendor, IsVendorOwner)
    lookup_field = "id"

    def get_serializer_class(self):
        if self.request.method in {"PUT", "PATCH"}:
            return VendorProductWriteSerializer
        return ProductListSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Product.objects.none()
        return _base_product_queryset().filter(vendor=self.request.user.vendor_profile)


class VendorVariantQuickUpdateView(APIView):
    """Inline quick-edit endpoint for a verified vendor to update variant stock & prices."""

    permission_classes = (IsVerifiedVendor, IsVendorOwner)
    serializer_class = VariantQuickUpdateSerializer

    @extend_schema(request=VariantQuickUpdateSerializer, responses={200: VariantQuickUpdateSerializer})
    def patch(self, request: Request, variant_id) -> Response:
        variant = get_object_or_404(
            ProductVariant.objects.select_related("product", "product__vendor", "product__vendor__user"),
            id=variant_id,
        )
        self.check_object_permissions(request, variant.product)
        serializer = VariantQuickUpdateSerializer(variant, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
