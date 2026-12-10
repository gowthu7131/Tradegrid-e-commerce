from django.urls import path

from .views import (
    CheckoutView,
    CustomerOrderDetailView,
    CustomerOrderListView,
    VendorAnalyticsView,
    VendorSubOrderListView,
    VendorSubOrderStatusUpdateView,
)

app_name = "orders"

urlpatterns = [
    path("checkout/", CheckoutView.as_view(), name="checkout"),
    path("", CustomerOrderListView.as_view(), name="customer-order-list"),
    path("vendor/sub-orders/", VendorSubOrderListView.as_view(), name="vendor-suborder-list"),
    path(
        "vendor/sub-orders/<uuid:sub_order_id>/status/",
        VendorSubOrderStatusUpdateView.as_view(),
        name="vendor-suborder-status",
    ),
    path("vendor/analytics/", VendorAnalyticsView.as_view(), name="vendor-analytics"),
    path("<uuid:id>/", CustomerOrderDetailView.as_view(), name="customer-order-detail"),
]
