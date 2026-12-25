# BMS Platform

A Building Management System covering access control, HVAC, maintenance/tickets,
tenant/billing management, and security — used by both building staff and tenants.

## Tech stack

Chosen for a fast start with strong typing end-to-end and easy local setup:

- **Backend**: Node.js + TypeScript + Express
- **Database**: PostgreSQL via Prisma ORM (schema-first, type-safe queries, built-in migrations)
- **Auth**: JWT-based auth with bcrypt password hashing, role-based access (admin/staff/tenant)
- **Frontend**: React + Vite + TypeScript, talking to the backend over fetch
- **Infra**: Docker Compose for local Postgres, `.env`-based config

## Repo layout

```
backend/
  prisma/
    schema.prisma         # core data model
    migrations/            # prisma migration history
  src/
    index.ts               # process entrypoint (binds the port)
    app.ts                 # express app factory (used by index.ts and tests)
    lib/
      prisma.ts             # Prisma client singleton
      jwt.ts                 # token sign/verify helpers
    middleware/
      auth.ts                # JWT auth + role guard middleware
    integrations/
      payments.ts            # PaymentProvider abstraction (mock for now)
      README.md               # integration points and what's mocked vs. real
    routes/
      health.ts, auth.ts, users.ts, buildings.ts, maintenance.ts,
      access.ts, hvac.ts, billing.ts, security.ts
    __tests__/
      integration.test.ts     # end-to-end API tests (needs a real Postgres)
    routes/__tests__/
      validation.test.ts      # zod schema unit tests (no DB needed)
frontend/
  src/
    api.ts                 # typed fetch client for the backend
    AuthContext.tsx         # session state, persisted to localStorage
    LoginPage.tsx, StaffDashboard.tsx, TenantPortal.tsx
docker-compose.yml
```

## Core data model

See `backend/prisma/schema.prisma`. Entities:

- **Building** — a managed property
- **Unit** — a leasable/occupiable space within a Building
- **User** — a person (admin/staff/tenant)
- **TenantLease** — links a tenant User to a Unit for a date range
- **MaintenanceTicket** — issue reported against a Unit/Building, with status/priority
- **AccessEvent** — a logged access-control event (door/gate/elevator) tied to a User
- **HvacZone** — an HVAC zone within a Building, with mode/setpoint/current temp
- **Invoice** / **Payment** — tenant billing and payment records
- **SecurityIncident** — a reported security incident against a Building

## Getting started

### Backend

```bash
cd backend
cp .env.example .env
npm install
docker compose -f ../docker-compose.yml up -d db
npx prisma migrate deploy   # applies the committed migrations
npm run dev
```

Health check: `GET http://localhost:3000/health`

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Sign up via `POST /auth/signup` (e.g. with curl or a REST client) to create a
staff and a tenant account, then log in through the frontend with either —
staff/admin see the dashboard, tenants see their portal.

## API overview

All routes below (except `/health` and `/auth/*`) require `Authorization: Bearer <token>`.

- `POST /auth/signup`, `POST /auth/login`
- `GET /users/me`
- `GET /buildings`, `POST /buildings` (admin/staff), `GET /buildings/:id`
- `POST /buildings/:id/units` (admin/staff), `GET /buildings/:id/units`
- `POST /maintenance-tickets`, `GET /maintenance-tickets` (tenants see only their own), `GET/PATCH /maintenance-tickets/:id`
- `POST /access/events` (admin/staff, for device/integration use), `GET /access/events` (admin/staff), `GET /access/events/me` (tenant's own history)
- `POST /hvac/zones` (admin/staff), `GET /hvac/zones`, `PATCH /hvac/zones/:id` (admin/staff)
- `POST /billing/invoices` (admin/staff), `GET /billing/invoices` (tenants see only their own), `GET /billing/invoices/:id`
- `POST /billing/invoices/:id/payments` (admin/staff) — creates a payment intent via the mock payment provider, records the payment, marks the invoice paid once fully covered
- `POST /security/incidents` (any authenticated user), `GET /security/incidents` (admin/staff), `PATCH /security/incidents/:id` (admin/staff)

## External integrations

See `backend/src/integrations/README.md`. In short: a `PaymentProvider`
abstraction with a mock implementation stands in for a real processor
(e.g. Stripe), and `POST /access/events` / `POST /security/incidents` are the
intended webhook targets for access-control hardware and alarm/camera systems
respectively — none of these have real vendor credentials yet, so nothing
vendor-specific has been built against unconfirmed assumptions.

## Tests

`npm test` runs vitest:

- `routes/__tests__/validation.test.ts` — schema validation, no DB needed
- `__tests__/integration.test.ts` — full API flow (signup, auth, buildings,
  tickets, billing, authorization checks) against a real Postgres; skipped
  automatically if `DATABASE_URL` isn't set, so it won't break a plain
  `npm test` run without a DB configured

CI (`.github/workflows/backend-ci.yml`) runs a Postgres service container,
applies migrations, then runs the full suite including the integration tests.

## Roadmap (next PRs)

1. Access control: door/device registry, webhook signature verification for `POST /access/events`
2. HVAC: telemetry ingestion pipeline (vs. the current manual `PATCH` for readings)
3. Maintenance: comments, attachments, SLA/notifications
4. Billing: recurring invoice generation, swap in a real payment processor
5. Security: webhook signature verification for `POST /security/incidents`, notifications
6. Frontend: richer UI (HVAC control panel, invoice payment flow, building/unit management forms)
