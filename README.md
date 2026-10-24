# FlowPilot

AICTE approval workflow automation, compliance monitoring and alert management. Smart India Hackathon, problem statement **SIH26262**.

This repository follows the **FlowPilot Technical Blueprint**: one pnpm + Turborepo monorepo, TypeScript end to end, with shared Zod schemas between the web app and the API, plus a small Python service for OCR and case summaries.

## What is in the repo

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 16 app: landing page, login and all seven role portals (institution, officer, regional, EVC, committee, bureau, admin) |
| `apps/api` | NestJS 11 modular monolith + Prisma (PostgreSQL 16) + BullMQ worker. Workflow engine, blocker rules, scoring, deadline job, audit chain, PDF/CSV reports, Socket.IO |
| `apps/ai-service` | FastAPI: certificate reading (PDF text layer, Tesseract, optional PaddleOCR) and case summaries written by Claude, with offline fallbacks |
| `packages/shared` | Enums, Zod schemas, permission matrix and message templates, used by web and API |
| `packages/workflow-config` | Default APH routes, application types, SLA rules and score settings (the seed loads these) |
| `infra/` | Docker Compose (nginx, web, api, worker, ai, PostgreSQL, Redis, MinIO, Mailpit) |
| `docs/demo-script.md` | The nine demo steps with exact clicks |

## Run everything with Docker

```bash
docker compose -f infra/docker-compose.yml up -d --build
```

| Open | What |
| --- | --- |
| http://localhost | FlowPilot (nginx → web, `/api` → API, `/socket.io` → API) |
| http://localhost:4000/api/docs | Swagger for every endpoint |
| http://localhost:8025 | Mailpit: every email and SMS FlowPilot sends lands here |
| http://localhost:9001 | MinIO console (documents bucket) |

On first start the API runs the migrations and seeds the demo world (about 10 seconds). Settings such as the Claude key go in `infra/.env` (copy `infra/.env.example`; git ignores it). Case summaries use Claude when `ANTHROPIC_API_KEY` is set; without it the AI service serves the cached summary and labels it as such.

PostgreSQL is published on host port **5433** (not 5432), so it does not clash with a PostgreSQL already installed on the machine. Change it with `POSTGRES_HOST_PORT`.

## Run for development

**Team members: start with [CONTRIBUTING.md](CONTRIBUTING.md)** (tools to install, daily commands, who works where, how we share code). Everything the project needs, with versions, is listed in [REQUIREMENTS.md](REQUIREMENTS.md); the Python packages are in [requirements.txt](requirements.txt).

Short version, with Docker Desktop running:

```bash
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1   # Windows, once
bash scripts/setup.sh                                         # macOS / Linux, once

pnpm services:up      # database, Redis, MinIO, Mailpit
pnpm dev              # web on :3000, API on :4000
pnpm dev:worker       # second terminal: deadline job, email/SMS delivery
pnpm dev:ai           # optional: OCR and case summaries on :8000
```

The AI service is optional in development; the API falls back to its offline reader if it is not running.

## Demo accounts

All accounts are fictional. The password is `DEMO_PASSWORD` in `apps/api/.env` (shared within the team).

| Role | Email | Portal |
| --- | --- | --- |
| Institution | `nodal@kaveri.demo` | `/institution` |
| Scrutiny Officer | `ananya.iyer@aicte.demo` | `/officer` |
| Regional Officer (RD) | `rd.southern@aicte.demo` | `/regional`, `/evc` |
| EVC Member | `k.subramanian@evc.demo` | `/evc` |
| Committee (SAC/SHC) | `rekha.menon@aicte.demo` | `/committee` |
| Bureau Head | `head.rb@aicte.demo` | `/bureau` |
| Admin | `admin@aicte.demo` | `/admin` |

The demo data follows the blueprint's seed plan: 3 regions, 12 institutions (green, amber and red), 42 applications across all four routes and every status, 6 undertakings, 8 lease documents. The seed replays this history through the real services, so stage history, the audit chain, escalations and notifications are all genuine. To start a rehearsal from a clean state, use **Admin → Demo clock → Rebuild demo data**.

## Tests

```bash
pnpm test             # unit: scoring formulas, blocker rules, audit chain, offline OCR
pnpm test:ai          # AI service: date reading, OCR fields, Claude summary + fallback
pnpm test:e2e         # the nine demo steps against a running API (rebuilds the demo data)
pnpm typecheck && pnpm lint
```

GitHub runs typecheck, lint and both unit test suites on every pull request (`.github/workflows/ci.yml`).

## Ground rules (from the blueprint)

1. No rule is hard-coded: routes, SLA days, reminders, escalation levels and score weights live in configuration.
2. All time comes from `ClockService.now()` (the API's clock), never the browser's.
3. Every write writes an audit entry.
4. State changes only through the workflow engine.
5. Humans make decisions. The admin configures but cannot approve, return or decide. AI output is always marked as a suggestion until an official verifies it.
6. Nothing is hard-deleted.
7. One feature = one folder, with the same name in web and API.
8. Shared types and Zod schemas live only in `packages/shared`.
