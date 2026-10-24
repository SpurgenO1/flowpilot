# Working on FlowPilot as a team

Start here if you are joining the team. You need about 30 minutes the first time, most of it downloads.

## 1. Get access

The GitHub repo is private. Send your GitHub username to the repo owner. They add you under **Settings → Collaborators**, and you get an invite by email. Accept it, then:

```bash
git clone https://github.com/SpurgenO1/flowpilot.git
cd flowpilot
```

Please clone it instead of copying someone's folder. A copied folder brings their `node_modules`, build output and local `.env` files with it, and those break on another computer.

## 2. Install the tools (once)

| Tool | Why | Get it |
| --- | --- | --- |
| Git | Code sharing | https://git-scm.com/downloads |
| Docker Desktop | Runs the database, Redis, file storage, mail viewer (and the whole app if you like) | https://www.docker.com/products/docker-desktop/ |
| Node.js **22 LTS** | Web app and API | https://nodejs.org |
| Python **3.12** (optional) | Only if you work on the AI service. On Windows, tick "Add python.exe to PATH" | https://www.python.org/downloads/ |
| VS Code (suggested) | It offers the project's recommended extensions when you open the folder | https://code.visualstudio.com |

pnpm (the package manager) is installed by the setup script if you don't have it.

## 3. Choose how you want to run it

**Just run it (demo, testing, no coding).** Only Docker Desktop is needed:

```bash
docker compose -f infra/docker-compose.yml up -d --build
```

Open http://localhost. The first build takes 5 to 10 minutes. Stop it with `docker compose -f infra/docker-compose.yml down`.

**Work on the code.** Start Docker Desktop, then run the setup script once:

```powershell
# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
```

```bash
# macOS / Linux
bash scripts/setup.sh
```

It checks your tools, installs packages, creates your local settings files, starts the database and other services in Docker, creates the tables and loads the demo data. It also installs Tesseract with Hindi and Tamil so scanned certificates can be read (optional: if it cannot, it says why and carries on). Afterwards, close and reopen VS Code so it sees Tesseract; `tesseract --list-langs` should list eng, hin, osd and tam.

Already set up before Tesseract was added? Run the script again (it keeps your settings files but rebuilds the demo data), or install it by hand as described in `apps/ai-service/README.md`.

## 4. Every working day

```bash
git switch main && git pull     # get everyone's latest work
pnpm install                    # only needed if someone added a package
pnpm services:up                # database, Redis, MinIO, Mailpit (Docker Desktop must be running)
pnpm dev                        # web http://localhost:3000 + API http://localhost:4000, reload on save
pnpm dev:worker                 # second terminal: deadline job, emails, SMS
pnpm dev:ai                     # optional third terminal: OCR and case summaries
```

If you started the full Docker stack before, stop it first (`pnpm stack:down`), because it uses the same ports 3000 and 4000.

Sign in with any demo account. The password `FlowPilot@2026` is filled in already. All accounts and data are fictional.

| Address | What |
| --- | --- |
| http://localhost:3000 | Web app (dev) |
| http://localhost:4000/api/docs | Every API endpoint, with a "Try it out" button |
| http://localhost:8025 | Mailpit: every email and SMS the app sends |
| http://localhost:9001 | MinIO: uploaded files (user `flowpilot`, password `flowpilot-secret`) |
| localhost:5433 | PostgreSQL (user and password `flowpilot`) |

Useful commands:

| Command | Does |
| --- | --- |
| `pnpm db:seed` | Wipe the database and load the demo data again (or **Admin → Demo clock → Rebuild demo data** in the app) |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | The same checks GitHub runs on your pull request |
| `pnpm test:e2e` | The nine demo steps against your running API (it rebuilds the demo data) |
| `pnpm test:ai` | AI service tests |
| `pnpm stack:up` / `pnpm stack:down` / `pnpm stack:logs` | Whole app in Docker: start (rebuilds), stop, follow the logs |

## 5. Who works where

One feature is one folder, with the same name in the web app and the API. Fill in names so everyone knows whom to ask.

