# TradeGrid // OS — Multi-Vendor B2B & Retail Commerce Platform

![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Django 5](https://img.shields.io/badge/Django-5.2-092E20?style=for-the-badge&logo=django&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Celery](https://img.shields.io/badge/Celery-5.4-37814A?style=for-the-badge&logo=celery&logoColor=white)

> **Direct-from-Factory B2B & Retail Commerce OS** engineered for concurrency-safe multi-vendor order splitting, dynamic Retail/Bulk MOQ pricing, GST tax compliance, and real-time fulfillment telemetry.

- **Live Demo (Frontend):** `https://tradegrid.pages.dev` *(replace with your Cloudflare Pages URL)*
- **Live API & Swagger Docs:** `https://tradegrid-api.onrender.com/api/docs/` *(replace with your Render Web Service URL)*

---

## Visual Showcase

| Storefront & Live Bulk Simulator | Subway-Map Split Order Timeline | Vendor Command Center |
| :---: | :---: | :---: |
| ![Storefront](docs/screenshots/storefront.png) | ![Orders](docs/screenshots/orders-subway-map.png) | ![Vendor OS](docs/screenshots/vendor-dashboard.png) |

---

## System Architecture (`MasterOrder -> Vendor SubOrder` Split)

```mermaid
flowchart LR
    U["Buyer / Guest Browser (React + RTK Query)"] -->|"X-Guest-Cart-Token / JWT Bearer"| API["Django 5 + DRF API (Gunicorn + WhiteNoise)"]
    API -->|"POST /api/v1/cart/merge/"| CART["Guest-to-User Cart Merge (Stock-Capped)"]
    API -->|"POST /api/v1/orders/checkout/"| TX["@transaction.atomic + SELECT FOR UPDATE (UUID-Ordered Locks)"]
    TX -->|"Splits by VendorProfile"| MO["MasterOrder (TG-YYYY-XXXXXX)"]
    MO --> SO1["SubOrder V01 (Vendor A)"]
    MO --> SO2["SubOrder V02 (Vendor B)"]
    TX -->|"transaction.on_commit"| CEL["Celery Workers + Redis"]
    CEL --> PDF["ReportLab GST Invoice PDF"]
    CEL --> ALERT["Low-Stock Vendor Alerts (<= 5 units)"]
    RZP["Razorpay Checkout / Webhook"] -->|"HMAC-SHA256 + WebhookEvent Idempotency"| PAY["PaymentTransaction -> SubOrder CONFIRMED"]
```

---

## Core Engineering Highlights

1. **Deadlock-Free Atomic Stock Locking (`SELECT FOR UPDATE`):**
   - `execute_atomic_checkout` locks `ProductVariant` rows in deterministic UUID ascending order (`order_by("id")`) inside `@transaction.atomic`, preventing deadlocks and overselling under concurrent checkouts.
   - Cancelling a `SubOrder` (`PENDING` / `CONFIRMED` / `PACKED` -> `CANCELLED`) atomically restores reserved stock back to `ProductVariant.stock_quantity`.
2. **Dynamic Dual-Tier Retail / Bulk MOQ Pricing & GST Engine:**
   - Every `ProductVariant` exposes `retail_price`, `bulk_price`, and `min_bulk_qty`. Cart lines and order snapshots automatically compute tier transitions, B2B volume savings, and GST (`line_subtotal`, `line_gst`, `line_total`) without client-side price trust.
3. **Resilient Guest-to-User Cart Merge:**
   - Unauthenticated shoppers procure into a UUID-keyed guest cart (`X-Guest-Cart-Token`). Upon login or registration, `POST /api/v1/cart/merge/` merges quantities into the authenticated cart, safely capping at available stock and handling empty/missing guest carts idempotently (`200 OK`).
4. **Idempotent HMAC-SHA256 Razorpay Settlement:**
   - `RazorpayWebhookView` verifies `X-Razorpay-Signature` via constant-time `hmac.compare_digest` and records `WebhookEvent` IDs to guarantee exactly-once capture and automatic `PENDING -> CONFIRMED` sub-order promotion. Includes a `DEBUG`-gated `SimulatePaymentSuccessView` for frictionless portfolio testing.
5. **Zero-N+1 Query Discipline & Versioned Caching:**
   - Catalog and Spotlight (`Cmd/Ctrl + K`) queries use `select_related`, `prefetch_related`, and version-bumped Redis/LocMem cache keys (`products:catalog_version`) invalidated cleanly on product, variant, category, or vendor KYC updates.
6. **Role-Based Access Control (RBAC) & JWT Rotation:**
   - Custom `Email`-authenticated user model with `CUSTOMER`, `VENDOR`, and `ADMIN` roles, SimpleJWT token rotation with refresh blacklisting, and Admin GSTIN/KYC verification gates.

---

## 1-Click Demo Credentials

All 3 roles are pre-seeded via `python manage.py seed_tradegrid` and accessible directly from the **Top Bar Demo Switcher** or the **Sign-In Modal**:

| Role | Email | Password | Portal / Capabilities |
| :--- | :--- | :--- | :--- |
| **Demo Buyer** | `buyer@tradegrid.io` | `DemoPass@123` | Storefront, `Cmd+K` Spotlight, Cart Merge, Checkout, `/orders` Subway Map |
| **Verified Vendor** | `vendor@tradegrid.io` | `DemoPass@123` | `/vendor/dashboard` KPIs, Sparkline, Inline Stock/Price Edit, Fulfillment Transitions |
| **Ops Admin** | `admin@tradegrid.io` | `DemoPass@123` | `/admin/vendors` GSTIN KYC Approval & Revocation |

---

## Repository Structure

```text
tradegrid/
├── render.yaml                  # 1-Click Render Free Web Service Blueprint
├── docker-compose.yml           # Full local stack (Postgres 16, Redis 7, Django, Celery)
├── .env.example                 # Environment variable template
├── backend/
│   ├── build.sh                 # Render build script (collectstatic + migrate + seed)
│   ├── requirements.txt
│   ├── manage.py
│   ├── config/                  # Django settings, ASGI/WSGI, Celery, OpenAPI URLs
│   └── apps/
│       ├── core/                # seed_tradegrid management command & E2E tests
│       ├── accounts/            # CustomUser, VendorProfile KYC, JWT auth & RBAC
│       ├── products/            # Hierarchical Categories, Products, SKUs & Spotlight search
│       ├── cart/                # Dual-tier Cart & Guest-to-User merge
│       ├── orders/              # Atomic MasterOrder -> SubOrder split & Vendor Analytics
│       └── payments/            # Razorpay orders, HMAC-SHA256 webhooks & Dev simulator
└── frontend/
    ├── public/_redirects        # Cloudflare Pages SPA deep-link rewrite (/* /index.html 200)
    └── src/
        ├── components/          # BentoHero, FilterRail, ProductCard, CartDrawer, SpotlightModal
        ├── pages/               # Storefront, ProductDetail, Checkout, Orders, Vendor & Admin
        └── store/               # Redux Toolkit + RTK Query API slices with JWT reauth
```

---

## Local Development Setup

### Option A: Zero-Dependency Local Mode (SQLite + LocMem Cache)

**1. Backend (Django 5 API):**
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Windows PowerShell:
$env:USE_SQLITE="True"; $env:USE_REDIS_CACHE="False"
# macOS/Linux: export USE_SQLITE=True USE_REDIS_CACHE=False

python manage.py migrate
python manage.py seed_tradegrid
python manage.py runserver 8000
```

**2. Frontend (React + Vite):**
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` (API docs at `http://127.0.0.1:8000/api/docs/`).

### Option B: Full Production-Parity Stack (Docker Compose)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend python manage.py seed_tradegrid
```

### Verification Tests & Build

```bash
# Backend unit & E2E integration tests
cd backend
python manage.py test

# Frontend TypeScript check & Vite production bundle
cd frontend
npm run build
```

---

## 100% Zero-Cost Cloud Deployment (Render + Cloudflare Pages)

### 1. Deploy Backend on Render (Free Web Service)
1. Push this repository to GitHub.
2. In the Render Dashboard, click **New + -> Blueprint** and select your repository. Render reads [`render.yaml`](render.yaml) automatically:
   - **Root Directory:** `backend`
   - **Build Command:** `bash build.sh` (installs deps, runs `collectstatic`, `migrate`, and `seed_tradegrid`)
   - **Start Command:** `gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120`
   - **Free-Tier Defaults:** `USE_SQLITE=True`, `USE_REDIS_CACHE=False`
3. Copy your deployed Render URL (e.g. `https://tradegrid-api.onrender.com`).

### 2. Deploy Frontend on Cloudflare Pages (Free Tier)
1. In Cloudflare Dashboard -> **Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Configure build settings:
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Build Output Directory:** `dist`
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://tradegrid-api.onrender.com/api/v1`
4. `frontend/public/_redirects` (`/* /index.html 200`) is automatically copied into `dist/_redirects` so deep links like `/orders`, `/vendor/dashboard`, and `/admin/vendors` work cleanly on page refresh.
5. *(Optional)* In Render env vars, add your exact Cloudflare Pages URL to `CORS_ALLOWED_ORIGINS` (note: `*.pages.dev` origins are already permitted by `CORS_ALLOWED_ORIGIN_REGEXES`).
