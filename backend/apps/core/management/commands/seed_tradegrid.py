from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import VendorProfile
from apps.cart.services import calculate_line_pricing
from apps.orders.models import MasterOrder, OrderItem, SubOrder
from apps.products.models import Category, Product, ProductImage, ProductVariant

User = get_user_model()


class Command(BaseCommand):
    help = "Seeds realistic multi-vendor B2B & Retail demo data for TradeGrid."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Deletes existing catalog/order/payment seed records before re-seeding.",
        )

    @transaction.atomic
    def handle(self, *args, **options) -> None:
        if options["reset"]:
            OrderItem.objects.all().delete()
            SubOrder.objects.all().delete()
            MasterOrder.objects.all().delete()
            Product.objects.all().delete()
            Category.objects.all().delete()

        admin_user, _ = User.objects.get_or_create(
            email="admin@tradegrid.io",
            defaults={
                "full_name": "TradeGrid Operations",
                "role": User.Role.ADMIN,
                "is_staff": True,
                "is_superuser": True,
                "is_active": True,
            },
        )
        admin_user.role = User.Role.ADMIN
        admin_user.is_staff = True
        admin_user.is_superuser = True
        admin_user.is_active = True
        admin_user.set_password("DemoPass@123")
        admin_user.save()

        buyer, _ = User.objects.get_or_create(
            email="buyer@tradegrid.io",
            defaults={
                "full_name": "Aarav Deshmukh",
                "phone": "9820112233",
                "role": User.Role.CUSTOMER,
                "is_active": True,
            },
        )
        buyer.role = User.Role.CUSTOMER
        buyer.is_active = True
        buyer.set_password("DemoPass@123")
        buyer.save()

        vendor_specs = [
            {
                "email": "vendor@tradegrid.io",
                "full_name": "Vikram Kulkarni",
                "store_name": "Apex Precision Industrial",
                "gstin": "27AABCA1234F1Z5",
                "city": "Pune",
                "state": "Maharashtra",
                "pincode": "411019",
                "rating": Decimal("4.92"),
            },
            {
                "email": "vanguard@tradegrid.io",
                "full_name": "Neha Subramanian",
                "store_name": "Vanguard Circuitry & Fab",
                "gstin": "29AABCV5678G1Z2",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pincode": "560058",
                "rating": Decimal("4.85"),
            },
            {
                "email": "monolith@tradegrid.io",
                "full_name": "Rohan Malhotra",
                "store_name": "Monolith Packaging Systems",
                "gstin": "07AABCM9012H1Z8",
                "city": "New Delhi",
                "state": "Delhi",
                "pincode": "110020",
                "rating": Decimal("4.78"),
            },
        ]

        vendors: dict[str, VendorProfile] = {}
        for spec in vendor_specs:
            existing_profile = (
                VendorProfile.objects.select_related("user")
                .filter(gstin=spec["gstin"])
                .first()
            )
            v_user = User.objects.filter(email=spec["email"]).first()
            if existing_profile is not None and v_user is None:
                v_user = existing_profile.user
                v_user.email = spec["email"]
                v_user.full_name = spec["full_name"]
            elif v_user is None:
                v_user = User.objects.create_user(
                    email=spec["email"],
                    password="DemoPass@123",
                    full_name=spec["full_name"],
                    role=User.Role.VENDOR,
                    is_active=True,
                )

            v_user.role = User.Role.VENDOR
            v_user.is_active = True
            v_user.set_password("DemoPass@123")
            v_user.save()

            if existing_profile is not None:
                profile = existing_profile
                if profile.user_id != v_user.id:
                    profile.user = v_user
                if not profile.is_verified:
                    profile.is_verified = True
                profile.save()
            else:
                profile, _ = VendorProfile.objects.get_or_create(
                    user=v_user,
                    defaults={
                        "store_name": spec["store_name"],
                        "gstin": spec["gstin"],
                        "city": spec["city"],
                        "state": spec["state"],
                        "pincode": spec["pincode"],
                        "is_verified": True,
                        "rating": spec["rating"],
                    },
                )
                if not profile.is_verified:
                    profile.is_verified = True
                    profile.save()
            vendors[spec["store_name"]] = profile

        # Hierarchical Categories
        cat_hardware, _ = Category.objects.get_or_create(
            slug="industrial-hardware",
            defaults={"name": "Industrial Hardware", "icon_name": "Wrench"},
        )
        cat_fasteners, _ = Category.objects.get_or_create(
            slug="fasteners-bolts",
            defaults={"name": "Fasteners & Bolts", "parent": cat_hardware, "icon_name": "Nut"},
        )
        cat_cnc, _ = Category.objects.get_or_create(
            slug="cnc-tooling",
            defaults={"name": "CNC Tooling", "parent": cat_hardware, "icon_name": "Cog"},
        )

        cat_electronics, _ = Category.objects.get_or_create(
            slug="electronics-robotics",
            defaults={"name": "Electronics & Robotics", "icon_name": "Cpu"},
        )
        cat_mcu, _ = Category.objects.get_or_create(
            slug="microcontrollers",
            defaults={"name": "Microcontrollers", "parent": cat_electronics, "icon_name": "CircuitBoard"},
        )
        cat_power, _ = Category.objects.get_or_create(
            slug="power-modules",
            defaults={"name": "Power Modules", "parent": cat_electronics, "icon_name": "Zap"},
        )

        cat_packaging, _ = Category.objects.get_or_create(
            slug="packaging-logistics",
            defaults={"name": "Packaging & Logistics", "icon_name": "Package"},
        )
        cat_boxes, _ = Category.objects.get_or_create(
            slug="corrugated-boxes",
            defaults={"name": "Corrugated Boxes", "parent": cat_packaging, "icon_name": "Box"},
        )
        cat_labels, _ = Category.objects.get_or_create(
            slug="thermal-labels",
            defaults={"name": "Thermal Labels", "parent": cat_packaging, "icon_name": "Tag"},
        )

        product_catalog = [
            {
                "vendor": "Apex Precision Industrial",
                "category": cat_cnc,
                "title": "Solid Carbide 4-Flute End Mill Set",
                "slug": "solid-carbide-4-flute-end-mill-set",
                "description": "TiAlN-coated micro-grain carbide end mills rated up to 55 HRC alloy steel.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "APX-CEM-06", "attributes": {"shank": "6mm", "coating": "TiAlN"}, "retail_price": "1450.00", "bulk_price": "1120.00", "min_bulk_qty": 10, "stock_quantity": 64, "is_default": True},
                    {"sku": "APX-CEM-10", "attributes": {"shank": "10mm", "coating": "TiAlN"}, "retail_price": "2290.00", "bulk_price": "1840.00", "min_bulk_qty": 10, "stock_quantity": 60, "is_default": False},
                ],
            },
            {
                "vendor": "Apex Precision Industrial",
                "category": cat_cnc,
                "title": "ER32 Precision Spring Collet Chuck",
                "slug": "er32-precision-spring-collet-chuck",
                "description": "Balanced G2.5 25,000 RPM collet holder with <= 0.005mm runout tolerance.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "APX-ER32-BT40", "attributes": {"taper": "BT40", "runout": "5um"}, "retail_price": "3200.00", "bulk_price": "2650.00", "min_bulk_qty": 5, "stock_quantity": 60, "is_default": True},
                ],
            },
            {
                "vendor": "Apex Precision Industrial",
                "category": cat_fasteners,
                "title": "SS304 Socket Head Cap Screw Assortment",
                "slug": "ss304-socket-head-cap-screw-assortment",
                "description": "DIN 912 corrosion-resistant stainless steel Allen bolts for machine frames.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "APX-SHCS-M6", "attributes": {"thread": "M6x25", "pack": "100 pcs"}, "retail_price": "480.00", "bulk_price": "360.00", "min_bulk_qty": 10, "stock_quantity": 180, "is_default": True},
                    {"sku": "APX-SHCS-M8", "attributes": {"thread": "M8x30", "pack": "100 pcs"}, "retail_price": "690.00", "bulk_price": "530.00", "min_bulk_qty": 10, "stock_quantity": 95, "is_default": False},
                ],
            },
            {
                "vendor": "Apex Precision Industrial",
                "category": cat_fasteners,
                "title": "T-Slot Extrusion Aluminum Framing Nuts",
                "slug": "t-slot-extrusion-aluminum-framing-nuts",
                "description": "Drop-in spring ball T-nuts engineered for 3030 and 4040 industrial profiles.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "APX-TNUT-4040", "attributes": {"profile": "4040", "thread": "M6"}, "retail_price": "340.00", "bulk_price": "255.00", "min_bulk_qty": 20, "stock_quantity": 90, "is_default": True},
                ],
            },
            {
                "vendor": "Vanguard Circuitry & Fab",
                "category": cat_mcu,
                "title": "ESP32-S3 Industrial DIN-Rail Edge Controller",
                "slug": "esp32-s3-industrial-din-rail-edge-controller",
                "description": "Dual-core Wi-Fi/BLE telemetry node with isolated RS485 and 24V industrial I/O.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "VGD-ESP32-DIN", "attributes": {"flash": "16MB", "bus": "RS485+CAN"}, "retail_price": "2850.00", "bulk_price": "2290.00", "min_bulk_qty": 10, "stock_quantity": 65, "is_default": True},
                    {"sku": "VGD-ESP32-POE", "attributes": {"flash": "16MB", "bus": "PoE+RS485"}, "retail_price": "3450.00", "bulk_price": "2790.00", "min_bulk_qty": 10, "stock_quantity": 55, "is_default": False},
                ],
            },
            {
                "vendor": "Vanguard Circuitry & Fab",
                "category": cat_mcu,
                "title": "STM32H7 Motion Control Core Board",
                "slug": "stm32h7-motion-control-core-board",
                "description": "480MHz Cortex-M7 breakout board for CNC interpolators and BLDC servo loops.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1555664424-778a1e5e1b48?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "VGD-STM32H7-01", "attributes": {"clock": "480MHz", "ram": "1MB"}, "retail_price": "1950.00", "bulk_price": "1580.00", "min_bulk_qty": 10, "stock_quantity": 60, "is_default": True},
                ],
            },
            {
                "vendor": "Vanguard Circuitry & Fab",
                "category": cat_power,
                "title": "24V 10A Enclosed DIN-Rail SMPS",
                "slug": "24v-10a-enclosed-din-rail-smps",
                "description": "240W high-efficiency industrial power supply with overload and surge protection.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "VGD-PSU-24V10A", "attributes": {"output": "24VDC 10A", "power": "240W"}, "retail_price": "1650.00", "bulk_price": "1320.00", "min_bulk_qty": 10, "stock_quantity": 52, "is_default": True},
                    {"sku": "VGD-PSU-48V10A", "attributes": {"output": "48VDC 10A", "power": "480W"}, "retail_price": "2750.00", "bulk_price": "2240.00", "min_bulk_qty": 10, "stock_quantity": 55, "is_default": False},
                ],
            },
            {
                "vendor": "Vanguard Circuitry & Fab",
                "category": cat_power,
                "title": "Closed-Loop NEMA 23 Stepper Driver",
                "slug": "closed-loop-nema-23-stepper-driver",
                "description": "Digital DSP microstep driver supporting 200kHz pulse input and encoder feedback.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "VGD-CL57-DRV", "attributes": {"voltage": "24-50VDC", "current": "4.2A"}, "retail_price": "2400.00", "bulk_price": "1920.00", "min_bulk_qty": 10, "stock_quantity": 60, "is_default": True},
                ],
            },
            {
                "vendor": "Monolith Packaging Systems",
                "category": cat_boxes,
                "title": "5-Ply Heavy Duty Kraft Export Carton",
                "slug": "5-ply-heavy-duty-kraft-export-carton",
                "description": "High-ECT double-wall corrugated cartons rated for 25kg palletized freight.",
                "gst_rate": Decimal("12.00"),
                "image": "https://images.unsplash.com/photo-1607166452427-7e4477079cb9?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "MNL-BOX-18X12", "attributes": {"size": "18x12x12 in", "bundle": "25 units"}, "retail_price": "1400.00", "bulk_price": "1090.00", "min_bulk_qty": 10, "stock_quantity": 120, "is_default": True},
                    {"sku": "MNL-BOX-24X18", "attributes": {"size": "24x18x16 in", "bundle": "25 units"}, "retail_price": "2150.00", "bulk_price": "1720.00", "min_bulk_qty": 10, "stock_quantity": 75, "is_default": False},
                ],
            },
            {
                "vendor": "Monolith Packaging Systems",
                "category": cat_boxes,
                "title": "ESD-Safe Corrugated PCB Mailer Tray",
                "slug": "esd-safe-corrugated-pcb-mailer-tray",
                "description": "Conductive carbon-coated folding mailers protecting sensitive electronics in transit.",
                "gst_rate": Decimal("12.00"),
                "image": "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "MNL-ESD-200", "attributes": {"size": "200x150x45mm", "bundle": "50 units"}, "retail_price": "1850.00", "bulk_price": "1480.00", "min_bulk_qty": 10, "stock_quantity": 70, "is_default": True},
                ],
            },
            {
                "vendor": "Monolith Packaging Systems",
                "category": cat_labels,
                "title": "4x6 Direct Thermal Shipping Label Roll",
                "slug": "4x6-direct-thermal-shipping-label-roll",
                "description": "Weather-resistant top-coated thermal barcode labels with permanent acrylic adhesive.",
                "gst_rate": Decimal("12.00"),
                "image": "https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "MNL-LBL-4X6", "attributes": {"format": "4x6 in", "count": "1000 labels"}, "retail_price": "520.00", "bulk_price": "390.00", "min_bulk_qty": 20, "stock_quantity": 240, "is_default": True},
                ],
            },
            {
                "vendor": "Monolith Packaging Systems",
                "category": cat_labels,
                "title": "Tamper-Evident Security Asset Void Tape",
                "slug": "tamper-evident-security-asset-void-tape",
                "description": "High-tack security sealing tape leaving irreversible VOID pattern upon peel.",
                "gst_rate": Decimal("18.00"),
                "image": "https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?auto=format&fit=crop&w=900&q=80",
                "variants": [
                    {"sku": "MNL-VOID-48MM", "attributes": {"width": "48mm x 50m", "color": "Signal Red"}, "retail_price": "680.00", "bulk_price": "510.00", "min_bulk_qty": 10, "stock_quantity": 80, "is_default": True},
                ],
            },
        ]

        variants_by_sku: dict[str, ProductVariant] = {}
        for item in product_catalog:
            vendor = vendors[item["vendor"]]
            product, _ = Product.objects.get_or_create(
                slug=item["slug"],
                defaults={
                    "vendor": vendor,
                    "category": item["category"],
                    "title": item["title"],
                    "description": item["description"],
                    "gst_rate": item["gst_rate"],
                    "is_active": True,
                },
            )
            if not product.images.exists():
                ProductImage.objects.create(
                    product=product,
                    image_url=item["image"],
                    alt_text=item["title"],
                    display_order=0,
                )
            for v_spec in item["variants"]:
                variant, created = ProductVariant.objects.get_or_create(
                    sku=v_spec["sku"],
                    defaults={
                        "product": product,
                        "attributes": v_spec["attributes"],
                        "retail_price": Decimal(v_spec["retail_price"]),
                        "bulk_price": Decimal(v_spec["bulk_price"]),
                        "min_bulk_qty": v_spec["min_bulk_qty"],
                        "stock_quantity": v_spec["stock_quantity"],
                        "is_default": v_spec["is_default"],
                    },
                )
                if not created and variant.stock_quantity < v_spec["stock_quantity"]:
                    variant.stock_quantity = v_spec["stock_quantity"]
                    variant.save(update_fields=["stock_quantity", "updated_at"])
                variants_by_sku[variant.sku] = variant

        # Seed a realistic split multi-vendor MasterOrder if none exists for the demo buyer
        if not MasterOrder.objects.filter(customer=buyer).exists():
            lines = [
                (variants_by_sku["APX-CEM-06"], 10, SubOrder.Status.SHIPPED, "BLUEDART-8849201"),
                (variants_by_sku["VGD-ESP32-DIN"], 4, SubOrder.Status.PACKED, ""),
                (variants_by_sku["MNL-BOX-18X12"], 12, SubOrder.Status.DELIVERED, "DELHIVERY-449102"),
            ]
            by_vendor: dict = {}
            master_sub = Decimal("0.00")
            master_gst = Decimal("0.00")
            master_tot = Decimal("0.00")

            for variant, qty, target_status, tracking in lines:
                pricing = calculate_line_pricing(variant, qty)
                v = variant.product.vendor
                bucket = by_vendor.setdefault(
                    v.id,
                    {"vendor": v, "status": target_status, "tracking": tracking, "items": [], "sub": Decimal("0.00"), "gst": Decimal("0.00"), "tot": Decimal("0.00")},
                )
                bucket["items"].append((variant, qty, pricing))
                bucket["sub"] += pricing.line_subtotal
                bucket["gst"] += pricing.line_gst
                bucket["tot"] += pricing.line_total
                master_sub += pricing.line_subtotal
                master_gst += pricing.line_gst
                master_tot += pricing.line_total

            master_order = MasterOrder.objects.create(
                order_number="TG-2026-DEMO01",
                customer=buyer,
                shipping_address={
                    "full_name": "Aarav Deshmukh",
                    "phone": "9820112233",
                    "line1": "Unit 14, Chakan MIDC Phase II",
                    "city": "Pune",
                    "state": "Maharashtra",
                    "pincode": "410501",
                },
                subtotal_amount=master_sub,
                gst_amount=master_gst,
                total_amount=master_tot,
                payment_status=MasterOrder.PaymentStatus.PAID,
            )
            for idx, bucket in enumerate(by_vendor.values(), start=1):
                sub_order = SubOrder.objects.create(
                    master_order=master_order,
                    vendor=bucket["vendor"],
                    sub_order_number=f"{master_order.order_number}-V{idx:02d}",
                    subtotal_amount=bucket["sub"],
                    gst_amount=bucket["gst"],
                    total_amount=bucket["tot"],
                    status=bucket["status"],
                    tracking_id=bucket["tracking"],
                )
                for variant, qty, pricing in bucket["items"]:
                    OrderItem.objects.create(
                        sub_order=sub_order,
                        variant=variant,
                        product_title_snapshot=variant.product.title,
                        sku_snapshot=variant.sku,
                        attributes_snapshot=variant.attributes,
                        quantity=qty,
                        unit_price_applied=pricing.unit_price,
                        tier_applied=pricing.tier_applied,
                        gst_rate_applied=pricing.gst_rate,
                        line_subtotal=pricing.line_subtotal,
                        line_gst=pricing.line_gst,
                        line_total=pricing.line_total,
                    )

        self.stdout.write(
            self.style.SUCCESS(
                f"TradeGrid seeded: {VendorProfile.objects.count()} vendors, "
                f"{Category.objects.count()} categories, {Product.objects.count()} products, "
                f"{ProductVariant.objects.count()} variants, {MasterOrder.objects.count()} master orders."
            )
        )
