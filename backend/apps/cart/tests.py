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
