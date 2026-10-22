# FlowPilot first-time setup for Windows (PowerShell 5.1 or 7).
#   powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
# Safe to run again: existing settings files are kept. It rebuilds the demo data.

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

function Step($text) { Write-Host ""; Write-Host "==> $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host ""; Write-Host $text -ForegroundColor Red; exit 1 }
function Run($exe, [string[]]$arguments) {
  & $exe @arguments
  if ($LASTEXITCODE -ne 0) { Fail "Failed: $exe $($arguments -join ' ')" }
}
function Has($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }

Step "Checking tools"
if (-not (Has "git")) { Fail "Git is missing. Install it from https://git-scm.com/download/win" }
if (-not (Has "node")) { Fail "Node.js is missing. Install Node.js 22 LTS from https://nodejs.org" }
$nodeMajor = [int]((node -p "process.versions.node.split('.')[0]") | Out-String).Trim()
if ($nodeMajor -lt 20) { Fail "Node.js $nodeMajor is too old. Install Node.js 22 LTS from https://nodejs.org" }
if (-not (Has "docker")) { Fail "Docker is missing. Install Docker Desktop from https://www.docker.com/products/docker-desktop/" }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Fail "Docker Desktop is installed but not running. Start it, wait for 'Engine running', then run this again." }
if (-not (Has "pnpm")) {
  Write-Host "pnpm not found, installing it..."
  corepack enable *> $null
  if (-not (Has "pnpm")) { Run "npm" @("install", "-g", "pnpm@10.33.2") }
}
Write-Host "Node $(node -v), pnpm $(pnpm -v), $(docker --version)"

Step "Installing packages (first time takes a few minutes)"
Run "pnpm" @("install", "--frozen-lockfile")

Step "Creating local settings files (existing ones are kept)"
foreach ($pair in @(@("apps\api\.env.example", "apps\api\.env"), @("apps\web\.env.example", "apps\web\.env.local"), @("infra\.env.example", "infra\.env"))) {
  if (-not (Test-Path $pair[1])) { Copy-Item $pair[0] $pair[1]; Write-Host "created $($pair[1])" } else { Write-Host "kept    $($pair[1])" }
}

Step "Starting PostgreSQL, Redis, MinIO and Mailpit in Docker"
Run "docker" @("compose", "-f", "infra/docker-compose.yml", "up", "-d", "--wait", "postgres", "redis", "minio", "mailpit")

Step "Building the shared packages and the API"
Run "pnpm" @("turbo", "run", "build", "--filter=@flowpilot/api...")

Step "Creating the database tables"
Run "pnpm" @("--filter", "@flowpilot/api", "db:migrate")

Step "Loading the demo data (fictional)"
Run "pnpm" @("--filter", "@flowpilot/api", "db:seed")

Step "AI service (optional)"
node scripts/ai.mjs setup
if ($LASTEXITCODE -ne 0) { Write-Host "Skipped. FlowPilot works without it; run 'pnpm ai:setup' later." -ForegroundColor Yellow }

Write-Host ""
Write-Host "All set. Start working with:" -ForegroundColor Green
Write-Host "  pnpm dev           web on http://localhost:3000, API on http://localhost:4000"
Write-Host "  pnpm dev:worker    (second terminal) deadline job, emails"
Write-Host "  pnpm dev:ai        (optional, third terminal) OCR and summaries"
Write-Host "Sign in with any demo account; the password FlowPilot@2026 is filled in."
