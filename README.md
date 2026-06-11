# Smart Assets

Enterprise fixed asset management & tracking — a full modernization of a legacy
ASP.NET WebForms system as a React + NestJS + Microsoft SQL Server monorepo.

| Layer | Stack |
|---|---|
| Frontend | React 18 + TypeScript (Vite), Tailwind CSS + shadcn-style UI, TanStack Table/Query, Zustand, React Hook Form + Zod, Recharts, Framer Motion, PWA (offline scanning) |
| Backend | NestJS (REST + GraphQL), Prisma ORM (`sqlserver` provider), Socket.IO, Swagger |
| Data | MSSQL 2022 (Docker), Redis (caching), MinIO (S3-compatible object storage), MailHog (dev SMTP) |
| Auth | JWT access + rotating refresh tokens, RBAC permission matrix (menu/category/location/report), optional TOTP 2FA |

## Quick start

Prereqs: Node ≥ 20, pnpm 9, Docker Desktop (Apple Silicon works — the MSSQL
image runs under Rosetta).

```bash
pnpm install

# 1. infrastructure: SQL Server, Redis, MinIO (+bucket), MailHog
pnpm db:up

# 2. create the database (first run only; waits ~30s for SQL Server to be healthy)
pnpm db:create

# 3. apply the T-SQL migrations + demo seed
pnpm db:migrate
pnpm db:seed

# 4. run both apps (API :3000, web :5173)
pnpm dev
```

Open <http://localhost:5173> and sign in:

| User | Password | Role |
|---|---|---|
| `admin` | `Password1!` | Full access, approve level 9 |
| `maker` | `Password1!` | Registers assets, raises movement/disposal requests |
| `approver1` | `Password1!` | Approval level 1 |
| `approver2` | `Password1!` | Approval level 2 (final) |

The seed creates ~150 assets across a 4-level category tree and a 5-level
location tree, pending movement/disposal requests, expiring warranties,
maintenance schedules, and scan records — every screen is demoable immediately.

- **API docs (OpenAPI/Swagger):** <http://localhost:3000/api/docs>
- **GraphQL playground (read-side):** <http://localhost:3000/graphql>
- **MailHog (scheduled report emails):** <http://localhost:8025>
- **MinIO console:** <http://localhost:9001> (`smartassets` / `smartassets-dev`)

## Demo walkthrough (core lifecycle)

1. Sign in as `maker` → **Asset Register** → *Register Asset* (3-panel form,
   cascading category/location pickers, multi-barcode).
2. **Asset Movement** → select assets → pick a destination room + reason → *Move*.
3. Sign in as `approver1` → **Approvals** → approve (level 1 of 2), then as
   `approver2` → approve again → asset relocates; the maker gets notified in
   real time.
4. **Reports** → *Asset Movement* shows the From/To trail; **Dashboard** KPIs update.
5. **Bulk Import** → upload an Excel/CSV → Get Sheets → map columns → preview
   with an error list → commit (one MSSQL `MERGE` round-trip).
6. **Scan / Audit** (works installed as a PWA, offline) → camera-scan barcodes →
   sync → run the Inventory *Missing/Scanned/Invalid* reports.

## MSSQL specifics

- `UNIQUEIDENTIFIER` PKs defaulted with `NEWID()`, `DATETIME2` timestamps,
  `DECIMAL(18,4)` money, schema-qualified tables (`auth`, `master`, `asset`,
  `workflow`, `audit`).
- Real `ROWVERSION` columns on business tables (DDL-level, for ETL/external
  readers) plus an application-level `version INT` used for optimistic
  concurrency — stale updates return **409 Conflict**.
- Bulk import upserts through a single `MERGE … USING OPENJSON(...)` statement.
- String enums are enforced with `CHECK` constraints (migration `0002`).
- Migrations are plain T-SQL under `apps/api/prisma/migrations`, applied with
  `prisma migrate deploy`. Regenerate from the schema with
  `pnpm --filter @smart-assets/api db:diff`.

## Repository layout

```
apps/api        NestJS API — modules per domain, Prisma schema/migrations/seed
apps/web        React PWA — components/{ui,grid,filter,hierarchy,layout}, features/*
packages/shared Zod schemas, enums, list contract, RBAC keys, pure domain logic
docs/           SPEC.md (requirements) and PLAN.md (slice plan)
```

## Testing

```bash
pnpm test                      # unit: shared (vitest), api (jest), web (vitest + RTL)
pnpm --filter @smart-assets/api test:int   # integration (needs db:up + migrate + seed)
pnpm --filter @smart-assets/web test:e2e   # Playwright (needs the full stack running)
```

The approval state machine, depreciation math, import validation, list-query
builder, the shared DataGrid and the login form are unit-tested; integration
tests cover auth/refresh rotation, RBAC, optimistic-concurrency 409s and the
full register → move → approve(L1) → approve(L2) → relocated lifecycle.

## Dockerized deployment

```bash
docker compose --profile app up --build
# web on :8080 (nginx, proxies /api, /graphql and websockets), api on :3000
```

CI (GitHub Actions) runs typecheck, unit tests and builds on every push, plus an
integration job against real MSSQL + Redis service containers.

## Notable architecture decisions

- **Config-driven masters:** one generic CRUD service/controller and one
  configurable list+form screen serve all six flat masters.
- **Materialized-path hierarchies:** any-level subtree filters (advanced filter,
  reports, dashboard drill-down) compile to a single `path STARTSWITH` predicate.
- **Maker-checker:** `ApprovalRequest` (required/current level) + one
  `ApprovalStep` row per level; approving at the final level commits the
  movement/disposal atomically in a transaction; rejection releases the assets.
- **Audit everywhere:** every mutation writes before/after JSON to
  `audit.AuditLog`; each record's history is visible in its UI and powers the
  Activity Report.
- **Custom report builder** only ever selects from a whitelisted field set —
  no user-supplied SQL anywhere.
