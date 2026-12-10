from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory
from rest_framework_simplejwt.tokens import AccessToken

from .models import VendorProfile
from .permissions import IsAdminRole, IsVendorOwner, IsVerifiedVendor

User = get_user_model()


class AccountsModelsAndPermissionsTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_create_user_normalizes_email_and_defaults_customer(self):
        user = User.objects.create_user(email="  Buyer@TradeGrid.IO ", password="StrongPassword123!")
        self.assertEqual(user.email, "buyer@tradegrid.io")
        self.assertEqual(user.role, User.Role.CUSTOMER)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_verified_vendor)

    def test_create_superuser_sets_admin_role(self):
        admin = User.objects.create_superuser(email="admin@tradegrid.io", password="StrongPassword123!")
        self.assertEqual(admin.role, User.Role.ADMIN)
        self.assertTrue(admin.is_staff)
        self.assertTrue(admin.is_superuser)

    def test_vendor_profile_validates_gstin_and_generates_unique_slug(self):
        v1_user = User.objects.create_user(
            email="v1@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        v2_user = User.objects.create_user(
            email="v2@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        p1 = VendorProfile.objects.create(
            user=v1_user,
            store_name="Apex Industrial",
            gstin="27aabcu9603r1zm",
        )
        self.assertEqual(p1.gstin, "27AABCU9603R1ZM")
        self.assertEqual(p1.slug, "apex-industrial")

        with self.assertRaises(ValidationError):
            bad = VendorProfile(user=v2_user, store_name="Bad GSTIN", gstin="INVALID123")
            bad.full_clean()

    def test_permissions_enforce_vendor_ownership_and_kyc_verification(self):
        vendor_user = User.objects.create_user(
            email="vendor@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        other_vendor_user = User.objects.create_user(
            email="other@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        profile = VendorProfile.objects.create(
            user=vendor_user,
            store_name="Precision Forge",
            gstin="27AABCU9603R1ZM",
            is_verified=False,
        )

        request = self.factory.get("/")
        request.user = vendor_user

        self.assertFalse(IsVerifiedVendor().has_permission(request, None))
        self.assertTrue(IsVendorOwner().has_object_permission(request, None, profile))

        other_request = self.factory.get("/")
        other_request.user = other_vendor_user
        self.assertFalse(IsVendorOwner().has_object_permission(other_request, None, profile))

        profile.is_verified = True
        profile.save()
        vendor_user.refresh_from_db()
        self.assertTrue(IsVerifiedVendor().has_permission(request, None))
        self.assertFalse(IsAdminRole().has_permission(request, None))


class AccountsAuthAndVendorAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_customer_register_login_refresh_and_logout(self):
        register_url = reverse("accounts:register")
        resp = self.client.post(
            register_url,
            {
                "email": "retail@tradegrid.io",
                "password": "StrongPassword123!",
                "full_name": "Riya Sharma",
                "role": "CUSTOMER",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data["user"]["role"], "CUSTOMER")
        self.assertIn("access", resp.data)
        self.assertIn("refresh", resp.data)

        login_url = reverse("accounts:login")
        login_resp = self.client.post(
            login_url,
            {"email": "RETAIL@tradegrid.io", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        access_token = AccessToken(login_resp.data["access"])
        self.assertEqual(access_token["role"], "CUSTOMER")
        self.assertEqual(access_token["email"], "retail@tradegrid.io")

        refresh_url = reverse("accounts:token-refresh")
        refresh_resp = self.client.post(
            refresh_url,
            {"refresh": login_resp.data["refresh"]},
            format="json",
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertIn("access", refresh_resp.data)
        self.assertIn("refresh", refresh_resp.data)

        # Old refresh token should be blacklisted after rotation
        reused_resp = self.client.post(
            refresh_url,
            {"refresh": login_resp.data["refresh"]},
            format="json",
        )
        self.assertEqual(reused_resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # Logout blacklists the rotated refresh token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh_resp.data['access']}")
        logout_resp = self.client.post(
            reverse("accounts:logout"),
            {"refresh": refresh_resp.data["refresh"]},
            format="json",
        )
        self.assertEqual(logout_resp.status_code, status.HTTP_205_RESET_CONTENT)

    def test_public_registration_cannot_create_admin(self):
        resp = self.client.post(
            reverse("accounts:register"),
            {
                "email": "attacker@tradegrid.io",
                "password": "StrongPassword123!",
                "role": "ADMIN",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_vendor_registration_kyc_verification_and_public_directory(self):
        vendor_resp = self.client.post(
            reverse("accounts:register"),
            {
                "email": "supplier@tradegrid.io",
                "password": "StrongPassword123!",
                "full_name": "Vikram Mehta",
                "role": "VENDOR",
                "vendor_profile": {
                    "store_name": "Kinetix Hardware Co",
                    "gstin": "27AABCU9603R1ZM",
                    "city": "Pune",
                    "state": "Maharashtra",
                },
            },
            format="json",
        )
        self.assertEqual(vendor_resp.status_code, status.HTTP_201_CREATED)
        vendor_id = vendor_resp.data["user"]["vendor_profile"]["id"]
        self.assertFalse(vendor_resp.data["user"]["is_verified_vendor"])

        # Unverified vendor must not appear in public vendor directory
        list_resp = self.client.get(reverse("accounts:vendor-list"))
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 0)

        # Non-admin cannot verify vendor
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {vendor_resp.data['access']}")
        verify_url = reverse("accounts:admin-vendor-verify", kwargs={"vendor_id": vendor_id})
        forbidden_resp = self.client.post(verify_url, {"is_verified": True}, format="json")
        self.assertEqual(forbidden_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Admin can list all vendors (including unverified) and verify vendor
        admin = User.objects.create_superuser(email="ops@tradegrid.io", password="StrongPassword123!")
        admin_login = self.client.post(
            reverse("accounts:login"),
            {"email": admin.email, "password": "StrongPassword123!"},
            format="json",
        )
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_login.data['access']}")
        admin_list_resp = self.client.get(reverse("accounts:admin-vendor-list"))
        self.assertEqual(admin_list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(admin_list_resp.data["count"], 1)

        ok_resp = self.client.post(verify_url, {"is_verified": True}, format="json")
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(ok_resp.data["is_verified"])
        self.assertIsNotNone(ok_resp.data["verified_at"])

        # Verified vendor now visible publicly with zero extra queries
        self.client.credentials()
        with self.assertNumQueries(2):
            public_resp = self.client.get(reverse("accounts:vendor-list"))
        self.assertEqual(public_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(public_resp.data["count"], 1)
        self.assertEqual(public_resp.data["results"][0]["slug"], "kinetix-hardware-co")
