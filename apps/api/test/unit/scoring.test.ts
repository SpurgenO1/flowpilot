import { describe, expect, it } from "vitest";
import { bandFor, compliance, delayRisk, openCaseCount } from "../../src/modules/scoring/scoring";
import { app, institutions, world } from "./fixtures";

describe("compliance score = 100 − 10·overdue undertakings − 15·expired documents − 5·late submissions", () => {
  it("counts late submissions", () => {
    const w = world();
    const godavari = compliance(w, institutions[1]);
    expect(godavari.score).toBe(55);
    expect(godavari.rag).toBe("AMBER");
  });

  it("an overdue undertaking takes 10 more and turns Godavari red", () => {
    const w = world({
      undertakings: [
        { id: "un-1", applicationId: "a-1", institutionId: "i-godavari", conditionText: "Add 1,000 library titles", dueDate: "2026-10-01", status: "OVERDUE", evidenceDocumentId: null, verifiedBy: null, verifiedAt: null, rejectionReason: null },
      ],
    });
    const c = compliance(w, institutions[1]);
    expect(c.score).toBe(45);
    expect(c.rag).toBe("RED");
    expect(c.deductions.find((d) => d.label === "Overdue undertakings")).toMatchObject({ count: 1, points: 10 });
  });

  it("an expired current document takes 15", () => {
    const w = world({
      documents: [{ id: "d-1", institutionId: "i-kaveri", applicationId: null, undertakingId: null, docType: "LEASE_DEED", fileName: "lease.pdf", fileKey: "k", sha256: "x", ocrData: null, uploadedAt: "2025-01-01T00:00:00.000Z", uploadedBy: "u-kaveri", verifiedBy: "u-rd", verifiedAt: "2025-01-03T00:00:00.000Z", review: null, rejectedBy: null, rejectedAt: null, rejectReason: null, referredBy: null, referredAt: null, referReason: null, purgedAt: null }],
      documentValidity: [{ id: "v-1", documentId: "d-1", validFrom: "2025-01-01", validUntil: "2026-10-01", status: "EXPIRED", renewsDocumentId: null }],
    });
    expect(compliance(w, institutions[0]).score).toBe(100 - 15 - 15);
  });
});

describe("delay risk = 40·ageing + 20·workload + 20·blocker + 20·region", () => {
  it("adds up its four factors and caps ageing at the SLA", () => {
    const w = world();
    const risk = delayRisk(w, w.applications[0]);
    expect(risk.factors.map((f) => f.key)).toEqual(["ageing", "workload", "blocker", "region"]);
    expect(risk.factors[0]).toMatchObject({ ratio: 1, points: 40 });
    expect(risk.score).toBe(risk.factors.reduce((s, f) => s + f.points, 0));
  });

  it("is zero for closed cases and pauses ageing while returned", () => {
    const w = world({ applications: [app({ status: "APPROVED", currentStage: null })] });
    expect(delayRisk(w, w.applications[0]).score).toBe(0);
    const r = world({ applications: [app({ status: "RETURNED" })] });
    expect(delayRisk(r, r.applications[0]).factors[0].points).toBe(0);
  });

  it("bands use the editable thresholds", () => {
    const w = world();
    expect(bandFor(w, 70)).toBe("HIGH");
    expect(bandFor(w, 40)).toBe("MEDIUM");
    expect(bandFor(w, 39)).toBe("LOW");
  });

  it("counts only active cases as workload", () => {
    const w = world({ applications: [app(), app({ id: "a-2", status: "APPROVED", currentStage: null })] });
    expect(openCaseCount(w, "u-ananya")).toBe(1);
  });
});
