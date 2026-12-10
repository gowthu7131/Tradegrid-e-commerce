from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import VendorProfile

from .models import Category, Product, ProductImage, ProductVariant

User = get_user_model()


class ProductsCatalogAndVendorTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.verified_user = User.objects.create_user(
            email="verified@tradegrid.io",
            password="StrongPassword123!",
            role=User.Role.VENDOR,
        )
        self.verified_vendor = VendorProfile.objects.create(
            user=self.verified_user,
            store_name="Apex Forge",
            gstin="27AABCU9603R1ZM",
            is_verified=True,
        )
        self.unverified_user = User.objects.create_user(
            email="pending@tradegrid.io",
            password="StrongPassword123!",
            role=User.Role.VENDOR,
        )
        self.unverified_vendor = VendorProfile.objects.create(
            user=self.unverified_user,
            store_name="Pending Metals",
            gstin="29AABCU9603R1Z1",
            is_verified=False,
        )

        self.root_cat = Category.objects.create(name="Industrial Hardware", icon_name="Wrench")
        self.child_cat = Category.objects.create(name="CNC Tooling", parent=self.root_cat, icon_name="Cog")

        self.product = Product.objects.create(
            vendor=self.verified_vendor,
            category=self.child_cat,
            title="Carbide End Mill Set",
            description="Precision 4-flute carbide milling cutters",
            gst_rate=Decimal("18.00"),
        )
        self.variant = ProductVariant.objects.create(
            product=self.product,
            sku="TG-CEM-01",
            attributes={"diameter": "6mm", "coating": "TiAlN"},
            retail_price=Decimal("1200.00"),
            bulk_price=Decimal("950.00"),
            min_bulk_qty=10,
            stock_quantity=40,
            is_default=True,
        )
        ProductImage.objects.create(
            product=self.product,
            image_url="https://images.example.com/end-mill.jpg",
            alt_text="Carbide End Mill Set",
            display_order=0,
        )

    def test_public_catalog_filters_descendant_categories_and_avoids_n_plus_1(self):
        # Add a second product to confirm query count stays constant (zero N+1)
        p2 = Product.objects.create(
            vendor=self.verified_vendor,
            category=self.child_cat,
            title="Indexable Boring Bar",
            gst_rate=Decimal("18.00"),
        )
        ProductVariant.objects.create(
            product=p2,
            sku="TG-IBB-12",
            retail_price=Decimal("1850.00"),
            bulk_price=Decimal("1490.00"),
            min_bulk_qty=10,
            stock_quantity=15,
            is_default=True,
        )
        ProductImage.objects.create(
            product=p2,
            image_url="https://images.example.com/boring-bar.jpg",
            alt_text="Indexable Boring Bar",
            display_order=0,
        )

        url = reverse("products:product-list")
        # Constant 6 queries for 2+ products: category lookup, descendant tree, count, products, prefetch variants, prefetch images
        with self.assertNumQueries(6):
            resp = self.client.get(url, {"category": self.root_cat.slug, "in_stock": "true"})
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["count"], 2)

    def test_spotlight_search_returns_grouped_results(self):
        resp = self.client.get(reverse("products:spotlight-search"), {"q": "TG-CEM"})
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data["skus"]), 1)
        self.assertEqual(resp.data["skus"][0]["sku"], "TG-CEM-01")

        vendor_resp = self.client.get(reverse("products:spotlight-search"), {"q": "Apex"})
        self.assertEqual(vendor_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(vendor_resp.data["vendors"]), 1)

    def test_verified_vendor_crud_and_inline_variant_quick_update(self):
        # Unverified vendor cannot create products
        self.client.force_authenticate(user=self.unverified_user)
        blocked = self.client.post(
            reverse("products:vendor-product-list-create"),
            {
                "title": "Blocked Part",
                "category_id": str(self.child_cat.id),
                "variants": [
                    {
                        "sku": "BLK-01",
                        "retail_price": "100.00",
                        "bulk_price": "80.00",
                        "min_bulk_qty": 10,
                        "stock_quantity": 5,
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)

        # Verified vendor can create product and quick-update variant stock/price
        self.client.force_authenticate(user=self.verified_user)
        created = self.client.post(
            reverse("products:vendor-product-list-create"),
            {
                "title": "Servo Stepper Driver",
                "description": "Closed-loop NEMA 23 driver",
                "category_id": str(self.child_cat.id),
                "gst_rate": "18.00",
                "variants": [
                    {
                        "sku": "TG-SSD-23",
                        "attributes": {"voltage": "48V"},
                        "retail_price": "2400.00",
                        "bulk_price": "1950.00",
                        "min_bulk_qty": 10,
                        "stock_quantity": 25,
                    }
                ],
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        variant_id = created.data["variants"][0]["id"]

        quick_resp = self.client.patch(
            reverse("products:vendor-variant-quick-update", kwargs={"variant_id": variant_id}),
            {"stock_quantity": 3, "bulk_price": "1900.00"},
            format="json",
        )
        self.assertEqual(quick_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(quick_resp.data["stock_quantity"], 3)
        self.assertEqual(quick_resp.data["bulk_price"], "1900.00")
