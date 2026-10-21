# @flowpilot/api

NestJS 11 modular monolith · Prisma 6 + PostgreSQL 16 · BullMQ 5 + Redis · Socket.IO · MinIO (S3) · nodemailer → Mailpit · pdfkit.

One image, two processes: `dist/main.js` (HTTP API on :4000, prefix `/api/v1`, Swagger at `/api/docs`) and `dist/worker.js` (queues).

```bash
cp .env.example .env
pnpm db:migrate            # prisma migrate deploy
pnpm build && pnpm db:seed # wipe and build the demo world
pnpm dev                   # API with watch
pnpm dev:worker            # worker with watch
pnpm test                  # unit tests
pnpm test:e2e              # the nine demo steps against the running API (rebuilds demo data)
pnpm db:tamper             # demo step 9 for real: edit one audit row directly in PostgreSQL
```

## How it is put together

```
src/
  main.ts                 helmet, cookies, CORS, Swagger, Socket.IO (Redis adapter), seed if empty
  worker.ts               BullMQ workers: hourly deadline scan, 09:30 IST digest, email/SMS delivery
  seed.ts, tamper.ts      CLI entry points
  common/
    world.ts              one consistent snapshot of the data per request/transaction; pure helpers on it
    prisma.service.ts     work(uow => …): one transaction, side effects (queue, sockets) only after commit
    auth.ts               JWT guard (15 min access, 7 day refresh cookie), @Roles / @Can from the shared matrix
    zod.ts                request validation with the schemas in packages/shared
  modules/
    workflow/             the only code that changes an application's stage or status
    blockers/             the 7 rules: what is stuck, why, who must act, next step
    scoring/              delay risk and compliance score (weights from score_settings)
    deadlines/            reminders and the L1–L3 escalation ladder from sla_rules
    audit/                SHA-256 hash chain, verify, simulated tamper (DEMO_TOOLS)
    clock/                ClockService.now() = real time + clock_offset_days
    documents/            upload to MinIO, AI service client with offline fallback, signed links
    undertakings/  evc/  applications/  dashboard/  reports/  notifications/  admin/  auth/  seed/
  realtime/               Socket.IO gateway: rooms user:{id}, dashboard:all, dashboard:region:{id}
```

Every write runs inside `PrismaService.work()`. The audit entry is written in the same transaction under a PostgreSQL advisory lock, so the chain has no gaps or forks. Notifications are rows first; emails and SMS are queued after commit and delivered by the worker (SMS is a mock that lands in Mailpit with an `[SMS]` subject).

The simulated clock is a score setting (`clock_offset_days`), so the API, the worker and the web app always agree on "today". **Admin → Demo clock** moves it and runs the deadline job at once (on the worker if one is listening, otherwise in the API).

## Endpoints

Everything in the blueprint, plus the small additions the web app needs: `GET /auth/me` (with the simulated `now`), `POST /auth/logout`, `GET /application-types`, `GET /documents`, `GET /documents/:id/link` (five-minute signed link), `GET /institutions`, `GET /escalations`, `GET /evc/members`, `POST /applications/:id/reassign`, `POST /notifications/read-all`, `GET /admin/clock`, `GET/PUT /admin/application-types`. Reports: `GET /reports/:type?format=csv|pdf`.

Demo-only, active when `DEMO_TOOLS=on` and never in a real deployment: `GET /auth/demo` (one-click sign-in link), `POST /admin/clock/reset-demo`, `POST /audit/dev/tamper`.
