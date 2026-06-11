# Smart Assets — Fixed Asset Management & Tracking — System Spec

Modernization of a legacy ASP.NET WebForms fixed-asset system. Preserve all original
functionality; deliver with contemporary architecture, clean UX, and the advanced
enhancements listed at the end.

## Tech Stack (locked decisions)

- **Frontend:** React + TypeScript (Vite), Tailwind CSS + shadcn/ui, TanStack Table
  (data grids), TanStack Query (data fetching), Zustand (state), React Hook Form + Zod
  (forms), Recharts or ECharts (charts).
- **Backend:** NestJS (REST + GraphQL).
- **Database:** Microsoft SQL Server (MSSQL) via Prisma ORM (`sqlserver` provider),
  connected through the official mssql/tedious driver. T-SQL migration scripts,
  schema-qualified tables, MSSQL-native features: `DATETIME2`,
  `UNIQUEIDENTIFIER`/`NEWID()` PKs, `IDENTITY` columns, `MERGE` for bulk-import
  upserts, `ROWVERSION` for optimistic concurrency. Dev SQL Server runs in Docker
  (`mcr.microsoft.com/mssql/server`).
- **Infra:** Redis for caching; S3-compatible object storage for asset images and
  document attachments.
- **Auth:** JWT with refresh tokens, fine-grained RBAC, optional 2FA.
- **Delivery:** Responsive PWA, light/dark themes, companion mobile flow for
  camera-based barcode/QR scanning (RFID where supported).
- **Deliverables:** modular folder structure, MSSQL schema + migration scripts, seed
  data, OpenAPI + GraphQL docs, unit + integration tests, Dockerized deployment
  (including SQL Server container) with CI.

## Design

Clean, minimal, accessible (WCAG 2.1 AA). Collapsible left sidebar navigation
(replacing the legacy top menu bar), card-based dashboard, soft shadows, rounded
corners, teal/emerald primary accent for brand continuity, subtle Framer Motion
transitions. Mobile-first and fully keyboard-navigable.

### Shared Data-Grid component (all list screens)

Global search, per-column filters, drag-to-group-by-column, multi-select with bulk
actions, server-side pagination with adjustable page size, column show/hide and
reorder, expandable rows, export to Excel/PDF/CSV.

### Advanced Filter popup (reusable)

Asset Code, full 4-level Category, full 5-level Location hierarchy, Department,
Custodian, with Clear All / Search.

## Modules

### 1. Dashboard

- KPI cards: Total Assets, Pending Movements, Pending Disposals.
- Configurable alerts widget: Activity Due, Maintenance Due, Warranty Expiry.
- Interactive donut + horizontal bar charts of asset counts, switchable by
  Category / Location / Department, with drill-down, date-range filters, chart
  export, and a customizable widget layout.

### 2. Masters (full CRUD, each with audit history, search, grouping, filters, pagination)

- **Users:** photo upload, User ID, password, Full Name, Custodian, Department,
  User Group, Designation, User type, Email, Approve Level, Modify/Delete/Active flags.
- **User Groups:** full permission matrix — toggle access per menu/screen, per
  category, per location, and per report (mirroring legacy privilege tabs).
- **Categories:** 4-level hierarchy (Category → L1 → L2 → L3), each level with Id,
  Name, Asset Life.
- **Locations:** 5-level hierarchy (Company → Site → Building → Floor → Room),
  each with Id and Name.
- **Custodians:** Id, Name, Email, Department, Active, Photo.
- **Departments:** Department No, Name, Active.
- **Inventory/Audit Batches:** Inventory ID, Name, Active.
- **Suppliers:** Id, Name, Active.
- **Manufacturers:** Id, Name, Active.
- **Disposal Reasons:** Id, Name, Active.

### 3. Asset Registration

Comprehensive asset entry form, three panels:

