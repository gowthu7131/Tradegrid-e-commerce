from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import CustomUser, VendorProfile
from .permissions import IsAdminRole, IsVendorOwner
from apps.products.cache import bump_catalog_cache_version
from .serializers import (
    ChangePasswordSerializer,
    LogoutSerializer,
    RegisterSerializer,
    TradeGridTokenObtainPairSerializer,
    UserSerializer,
    VendorProfileSerializer,
    VendorVerificationActionSerializer,
)


class RegisterView(APIView):
    """Public registration endpoint for Customer and Vendor accounts."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer

    @extend_schema(request=RegisterSerializer, responses={201: UserSerializer})
    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.save()
        return Response(payload, status=status.HTTP_201_CREATED)


class TradeGridTokenObtainPairView(TokenObtainPairView):
    """JWT login endpoint returning access/refresh tokens plus user & vendor metadata."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = TradeGridTokenObtainPairSerializer


class TradeGridTokenRefreshView(TokenRefreshView):
    """Rotates refresh tokens and returns a new access/refresh pair."""

    permission_classes = (permissions.AllowAny,)


class LogoutView(APIView):
    """Blacklists the caller's refresh token to invalidate the session."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = LogoutSerializer

    @extend_schema(request=LogoutSerializer, responses={205: None})
    def post(self, request: Request) -> Response:
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Successfully logged out."}, status=status.HTTP_205_RESET_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    """Retrieve or update the currently authenticated user's profile."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = UserSerializer

    def get_object(self) -> CustomUser:
        return CustomUser.objects.select_related("vendor_profile").get(pk=self.request.user.pk)


class ChangePasswordView(APIView):
    """Allows an authenticated user to change their password."""

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = ChangePasswordSerializer

    @extend_schema(request=ChangePasswordSerializer, responses={200: None})
    def post(self, request: Request) -> Response:
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


class VendorProfileSelfView(APIView):
    """
    Create, retrieve, or update the authenticated user's VendorProfile.
    An authenticated CUSTOMER can upgrade to VENDOR by submitting valid KYC data via POST.
    """

    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = VendorProfileSerializer

    def _get_existing_profile(self, user: CustomUser) -> VendorProfile | None:
        return VendorProfile.objects.select_related("user").filter(user=user).first()

    @extend_schema(responses={200: VendorProfileSerializer})
    def get(self, request: Request) -> Response:
        profile = get_object_or_404(
            VendorProfile.objects.select_related("user"),
            user=request.user,
        )
        return Response(VendorProfileSerializer(profile).data, status=status.HTTP_200_OK)

    @extend_schema(request=VendorProfileSerializer, responses={201: VendorProfileSerializer})
    def post(self, request: Request) -> Response:
        if self._get_existing_profile(request.user) is not None:
            return Response(
                {"detail": "Vendor profile already exists for this account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if request.user.role == CustomUser.Role.ADMIN:
            return Response(
                {"detail": "Admin accounts cannot register a vendor storefront."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = VendorProfileSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            if request.user.role != CustomUser.Role.VENDOR:
                request.user.role = CustomUser.Role.VENDOR
                request.user.save(update_fields=["role", "updated_at"])
            profile = serializer.save(user=request.user)

        return Response(VendorProfileSerializer(profile).data, status=status.HTTP_201_CREATED)

    @extend_schema(request=VendorProfileSerializer, responses={200: VendorProfileSerializer})
    def patch(self, request: Request) -> Response:
        profile = get_object_or_404(
            VendorProfile.objects.select_related("user"),
            user=request.user,
        )
        permission_check = IsVendorOwner()
        if not permission_check.has_permission(request, self) or not permission_check.has_object_permission(
            request, self, profile
        ):
            return Response(
                {"detail": permission_check.message},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = VendorProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class PublicVendorListView(generics.ListAPIView):
    """Public directory of KYC-verified B2B & Retail vendors."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = VendorProfileSerializer
    search_fields = ("store_name", "city", "state", "gstin")
    ordering_fields = ("rating", "store_name", "created_at")

    def get_queryset(self):
        return (
            VendorProfile.objects.filter(is_verified=True, user__is_active=True)
            .select_related("user")
            .order_by("-rating", "store_name")
        )


class PublicVendorDetailView(generics.RetrieveAPIView):
    """Public storefront detail lookup by vendor slug."""

    permission_classes = (permissions.AllowAny,)
    serializer_class = VendorProfileSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return VendorProfile.objects.filter(is_verified=True, user__is_active=True).select_related("user")


class AdminVendorListView(generics.ListAPIView):
    """Admin-only directory of all vendors (verified and pending KYC)."""

    permission_classes = (IsAdminRole,)
    serializer_class = VendorProfileSerializer
    search_fields = ("store_name", "gstin", "city", "user__email")
    filterset_fields = ("is_verified",)

    def get_queryset(self):
        return VendorProfile.objects.select_related("user").order_by("is_verified", "-created_at")


class AdminVendorVerificationView(APIView):
    """Admin-only endpoint to approve or revoke a vendor's KYC verification."""

    permission_classes = (IsAdminRole,)
    serializer_class = VendorVerificationActionSerializer

    @extend_schema(request=VendorVerificationActionSerializer, responses={200: VendorProfileSerializer})
    def post(self, request: Request, vendor_id) -> Response:
        profile = get_object_or_404(VendorProfile.objects.select_related("user"), id=vendor_id)
        serializer = VendorVerificationActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile.is_verified = serializer.validated_data["is_verified"]
        profile.save()
        bump_catalog_cache_version()
        return Response(VendorProfileSerializer(profile).data, status=status.HTTP_200_OK)
