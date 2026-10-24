"""Getting text out of an uploaded file.

Order of preference:
1. A PDF's own text layer (digitally issued certificates) - exact, no OCR.
2. OCR on page images: PaddleOCR when installed (INSTALL_PADDLE=1 image),
   otherwise Tesseract. Scans are cleaned first (see prepare).
3. Nothing readable: empty text; the caller falls back to the file name.

Text from every route goes through clean_text, and any QR codes on the pages
are decoded so an official can check the document on the issuer's portal.
"""

from __future__ import annotations

import io
import logging
import os
import re
import shutil
import unicodedata
from dataclasses import dataclass, field
from functools import lru_cache

log = logging.getLogger("ai.ocr")

MAX_PDF_PAGES = 4


@dataclass
class Extracted:
    text: str
    engine: str  # PADDLEOCR | TESSERACT | TEXT_LAYER | MOCK
    confidence: float
    qr: list[str] = field(default_factory=list)


_PUNCTUATION = str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " "})

_DIGIT_LOOKALIKES = str.maketrans({"O": "0", "o": "0", "l": "1", "I": "1", "|": "1"})
# 31/03/2056, 31.03.2056, 31-03-2056 with some digits misread as letters
_DATE_LIKE = re.compile(r"(?<![A-Za-z])[\dOolI|]{1,4}(?:[/.\-][\dOolI|]{1,4}){2}(?![A-Za-z])")


def clean_text(text: str) -> str:
    """Undo the usual OCR noise before fields are read: odd Unicode, ragged spacing, letters read inside numbers."""
    # Tamil and Hindi output carries zero-width non-joiners that would stop labels matching
    t = unicodedata.normalize("NFKC", text).translate(_PUNCTUATION).replace("\u200c", "")
    t = _DATE_LIKE.sub(lambda m: m.group(0).translate(_DIGIT_LOOKALIKES) if len(re.findall(r"\d", m.group(0))) >= 2 else m.group(0), t)  # 3l/O3/2O56 -> 31/03/2056
    t = re.sub(r"(?<=\d)[Oo](?=\d)", "0", t)  # 2O26 -> 2026
    t = re.sub(r"(?<=\d)[lI|](?=\d)", "1", t)
    t = re.sub(r"[ \t]+", " ", t)
    return "\n".join(line.strip() for line in t.splitlines() if line.strip())


def prepare(image):
    """Clean a scan before OCR: upright, grey, even contrast, speckles removed, small scans enlarged."""
    from PIL import Image, ImageFilter, ImageOps

    img = ImageOps.exif_transpose(image).convert("L")
    if img.width < 1600:
        img = img.resize((1600, round(img.height * 1600 / img.width)), Image.LANCZOS)
    img = ImageOps.autocontrast(img, cutoff=1)
    return img.filter(ImageFilter.MedianFilter(3))