| Area | Folders | Owner |
| --- | --- | --- |
| Portals and screens | `apps/web/app/*`, `apps/web/components/*` | |
| Dashboards, charts, workflow builder | `apps/web/components/dashboard`, `workflow-builder` | |
| Workflow, blockers, scoring | `apps/api/src/modules/workflow`, `blockers`, `scoring`, `applications` | |
| Compliance, deadlines, notifications | `apps/api/src/modules/documents`, `undertakings`, `evc`, `deadlines`, `notifications` | |
| AI service | `apps/ai-service` | |
| Docker, demo data, docs, demo script | `infra`, `apps/api/src/modules/seed`, `docs` | |

Shared by everyone, change with care and tell the team: `packages/shared` (types and Zod schemas used by both web and API), `packages/workflow-config` (default routes, SLA rules, weights), `apps/api/prisma/schema.prisma` (database).

## 6. How we share code

1. Never work directly on `main`. Make a branch from an up-to-date `main`:
   ```bash
   git switch main && git pull
   git switch -c yourname/short-topic       # e.g. priya/evc-calendar
   ```
2. Commit small steps with clear messages: `git add -A && git commit -m "EVC: show visits on a calendar"`.
3. Before pushing, run `pnpm typecheck && pnpm lint && pnpm test`.
4. `git push -u origin yourname/short-topic`, then open a **Pull Request** on GitHub. Fill in the checklist.
5. GitHub runs the checks automatically. When they are green and one teammate has looked at it, merge it.
6. After merging, everyone runs `git pull` on `main`.

If `git pull` reports a conflict, don't force anything: ask the person who owns that folder.

## 7. Rules that keep the project working

From the blueprint (details in the README):

- No rule is hard-coded. Routes, SLA days, reminders, escalation levels and score weights come from configuration.
- Time always comes from the API's clock (`ClockService.now()` / `useNow()` in the web app), never `new Date()` for business dates. Dates are Indian dates (`istDate` in `packages/shared`).
- Every write goes through `PrismaService.work()` and writes an audit entry.
- Only the workflow engine (`modules/workflow`) changes an application's stage or status.
- Humans decide. The admin configures but never approves. AI output is shown as a suggestion until an official verifies it.
- Nothing is hard-deleted.
- Types and Zod schemas live only in `packages/shared`. Change them there; `pnpm dev` rebuilds them on save.

**Changing the database:** edit `apps/api/prisma/schema.prisma`, then
`pnpm --filter @flowpilot/api db:migrate:dev --name what_you_changed`. Commit the new folder in `prisma/migrations/`. Never edit a migration that is already on `main`. Teammates get your change with `pnpm db:migrate`.

**Secrets:** keys and passwords go only in `apps/api/.env` or `infra/.env`, which git ignores. Never put a real key in code, in a `.env.example`, or in a chat. Each person uses their own Claude API key in `infra/.env` (optional: without it, case summaries use the cached version).

## 8. When something goes wrong

| Problem | Fix |
| --- | --- |
| "Docker is not running" / `docker info` fails | Start Docker Desktop and wait for "Engine running". After a restart of your computer it may not start on its own |
| Port 5432 or 5433 already in use | Set another `POSTGRES_HOST_PORT` in `infra/.env` and the same port in `DATABASE_URL` in `apps/api/.env` |
| Port 3000 or 4000 already in use | The Docker stack is running: `pnpm stack:down`. Or another app uses it: close it |
| `pnpm: command not found` | `corepack enable`, or `npm install -g pnpm@10.33.2` |
| Login says the password doesn't match | The demo data was not loaded: `pnpm db:seed` |
| "Prisma client did not initialize" / missing Prisma types | `pnpm --filter @flowpilot/api db:generate` |
| The Docker app shows old code | `pnpm stack:up` rebuilds the images |
| http://localhost shows "502 Bad Gateway" | Containers are still starting. Wait 30 seconds; check `pnpm stack:logs` |
| Windows: "running scripts is disabled" | Use the exact command above (`powershell -ExecutionPolicy Bypass -File …`) |

Still stuck? Copy the exact error text into the team chat, with the command you ran.
