from datetime import date

from app import engines
from app.engines import extract
from app.fields import build_result, classify
from tests.conftest import make_pdf

TODAY = date(2026, 10, 22)


def fields(result):
    return {f["key"]: f for f in result["fields"]}


def test_pdf_text_layer_is_read_without_ocr():
    pdf = make_pdf([
        "DEED OF LEASE",
        "Lessor: Sri Kaveri Educational Trust",
        "Lessee: Kaveri College of Engineering",
        "Survey No. 412/3B, Tiruchirappalli",
        "Executed on 01-04-2026. This lease is valid till 31st March, 2056.",
    ])
    ex = extract(pdf, "lease.pdf")
    assert ex.engine == "TEXT_LAYER"
    result = build_result(ex, "lease.pdf", "LEASE_DEED", "Kaveri College of Engineering", TODAY)
    f = fields(result)
    assert result["engine"] == "TEXT_LAYER"
    assert result["docTypeGuess"] == "LEASE_DEED"
    assert f["validUntil"]["value"] == "2056-03-31"
    assert f["lessor"]["value"] == "Sri Kaveri Educational Trust"
    assert f["surveyNo"]["value"] == "412/3B"
    assert 0 < result["confidence"] <= 1


def test_fire_noc_fields():
    text = (
        b"FIRE NO OBJECTION CERTIFICATE\n"
        b"Issued by: Tamil Nadu Fire and Rescue Services\n"
        b"Premises: Vaigai Institute of Technology\n"
        b"Date of issue 14/08/2026\n"
        b"Valid upto 13/08/2027\n"
    )
    result = build_result(extract(text, "noc.txt"), "noc.txt", "FIRE_NOC", "Vaigai Institute of Technology", TODAY)
    f = fields(result)
    assert f["issuedBy"]["value"] == "Tamil Nadu Fire and Rescue Services"
    assert f["premises"]["value"] == "Vaigai Institute of Technology"
    assert f["validUntil"]["value"] == "2027-08-13"


def test_unreadable_file_uses_the_file_name(monkeypatch):
    monkeypatch.setattr(engines, "_paddle", lambda: None)
    monkeypatch.setattr(engines, "tesseract_available", lambda: False)
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    name = "fire_noc_valid_2027-03-31.png"
    result = build_result(extract(png, name), name, "FIRE_NOC", "Kaveri", TODAY)
    assert result["engine"] == "MOCK"
    assert fields(result)["validUntil"]["value"] == "2027-03-31"
    assert fields(result)["validUntil"]["confidence"] == 0.9


def test_no_date_anywhere_gives_a_default_with_low_confidence():
    result = build_result(extract(b"Building completion certificate", "bcc.txt"), "bcc.txt", "BUILDING_COMPLETION", "Kaveri", TODAY)
    f = fields(result)
    assert f["validUntil"]["value"] == "2031-10-21"
    assert f["validUntil"]["confidence"] == 0.4


def test_classify():
    assert classify("This deed of lease between the lessor and lessee")[0] == "LEASE_DEED"
    assert classify("No Objection Certificate from the Fire and Rescue department")[0] == "FIRE_NOC"
    assert classify("nothing useful", "EVIDENCE") == ("EVIDENCE", 0.5)
