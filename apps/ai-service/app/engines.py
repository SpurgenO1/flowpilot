"""Getting text out of an uploaded file.

Order of preference:
1. A PDF's own text layer (digitally issued certificates) - exact, no OCR.
2. OCR on page images: PaddleOCR when installed (INSTALL_PADDLE=1 image),
   otherwise Tesseract.
3. Nothing readable: empty text; the caller falls back to the file name.
"""

from __future__ import annotations

import io
import logging
import os
import shutil
from dataclasses import dataclass
from functools import lru_cache

log = logging.getLogger("ai.ocr")

MAX_PDF_PAGES = 4


@dataclass
class Extracted:
    text: str
    engine: str  # PADDLEOCR | TESSERACT | TEXT_LAYER | MOCK
    confidence: float


def kind_of(data: bytes, filename: str) -> str:
    if data[:5] == b"%PDF-":
        return "pdf"
    if data[:8] == b"\x89PNG\r\n\x1a\n" or data[:3] == b"\xff\xd8\xff":
        return "image"
    if filename.lower().endswith((".png", ".jpg", ".jpeg")):
        return "image"
    return "text"


def pdf_text(data: bytes) -> str:
    from pypdf import PdfReader

    try:
        reader = PdfReader(io.BytesIO(data))
        return "\n".join((page.extract_text() or "") for page in reader.pages[:MAX_PDF_PAGES])
    except Exception as e:  # damaged or encrypted PDF: treat as a scan
        log.info("no text layer: %s", e)
        return ""


def pdf_images(data: bytes):
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(data)
    try:
        for i in range(min(len(pdf), MAX_PDF_PAGES)):
            yield pdf[i].render(scale=300 / 72).to_pil()
    finally:
        pdf.close()


@lru_cache(maxsize=1)
def _paddle():
    if os.environ.get("OCR_ENGINE", "auto") not in ("auto", "paddle"):
        return None
    try:
        from paddleocr import PaddleOCR  # optional: only in the INSTALL_PADDLE=1 image
    except ImportError:
        return None
    log.info("PaddleOCR loaded")
    return PaddleOCR(lang="en")


@lru_cache(maxsize=1)
def tesseract_available() -> bool:
    if os.environ.get("OCR_ENGINE", "auto") not in ("auto", "tesseract"):
        return False
    if not shutil.which("tesseract"):
        return False
    try:
        import pytesseract

        pytesseract.get_tesseract_version()
        return True
    except Exception:
        return False


def _paddle_read(engine, image) -> tuple[str, list[float]]:
    import numpy as np

    lines: list[str] = []
    scores: list[float] = []
    arr = np.array(image.convert("RGB"))
    if hasattr(engine, "predict"):  # PaddleOCR 3.x
        for res in engine.predict(arr):
            data = res.json.get("res", res.json) if hasattr(res, "json") else res
            lines += list(data.get("rec_texts", []))
            scores += [float(s) for s in data.get("rec_scores", [])]
    else:  # PaddleOCR 2.x
        for page in engine.ocr(arr) or []:
            for _box, (text, score) in page or []:
                lines.append(text)
                scores.append(float(score))
    return "\n".join(lines), scores


def _tesseract_read(image) -> tuple[str, list[float]]:
    import pytesseract

    data = pytesseract.image_to_data(image.convert("L"), output_type=pytesseract.Output.DICT)
    scores = [float(c) / 100 for c, w in zip(data["conf"], data["text"]) if w.strip() and float(c) >= 0]
    text = pytesseract.image_to_string(image.convert("L"))
    return text, scores


def ocr_images(images) -> Extracted:
    paddle = _paddle()
    if paddle is None and not tesseract_available():
        return Extracted("", "MOCK", 0.0)
    texts: list[str] = []
    scores: list[float] = []
    for image in images:
        t, s = _paddle_read(paddle, image) if paddle is not None else _tesseract_read(image)
        texts.append(t)
        scores += s
    conf = sum(scores) / len(scores) if scores else 0.0
    return Extracted("\n".join(texts), "PADDLEOCR" if paddle is not None else "TESSERACT", round(conf, 2))


def extract(data: bytes, filename: str) -> Extracted:
    kind = kind_of(data, filename)
    if kind == "pdf":
        text = pdf_text(data)
        if len(text.strip()) >= 20:
            return Extracted(text, "TEXT_LAYER", 0.97)
        try:
            return ocr_images(pdf_images(data))
        except Exception as e:
            log.warning("could not render PDF for OCR: %s", e)
            return Extracted("", "MOCK", 0.0)
    if kind == "image":
        from PIL import Image

        try:
            return ocr_images([Image.open(io.BytesIO(data))])
        except Exception as e:
            log.warning("could not open image: %s", e)
            return Extracted("", "MOCK", 0.0)
    return Extracted(data[:20000].decode("utf-8", errors="ignore"), "TEXT_LAYER", 0.97)
