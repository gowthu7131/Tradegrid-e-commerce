import hashlib
import hmac
import json
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import VendorProfile
from apps.orders.models import MasterOrder, SubOrder
from apps.products.models import Category, Product, ProductVariant

from .models import PaymentTransaction, WebhookEvent

User = get_user_model()


@override_settings(
    RAZORPAY_WEBHOOK_SECRET="test_webhook_secret_123",
    RAZORPAY_KEY_SECRET="test_key_secret_123",
    DEBUG=True,
)
class PaymentsWebhookAndSimulationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.buyer = User.objects.create_user(
            email="buyer@tradegrid.io", password="StrongPassword123!", role=User.Role.CUSTOMER
        )
        vendor_user = User.objects.create_user(
            email="vendor@tradegrid.io", password="StrongPassword123!", role=User.Role.VENDOR
        )
        self.vendor = VendorProfile.objects.create(
            user=vendor_user, store_name="Forge Lab", gstin="27AABCU9603R1ZM", is_verified=True
        )
        cat = Category.objects.create(name="Tools")
        product = Product.objects.create(
            vendor=self.vendor, category=cat, title="Digital Caliper", gst_rate=Decimal("18.00")
        )
        self.variant = ProductVariant.objects.create(
            product=product,
            sku="TG-CAL-150",
            retail_price=Decimal("1000.00"),
            bulk_price=Decimal("850.00"),
            min_bulk_qty=10,
            stock_quantity=20,
            is_default=True,
        )

        self.client.force_authenticate(user=self.buyer)
        self.client.post(
            reverse("cart:cart-item-add"),
            {"variant_id": str(self.variant.id), "quantity": 2},
            format="json",
        )
        checkout = self.client.post(
            reverse("orders:checkout"),
            {
                "shipping_address": {
                    "full_name": "Meera Iyer",
                    "phone": "9988776655",
                    "line1": "12 MG Road",
                    "city": "Pune",
                    "state": "Maharashtra",
                    "pincode": "411001",
                }
            },
            format="json",
        )
        self.master_order = MasterOrder.objects.get(id=checkout.data["id"])

    def _sign_body(self, body: bytes) -> str:
        return hmac.new(b"test_webhook_secret_123", body, hashlib.sha256).hexdigest()

    def test_webhook_verifies_hmac_sha256_and_is_idempotent(self):
        create_resp = self.client.post(
            reverse("payments:create-order"),
            {"master_order_id": str(self.master_order.id)},
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        rzp_order_id = create_resp.data["razorpay_order_id"]

        payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_test_999111",
                        "order_id": rzp_order_id,
                    }
                }
            },
        }
        raw_body = json.dumps(payload).encode("utf-8")

        # Invalid signature rejected
        self.client.credentials()
        bad_resp = self.client.post(
            reverse("payments:webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="invalid_sig",
            HTTP_X_RAZORPAY_EVENT_ID="evt_001",
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_403_FORBIDDEN)

        # Valid signature captures payment and promotes SubOrder PENDING -> CONFIRMED
        valid_sig = self._sign_body(raw_body)
        ok_resp = self.client.post(
            reverse("payments:webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_001",
        )
        self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_resp.data["status"], "captured")

        self.master_order.refresh_from_db()
        self.assertEqual(self.master_order.payment_status, MasterOrder.PaymentStatus.PAID)
        self.assertEqual(self.master_order.sub_orders.first().status, SubOrder.Status.CONFIRMED)

        # Duplicate webhook event is idempotent
        dup_resp = self.client.post(
            reverse("payments:webhook"),
            data=raw_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_001",
        )
        self.assertEqual(dup_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(dup_resp.data["status"], "already_processed")
        self.assertEqual(WebhookEvent.objects.count(), 1)

    def test_simulate_success_requires_debug_mode(self):
        self.client.force_authenticate(user=self.buyer)
        resp = self.client.post(
            reverse("payments:simulate-success"),
            {"master_order_id": str(self.master_order.id)},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.master_order.refresh_from_db()
        self.assertEqual(self.master_order.payment_status, MasterOrder.PaymentStatus.PAID)
        self.assertEqual(PaymentTransaction.objects.filter(master_order=self.master_order).count(), 1)

        with override_settings(DEBUG=False):
            blocked = self.client.post(
                reverse("payments:simulate-success"),
                {"master_order_id": str(self.master_order.id)},
                format="json",
            )
            self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)
