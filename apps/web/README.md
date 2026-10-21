# @flowpilot/web

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · TanStack Query · Recharts · React Flow.

```bash
pnpm dev:web    # from the repo root
```

## Structure (blueprint §Project Folder Structure)

```
app/
  (auth)/login/        sign in, one demo account per role
  institution/         what AICTE needs, applications (+ new), undertakings, documents
  officer/             my queue, to verify, region's files, case view
  regional/            region dashboard, applications, escalations, compliance, reports
  evc/                 visit queue + calendar (regional officers schedule, EVC members report)
  committee/           SAC / SHC hearings
  bureau/              national dashboard, decisions, escalations, compliance, reports, audit
  admin/               workflow builder (React Flow), SLA rules, score weights, users, demo clock, audit
  api/v1/[...path]/    TEMPORARY mock API (see below)
components/
  ui/                  shadcn/ui primitives, restyled for the paper theme
  layout/              portal shell: sidebar, search, notification bell, role switcher, clock badge
  dashboard/           KPI cards, Recharts ageing + workload, pendency heatmap, attention list
  applications/        case view, file cover, stage timeline, actions panel, noting sheet, risk meter
  blockers/            blocker card (what, why, who, next action)
  documents/           upload with OCR preview, document list with officer verification
  undertakings/  evc/  compliance/  reports/  audit/  notifications/  workflow-builder/
  paper/               the design language: stamps, status tags, pencil marks
lib/
  api.ts               fetch client: in-memory access token, refresh via httpOnly cookie, Zod-checked responses
  auth.tsx             session, demo accounts, useMe() / useNow() (time comes from the API clock)
  hooks/queries.ts     one TanStack Query hook per endpoint
  hooks/actions.ts     every write; invalidates the cache and shows a toast
  socket.ts            Socket.IO (enable with NEXT_PUBLIC_REALTIME=on)
proxy.ts               route protection by role (Next 16 renamed middleware.ts to proxy.ts)
```

## Switching from the mock to the real API

The browser only calls `/api/v1/*` on its own origin. Three ways that gets answered:

1. **Production:** nginx sends `/api` to the NestJS API, so the mock is never reached.
2. **Local, with the API running:** set `API_PROXY_TARGET=http://localhost:4000` and Next.js rewrites to it.
3. **Neither:** `app/api/v1/[...path]/route.ts` serves the in-memory mock in `mock-api/`.

Once `apps/api` covers every endpoint, delete `mock-api/` and `app/api/`.

`mock-api/` mirrors the blueprint modules one-to-one, so the backend team can port it:
`workflow.ts` (advance / return / resubmit / decide), `blockers.ts` (the 7 rules), `scoring.ts` (delay risk and compliance score), `sla.ts` (hourly deadline job and the L0–L3 ladder), `compliance.ts` (documents, OCR stand-in, undertakings), `evc.ts`, `core.ts` (ClockService and the SHA-256 audit chain), and `seed.ts` (the demo seed, replayed day by day through the engines).

## API contract notes for the backend team

All endpoints in the blueprint are implemented in the mock with the same paths, roles and status codes. Responses are validated against `packages/shared`.

The web app also uses these small additions. Please add them to the API, or tell the frontend team to change course:

| Endpoint | Why |
| --- | --- |
| `GET /auth/me` returns `now` and `clockOffsetDays` | The UI's "today" must come from ClockService, not the browser |
| `POST /auth/logout` | Clears the refresh cookie |
| `GET /application-types` (any role) | The institution's "new application" form |
| `GET /documents` (scoped) | Institution documents page, officer verification queue |
| `GET /institutions` (scoped) | Compliance scores with their deductions |
| `GET /escalations` (scoped) | Escalation lists on the regional and bureau dashboards |
| `GET /evc/members` | Panel picker when scheduling a visit |
| `POST /applications/:id/reassign` | Blueprint permission "Reassign cases" |
| `POST /notifications/read-all` | Bell "mark all read" |
| `GET /admin/clock`, `GET/PUT /admin/application-types` | Admin console |
| `ApplicationSummary.route.stages`, `ApplicationDetail.allowedActions` | The UI never hard-codes routes or permissions |

Mock-only conveniences, never in the real API: `POST /admin/clock/reset-demo`, `POST /audit/dev/tamper` (stands in for editing a row in PostgreSQL), and `GET /auth/demo` (dev-only one-click sign-in, disabled in production).

## Design notes

The UI borrows from a government file room instead of a dashboard template: ivory paper, manila file covers, rubber stamps, a ruled noting sheet, and metro-map route lines. Fonts are Fraunces (headings), IBM Plex Sans (UI) and IBM Plex Mono (file numbers, hashes). Status colours (on track / nearing / past SLA / critical) were checked for colour-blind separation and always come with an icon and a word. Every chart has a table view.
