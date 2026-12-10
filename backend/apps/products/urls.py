from django.urls import path

from .views import (
    CategoryTreeListView,
    PublicProductDetailView,
    PublicProductListView,
    SpotlightSearchView,
    VendorProductDetailView,
    VendorProductListCreateView,
    VendorVariantQuickUpdateView,
)

app_name = "products"

urlpatterns = [
    path("", PublicProductListView.as_view(), name="product-list"),
    path("categories/", CategoryTreeListView.as_view(), name="category-tree"),
    path("spotlight/", SpotlightSearchView.as_view(), name="spotlight-search"),
    path("vendor/products/", VendorProductListCreateView.as_view(), name="vendor-product-list-create"),
    path(
        "vendor/products/<uuid:id>/",
        VendorProductDetailView.as_view(),
        name="vendor-product-detail",
    ),
    path(
        "vendor/variants/<uuid:variant_id>/quick-update/",
        VendorVariantQuickUpdateView.as_view(),
        name="vendor-variant-quick-update",
    ),
    path("<slug:slug>/", PublicProductDetailView.as_view(), name="product-detail"),
]
