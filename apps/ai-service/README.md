# FlowPilot AI service

FastAPI. Called only by `apps/api`, never by the browser. Everything it returns is a suggestion: OCR fields are shown as "extracted, needs verification" until an official confirms them, and summaries are labelled.

| Endpoint | What it does |
| --- | --- |
| `POST /ai/ocr` | Reads a certificate (form fields `file`, `doc_type`, `institution`, `today`). Returns the shared `OcrResult`: engine, guessed document type, and fields with a confidence each (valid-till date, lessor, survey number, issuing authority, premises) |
| `POST /ai/classify` | Guesses what kind of document a file is |
| `POST /ai/summarize` | Two to four short paragraphs about a case for officials, written by Claude from the facts the API sends |
| `GET /health` | Which OCR engine and LLM are active |

**Reading files.** A PDF's own text layer is used first (digitally issued certificates need no OCR). Scans and photos go through Tesseract, or PaddleOCR when the image is built with `INSTALL_PADDLE=1` (large download). If nothing is readable, the date in the file name is used, with lower confidence.

**Summaries.** Claude (`LLM_MODEL`, default `claude-opus-5-5`, low effort, JSON output) with Anthropic's server-side refusal fallback. With no `ANTHROPIC_API_KEY`, or if the call fails or is declined, the service returns the cached template built from the same facts, with `source: "CACHED"`. The API also falls back on its own if this service is down, so the demo never depends on the venue's network.

## Run locally

From the repo root (works on Windows, macOS and Linux; needs Python 3.10+, 3.12 recommended):

```bash
pnpm ai:setup     # creates apps/ai-service/.venv and installs requirements
pnpm dev:ai       # http://localhost:8000, docs at /ai/docs, reloads on save
pnpm test:ai
```

Tesseract is optional locally (install it and put `tesseract` on PATH to read scans, or set `TESSERACT_CMD` to the full path of `tesseract.exe`). On Windows: `winget install UB-Mannheim.TesseractOCR`. Pages in Hindi or Tamil are detected by script and read with `hin+eng` or `tam+eng` when those language packs are installed (`OCR_LANGS` forces a choice, e.g. `eng+hin`). The Docker image includes it.
