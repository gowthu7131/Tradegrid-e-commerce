import re
import uuid
from decimal import Decimal

from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.utils import timezone
from django.utils.text import slugify

GSTIN_REGEX = r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$"
gstin_validator = RegexValidator(
    regex=GSTIN_REGEX,
    message="Enter a valid 15-character Indian GSTIN (e.g. 27AABCU9603R1ZM).",
)


class CustomUserManager(BaseUserManager):
    """Manager for CustomUser using email as the unique login identifier."""

    def create_user(
        self,
        email: str,
        password: str | None = None,
        **extra_fields,
    ) -> "CustomUser":
        if not email:
            raise ValueError("Users must provide an email address.")
        normalized_email = self.normalize_email(email).strip().lower()
        extra_fields.setdefault("role", CustomUser.Role.CUSTOMER)
        extra_fields.setdefault("is_active", True)

        user = self.model(email=normalized_email, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(
        self,
        email: str,
        password: str | None = None,
        **extra_fields,
    ) -> "CustomUser":
        extra_fields["role"] = CustomUser.Role.ADMIN
        extra_fields["is_staff"] = True
        extra_fields["is_superuser"] = True
        extra_fields["is_active"] = True

        if not password:
            raise ValueError("Superusers must have a password.")
        return self.create_user(email=email, password=password, **extra_fields)


class CustomUser(AbstractBaseUser, PermissionsMixin):
    """Email-authenticated user with explicit RBAC role."""

    class Role(models.TextChoices):
        CUSTOMER = "CUSTOMER", "Customer"
        VENDOR = "VENDOR", "Vendor"
        ADMIN = "ADMIN", "Admin"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(max_length=255, unique=True, db_index=True)
    full_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CUSTOMER,
        db_index=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    objects = CustomUserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    class Meta:
        ordering = ["-date_joined"]
        verbose_name = "User"
        verbose_name_plural = "Users"

    def clean(self) -> None:
        super().clean()
        if self.email:
            self.email = self.email.strip().lower()

    def save(self, *args, **kwargs) -> None:
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    @property
    def is_vendor(self) -> bool:
        return self.role == self.Role.VENDOR

    @property
    def is_verified_vendor(self) -> bool:
        if self.role != self.Role.VENDOR:
            return False
        profile = getattr(self, "vendor_profile", None)
        return bool(profile and profile.is_verified)

    def __str__(self) -> str:
        return f"{self.email} ({self.role})"


class VendorProfile(models.Model):
    """KYC and storefront metadata for B2B & Retail vendor accounts."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        CustomUser,
        on_delete=models.CASCADE,
        related_name="vendor_profile",
    )
    store_name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True, db_index=True)
    gstin = models.CharField(
        max_length=15,
        unique=True,
        validators=[gstin_validator],
        help_text="15-character Indian Goods and Services Tax Identification Number.",
    )
    business_address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=80, blank=True)
    pincode = models.CharField(max_length=12, blank=True)
    is_verified = models.BooleanField(default=False, db_index=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    rating = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(Decimal("5.00"))],
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_verified", "-rating", "store_name"]
        verbose_name = "Vendor Profile"
        verbose_name_plural = "Vendor Profiles"

    def clean(self) -> None:
        super().clean()
        if self.gstin:
            self.gstin = self.gstin.strip().upper()
            if not re.match(GSTIN_REGEX, self.gstin):
                raise ValidationError({"gstin": "Enter a valid 15-character Indian GSTIN."})

    def _generate_unique_slug(self) -> str:
        base_slug = slugify(self.store_name)[:120] or "vendor"
        candidate = base_slug
        counter = 1
        while VendorProfile.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
            suffix = f"-{counter}"
            candidate = f"{base_slug[: 140 - len(suffix)]}{suffix}"
            counter += 1
        return candidate

    def save(self, *args, **kwargs) -> None:
        if self.gstin:
            self.gstin = self.gstin.strip().upper()
        if not self.slug:
            self.slug = self._generate_unique_slug()
        if self.is_verified and self.verified_at is None:
            self.verified_at = timezone.now()
        elif not self.is_verified and self.verified_at is not None:
            self.verified_at = None
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        status = "Verified" if self.is_verified else "Pending KYC"
        return f"{self.store_name} [{status}]"
