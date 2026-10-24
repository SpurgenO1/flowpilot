import { INSPECTED_CHECK, verificationChecksFor, type OcrResult } from "@flowpilot/shared";
import { describe, expect, it } from "vitest";
import { pdfSignature } from "../../src/modules/documents/ai.client";

const ocr = (over: Partial<OcrResult> = {}): OcrResult => ({
  engine: "TESSERACT",
  docTypeGuess: "FIRE_NOC",
  confidence: 0.95,
  fields: [{ key: "validUntil", label: "Valid till", value: "2027-03-31", confidence: 0.95 }],
  ...over,
});

const checks = (o: OcrResult | null, referred = false) => verificationChecksFor({ docType: "FIRE_NOC", fileName: "fire_noc.pdf", ocr: o, referred });

describe("what an officer must check before verifying", () => {
  it("a reading the OCR was unsure of becomes its own check", () => {
    const c = checks(ocr({ fields: [{ key: "validUntil", label: "Valid till", value: "2027-03-31", confidence: 0.62 }] }));
    expect(c.some((x) => x.includes("unsure of “Valid till” (62%)"))).toBe(true);
    expect(checks(ocr()).some((x) => x.includes("unsure"))).toBe(false);
  });

  it("a file the OCR could not read must be typed from the document", () => {
    expect(checks(ocr({ engine: "MOCK" })).some((x) => x.includes("could not read this file"))).toBe(true);
  });

  it("the OCR disagreeing about what the document is has to be resolved", () => {
    expect(checks(ocr({ docTypeGuess: "LEASE_DEED" })).some((x) => x.includes("reads like a land lease deed"))).toBe(true);
  });

  it("a QR code to an approved portal is checked there; other QR codes are not trusted", () => {
    expect(checks(ocr({ qr: ["https://tnfrs.tn.gov.in/verify/NOC-1182"] })).some((x) => x.includes("on tnfrs.tn.gov.in"))).toBe(true);
    const untrusted = checks(ocr({ qr: ["https://fake-noc.example.com/ok"] }));
    expect(untrusted.some((x) => x.includes("fake-noc"))).toBe(false);
    expect(untrusted.some((x) => x.includes("by hand"))).toBe(true);
  });

  it("without a portal QR, a digital signature is checked; without either, a manual check", () => {
    expect(checks(ocr({ signature: { signer: "Station Fire Officer", signedAt: "2026-08-14" } })).some((x) => x.includes("digital signature of Station Fire Officer"))).toBe(true);
    expect(checks(null).some((x) => x.includes("by hand"))).toBe(true);
  });

  it("a document sent for inspection can only be settled by what was seen on site", () => {
    expect(checks(ocr(), true)).toContain(INSPECTED_CHECK);
    expect(checks(ocr())).not.toContain(INSPECTED_CHECK);
  });
});

describe("PDF digital signature detection", () => {
  const bytes = (s: string) => new TextEncoder().encode(s);

  it("finds the signer and date in a signed PDF", () => {
    const pdf = bytes("%PDF-1.7\n5 0 obj << /Type /Sig /Filter /Adobe.PPKLite /Name (R. Kumar) /M (D:20260814103000+05'30') /ByteRange [0 840 960 4400] /Contents <3082> >> endobj");
    expect(pdfSignature(pdf)).toEqual({ signer: "R. Kumar", signedAt: "2026-08-14" });
  });

  it("an unsigned PDF or another file has none", () => {
    expect(pdfSignature(bytes("%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj"))).toBeNull();
    expect(pdfSignature(bytes("hello"))).toBeNull();
  });
});