- **Asset Details:** Register As (Parent/Child), Parent Code, Asset type
  (Tangible/Intangible), Category/L1/L2/L3, Asset Code with multi-barcode support,
  Description, Asset No./Ref Code, Manufacturer Serial No, Asset Life, PO Number,
  Remarks, Unit Price, Transaction No, Invoice Number, and dates: Delivery, Invoice,
  Expiry, Service Start/End, Warranty Start/End, Capitalisation, PO Date.
- **Location Details:** Company, Site, Building, Floor, Room, Quantity, Department,
  Custodian, Supplier, Manufacturer.
- **Other Details:** Asset Created Through, JDE State, DN No, User, Request No,
  configurable custom Fields, asset image picker, multiple document file uploads.
- List view = main asset register with shared grid + advanced filter.

### 4. Asset Modification

Edit existing assets via the same form pre-filled; Location/Custodian block is
read-only (location changes go through Asset Movement). Includes batch/bulk
modification.

### 5. Print Labels

Multi-select grid; generate and print barcode/QR labels for selected assets with
configurable label templates.

### 6. Asset Image Upload

Multi-select grid with an image picker and bulk Upload button.

### 7. Asset Movement

Multi-select grid showing each asset's current (source) category and location; a
destination panel (Company, Site, Building, Floor, Room, Department, Custodian,
Movement Reason) and a Move button submitting movement requests for approval.

### 8. Asset Disposal

Multi-select grid with a Disposal Reason dropdown and a Dispose button submitting
disposal requests for approval.

### 9. Bulk Excel/ERP Import (modernized "JDE Asset Upload")

Choose file → Get Sheets → Select Sheet → Preview workflow, with column mapping
(Asset Number, Description, Category codes/names, Quantity, Company), validation,
and an error list (Reference Number + Error Description). MSSQL `MERGE` /
bulk-insert for efficiency. Support generic CSV/Excel and an optional API connector.

### 10. Approvals

Maker-checker workflow for Movements and Disposals. Multi-select pending-request
grids; Movement approval shows From/To Locations and From/To Department & Custodian
side by side; Disposal approval shows the disposal reason. Approve/Reject toggle
with comments, notifications, full approval audit trail. Multi-level approval based
on Approve Level.

### 11. Reports

Two-panel layout (report tree + parameter form with Clear All / Report and Excel
export):

- **Master Reports** for every master entity.
- **Asset Reports:** Asset Report, Asset Report with Image, Asset Value Report,
  Categorywise Report, Fixed Asset Register — filters: Barcode/Asset
  Number/Description, Category (4 levels), Locations (5 levels),
  Department/Custodian/Supplier, Create Date range, Capitalisation Date range.
- **Movement Reports:** Asset Movement, Pending Movement Approvals — filters incl.
  Movement Type and side-by-side From/To Location and From/To Department & Custodian.
- **Disposal Reports:** Asset Disposal, Pending Dispose Approvals — Dispose Date and
  Approve Date ranges.
- **Inventory/Audit Reports:** Scanned Assets, Missing Assets, Invalid Assets,
  Detailed Report — Scan Date range and Inventory (audit batch) selector.
- **Activity Reports:** Activity Type + Activity Date range (audit/activity log).
- Drag-and-drop **Custom Report Builder** with saved templates and scheduled email
  delivery.

### 12. Settings & Account

Change Password (current/new/confirm), 2FA, theme, notification preferences, org
settings.

## Advanced enhancements beyond the legacy system

Mobile barcode/QR/RFID scanning for check-in/out and physical audits with offline
sync; automated depreciation calculation and asset lifecycle status; maintenance
scheduling with reminders; warranty/AMC tracking with proactive alerts; full audit
logging on every record; global omnisearch; real-time in-app + email notifications;
map view of locations; analytics page with utilization and asset-value-trend
insights.

## Non-functional

Clean, well-documented, production-ready codebase with sensible defaults, seed data
(demoable immediately), MSSQL migration scripts, clear setup instructions including
SQL Server container spin-up and migration run.
