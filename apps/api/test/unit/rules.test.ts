import { describe, expect, it } from "vitest";
import { evaluate } from "../../src/modules/blockers/rules";
import { allowedActions, canWorkStage } from "../../src/modules/workflow/permissions";
import { app, users, world } from "./fixtures";

const actor = (id: string) => users.find((u) => u.id === id)!;

describe("blocker rules", () => {
  it("an overdue undertaking blocks every case of that institution and names who must act", () => {
    const w = world({
      undertakings: [
        { id: "un-1", applicationId: "a-0", institutionId: "i-kaveri", conditionText: "Renew the Fire NOC before it lapses", dueDate: "2026-10-10", status: "OVERDUE", evidenceDocumentId: null, verifiedBy: null, verifiedAt: null, rejectionReason: null },
      ],
    });
    const hit = evaluate(w, w.applications[0]).find((h) => h.rule === "UNDERTAKING_OVERDUE");
    expect(hit?.result.severity).toBe("BLOCKING");
    expect(hit?.result.explanation).toContain("overdue by 12 days");
    expect(hit?.result.responsibleRole).toBe("INSTITUTION");
  });

  it("a stage past its SLA is a warning, not a block", () => {
    const w = world();
    const hit = evaluate(w, w.applications[0]).find((h) => h.rule === "STAGE_SLA_BREACH");
    expect(hit?.result.severity).toBe("WARNING");
    expect(hit?.result.explanation).toBe("Scrutiny at 27 days against a 15-day SLA");
  });

  it("an open deficiency blocks until the institution resubmits", () => {
    const w = world({
      applications: [app({ status: "RETURNED" })],
      deficiencies: [{ id: "df-1", applicationId: "a-1", stageCode: "SCRUTINY", reason: "Upload the notarised affidavit.", raisedBy: "u-ananya", raisedAt: "2026-10-20T09:00:00.000Z", resolvedAt: null }],
    });
    expect(evaluate(w, w.applications[0]).some((h) => h.rule === "DEFICIENCY_OPEN" && h.result.severity === "BLOCKING")).toBe(true);
  });
});

describe("who may act", () => {
  it("only the assigned scrutiny officer works the scrutiny stage", () => {
    const w = world();
    expect(canWorkStage(w, w.applications[0], actor("u-ananya"))).toBe(true);
    expect(canWorkStage(w, w.applications[0], actor("u-venkat"))).toBe(false);
    expect(canWorkStage(w, w.applications[0], actor("u-head"))).toBe(false);
  });

  it("the buttons follow the role and the case", () => {
    const w = world();
    expect(allowedActions(w, w.applications[0], actor("u-ananya"))).toEqual(expect.arrayContaining(["ADVANCE", "RETURN", "VERIFY"]));
    expect(allowedActions(w, w.applications[0], actor("u-kaveri"))).toEqual(["UPLOAD"]);
    expect(allowedActions(w, w.applications[0], actor("u-rd"))).toContain("REASSIGN");
    const decided = world({ applications: [app({ status: "DECISION_PENDING", currentStage: "DECISION", assignedTo: "u-head" })] });
    expect(allowedActions(decided, decided.applications[0], actor("u-head"))).toContain("DECIDE");
    expect(allowedActions(decided, decided.applications[0], actor("u-ananya"))).not.toContain("DECIDE");
  });
});
