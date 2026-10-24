"""From raw text to the fields an official verifies (packages/shared OcrResult)."""

from __future__ import annotations

import re
from datetime import date, timedelta

from .dates import issue_date, validity_date
from .engines import Extracted

DOC_TYPE_LABEL = {
    "LEASE_DEED": "Land lease deed",
    "FIRE_NOC": "Fire NOC",
    "BUILDING_COMPLETION": "Building completion certificate",
    "AFFIDAVIT": "Affidavit (Appendix 13)",
    "AUDITED_ACCOUNTS": "Audited accounts",
    "EVIDENCE": "Evidence",
    "EVC_REPORT": "EVC visit report",
    "OTHER": "Other document",
}
DOC_TYPES = tuple(DOC_TYPE_LABEL)
EXPIRING = {"LEASE_DEED", "FIRE_NOC", "BUILDING_COMPLETION"}
DEFAULT_YEARS = {"LEASE_DEED": 30, "BUILDING_COMPLETION": 5, "FIRE_NOC": 1}
DEFAULT_ISSUER = {"FIRE_NOC": "State Fire & Rescue Services", "BUILDING_COMPLETION": "Municipal Corporation"}

# Keyword scores for guessing what a document is.
# English, then Hindi, then Tamil wording for each kind of certificate.
_CLUES = {
    "LEASE_DEED": [r"lease\s*deed", r"\blessor\b", r"\blessee\b", r"deed\s*of\s*lease", r"पट्टा\s*विलेख", r"पट्टादाता", r"குத்தகை"],
    "FIRE_NOC": [r"fire", r"no\s*objection", r"\bnoc\b", r"fire\s*(and|&)\s*rescue", r"अग्नि", r"अनापत्ति", r"अग्निशमन", r"தீ\s", r"தடையில்லா", r"தீயணைப்பு"],
    "BUILDING_COMPLETION": [r"completion\s*certificate", r"occupancy", r"building\s*completion", r"पूर्णता\s*प्रमाण", r"अधिभोग", r"கட்டிட\s*நிறைவு", r"குடியிருப்பு\s*சான்று"],
    "AFFIDAVIT": [r"affidavit", r"appendix\s*13", r"notar", r"शपथ\s*पत्र", r"हलफनामा", r"உறுதிமொழி\s*பத்திரம்", r"பிரமாண\s*பத்திரம்"],
    "AUDITED_ACCOUNTS": [r"audited", r"balance\s*sheet", r"chartered\s*accountant", r"income\s*(and|&)\s*expenditure", r"लेखा\s*परीक्षित", r"तुलन\s*पत्र", r"தணிக்கை", r"இருப்புநிலை"],
}

# Labels printed before a value, in English, Hindi and Tamil.
_ISSUER = [r"issued\s*by", r"issuing\s*authority", r"जारीकर्ता(?:\s*प्राधिकारी)?", r"द्वारा\s*जारी", r"வழங்கியவர்", r"வழங்கும்\s*அதிகாரி"]
_PREMISES = [r"premises", r"name\s*of\s*(?:the\s*)?(?:institution|building)", r"परिसर", r"संस्थान\s*का\s*नाम", r"வளாகம்", r"நிறுவனத்தின்\s*பெயர்"]
_LESSOR = [r"lessor", r"पट्टादाता", r"குத்தகை\s*(?:கொடுப்பவர்|அளிப்பவர்)"]


def _first_line_after(text: str, labels: list[str]) -> str | None:
    for label in labels:
        if (v := _line_after(text, label)):
            return v
    return None


def classify(text: str, declared: str | None = None) -> tuple[str, float]:
    """Best guess of the document type from its text. The declared type wins ties."""
    s = text.lower()
    scores = {t: sum(1 for c in clues if re.search(c, s)) for t, clues in _CLUES.items()}
    best = max(scores, key=lambda t: (scores[t], t == declared))
    if scores[best] == 0:
        return (declared or "OTHER"), 0.5
    if declared and scores.get(declared, 0) == scores[best]:
        best = declared
    return best, min(0.99, 0.6 + 0.13 * scores[best])


def _line_after(text: str, label: str) -> str | None:
    m = re.search(rf"{label}\s*[:\-–]?\s*(.+)", text, re.I)
    if not m:
        return None
    value = m.group(1).strip().split("\n")[0].strip(" .,;।")
    return value[:120] or None


def _field(key: str, label: str, value: str, confidence: float) -> dict:
    return {"key": key, "label": label, "value": value, "confidence": round(max(0.0, min(1.0, confidence)), 2)}


def build_result(ex: Extracted, filename: str, doc_type: str, institution: str, today: date) -> dict:
    # Text first; the file name is the last resort ("fire_noc_valid_2027-03-31.pdf").
    text = ex.text
    base = ex.confidence if ex.text.strip() else 0.0
    guess, guess_conf = classify(f"{text}\n{filename}", doc_type)

    fields = [_field("documentTitle", "Document", DOC_TYPE_LABEL.get(doc_type, doc_type), max(base, guess_conf if guess == doc_type else 0.6))]

    if doc_type == "LEASE_DEED":
        lessor = _first_line_after(text, _LESSOR)
        fields.append(_field("lessor", "Lessor", lessor or "Not found - check the deed", base if lessor else 0.3))
        survey = re.search(r"survey\s*(?:no\.?|number)\s*[:\-]?\s*([\w/\-]+)", text, re.I)
        if survey:
            fields.append(_field("surveyNo", "Survey no.", survey.group(1), base))
    if doc_type in ("FIRE_NOC", "BUILDING_COMPLETION"):
        issuer = _first_line_after(text, _ISSUER)
        fields.append(_field("issuedBy", "Issued by", issuer or DEFAULT_ISSUER[doc_type], base if issuer else 0.5))
        premises = _first_line_after(text, _PREMISES)
        fields.append(_field("premises", "Premises", premises or institution, base if premises else 0.6))

    if doc_type in EXPIRING:
        until, how = validity_date(text, today)
        if until is not None:
            conf = base if how == "cue" else base * 0.85
        else:
            until, how = validity_date(filename, today)
            conf = 0.9 if until is not None else 0.4
        if until is None:
            until = today + timedelta(days=round(365.25 * DEFAULT_YEARS[doc_type]) - 1)
        fields.append(_field("validUntil", "Valid till", until.isoformat(), conf))
    else:
        dated = issue_date(text) or issue_date(filename)
        fields.append(_field("documentDate", "Dated", (dated or today).isoformat(), base if dated else 0.4))

    engine = ex.engine if ex.text.strip() else "MOCK"
    return {
        "engine": engine,
        "docTypeGuess": guess,
        "confidence": round(min(f["confidence"] for f in fields), 2),
        "fields": fields,
        "qr": ex.qr,
    }
