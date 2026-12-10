# TradeGrid

Multi-vendor B2B & Retail e-commerce platform built with Django 5, DRF, PostgreSQL 16, Redis 7, Celery, and React + TypeScript.

## Monorepo Structure

```text
tradegrid/
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── manage.py
│   ├── config/
│   └── apps/
│       ├── accounts/
│       ├── products/
│       ├── cart/
│       ├── orders/
│       └── payments/
└── frontend/
    └── src/
```

## Phase 1 Quickstart

1. Copy `.env.example` to `.env`.
2. Start PostgreSQL 16 & Redis 7 (or full stack):
   ```bash
   docker compose up -d postgres redis
   ```
3. Run migrations and tests inside `backend/`:
   ```bash
   python manage.py migrate
   python manage.py test
   ```
4. API documentation is served at `/api/docs/` (Swagger UI) and `/api/schema/` (OpenAPI 3.1).
