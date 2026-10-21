# FlowPilot

AICTE approval workflow automation, compliance monitoring and alert management. Smart India Hackathon, problem statement **SIH26262**.

This repository follows the **FlowPilot Technical Blueprint**: one pnpm + Turborepo monorepo, TypeScript end to end, with shared Zod schemas between the web app and the API.

## What is in the repo today

| Path | Status | What it is |
| --- | --- | --- |
| `apps/web` | ✅ built | Next.js 16 app: landing page, login and all seven role portals (institution, officer, regional, EVC, committee, bureau, admin) |
| `apps/web/mock-api` | ✅ temporary | In-memory stand-in for the NestJS API on the same `/api/v1` paths, so the whole demo runs before the backend exists |
| `packages/shared` | ✅ built | Enums, Zod schemas, permission matrix and message templates, used by web (and the API next) |
| `packages/workflow-config` | ✅ built | Default APH routes, application types, SLA rules and score settings (the seed loads these) |
| `apps/api` | ⏳ phase 1–4 | NestJS + Prisma + BullMQ worker. Port the engines from `apps/web/mock-api` module by module |
| `apps/ai-service` | ⏳ phase 6 | FastAPI + PaddleOCR + LLM summaries (the mock OCR in `mock-api/compliance.ts` shows the expected output) |
| `infra/` | ⏳ phase 1 | Docker Compose + Nginx |

## Run it

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev:web            # http://localhost:3000
```

Open **Open the demo** and sign in with any of the seven demo accounts (password in `.env.example`, shared within the team).

| Role | Email | Portal |
| --- | --- | --- |
| Institution | `nodal@kaveri.demo` | `/institution` |
| Scrutiny Officer | `ananya.iyer@aicte.demo` | `/officer` |
| Regional Officer (RD) | `rd.southern@aicte.demo` | `/regional`, `/evc` |
| EVC Member | `k.subramanian@evc.demo` | `/evc` |
| Committee (SAC/SHC) | `rekha.menon@aicte.demo` | `/committee` |
| Bureau Head | `head.rb@aicte.demo` | `/bureau` |
| Admin | `admin@aicte.demo` | `/admin` |

The demo data follows the blueprint's seed plan: 3 regions, 12 institutions (green, amber and red), 42 applications across all four routes and every status, 6 undertakings, 8 lease documents. All of it is fictional. To start a rehearsal from a clean state, use **Admin → Demo clock → Rebuild demo data**.

The full presenter script is in [`docs/demo-script.md`](docs/demo-script.md).

## Other scripts

```bash
pnpm build        # turbo: builds every app
pnpm typecheck    # turbo: tsc in every package
pnpm lint
```

## Ground rules (from the blueprint)

1. No rule is hard-coded: routes, SLA days, reminders, escalation levels and score weights live in configuration.
2. All time comes from `ClockService.now()` (the API's clock), never the browser's.
3. Every write writes an audit entry.
4. State changes only through the workflow engine.
5. Humans make decisions. The admin configures but cannot approve, return or decide.
6. Nothing is hard-deleted.
7. One feature = one folder, with the same name in web and API.
8. Shared types and Zod schemas live only in `packages/shared`.
