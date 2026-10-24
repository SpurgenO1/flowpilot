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

Step "Tesseract OCR with Hindi and Tamil (optional: reads scanned certificates)"
try {
  $exe = (Get-Command tesseract -ErrorAction SilentlyContinue).Source
  if (-not $exe) { $exe = @("C:\Program Files\Tesseract-OCR\tesseract.exe", "D:\Tesseract-OCR\tesseract.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1 }
  if (-not $exe) {
    if (-not (Has "winget")) { throw "winget is not available. Install Tesseract from https://github.com/UB-Mannheim/tesseract/wiki" }
    Write-Host "Installing Tesseract (about 50 MB)..."
    winget install --id UB-Mannheim.TesseractOCR --silent --accept-package-agreements --accept-source-agreements --disable-interactivity | Out-Null
    $exe = "C:\Program Files\Tesseract-OCR\tesseract.exe"
    if (-not (Test-Path $exe)) { throw "the Tesseract installer did not finish" }
  }
  $tessHome = Split-Path -Parent $exe

  # On PATH for new terminals (the AI service finds it there) and for the rest of this script.
  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  if (-not (($userPath -split ";") -contains $tessHome)) {
    [Environment]::SetEnvironmentVariable("Path", "$userPath;$tessHome", "User")
    Write-Host "added $tessHome to your PATH"
  }
  if (-not (($env:Path -split ";") -contains $tessHome)) { $env:Path += ";$tessHome" }

  # Language packs go into Tesseract's own folder. Without admin rights there (Program Files),
  # they go into a folder of the user's own that TESSDATA_PREFIX points Tesseract at; that folder
  # must hold every language, so the installed ones are copied along.
  $tessdata = [Environment]::GetEnvironmentVariable("TESSDATA_PREFIX", "User")
  if (-not $tessdata) { $tessdata = Join-Path $tessHome "tessdata" }
  $probe = Join-Path $tessdata ".flowpilot-write-test"
  try { [IO.File]::WriteAllText($probe, ""); Remove-Item $probe } catch {
    $own = Join-Path $env:LOCALAPPDATA "FlowPilot\tessdata"
    New-Item -ItemType Directory -Force $own | Out-Null
    Copy-Item (Join-Path $tessdata "*.traineddata") $own -ErrorAction SilentlyContinue
    [Environment]::SetEnvironmentVariable("TESSDATA_PREFIX", $own, "User")
    $env:TESSDATA_PREFIX = $own
    Write-Host "no write access to $tessdata (needs admin); language packs kept in $own instead"
    $tessdata = $own
  }
  foreach ($lang in "hin", "tam") {
    $file = Join-Path $tessdata "$lang.traineddata"
    if (Test-Path $file) { continue }
    Invoke-WebRequest "https://github.com/tesseract-ocr/tessdata/raw/main/$lang.traineddata" -OutFile $file -UseBasicParsing
    Write-Host "added language: $lang"
  }

  $langs = (& $exe --list-langs | Select-Object -Skip 1) -join ", "
  Write-Host "Tesseract ready: $langs" -ForegroundColor Green
  Write-Host "Close and reopen VS Code and your terminals so they see it."
} catch {
  Write-Host "Skipped: $($_.Exception.Message)" -ForegroundColor Yellow
  Write-Host "FlowPilot works without it (scans are typed in by hand). See apps/ai-service/README.md to install it later." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "All set. Start working with:" -ForegroundColor Green
Write-Host "  pnpm dev           web on http://localhost:3000, API on http://localhost:4000"
Write-Host "  pnpm dev:worker    (second terminal) deadline job, emails"
Write-Host "  pnpm dev:ai        (optional, third terminal) OCR and summaries"
Write-Host "Sign in with any demo account; the password FlowPilot@2026 is filled in."
