import { describe, expect, it } from "vitest";
import { cachedSummary, findDate, localOcr } from "../../src/modules/documents/ai.client";
import { pdfSafe } from "../../src/modules/reports/pdf";

/* What FlowPilot does when the AI service is down: read the file name, and say so. */

describe("offline reader", () => {
  it("finds dates in file names and text", () => {
    expect(findDate("land_lease_deed_valid_2056-03-31.pdf")).toBe("2056-03-31");
    expect(findDate("noc 31-03-2027")).toBe("2027-03-31");
    expect(findDate("valid till 31st March, 2031")).toBe("2031-03-31");
    expect(findDate("no date here")).toBeNull();
  });

  it("returns the shared OcrResult shape, engine MOCK", () => {
    const r = localOcr({ name: "fire_noc_valid_2027-03-31.pdf", bytes: new Uint8Array([1, 2, 3]) }, "FIRE_NOC", "Kaveri College", "2026-10-22");
    expect(r.engine).toBe("MOCK");
    expect(r.fields.find((f) => f.key === "validUntil")?.value).toBe("2027-03-31");
    expect(r.fields.every((f) => f.confidence > 0 && f.confidence <= 1)).toBe(true);
  });

  it("writes the cached case summary from the facts alone", () => {
    const p = cachedSummary({
      institution: "Kaveri College of Engineering, Tiruchirappalli",
      applicationType: "Increase in Intake",
      intake: "120 → 180",
      submittedOn: "25 Sept 2026",
      route: "Scrutiny + EVC",
      status: "IN_STAGE",
      stage: "Scrutiny",
      daysInStage: 27,
      slaDays: 15,
      decision: null,
      openIssues: ["Fire NOC undertaking overdue by 12 days."],
      documents: { total: 3, verified: 2 },
    });
    expect(p).toHaveLength(4);
    expect(p[1]).toBe("It has been at Scrutiny for 27 days against a 15-day SLA.");
  });

  it("keeps PDF text inside Helvetica's character set", () => {
    expect(pdfSafe("120 → 180 “quoted”")).toBe('120 -> 180 "quoted"');
  });
});
