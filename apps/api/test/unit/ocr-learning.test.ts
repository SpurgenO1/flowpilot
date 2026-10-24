import { applyOcrLearning, learnedCorrections, OCR_DOUBT_BELOW, type OcrFeedbackRow, type OcrResult } from "@flowpilot/shared";
import { describe, expect, it } from "vitest";

const row = (over: Partial<OcrFeedbackRow>): OcrFeedbackRow => ({
  docType: "FIRE_NOC",
  engine: "TESSERACT",
  fieldKey: "issuedBy",
  rawValue: "Tamilnadu Fire & Rescue",
  shownValue: "Tamilnadu Fire & Rescue",
  finalValue: "Tamil Nadu Fire and Rescue Services",
  ignored: false,
  ...over,
});

const read = (issuedBy: string, confidence = 0.95): OcrResult => ({
  engine: "TESSERACT",
  docTypeGuess: "FIRE_NOC",
  confidence,
  fields: [
    { key: "issuedBy", label: "Issued by", value: issuedBy, confidence },
    { key: "validUntil", label: "Valid till", value: "2027-03-31", confidence },
  ],
});

describe("the OCR learns from officers' corrections", () => {
  it("one correction is not enough; two matching ones are learned", () => {
    expect(learnedCorrections([row({})]).filter((c) => c.active)).toHaveLength(0);
    const [c] = learnedCorrections([row({}), row({})]);
    expect(c).toMatchObject({ from: "Tamilnadu Fire & Rescue", to: "Tamil Nadu Fire and Rescue Services", times: 2, active: true });
  });

  it("a learned correction is applied to a new upload, and stays flagged until it has a real record", () => {
    const out = applyOcrLearning(read("Tamilnadu  Fire & Rescue"), "FIRE_NOC", [row({}), row({})]);
    const f = out.fields.find((x) => x.key === "issuedBy")!;
    expect(f.value).toBe("Tamil Nadu Fire and Rescue Services");
    expect(f.learned).toEqual({ from: "Tamilnadu  Fire & Rescue", times: 2 });
    expect(f.confidence).toBeLessThan(OCR_DOUBT_BELOW); // 2 of 2 is not proof yet
    const many = Array.from({ length: 12 }, () => row({}));
    expect(applyOcrLearning(read("Tamilnadu Fire & Rescue"), "FIRE_NOC", many).fields[0].confidence).toBeGreaterThanOrEqual(OCR_DOUBT_BELOW);
  });

  it("officers disagreeing means nothing is learned", () => {
    const rows = [row({}), row({}), row({ finalValue: "Tamilnadu Fire & Rescue" }), row({ finalValue: "Fire Service, Chennai" })];
    expect(learnedCorrections(rows).filter((c) => c.active)).toHaveLength(0);
  });

  it("dates and the offline reader's guesses are never learned", () => {
    expect(learnedCorrections([row({ fieldKey: "validUntil", rawValue: "2027-10-23", finalValue: "2027-07-31" }), row({ fieldKey: "validUntil", rawValue: "2027-10-23", finalValue: "2027-07-31" })])).toHaveLength(0);
    expect(learnedCorrections([row({ engine: "MOCK" }), row({ engine: "MOCK" })])).toHaveLength(0);
  });

  it("an admin can switch a learned correction off", () => {
    const out = applyOcrLearning(read("Tamilnadu Fire & Rescue"), "FIRE_NOC", [row({ ignored: true }), row({ ignored: true })]);
    expect(out.fields[0].value).toBe("Tamilnadu Fire & Rescue");
    expect(out.fields[0].learned).toBeUndefined();
  });

  it("a field officers keep correcting loses the confidence the OCR claimed", () => {
    const history = Array.from({ length: 10 }, (_, i) => row({ fieldKey: "validUntil", rawValue: "2027-01-01", shownValue: "2027-01-01", finalValue: i < 4 ? "2027-02-01" : "2027-01-01" }));
    const f = applyOcrLearning(read("Some issuer"), "FIRE_NOC", history).fields.find((x) => x.key === "validUntil")!;
    expect(f.rawConfidence).toBe(0.95);
    expect(f.confidence).toBe(0.58); // (6 right + 1) / (10 + 2)
    expect(f.track).toEqual({ checked: 10, corrected: 4 });
    expect(f.confidence).toBeLessThan(OCR_DOUBT_BELOW);
  });
});
