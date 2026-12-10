from django.urls import path

from .views import (
    AdminVendorListView,
    AdminVendorVerificationView,
    ChangePasswordView,
    LogoutView,
    MeView,
    PublicVendorDetailView,
    PublicVendorListView,
    RegisterView,
    TradeGridTokenObtainPairView,
    TradeGridTokenRefreshView,
    VendorProfileSelfView,
)

app_name = "accounts"

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", TradeGridTokenObtainPairView.as_view(), name="login"),
    path("token/refresh/", TradeGridTokenRefreshView.as_view(), name="token-refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("me/", MeView.as_view(), name="me"),
    path("change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("vendor/profile/", VendorProfileSelfView.as_view(), name="vendor-profile"),
    path("vendors/", PublicVendorListView.as_view(), name="vendor-list"),
    path("vendors/<slug:slug>/", PublicVendorDetailView.as_view(), name="vendor-detail"),
    path("admin/vendors/", AdminVendorListView.as_view(), name="admin-vendor-list"),
    path(
        "admin/vendors/<uuid:vendor_id>/verify/",
        AdminVendorVerificationView.as_view(),
        name="admin-vendor-verify",
    ),
]
