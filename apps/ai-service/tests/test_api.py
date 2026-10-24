from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import make_pdf

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["ok"] is True


def test_ocr_endpoint_matches_the_shared_schema():
    pdf = make_pdf(["DEED OF LEASE", "Lessor: Trust", "valid till 31-03-2056"])
    r = client.post(
        "/ai/ocr",
        files={"file": ("lease.pdf", pdf, "application/pdf")},
        data={"doc_type": "LEASE_DEED", "institution": "Kaveri", "today": "2026-10-22"},
    )
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"engine", "docTypeGuess", "confidence", "fields", "qr"}
    assert all(set(f) == {"key", "label", "value", "confidence"} for f in body["fields"])
    assert {f["key"]: f["value"] for f in body["fields"]}["validUntil"] == "2056-03-31"


def test_ocr_rejects_unknown_type():
    r = client.post("/ai/ocr", files={"file": ("x.txt", b"hello", "text/plain")}, data={"doc_type": "PASSPORT"})
    assert r.status_code == 400


def test_classify_endpoint():
    r = client.post("/ai/classify", files={"file": ("noc.txt", b"Fire No Objection Certificate", "text/plain")})
    assert r.json()["docType"] == "FIRE_NOC"


def test_summarize_endpoint(monkeypatch):
    for k in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"):
        monkeypatch.delenv(k, raising=False)
    facts = {
        "institution": "X",
        "applicationType": "Change of Name",
        "submittedOn": "1 Oct 2026",
        "route": "Only Scrutiny",
        "status": "IN_STAGE",
        "stage": "Scrutiny",
        "daysInStage": 3,
        "slaDays": 15,
        "decision": None,
        "intake": None,
        "openIssues": [],
        "documents": {"total": 0, "verified": 0},
    }
    r = client.post("/ai/summarize", json=facts)
    assert r.status_code == 200 and r.json()["source"] == "CACHED"
