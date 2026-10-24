#!/usr/bin/env bash
# FlowPilot first-time setup for macOS and Linux (also works in Git Bash on Windows).
#   bash scripts/setup.sh
# Safe to run again: existing settings files are kept. It rebuilds the demo data.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n\033[36m==> %s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1"; exit 1; }
has() { command -v "$1" >/dev/null 2>&1; }

step "Checking tools"
has git || fail "Git is missing. Install it from https://git-scm.com/downloads"
has node || fail "Node.js is missing. Install Node.js 22 LTS from https://nodejs.org"
node_major=$(node -p 'process.versions.node.split(".")[0]')
[ "$node_major" -ge 20 ] || fail "Node.js $node_major is too old. Install Node.js 22 LTS from https://nodejs.org"
has docker || fail "Docker is missing. Install Docker Desktop from https://www.docker.com/products/docker-desktop/"
docker info >/dev/null 2>&1 || fail "Docker is installed but not running. Start Docker Desktop, wait for 'Engine running', then run this again."
if ! has pnpm; then
  echo "pnpm not found, installing it..."
  corepack enable >/dev/null 2>&1 || true
  has pnpm || npm install -g pnpm@10.33.2
fi
echo "Node $(node -v), pnpm $(pnpm -v), $(docker --version)"

step "Installing packages (first time takes a few minutes)"
pnpm install --frozen-lockfile

step "Creating local settings files (existing ones are kept)"
for pair in "apps/api/.env.example:apps/api/.env" "apps/web/.env.example:apps/web/.env.local" "infra/.env.example:infra/.env"; do
  src=${pair%%:*}; dst=${pair##*:}
  if [ -f "$dst" ]; then echo "kept    $dst"; else cp "$src" "$dst"; echo "created $dst"; fi
done

step "Starting PostgreSQL, Redis, MinIO and Mailpit in Docker"
docker compose -f infra/docker-compose.yml up -d --wait postgres redis minio mailpit

step "Building the shared packages and the API"
pnpm turbo run build --filter=@flowpilot/api...

step "Creating the database tables"
pnpm --filter @flowpilot/api db:migrate

step "Loading the demo data (fictional)"
pnpm --filter @flowpilot/api db:seed

step "AI service (optional)"
node scripts/ai.mjs setup || printf '\033[33m%s\033[0m\n' "Skipped. FlowPilot works without it; run 'pnpm ai:setup' later."

step "Tesseract OCR with Hindi and Tamil (optional: reads scanned certificates)"
warn() { printf '\033[33m%s\033[0m\n' "$1"; }
# sudo only when it will not stop to ask for a password; otherwise say what to run
as_root() { if [ "$(id -u)" = 0 ]; then "$@"; elif sudo -n true 2>/dev/null; then sudo "$@"; else return 1; fi; }
apt_pkgs="tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin tesseract-ocr-tam tesseract-ocr-osd"
tess_langs() { if has tesseract; then tesseract --list-langs 2>/dev/null | tail -n +2 | tr -d '\r'; fi; }
has_langs() { local l; l=$(tess_langs); grep -qx hin <<<"$l" && grep -qx tam <<<"$l"; }

if has_langs; then
  :
elif [ "$(uname -s)" = Darwin ] && has brew; then
  brew install tesseract tesseract-lang || warn "brew could not install it; run: brew install tesseract tesseract-lang"
elif has apt-get; then
  { as_root apt-get update -qq && as_root apt-get install -y $apt_pkgs; } || warn "Run this to install it: sudo apt-get update && sudo apt-get install $apt_pkgs"
elif [ -n "${WINDIR:-}" ]; then
  warn "On Windows, run scripts\\setup.ps1 in PowerShell instead: it installs Tesseract with Hindi and Tamil."
else
  warn "Install Tesseract with the Hindi (hin) and Tamil (tam) languages from https://tesseract-ocr.github.io/tessdoc/Installation.html"
fi

if has_langs; then
  printf '\033[32m%s\033[0m\n' "Tesseract ready: $(tess_langs | paste -sd, -)"
else
  warn "Skipped. FlowPilot works without it (scans are typed in by hand)."
fi

printf '\n\033[32mAll set. Start working with:\033[0m\n'
echo "  pnpm dev           web on http://localhost:3000, API on http://localhost:4000"
echo "  pnpm dev:worker    (second terminal) deadline job, emails"
echo "  pnpm dev:ai        (optional, third terminal) OCR and summaries"
echo "Sign in with any demo account; the password FlowPilot@2026 is filled in."
