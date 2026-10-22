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

printf '\n\033[32mAll set. Start working with:\033[0m\n'
echo "  pnpm dev           web on http://localhost:3000, API on http://localhost:4000"
echo "  pnpm dev:worker    (second terminal) deadline job, emails"
echo "  pnpm dev:ai        (optional, third terminal) OCR and summaries"
echo "Sign in with any demo account; the password FlowPilot@2026 is filled in."
