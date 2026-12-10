from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import VendorProfile
from apps.products.models import Category, Product, ProductVariant

from .models import MasterOrder, SubOrder

User = get_user_model()


class OrdersAtomicCheckoutAndSplittingTests(TestCase):
    def setUp(self):
        self.shipping = {
            "full_name": "Arjun Nair",
            "phone": "9876543210",
            "line1": "Plot 42, Industrial Estate",
            "city": "Bengaluru",
            "state": "Karnataka",
            "pincode": "560058",
        }
        self.buyer1 = User.objects.create_user(
            email="buyer1@tradegrid.io", password="StrongPassword123!", role=User.Role.CUSTOMER
        )
        self.buyer2 = User.objects.create_user(
            email="buyer2@tradegrid.io", password="StrongPassword123!", role=User.Role.CUSTOMER
        )

        v1_user = User.objects.create_user(
            email="v1@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        self.vendor1 = VendorProfile.objects.create(
            user=v1_user, store_name="Alpha Steel", gstin="27AABCU9603R1ZM", is_verified=True
        )
        v2_user = User.objects.create_user(
            email="v2@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        self.vendor2 = VendorProfile.objects.create(
            user=v2_user, store_name="Beta Electronics", gstin="29AABCU9603R1Z1", is_verified=True
        )
        self.v1_user = v1_user

        cat = Category.objects.create(name="Components")
        p1 = Product.objects.create(vendor=self.vendor1, category=cat, title="SS Hex Bolt", gst_rate=Decimal("18.00"))
        p2 = Product.objects.create(vendor=self.vendor2, category=cat, title="PWM Controller", gst_rate=Decimal("12.00"))

        self.v1_sku = ProductVariant.objects.create(
            product=p1,
            sku="ALPHA-BOLT-10",
            retail_price=Decimal("100.00"),
            bulk_price=Decimal("80.00"),
            min_bulk_qty=10,
            stock_quantity=15,
            is_default=True,
        )
        self.v2_last_unit = ProductVariant.objects.create(
            product=p2,
            sku="BETA-PWM-01",
            retail_price=Decimal("500.00"),
            bulk_price=Decimal("420.00"),
            min_bulk_qty=10,
            stock_quantity=1,
            is_default=True,
        )

    def test_multi_vendor_checkout_splits_into_suborders_and_prevents_oversell(self):
        client1 = APIClient()
        client1.force_authenticate(user=self.buyer1)
        client2 = APIClient()
        client2.force_authenticate(user=self.buyer2)

        # Buyer 1 adds 10 units from Vendor 1 (Bulk tier) and the last 1 unit from Vendor 2
        client1.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v1_sku.id), "quantity": 10},
            format="json",
        )
        client1.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v2_last_unit.id), "quantity": 1},
            format="json",
        )

        # Buyer 2 also places the last 1 unit from Vendor 2 into their cart before Buyer 1 checks out
        client2.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v2_last_unit.id), "quantity": 1},
            format="json",
        )

        with patch("apps.orders.services._dispatch_celery_task") as mock_dispatch:
            with self.captureOnCommitCallbacks(execute=True):
                resp1 = client1.post(
                    reverse("orders:checkout"),
                    {"shipping_address": self.shipping},
                    format="json",
                )
        self.assertEqual(resp1.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(resp1.data["sub_orders"]), 2)
        self.assertEqual(resp1.data["subtotal_amount"], "1300.00")  # (10*80) + (1*500)
        self.assertEqual(resp1.data["gst_amount"], "204.00")        # 144 + 60
        self.assertEqual(resp1.data["total_amount"], "1504.00")

        # Verify select_for_update decremented stock accurately & triggered low-stock task for v2 (0) & v1 (5)
        self.v1_sku.refresh_from_db()
        self.v2_last_unit.refresh_from_db()
        self.assertEqual(self.v1_sku.stock_quantity, 5)
        self.assertEqual(self.v2_last_unit.stock_quantity, 0)
        self.assertGreaterEqual(mock_dispatch.call_count, 1)

        # Buyer 2 checkout must now fail cleanly without negative stock
        resp2 = client2.post(
            reverse("orders:checkout"),
            {"shipping_address": self.shipping},
            format="json",
        )
        self.assertEqual(resp2.status_code, status.HTTP_400_BAD_REQUEST)
        self.v2_last_unit.refresh_from_db()
        self.assertEqual(self.v2_last_unit.stock_quantity, 0)

    def test_atomic_rollback_if_second_item_in_cart_fails_stock_check(self):
        client = APIClient()
        client.force_authenticate(user=self.buyer1)
        client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v1_sku.id), "quantity": 4},
            format="json",
        )
        client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v2_last_unit.id), "quantity": 1},
            format="json",
        )
        # Simulate another checkout exhausting v2 stock right before checkout
        self.v2_last_unit.stock_quantity = 0
        self.v2_last_unit.save()

        resp = client.post(
            reverse("orders:checkout"),
            {"shipping_address": self.shipping},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.v1_sku.refresh_from_db()
        self.assertEqual(self.v1_sku.stock_quantity, 15)
        self.assertEqual(MasterOrder.objects.count(), 0)

    def test_vendor_state_machine_cancellation_restores_stock_and_analytics(self):
        client = APIClient()
        client.force_authenticate(user=self.buyer1)
        client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.v1_sku.id), "quantity": 5},
            format="json",
        )
        checkout_resp = client.post(
            reverse("orders:checkout"),
            {"shipping_address": self.shipping},
            format="json",
        )
        sub_order_id = checkout_resp.data["sub_orders"][0]["id"]

        vendor_client = APIClient()
        vendor_client.force_authenticate(user=self.v1_user)

        # Invalid skip PENDING -> DELIVERED rejected
        bad_resp = vendor_client.patch(
            reverse("orders:vendor-suborder-status", kwargs={"sub_order_id": sub_order_id}),
            {"status": SubOrder.Status.DELIVERED},
            format="json",
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Valid transition PENDING -> CONFIRMED
        ok_resp = vendor_client.patch(
            reverse("orders:vendor-suborder-status", kwargs={"sub_order_id": sub_order_id}),
            {"status": SubOrder.Status.CONFIRMED},
            format="json",
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)

        # Analytics reflects order & low stock
        analytics_resp = vendor_client.get(reverse("orders:vendor-analytics"))
        self.assertEqual(analytics_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(analytics_resp.data["total_orders"], 1)
        self.assertEqual(len(analytics_resp.data["daily_revenue"]), 7)

        # Cancelling restores stock from 10 back to 15
        cancel_resp = vendor_client.patch(
            reverse("orders:vendor-suborder-status", kwargs={"sub_order_id": sub_order_id}),
            {"status": SubOrder.Status.CANCELLED},
            format="json",
        )
        self.assertEqual(cancel_resp.status_code, status.HTTP_200_OK)
        self.v1_sku.refresh_from_db()
        self.assertEqual(self.v1_sku.stock_quantity, 15)
