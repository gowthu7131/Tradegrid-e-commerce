from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.utils import timezone

from .models import CustomUser, VendorProfile


@admin.register(CustomUser)
class CustomUserAdmin(UserAdmin):
    model = CustomUser
    list_display = ("email", "full_name", "role", "is_active", "is_staff", "date_joined")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("email", "full_name", "phone")
    ordering = ("-date_joined",)

    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Personal Info", {"fields": ("full_name", "phone")}),
        ("Role & Permissions", {"fields": ("role", "is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Timestamps", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("email", "full_name", "phone", "role", "password1", "password2", "is_active", "is_staff"),
            },
        ),
    )


@admin.register(VendorProfile)
class VendorProfileAdmin(admin.ModelAdmin):
    list_display = ("store_name", "slug", "gstin", "user", "is_verified", "rating", "created_at")
    list_filter = ("is_verified", "state", "created_at")
    search_fields = ("store_name", "slug", "gstin", "user__email")
    readonly_fields = ("verified_at", "created_at", "updated_at")
    prepopulated_fields = {"slug": ("store_name",)}
    actions = ("verify_selected_vendors", "revoke_selected_vendors")

    @admin.action(description="Verify selected vendors (KYC approved)")
    def verify_selected_vendors(self, request, queryset):
        queryset.update(is_verified=True, verified_at=timezone.now())

    @admin.action(description="Revoke verification for selected vendors")
    def revoke_selected_vendors(self, request, queryset):
        queryset.update(is_verified=False, verified_at=None)
