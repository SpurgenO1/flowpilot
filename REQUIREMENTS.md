# What FlowPilot needs

Everything to install to work on FlowPilot, with versions. The setup script installs most of it for you:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1   # Windows
```
```bash
bash scripts/setup.sh                                        # macOS / Linux
```

Only want to run the demo? Docker Desktop alone is enough: `docker compose -f infra/docker-compose.yml up -d --build`, then open http://localhost.

## 1. Tools to install yourself

| Tool | Version | Needed for | Windows | macOS | Linux (Ubuntu) |
|---|---|---|---|---|---|
| **Git** | any recent | getting the code | `winget install Git.Git` | `brew install git` | `sudo apt install git` |
| **Node.js** | **22 LTS** (20.9 at least; see `.nvmrc`) | web app and API | `winget install OpenJS.NodeJS.LTS` | `brew install node@22` | [nodejs.org](https://nodejs.org) |
| **pnpm** | **10.33.2** (in `package.json`) | Node packages | `corepack enable` (comes with Node) | same | same |
| **Docker Desktop** | any recent, must be running | database, Redis, file storage, mail | `winget install Docker.DockerDesktop` | `brew install --cask docker` | Docker Engine + Compose plugin |

## 2. Optional: the AI service (reading certificates, case summaries)

FlowPilot works without these: scanned files are then typed in by hand, and summaries use a template.

| Tool | Version | Needed for | Windows | macOS | Linux (Ubuntu) |
|---|---|---|---|---|---|
| **Python** | **3.10+** (3.12 recommended) | the AI service | `winget install Python.Python.3.12` (tick "Add to PATH") | `brew install python@3.12` | `sudo apt install python3 python3-venv` |
| **Tesseract OCR** | **5.x** with **eng, hin, tam, osd** | reading scans and photos in English, Hindi and Tamil | `winget install UB-Mannheim.TesseractOCR`, then the Hindi and Tamil packs (the setup script adds them) | `brew install tesseract tesseract-lang` | `sudo apt install tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin tesseract-ocr-tam tesseract-ocr-osd` |

Check Tesseract with `tesseract --list-langs`: it should list `eng`, `hin`, `osd` and `tam`. If it is installed but not on PATH, set `TESSERACT_CMD` to the full path of `tesseract.exe`.

## 3. Packages (installed by commands, never by hand)

**Node packages**: `pnpm install`. Exact versions are locked in `pnpm-lock.yaml`. The main ones:

| Part | Packages |
|---|---|
| Web app (`apps/web`) | Next.js 16.4.2, React 19.3, TanStack Query 5, Tailwind CSS 4, Radix UI / shadcn, Recharts 3, React Flow 12, Socket.IO client 4, Zod 4 |
| API (`apps/api`) | NestJS 11, Prisma 6.19.3, BullMQ 5, ioredis 5, Socket.IO 4, AWS S3 SDK 3, Nodemailer, PDFKit, Helmet, bcryptjs, jsonwebtoken, Zod 4; tests with Vitest 3 |
| Shared code (`packages/*`) | Zod 4, built with tsup 8 |
| Whole repo | Turborepo 2, TypeScript 5 |

**Python packages**: `pnpm ai:setup` (or `pip install -r requirements.txt`). Pinned in `apps/ai-service/requirements.txt`:

| Package | Version | What for |
|---|---|---|
| fastapi | 0.115.6 | the AI service's web API |
| uvicorn | 0.34.0 | runs it |
| python-multipart | 0.0.20 | file uploads |
| pypdf | 6.21.1 | text inside digital PDFs |
| pypdfium2 | 5.14.0 | turns scanned PDF pages into images for OCR |
| pytesseract | 0.3.13 | talks to Tesseract |
| pillow | 11.3.0 | cleans up scans before OCR |
| opencv-python-headless | 4.10.0.84 | reads QR codes on certificates |
| anthropic | 1.17 or newer, below 2 | case summaries written by Claude (needs `ANTHROPIC_API_KEY`; without it, a template is used) |
| pytest, httpx | 8.4.2, 0.28.1 | the AI service's tests (development only) |

## 4. Services (run in Docker, nothing to install)

`pnpm services:up` starts these from `infra/docker-compose.yml`:

| Service | Image | Port on your computer | What for |
|---|---|---|---|
| PostgreSQL | `postgres:16-alpine` | 5433 | the database |
| Redis | `redis:7-alpine` | 6379 | job queue and live updates |
| MinIO | `cgr.dev/chainguard/minio` | 9000 | stored documents (encrypted) |
| Mailpit | `axllent/mailpit:v1.27` | 8025 (inbox) | catches the emails FlowPilot sends |

The full Docker stack (`pnpm stack:up`) also builds the web app and API on Node 22, the AI service on Python 3.12 with Tesseract (English, Hindi, Tamil), and nginx 1.27 in front.

## 5. Settings files

The setup script copies these from their `.example` files; nothing to install, but they must exist:

- `apps/api/.env`: database address, secrets and `FILE_ENCRYPTION_KEY` (set your own on any shared server)
- `apps/web/.env.local`: web settings
- `infra/.env`: Docker settings
