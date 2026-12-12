from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import VendorProfile
from apps.products.models import Category, Product, ProductVariant

User = get_user_model()


class CartDualTierAndMergeTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.buyer = User.objects.create_user(
            email="buyer@tradegrid.io",
            password="StrongPassword123!",
            role=User.Role.CUSTOMER,
        )
        vendor_user = User.objects.create_user(
            email="vendor@tradegrid.io",
            password="StrongPassword123!",
            role=User.Role.VENDOR,
        )
        self.vendor = VendorProfile.objects.create(
            user=vendor_user,
            store_name="Volt Supply",
            gstin="27AABCU9603R1ZM",
            is_verified=True,
        )
        category = Category.objects.create(name="Electronics")
        product = Product.objects.create(
            vendor=self.vendor,
            category=category,
            title="Industrial Relay",
            gst_rate=Decimal("18.00"),
        )
        self.variant = ProductVariant.objects.create(
            product=product,
            sku="TG-RLY-24V",
            retail_price=Decimal("200.00"),
            bulk_price=Decimal("150.00"),
            min_bulk_qty=10,
            stock_quantity=12,
            is_default=True,
        )

    def test_retail_vs_bulk_tier_pricing_and_gst(self):
        # 2 units -> RETAIL tier (200 * 2 = 400 + 18% GST 72 = 472)
        resp = self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 2},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        guest_token = resp.data["guest_token"]
        self.assertIsNotNone(guest_token)
        item = resp.data["vendor_groups"][0]["items"][0]
        self.assertEqual(item["tier_applied"], "RETAIL")
        self.assertEqual(item["unit_price_applied"], "200.00")
        self.assertEqual(resp.data["summary"]["subtotal_amount"], "400.00")
        self.assertEqual(resp.data["summary"]["gst_amount"], "72.00")
        self.assertEqual(resp.data["summary"]["total_amount"], "472.00")

        # Update to 10 units -> BULK tier (150 * 10 = 1500 + 18% GST 270 = 1770)
        patch_resp = self.client.patch(
            reverse("cart:cart-item-detail", kwargs={"item_id": item["id"]}),
            {"quantity": 10},
            format="json",
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(patch_resp.status_code, status.HTTP_200_OK)
        updated_item = patch_resp.data["vendor_groups"][0]["items"][0]
        self.assertEqual(updated_item["tier_applied"], "BULK")
        self.assertEqual(updated_item["unit_price_applied"], "150.00")
        self.assertEqual(patch_resp.data["summary"]["total_amount"], "1770.00")
        self.assertEqual(patch_resp.data["summary"]["bulk_savings"], "500.00")

    def test_guest_to_user_cart_merge_caps_at_available_stock(self):
        # Guest adds 8 units
        guest_resp = self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 8},
            format="json",
        )
        guest_token = guest_resp.data["guest_token"]

        # Logged-in buyer already has 7 units in their cart
        self.client.force_authenticate(user=self.buyer)
        self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 7},
            format="json",
        )

        # Merging 8 + 7 = 15 must safely cap at stock_quantity=12
        merge_resp = self.client.post(
            reverse("cart:cart-merge"),
            {"guest_token": guest_token},
            format="json",
        )
        self.assertEqual(merge_resp.status_code, status.HTTP_200_OK)
        merged_item = merge_resp.data["vendor_groups"][0]["items"][0]
        self.assertEqual(merged_item["quantity"], 12)
        self.assertEqual(merged_item["tier_applied"], "BULK")

    def test_merge_empty_or_missing_guest_cart_returns_200(self):
        self.client.force_authenticate(user=self.buyer)
        for body in ({}, {"guest_token": None}, {"guest_token": ""}, {"guest_token": "00000000-0000-0000-0000-000000000000"}):
            resp = self.client.post(reverse("cart:cart-merge"), body, format="json")
            self.assertEqual(resp.status_code, status.HTTP_200_OK)
            self.assertEqual(resp.data["vendor_groups"], [])

    def test_delete_cart_item_and_clear_cart_persist_across_get_for_guest_and_user(self):
        # Guest flow: add item, delete item, verify GET returns empty
        add_resp = self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 3},
            format="json",
        )
        self.assertEqual(add_resp.status_code, status.HTTP_200_OK)
        guest_token = add_resp.data["guest_token"]
        item_id = add_resp.data["vendor_groups"][0]["items"][0]["id"]

        del_resp = self.client.delete(
            reverse("cart:cart-item-detail", kwargs={"item_id": item_id}),
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(del_resp.data["vendor_groups"], [])

        get_after_del = self.client.get(
            reverse("cart:cart-detail"),
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(get_after_del.status_code, status.HTTP_200_OK)
        self.assertEqual(get_after_del.data["vendor_groups"], [])
        self.assertEqual(get_after_del.data["summary"]["total_units"], 0)

        # Guest clear flow: add item again, clear cart, verify GET returns empty even with token
        readd_resp = self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 4},
            format="json",
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(readd_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(readd_resp.data["summary"]["total_units"], 4)

        clear_resp = self.client.delete(
            reverse("cart:cart-detail"),
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(clear_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(clear_resp.data["vendor_groups"], [])
        self.assertIsNone(clear_resp.data["guest_token"])

        get_after_clear = self.client.get(
            reverse("cart:cart-detail"),
            HTTP_X_GUEST_CART_TOKEN=guest_token,
        )
        self.assertEqual(get_after_clear.status_code, status.HTTP_200_OK)
        self.assertEqual(get_after_clear.data["vendor_groups"], [])

        # Authenticated user flow: add, delete item, re-add, clear cart
        self.client.force_authenticate(user=self.buyer)
        auth_add = self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 5},
            format="json",
        )
        auth_item_id = auth_add.data["vendor_groups"][0]["items"][0]["id"]
        auth_del = self.client.delete(reverse("cart:cart-item-detail", kwargs={"item_id": auth_item_id}))
        self.assertEqual(auth_del.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(reverse("cart:cart-detail")).data["vendor_groups"], [])

        self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 6},
            format="json",
        )
        auth_clear = self.client.delete(reverse("cart:cart-detail"))
        self.assertEqual(auth_clear.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(reverse("cart:cart-detail")).data["vendor_groups"], [])

    def test_cors_preflight_allows_guest_cart_token_header_for_delete(self):
        preflight = self.client.options(
            reverse("cart:cart-detail"),
            HTTP_ORIGIN="http://localhost:5173",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="DELETE",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="x-guest-cart-token",
        )
        self.assertEqual(preflight.status_code, status.HTTP_200_OK)
        allowed_headers = preflight.headers.get("Access-Control-Allow-Headers", "").lower()
        self.assertIn("x-guest-cart-token", allowed_headers)
