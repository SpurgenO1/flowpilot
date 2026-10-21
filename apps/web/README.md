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
  socket.ts            Socket.IO live updates (NEXT_PUBLIC_REALTIME=on)
proxy.ts               route protection by role (Next 16 renamed middleware.ts to proxy.ts)
```

## Talking to the API

The browser only calls `/api/v1/*` and `/socket.io` on its own origin, with the access token in memory and the refresh token in an httpOnly cookie. Behind nginx (Docker) both go straight to the NestJS API. In development, Next.js forwards them to `API_PROXY_TARGET` (default `http://localhost:4000`). Every response is checked against the schemas in `packages/shared`.

The UI never hard-codes routes or permissions: it draws the route from `ApplicationSummary.route.stages` and shows exactly the buttons in `ApplicationDetail.allowedActions`.

## Design notes

The UI borrows from a government file room instead of a dashboard template: ivory paper, manila file covers, rubber stamps, a ruled noting sheet, and metro-map route lines. Fonts are Fraunces (headings), IBM Plex Sans (UI) and IBM Plex Mono (file numbers, hashes). Status colours (on track / nearing / past SLA / critical) were checked for colour-blind separation and always come with an icon and a word. Every chart has a table view.
