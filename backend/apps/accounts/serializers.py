from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from .models import CustomUser, VendorProfile


class VendorProfileSummarySerializer(serializers.ModelSerializer):
    """Compact VendorProfile representation embedded in user & JWT responses."""

    class Meta:
        model = VendorProfile
        fields = (
            "id",
            "store_name",
            "slug",
            "gstin",
            "is_verified",
            "verified_at",
            "rating",
        )
        read_only_fields = fields


class VendorProfileSerializer(serializers.ModelSerializer):
    """Full VendorProfile serializer for onboarding, self-service updates, and public directory."""

    owner_email = serializers.EmailField(source="user.email", read_only=True)
    owner_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = VendorProfile
        fields = (
            "id",
            "owner_email",
            "owner_name",
            "store_name",
            "slug",
            "gstin",
            "business_address",
            "city",
            "state",
            "pincode",
            "is_verified",
            "verified_at",
            "rating",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "owner_email",
            "owner_name",
            "slug",
            "is_verified",
            "verified_at",
            "rating",
            "created_at",
            "updated_at",
        )

    def validate_gstin(self, value: str) -> str:
        return value.strip().upper()


class VendorOnboardingInputSerializer(serializers.Serializer):
    """Nested vendor KYC payload accepted during VENDOR registration."""

    store_name = serializers.CharField(max_length=120)
    gstin = serializers.CharField(max_length=15)
    business_address = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    state = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    pincode = serializers.CharField(max_length=12, required=False, allow_blank=True, default="")

    def validate_store_name(self, value: str) -> str:
        cleaned = value.strip()
        if VendorProfile.objects.filter(store_name__iexact=cleaned).exists():
            raise serializers.ValidationError("A vendor store with this name already exists.")
        return cleaned

    def validate_gstin(self, value: str) -> str:
        cleaned = value.strip().upper()
        profile_validator = VendorProfile._meta.get_field("gstin").validators[0]
        profile_validator(cleaned)
        if VendorProfile.objects.filter(gstin=cleaned).exists():
            raise serializers.ValidationError("A vendor with this GSTIN is already registered.")
        return cleaned


class UserSerializer(serializers.ModelSerializer):
    """Read/update serializer for authenticated user profile."""

    vendor_profile = VendorProfileSummarySerializer(read_only=True)

    class Meta:
        model = CustomUser
        fields = (
            "id",
            "email",
            "full_name",
            "phone",
            "role",
            "is_verified_vendor",
            "vendor_profile",
            "date_joined",
        )
        read_only_fields = (
            "id",
            "email",
            "role",
            "is_verified_vendor",
            "vendor_profile",
            "date_joined",
        )


class RegisterSerializer(serializers.Serializer):
    """
    Registers a CUSTOMER or VENDOR account and issues a fresh JWT access/refresh pair.
    Public registration cannot assign the ADMIN role.
    """

    email = serializers.EmailField(max_length=255)
    password = serializers.CharField(write_only=True, min_length=8, style={"input_type": "password"})
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    phone = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    role = serializers.ChoiceField(
        choices=[CustomUser.Role.CUSTOMER, CustomUser.Role.VENDOR],
        default=CustomUser.Role.CUSTOMER,
    )
    vendor_profile = VendorOnboardingInputSerializer(required=False)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if CustomUser.objects.filter(email=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs: dict) -> dict:
        role = attrs.get("role", CustomUser.Role.CUSTOMER)
        vendor_data = attrs.get("vendor_profile")
        if role == CustomUser.Role.VENDOR and not vendor_data:
            raise serializers.ValidationError(
                {"vendor_profile": "Vendor profile details (store_name, gstin) are required for VENDOR accounts."}
            )
        if role != CustomUser.Role.VENDOR and vendor_data:
            raise serializers.ValidationError(
                {"vendor_profile": "Vendor profile details are only allowed when role is VENDOR."}
            )
        return attrs

    def create(self, validated_data: dict) -> dict:
        vendor_data = validated_data.pop("vendor_profile", None)
        password = validated_data.pop("password")

        with transaction.atomic():
            user = CustomUser.objects.create_user(password=password, **validated_data)
            if vendor_data is not None:
                VendorProfile.objects.create(user=user, **vendor_data)

        refresh = TradeGridTokenObtainPairSerializer.get_token(user)
        return {
            "user": UserSerializer(user).data,
            "refresh": str(refresh),
            "access": str(refresh.access_token),
        }


class TradeGridTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Issues JWT tokens enriched with TradeGrid RBAC claims and user metadata."""

    username_field = CustomUser.USERNAME_FIELD

    @classmethod
    def get_token(cls, user: CustomUser) -> RefreshToken:
        token = super().get_token(user)
        token["email"] = user.email
        token["role"] = user.role
        token["full_name"] = user.full_name
        token["is_verified_vendor"] = user.is_verified_vendor
        return token

    def validate(self, attrs: dict) -> dict:
        email = attrs.get(self.username_field, "").strip().lower()
        password = attrs.get("password")

        user = authenticate(
            request=self.context.get("request"),
            username=email,
            password=password,
        )
        if user is None:
            raise AuthenticationFailed("No active account found with the given credentials.")
        if not user.is_active:
            raise AuthenticationFailed("This account has been deactivated.")

        self.user = user
        refresh = self.get_token(user)
        return {
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": UserSerializer(user).data,
        }


class LogoutSerializer(serializers.Serializer):
    """Blacklists the submitted refresh token."""

    refresh = serializers.CharField()

    def save(self, **kwargs) -> None:
        token_str = self.validated_data["refresh"]
        try:
            token = RefreshToken(token_str)
            token.blacklist()
        except TokenError as exc:
            raise serializers.ValidationError({"refresh": "Invalid or expired refresh token."}) from exc


class ChangePasswordSerializer(serializers.Serializer):
    """Validates current password and updates to a strong new password."""

    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_current_password(self, value: str) -> str:
        user = self.context["request"].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value: str) -> str:
        validate_password(value, user=self.context["request"].user)
        return value

    def save(self, **kwargs) -> CustomUser:
        user = self.context["request"].user
        user.set_password(self.validated_data["new_password"])
        user.save(update_fields=["password", "updated_at"])
        return user


class VendorVerificationActionSerializer(serializers.Serializer):
    """Admin action payload to approve or revoke vendor KYC verification."""

    is_verified = serializers.BooleanField()
