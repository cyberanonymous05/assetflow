# Deploying next to the legacy Smart Assets on the same Windows Server

Goal: run the new Smart Assets on the server that already hosts the legacy
ASP.NET site, **without touching anything that exists**.

What stays untouched:

| Existing component | Impact |
|---|---|
| Legacy IIS site (SmartAssets WebForms) | none — not modified, keeps its bindings |
| `ATS_AIRMECH` database | none — the import only runs `SELECT`s against it |
| `ATService` Windows service | none |
| SQL Server 2017 instance | gains one **new** database (`smartassets`) and one new login |

The new app runs as **one Windows service** (Node.js serves both the API and
the web app) on its own port — no IIS changes required.

---

## 1. Install Node.js (one-time, no effect on .NET/IIS)

Install **Node.js 22 LTS (x64)** from <https://nodejs.org> — accept defaults.
Then in an elevated PowerShell:

```powershell
corepack enable   # provides pnpm
```

## 2. Copy the app

Copy this repository to `C:\apps\smart-assets` (zip it from your machine or
`git clone`). Then:

```powershell
cd C:\apps\smart-assets
pnpm install
pnpm --filter @smart-assets/shared build
pnpm --filter @smart-assets/api db:generate
pnpm --filter @smart-assets/api build
pnpm --filter @smart-assets/web exec vite build
```

(Installing on the server is required — Prisma's engine and argon2 are
platform-specific binaries.)

## 3. Create the new database + login (SQL Server Management Studio)

```sql
CREATE DATABASE smartassets;
CREATE LOGIN smartassets_app WITH PASSWORD = '<strong password>';
USE smartassets;
CREATE USER smartassets_app FOR LOGIN smartassets_app;
ALTER ROLE db_owner ADD MEMBER smartassets_app;
-- read-only access to the legacy DB for the one-time import
USE ATS_AIRMECH;
CREATE USER smartassets_app FOR LOGIN smartassets_app;
ALTER ROLE db_datareader ADD MEMBER smartassets_app;
```

**Named instance note.** The legacy instance is `SQLSTD2017` (a named
instance). Prisma connects by host **and port**, not instance name. Find the
port once:

```sql
SELECT local_tcp_port FROM sys.dm_exec_connections WHERE session_id = @@SPID;
```

If it returns NULL, enable TCP/IP for the instance in *SQL Server
Configuration Manager → Network Configuration* and set a static port
(e.g. 1433), then restart the SQL service (brief, scheduled downtime — or use
the already-enabled port if remote access works today).

## 4. Configure the app

Create `C:\apps\smart-assets\apps\api\.env`:

```ini
DATABASE_URL="sqlserver://localhost:1433;database=smartassets;user=smartassets_app;password=<password>;trustServerCertificate=true"
NODE_ENV=production
API_PORT=8080
WEB_DIST=C:\apps\smart-assets\apps\web\dist
WEB_ORIGIN=http://<server-name-or-ip>:8080

# REQUIRED in production — generate with:  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
JWT_ACCESS_SECRET=<paste generated value>

# optional integrations (the app runs fine without them)
# REDIS_URL=redis://localhost:6379        # no Redis on the box -> leave unset; caching degrades gracefully
# S3_ENDPOINT=... S3_BUCKET=... S3_ACCESS_KEY=... S3_SECRET_KEY=...   # for image/document uploads (MinIO exe or Cloudflare R2)
# SMTP_HOST=... SMTP_PORT=25 SMTP_FROM=assets@yourcompany.com         # for email notifications / scheduled reports
```

## 5. Migrate + import the live legacy data

```powershell
cd C:\apps\smart-assets
pnpm db:migrate                                            # creates all tables in smartassets
cd apps\api
$env:SEED_DEMO_DATA="false"; npx tsx --env-file=.env prisma\seed.ts        # logins, groups, settings only
npx tsx --env-file=.env prisma\migrate-legacy.ts           # imports LIVE ATS_AIRMECH (read-only)
```

The import reads the current production data — fresher than any backup. It is
idempotent; re-running skips what's already imported.

## 6. Install as a Windows service (NSSM)

Download NSSM (<https://nssm.cc>), then:

```powershell
nssm install SmartAssetsNext "C:\Program Files\nodejs\node.exe" "dist\src\main.js"
nssm set SmartAssetsNext AppDirectory C:\apps\smart-assets\apps\api
nssm set SmartAssetsNext AppStdout C:\apps\smart-assets\service.log
nssm set SmartAssetsNext AppStderr C:\apps\smart-assets\service-err.log
nssm start SmartAssetsNext
```

Open the firewall port:

```powershell
New-NetFirewallRule -DisplayName "Smart Assets Next" -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow
```

Done: **http://\<server\>:8080** — legacy stays on its existing bindings.
The Node service also runs the scheduled jobs (report emails, warranty and
maintenance alerts), taking over the role ATService played for the old system.

## 7. Optional niceties

- **Nice URL / HTTPS**: add an IIS site `assets.yourdomain.com` with ARR + URL
  Rewrite reverse-proxying to `http://localhost:8080` (enable WebSocket
  support in IIS). The legacy site is unaffected.
- **Images/documents**: run `minio.exe server C:\minio-data` as a second NSSM
  service and fill the `S3_*` variables, or use Cloudflare R2 (free 10 GB).
- **Backups**: add the `smartassets` database to the existing SQL backup plan.
- **Updates**: stop service → copy new build → `pnpm db:migrate` → start.

## Rollback

Stop/remove the `SmartAssetsNext` service, drop the `smartassets` database and
the `smartassets_app` login. Nothing else on the server was changed.
