# BMS Platform

A Building Management System covering access control, HVAC, maintenance/tickets,
tenant/billing management, and security — used by both building staff and tenants.

## Tech stack

Chosen for a fast start with strong typing end-to-end and easy local setup:

- **Backend**: Node.js + TypeScript + Express
- **Database**: PostgreSQL via Prisma ORM (schema-first, type-safe queries, built-in migrations)
- **Auth**: JWT-based auth with bcrypt password hashing, role-based access (staff vs tenant)
- **Frontend**: not yet scaffolded — recommend React + Vite + TypeScript once API shape stabilizes
- **Infra**: Docker Compose for local Postgres, `.env`-based config

## Repo layout

```
backend/
  prisma/
    schema.prisma      # core data model
  src/
    index.ts           # app entrypoint
    lib/
      prisma.ts         # Prisma client singleton
      jwt.ts            # token sign/verify helpers
    middleware/
      auth.ts           # JWT auth + role guard middleware
    routes/
      health.ts
      auth.ts
      users.ts
docker-compose.yml
```

## Core data model

See `backend/prisma/schema.prisma`. Entities:

- **Building** — a managed property
- **Unit** — a leasable/occupiable space within a Building
- **User** — a person (staff or tenant), with a `role` enum
- **TenantLease** — links a tenant User to a Unit for a date range
- **MaintenanceTicket** — issue reported against a Unit/Building, with status/priority
- **AccessEvent** — a logged access-control event (door/gate/elevator) tied to a User
- **HvacZone** — an HVAC zone within a Building, with current setpoint/status

This is an initial sketch meant to unblock building the API; expect it to evolve as
each module (access control, HVAC, billing, security) is built out.

## Getting started

```bash
cd backend
cp .env.example .env
npm install
docker compose -f ../docker-compose.yml up -d db
npx prisma migrate dev --name init
npm run dev
```

Health check: `GET http://localhost:3000/health`

## API overview

All routes below (except `/health` and `/auth/*`) require `Authorization: Bearer <token>`.

- `POST /auth/signup`, `POST /auth/login`
- `GET /users/me`
- `GET /buildings`, `POST /buildings` (admin/staff), `GET /buildings/:id`
- `POST /buildings/:id/units` (admin/staff), `GET /buildings/:id/units`
- `POST /maintenance-tickets`, `GET /maintenance-tickets` (tenants see only their own), `GET/PATCH /maintenance-tickets/:id`
- `POST /access/events` (admin/staff, for device/integration use), `GET /access/events` (admin/staff), `GET /access/events/me` (tenant's own history)
- `POST /hvac/zones` (admin/staff), `GET /hvac/zones`, `PATCH /hvac/zones/:id` (admin/staff)

## Roadmap (next PRs)

1. Access control: door/device registry, real-time event ingestion from physical hardware
2. HVAC: telemetry ingestion pipeline (vs. the current manual `PATCH` for readings)
3. Maintenance: comments, attachments, SLA/notifications
4. Billing: invoices, payments, integration with a payment processor
5. Security: incident log, camera/alarm integration
6. Frontend: staff dashboard + tenant portal
7. Tests: integration tests against a real Postgres instance (none yet)
