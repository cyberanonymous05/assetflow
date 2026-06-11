# Smart Assets — Implementation Plan (task_list)

Size tier: **large**. Pipeline: orch-build-mvp (Intake → Plan → GATE 1 → Scaffold →
Implement → Review → GATE 2). Monorepo: pnpm workspaces + Turborepo.

```
smart-assets/
├─ apps/web        # React + Vite + TS + Tailwind + shadcn/ui (PWA)
├─ apps/api        # NestJS (REST + GraphQL), prisma/ (schema, migrations, seed)
├─ packages/shared # Zod schemas, DTO types, enums, RBAC permission constants
├─ docker-compose.yml  # mssql, redis, minio, mailhog
└─ turbo.json / pnpm-workspace.yaml
```

## Domain model conventions

- PKs `UNIQUEIDENTIFIER` via `NEWID()`; `ROWVERSION` optimistic concurrency on all
  mutable entities; `DATETIME2` timestamps; `Decimal(18,4)` money.
- Schemas: `auth`, `master`, `asset`, `workflow`, `audit` (Prisma multiSchema).
- Hierarchies (Category 4-level, Location 5-level): self-referential adjacency +
  materialized `path`/`pathIds` columns for subtree queries; unique `(parentId, code)`.
- Maker-checker: `ApprovalRequest` header (type, status, requiredLevel,
  currentLevel) + `ApprovalStep` per level + `MovementRequest`/`DisposalRequest`
  detail tables with N assets each.
- `AuditLog` written by a global interceptor (before/after JSON).

## Slices

| # | Slice | Demoable outcome |
|---|-------|------------------|
| 1 | Walking skeleton | compose up → migrate → seed → login (JWT+refresh) → app shell w/ sidebar → profile screen from MSSQL |
| 2 | SharedDataGrid + AdvancedFilter + Departments master | server-side grid (search/filter/group/paginate/columns/export), ROWVERSION 409 handling |
| 3 | Flat masters | Suppliers, Manufacturers, Custodians (photo→MinIO), Disposal Reasons, Inventory Batches |
| 4 | Hierarchy masters | Category (4-level) + Location (5-level) tree editors, cascading HierarchyPicker wired into AdvancedFilter |
| 5 | Users + User Groups + RBAC + Settings/2FA | permission matrix (menu/category/location/report), guard enforced app-wide, TOTP 2FA, change password |
| 6 | Asset Registration + Register grid | 3-panel form (~40 fields), multi-barcode, parent/child, custom fields, uploads; central register screen |
| 7 | Modification + bulk + Image Upload + Print Labels | prefilled edit (location locked), bulk modify, bulk images, barcode/QR label templates + print |
| 8 | Movement + Disposal + Approvals + first Reports | multi-level maker-checker state machine; lifecycle register→move→approve→report complete |
| 9 | Dashboard + Depreciation + global Audit | KPI cards, alerts widget, drill-down charts, depreciation job, audit history everywhere |
| 10 | Bulk Import + Maintenance + Warranty alerts | file→sheets→mapping→preview→MERGE commit w/ error grid; BullMQ jobs; proactive alerts |
| 11 | Reports completion + Custom Report Builder | all report categories, drag-drop builder, saved templates, scheduled email (MailHog dev) |
| 12 | PWA scanning + Omnisearch + real-time notifications | installable PWA, camera scan w/ offline sync, physical audit, global search, WS notifications |
| 13 | Analytics + Map view + CI hardening | utilization/value-trend insights, location map, OpenAPI+GraphQL docs, full CI |

Each slice = one `feat:` commit, reviewed (code-reviewer; security-reviewer on
slices 1, 5, 8, 10, 11 — auth/RBAC/workflow/import/report-builder triggers).

## Seed data

Admin/maker/approver users (approveLevels 3/1/2), full category & location trees,
6 departments, 8 custodians, 5 suppliers, 5 manufacturers, 4 disposal reasons,
2 inventory batches, ~150 assets (some warranties expiring soon), 3 pending
movements + 2 pending disposals, backfilled audit rows. Idempotent upserts.

## Testing

- Unit: shared Zod schemas, depreciation calc, path builder, RBAC resolver,
  approval state machine, import mapping/validation (≥80% on pure modules).
- Integration: Nest e2e against MSSQL (auth, CRUD+ROWVERSION 409, lifecycle,
  import MERGE, report filters).
- Component: SharedDataGrid, AdvancedFilter, asset form.
- E2E (Playwright): login→dashboard; register asset; full movement lifecycle;
  bulk import.