def find_qr(images) -> list[str]:
    """Text of every QR code on the pages (verification links on government certificates). Needs OpenCV."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        return []
    found: list[str] = []
    detector = cv2.QRCodeDetector()
    for image in images:
        try:
            ok, texts, _points, _ = detector.detectAndDecodeMulti(np.array(image.convert("RGB")))
        except cv2.error:
            continue
        if ok:
            found += [t for t in texts if t and t not in found]
    return found[:5]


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


def pdf_images(data: bytes, pages: int = MAX_PDF_PAGES, dpi: int = 300) -> list:
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(data)
    try:
        return [pdf[i].render(scale=dpi / 72).to_pil() for i in range(min(len(pdf), pages))]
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
    # TESSERACT_CMD: the full path when tesseract is not on PATH (e.g. D:\Tesseract-OCR\tesseract.exe)
    cmd = os.environ.get("TESSERACT_CMD") or shutil.which("tesseract")
    if not cmd or not os.path.exists(cmd):
        return False
    try:
        import pytesseract

        pytesseract.pytesseract.tesseract_cmd = cmd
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


# Tesseract's script detection (osd) -> the languages to read that page with. English always rides
# along: Indian certificates mix scripts (English headings, numbers, names in roman letters).
_SCRIPT_LANGS = {"Devanagari": "hin+eng", "Tamil": "tam+eng"}


@lru_cache(maxsize=1)
def tesseract_langs() -> frozenset[str]:
    import pytesseract

    try:
        return frozenset(pytesseract.get_languages(config=""))
    except Exception:
        return frozenset({"eng"})


def page_langs(image) -> str:
    """eng, hin+eng or tam+eng, from the script Tesseract sees on the page (OCR_LANGS overrides)."""
    if os.environ.get("OCR_LANGS"):
        return os.environ["OCR_LANGS"]
    import pytesseract

    installed = tesseract_langs()
    if "osd" not in installed:
        return "eng"
    try:
        script = pytesseract.image_to_osd(image, config="--psm 0", output_type=pytesseract.Output.DICT).get("script")
    except Exception:  # too little text to tell: the common case is English
        return "eng"
    langs = _SCRIPT_LANGS.get(script, "eng")
    return langs if all(l in installed for l in langs.split("+")) else "eng"


_NUMERIC_DATE = re.compile(r"\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}")


def _dates_from(english: str, text: str) -> str:
    """The Hindi and Tamil models misread Latin digits (14/08 comes out as 4/08); the English
    model reads them well. When both found the same number of dates, take the English digits."""
    ours, theirs = _NUMERIC_DATE.findall(text), _NUMERIC_DATE.findall(english)
    if not ours or len(ours) != len(theirs):
        return text
    it = iter(theirs)
    return _NUMERIC_DATE.sub(lambda _m: next(it), text)


def _tesseract_read(image) -> tuple[str, list[float]]:
    import pytesseract

    grey = image.convert("L")
    lang = page_langs(grey)
    data = pytesseract.image_to_data(grey, lang=lang, output_type=pytesseract.Output.DICT)
    scores = [float(c) / 100 for c, w in zip(data["conf"], data["text"]) if w.strip() and float(c) >= 0]
    text = pytesseract.image_to_string(grey, lang=lang)
    if lang != "eng":
        text = _dates_from(pytesseract.image_to_string(grey, lang="eng"), text)
    log.info("tesseract read a page as %s", lang)
    return text, scores


def ocr_images(images) -> Extracted:
    paddle = _paddle()
    if paddle is None and not tesseract_available():
        return Extracted("", "MOCK", 0.0)
    texts: list[str] = []
    scores: list[float] = []
    for image in images:
        image = prepare(image)
        t, s = _paddle_read(paddle, image) if paddle is not None else _tesseract_read(image)
        texts.append(t)
        scores += s
    conf = sum(scores) / len(scores) if scores else 0.0
    return Extracted(clean_text("\n".join(texts)), "PADDLEOCR" if paddle is not None else "TESSERACT", round(conf, 2))


def extract(data: bytes, filename: str) -> Extracted:
    kind = kind_of(data, filename)
    if kind == "pdf":
        text = clean_text(pdf_text(data))
        digital = len(text) >= 20
        try:
            # a digital PDF only needs pictures for its QR codes; a scan needs them for OCR too
            images = pdf_images(data, pages=2, dpi=200) if digital else pdf_images(data)
        except Exception as e:
            log.warning("could not render PDF: %s", e)
            images = []
        if digital:
            return Extracted(text, "TEXT_LAYER", 0.97, find_qr(images))
        if not images:
            return Extracted("", "MOCK", 0.0)
        ex = ocr_images(images)
        ex.qr = find_qr(images)
        return ex
    if kind == "image":
        from PIL import Image

        try:
            image = Image.open(io.BytesIO(data))
            ex = ocr_images([image])
            ex.qr = find_qr([image])
            return ex
        except Exception as e:
            log.warning("could not open image: %s", e)
            return Extracted("", "MOCK", 0.0)
    return Extracted(clean_text(data[:20000].decode("utf-8", errors="ignore")), "TEXT_LAYER", 0.97)
