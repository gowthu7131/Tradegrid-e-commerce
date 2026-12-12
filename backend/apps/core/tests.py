from io import StringIO

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import VendorProfile
from apps.orders.models import MasterOrder, SubOrder
from apps.products.models import Category, Product, ProductVariant


class SeedTradeGridCommandTests(TestCase):
    def test_seed_tradegrid_is_idempotent_and_populates_catalog_and_split_order(self):
        out = StringIO()
        call_command("seed_tradegrid", stdout=out)
        self.assertEqual(VendorProfile.objects.count(), 3)
        self.assertGreaterEqual(Category.objects.count(), 9)
        self.assertEqual(Product.objects.count(), 12)
        self.assertGreaterEqual(ProductVariant.objects.count(), 17)
        self.assertEqual(MasterOrder.objects.count(), 1)
        self.assertEqual(SubOrder.objects.count(), 3)

        # Calling a second time must remain idempotent
        call_command("seed_tradegrid", stdout=out)
        self.assertEqual(VendorProfile.objects.count(), 3)
        self.assertEqual(Product.objects.count(), 12)
        self.assertEqual(MasterOrder.objects.count(), 1)

        # Every seeded demo SKU must have enough stock for 10u, 25u, and 50u bulk tiers
        void_tape = ProductVariant.objects.get(sku="MNL-VOID-48MM")
        self.assertGreaterEqual(void_tape.stock_quantity, 50)
        for variant in ProductVariant.objects.all():
            self.assertGreaterEqual(
                variant.stock_quantity,
                50,
                msg=f"Seeded SKU {variant.sku} stock ({variant.stock_quantity}) is below 50u bulk tier.",
            )

    @override_settings(DEBUG=True)
    def test_seeded_demo_accounts_and_full_e2e_flows(self):
        out = StringIO()
        call_command("seed_tradegrid", stdout=out)
        client = APIClient()

        # 1. All 3 demo credentials log in cleanly
        tokens = {}
        for email in ("buyer@tradegrid.io", "vendor@tradegrid.io", "admin@tradegrid.io"):
            resp = client.post(
                reverse("accounts:login"),
                {"email": email, "password": "DemoPass@123"},
                format="json",
            )
            self.assertEqual(resp.status_code, status.HTTP_200_OK, msg=f"Login failed for {email}: {resp.data}")
            tokens[email] = resp.data["access"]

        # 2. Storefront, filters (no duplicates), categories, vendors, spotlight search
        products_resp = client.get(reverse("products:product-list"), {"min_price": "100"})
        self.assertEqual(products_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(products_resp.data["count"], 12)
        self.assertEqual(len(products_resp.data["results"]), len({p["id"] for p in products_resp.data["results"]}))

        cats_resp = client.get(reverse("products:category-tree"))
        self.assertEqual(cats_resp.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(cats_resp.data), 3)

        vendors_resp = client.get(reverse("accounts:vendor-list"))
        self.assertEqual(vendors_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(vendors_resp.data["count"], 3)

        spotlight_resp = client.get(reverse("products:spotlight-search"), {"q": "APX"})
        self.assertEqual(spotlight_resp.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(spotlight_resp.data["skus"]), 1)

        # 3. Guest cart -> login -> merge (and empty guest cart merge)
        variant = ProductVariant.objects.get(sku="APX-CEM-06")
        add_resp = client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(variant.id), "quantity": 2},
            format="json",
        )
        self.assertEqual(add_resp.status_code, status.HTTP_200_OK)
        guest_token = add_resp.data["guest_token"]

        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['buyer@tradegrid.io']}")
        merge_resp = client.post(
            reverse("cart:cart-merge"),
            {"guest_token": guest_token},
            format="json",
        )
        self.assertEqual(merge_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(merge_resp.data["summary"]["total_units"], 2)

        empty_merge_resp = client.post(reverse("cart:cart-merge"), {"guest_token": ""}, format="json")
        self.assertEqual(empty_merge_resp.status_code, status.HTTP_200_OK)

        # 4. Atomic Checkout + Simulate Payment + Buyer Orders
        checkout_resp = client.post(
            reverse("orders:checkout"),
            {
                "shipping_address": {
                    "full_name": "Aarav Deshmukh",
                    "phone": "9820112233",
                    "line1": "Unit 14, Chakan MIDC",
                    "city": "Pune",
                    "state": "Maharashtra",
                    "pincode": "410501",
                }
            },
            format="json",
        )
        self.assertEqual(checkout_resp.status_code, status.HTTP_201_CREATED)
        order_id = checkout_resp.data["id"]
        sub_order_id = checkout_resp.data["sub_orders"][0]["id"]

        rzp_resp = client.post(
            reverse("payments:create-order"),
            {"master_order_id": order_id},
            format="json",
        )
        self.assertEqual(rzp_resp.status_code, status.HTTP_201_CREATED)

        sim_resp = client.post(
            reverse("payments:simulate-success"),
            {"master_order_id": order_id},
            format="json",
        )
        self.assertEqual(sim_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(sim_resp.data["payment_status"], "PAID")

        orders_resp = client.get(reverse("orders:customer-order-list"))
        self.assertEqual(orders_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(orders_resp.data["count"], 2)

        # 5. Vendor Dashboard: analytics, products, quick-update, sub-order transitions
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['vendor@tradegrid.io']}")
        analytics_resp = client.get(reverse("orders:vendor-analytics"))
        self.assertEqual(analytics_resp.status_code, status.HTTP_200_OK)

        vendor_products_resp = client.get(reverse("products:vendor-product-list-create"))
        self.assertEqual(vendor_products_resp.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(vendor_products_resp.data["count"], 1)

        quick_resp = client.patch(
            reverse("products:vendor-variant-quick-update", kwargs={"variant_id": str(variant.id)}),
            {"stock_quantity": 55},
            format="json",
        )
        self.assertEqual(quick_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(quick_resp.data["stock_quantity"], 55)

        vendor_subs_resp = client.get(reverse("orders:vendor-suborder-list"))
        self.assertEqual(vendor_subs_resp.status_code, status.HTTP_200_OK)

        for next_status, extra in (
            (SubOrder.Status.PACKED, {}),
            (SubOrder.Status.SHIPPED, {"tracking_id": "BLUEDART-123"}),
            (SubOrder.Status.DELIVERED, {}),
        ):
            step_resp = client.patch(
                reverse("orders:vendor-suborder-status", kwargs={"sub_order_id": sub_order_id}),
                {"status": next_status, **extra},
                format="json",
            )
            self.assertEqual(step_resp.status_code, status.HTTP_200_OK)
            self.assertEqual(step_resp.data["status"], next_status)

        # 6. Admin KYC verification toggle
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['admin@tradegrid.io']}")
        admin_vendors_resp = client.get(reverse("accounts:admin-vendor-list"))
        self.assertEqual(admin_vendors_resp.status_code, status.HTTP_200_OK)
        target_vendor_id = admin_vendors_resp.data["results"][0]["id"]

        revoke_resp = client.post(
            reverse("accounts:admin-vendor-verify", kwargs={"vendor_id": target_vendor_id}),
            {"is_verified": False},
            format="json",
        )
        self.assertEqual(revoke_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(revoke_resp.data["is_verified"])

        approve_resp = client.post(
            reverse("accounts:admin-vendor-verify", kwargs={"vendor_id": target_vendor_id}),
            {"is_verified": True},
            format="json",
        )
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(approve_resp.data["is_verified"])
