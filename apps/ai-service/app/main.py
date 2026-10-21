"""FlowPilot AI service (apps/ai-service).

Called only by apps/api, never by the browser:
  POST /ai/ocr        read a certificate: engine, guessed type, fields with confidence
  POST /ai/classify   guess what kind of document a file is
  POST /ai/summarize  case summary for officials (Claude, or the cached template)
Everything it returns is a suggestion; an official verifies before it counts.
"""

from __future__ import annotations

import logging
from datetime import date

from fastapi import FastAPI, File, Form, HTTPException, UploadFile

from . import engines
from .fields import DOC_TYPES, build_result, classify
from .summarize import MODEL, CaseFacts, llm_configured, summarize

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

MAX_BYTES = 10 * 1024 * 1024

app = FastAPI(title="FlowPilot AI service", version="0.1.0", docs_url="/ai/docs", openapi_url="/ai/openapi.json")


async def _read(file: UploadFile) -> bytes:
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Files must be 10 MB or smaller")
    if not data:
        raise HTTPException(400, "The file is empty")
    return data


@app.get("/health")
def health():
    return {
        "ok": True,
        "ocr": "paddleocr" if engines._paddle() is not None else "tesseract" if engines.tesseract_available() else "text-layer only",
        "llm": MODEL if llm_configured() else "not configured (cached summaries)",
    }


@app.post("/ai/ocr")
async def ocr(
    file: UploadFile = File(...),
    doc_type: str = Form(...),
    institution: str = Form(""),
    today: date | None = Form(None),
):
    if doc_type not in DOC_TYPES:
        raise HTTPException(400, f"Unknown document type {doc_type}")
    data = await _read(file)
    extracted = engines.extract(data, file.filename or "upload")
    # "today" comes from the API's simulated clock, so validity is judged on the demo's date
    return build_result(extracted, file.filename or "upload", doc_type, institution, today or date.today())


@app.post("/ai/classify")
async def classify_file(file: UploadFile = File(...)):
    data = await _read(file)
    extracted = engines.extract(data, file.filename or "upload")
    doc_type, confidence = classify(f"{extracted.text}\n{file.filename or ''}")
    return {"docType": doc_type, "confidence": round(confidence, 2), "engine": extracted.engine if extracted.text.strip() else "MOCK"}


@app.post("/ai/summarize")
def summarize_case(facts: CaseFacts):
    return summarize(facts)
