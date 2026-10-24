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


def test_clean_text_fixes_letters_read_inside_numbers():
    raw = "Valid  till   3l/O3/2O56\n\n  Issued\u00a0by \u2013 Fire  Service  "
    assert engines.clean_text(raw) == "Valid till 31/03/2056\nIssued by - Fire Service"


def test_qr_code_on_a_certificate_is_decoded():
    import cv2
    from PIL import Image

    url = "https://tnfrs.tn.gov.in/verify/NOC-2026-1182"
    qr = cv2.QRCodeEncoder.create().encode(url)
    image = Image.fromarray(cv2.resize(qr, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST)).convert("RGB")
    assert engines.find_qr([image]) == [url]


def test_hindi_fire_noc_fields():
    text = "अग्नि अनापत्ति प्रमाण पत्र\nजारीकर्ता: उत्तर प्रदेश अग्निशमन एवं आपात सेवा\nपरिसर: गंगा इंजीनियरिंग महाविद्यालय, लखनऊ\nजारी करने की तिथि: 14/08/2026\nयह प्रमाण पत्र 31/07/2027 तक वैध है।"
    result = build_result(engines.Extracted(text, "TESSERACT", 0.9), "noc.png", "FIRE_NOC", "", TODAY)
    f = fields(result)
    assert result["docTypeGuess"] == "FIRE_NOC"
    assert f["issuedBy"]["value"] == "उत्तर प्रदेश अग्निशमन एवं आपात सेवा"
    assert f["premises"]["value"] == "गंगा इंजीनियरिंग महाविद्यालय, लखनऊ"
    assert f["validUntil"]["value"] == "2027-07-31"


def test_tamil_fire_noc_fields():
    raw = "தீ தடையில்லா சான்றிதழ்\u200c\nவழங்கியவர்\u200c: தமிழ்நாடு தீயணைப்பு மற்றும்\u200c மீட்புப்\u200c பணிகள்\u200c துறை\nவளாகம்\u200c: காவேரி பொறியியல்\u200c கல்லூரி\nஇந்த சான்றிதழ்\u200c 31/07/2027 வரை செல்லுபடியாகும்\u200c."
    result = build_result(engines.Extracted(engines.clean_text(raw), "TESSERACT", 0.9), "noc.png", "FIRE_NOC", "", TODAY)
    f = fields(result)
    assert result["docTypeGuess"] == "FIRE_NOC"
    assert f["issuedBy"]["value"] == "தமிழ்நாடு தீயணைப்பு மற்றும் மீட்புப் பணிகள் துறை"
    assert f["premises"]["value"] == "காவேரி பொறியியல் கல்லூரி"
    assert f["validUntil"]["value"] == "2027-07-31"


def test_dates_on_a_hindi_page_come_from_the_english_pass():
    hindi = "जारी करने की तिथि: 4/08/2026\nयह प्रमाण पत्र 3/07/2027 तक वैध है।"
    english = "ORT He HI fata: 14/08/2026\nUe WAM UF 31/07/2027 aw ae Bl"
    assert engines._dates_from(english, hindi) == "जारी करने की तिथि: 14/08/2026\nयह प्रमाण पत्र 31/07/2027 तक वैध है।"
    assert engines._dates_from("only 14/08/2026", hindi) == hindi  # different count: leave it alone
