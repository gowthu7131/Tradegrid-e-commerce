from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import CustomUser


def _is_authenticated_with_role(user, role: str) -> bool:
    return bool(user and user.is_authenticated and user.is_active and user.role == role)


class IsCustomer(BasePermission):
    """Allows access only to active authenticated CUSTOMER users."""

    message = "Customer account access required."

    def has_permission(self, request, view) -> bool:
        return _is_authenticated_with_role(request.user, CustomUser.Role.CUSTOMER)


class IsAdminRole(BasePermission):
    """Allows access only to active authenticated ADMIN users or Django superusers."""

    message = "Administrator privileges required."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and (user.role == CustomUser.Role.ADMIN or user.is_superuser)
        )


class IsVendorOwner(BasePermission):
    """
    Allows access to active VENDOR users (or ADMIN) and restricts object writes/reads
    to the owning vendor account. Supports objects with `.user`, `.vendor`, or `.vendor_profile`.
    """

    message = "You must be the owning vendor to access or modify this resource."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not (user and user.is_authenticated and user.is_active):
            return False
        return user.role in {CustomUser.Role.VENDOR, CustomUser.Role.ADMIN} or user.is_superuser

    def has_object_permission(self, request, view, obj) -> bool:
        user = request.user
        if user.role == CustomUser.Role.ADMIN or user.is_superuser:
            return True

        owner_user = getattr(obj, "user", None)
        if owner_user is not None:
            return owner_user == user

        vendor_profile = getattr(obj, "vendor", None) or getattr(obj, "vendor_profile", None)
        if vendor_profile is not None:
            return getattr(vendor_profile, "user", None) == user

        return obj == user


class IsVerifiedVendor(BasePermission):
    """Allows access only to active VENDOR users whose KYC VendorProfile is verified."""

    message = "A verified vendor account is required to perform this action."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.is_verified_vendor)


class IsVerifiedVendorOrReadOnly(BasePermission):
    """Allows read-only requests to everyone; mutations require a verified vendor."""

    message = "A verified vendor account is required to modify catalog resources."

    def has_permission(self, request, view) -> bool:
        if request.method in SAFE_METHODS:
            return True
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.is_verified_vendor)
