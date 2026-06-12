# Smart Assets — Windows side-by-side installer.
# Run from an elevated PowerShell INSIDE the unzipped app folder:
#   powershell -ExecutionPolicy Bypass -File deploy\windows\install.ps1
#
# Prereqs done once before running:
#   1. Node.js 22 LTS (x64) installed             https://nodejs.org
#   2. deploy\windows\setup-database.sql run in SSMS (note the password you set)
#
# The legacy site, ATS_AIRMECH and ATService are not touched.

$ErrorActionPreference = "Stop"
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $root
Write-Host "Smart Assets installer — app root: $root" -ForegroundColor Cyan

# ── 0. sanity checks ─────────────────────────────────────────────
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js not found. Install Node 22 LTS from https://nodejs.org first."
}
Write-Host "Node $(node --version) found"
corepack enable 2>$null

# ── 1. gather configuration ──────────────────────────────────────
$sqlHost  = Read-Host "SQL host:port (e.g. localhost:1433 — named instances need the TCP port, not the instance name)"
$sqlPass  = Read-Host "Password you set for the smartassets_app login"
$port     = Read-Host "Port for the new website [8080]"
if (-not $port) { $port = "8080" }
$serverName = Read-Host "Server hostname or IP users will browse to [$env:COMPUTERNAME]"
if (-not $serverName) { $serverName = $env:COMPUTERNAME }

$jwt = node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

$envFile = @"
DATABASE_URL="sqlserver://$sqlHost;database=smartassets;user=smartassets_app;password=$sqlPass;trustServerCertificate=true"
NODE_ENV=production
API_PORT=$port
WEB_DIST=$root\apps\web\dist
WEB_ORIGIN=http://${serverName}:$port
JWT_ACCESS_SECRET=$jwt
JWT_ACCESS_TTL=900
JWT_REFRESH_TTL=2592000
"@
Set-Content -Path "$root\apps\api\.env" -Value $envFile -Encoding UTF8
Write-Host "apps\api\.env written (JWT secret generated)" -ForegroundColor Green

# ── 2. install + build ───────────────────────────────────────────
Write-Host "Installing dependencies (needs internet; a few minutes)..." -ForegroundColor Cyan
pnpm install
pnpm --filter @smart-assets/shared build
pnpm --filter @smart-assets/api db:generate
pnpm --filter @smart-assets/api build
pnpm --filter @smart-assets/web exec vite build

# ── 3. migrate, seed logins, import live legacy data ─────────────
Write-Host "Creating schema..." -ForegroundColor Cyan
pnpm --filter @smart-assets/api db:migrate
Set-Location "$root\apps\api"
$env:SEED_DEMO_DATA = "false"
npx tsx --env-file=.env prisma\seed.ts
Write-Host "Importing legacy ATS_AIRMECH data (read-only)..." -ForegroundColor Cyan
npx tsx --env-file=.env prisma\migrate-legacy.ts
Set-Location $root

# ── 4. install the Windows service (NSSM) ────────────────────────
$nssm = "$root\deploy\windows\nssm.exe"
if (-not (Test-Path $nssm)) {
  Write-Host "Downloading NSSM..." -ForegroundColor Cyan
  $zip = "$env:TEMP\nssm.zip"
  Invoke-WebRequest -Uri "https://nssm.cc/release/nssm-2.24.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath "$env:TEMP\nssm" -Force
  Copy-Item "$env:TEMP\nssm\nssm-2.24\win64\nssm.exe" $nssm
}
$nodeExe = (Get-Command node).Source
& $nssm stop SmartAssetsNext 2>$null
& $nssm remove SmartAssetsNext confirm 2>$null
& $nssm install SmartAssetsNext $nodeExe "dist\src\main.js"
& $nssm set SmartAssetsNext AppDirectory "$root\apps\api"
& $nssm set SmartAssetsNext AppStdout "$root\service.log"
& $nssm set SmartAssetsNext AppStderr "$root\service-err.log"
& $nssm set SmartAssetsNext Start SERVICE_AUTO_START
& $nssm start SmartAssetsNext

New-NetFirewallRule -DisplayName "Smart Assets Next" -Direction Inbound -LocalPort $port -Protocol TCP -Action Allow -ErrorAction SilentlyContinue | Out-Null

# ── 5. verify ────────────────────────────────────────────────────
Start-Sleep -Seconds 8
try {
  $health = Invoke-RestMethod "http://localhost:$port/health"
  Write-Host "`nHealth: $($health.status), database: $($health.db)" -ForegroundColor Green
  Write-Host "Smart Assets is live at  http://${serverName}:$port" -ForegroundColor Green
  Write-Host "Sign in: admin / Password1!  — change it under Settings immediately." -ForegroundColor Yellow
} catch {
  Write-Host "Service started but health check failed — see $root\service-err.log" -ForegroundColor Red
}
