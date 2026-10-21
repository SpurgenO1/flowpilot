import { beforeAll, describe, expect, it } from "vitest";

/*
  The judges' demo (docs/demo-script.md), run against a live API with
  DEMO_TOOLS=on. It rebuilds the demo world first, so run it on a demo
  database only:  pnpm --filter @flowpilot/api test:e2e
  FP_API overrides the address (default http://localhost:4000/api/v1).
*/

const BASE = process.env.FP_API ?? "http://localhost:4000/api/v1";
const PASSWORD = process.env.DEMO_PASSWORD ?? "FlowPilot@2026";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

async function call(method: string, path: string, token?: string, body?: unknown): Promise<{ status: number; body: Json }> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: string | FormData | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const text = await res.text();
  return { status: res.status, body: res.headers.get("content-type")?.includes("json") && text ? JSON.parse(text) : text };
}

const login = async (email: string) => {
  const r = await call("POST", "/auth/login", undefined, { email, password: PASSWORD });
  expect(r.status, `login ${email}`).toBe(200);
  return r.body.accessToken as string;
};

const t: Record<string, string> = {};
let app: Json;
let stuck: Json;

beforeAll(async () => {
  t.admin = await login("admin@aicte.demo");
  const reset = await call("POST", "/admin/clock/reset-demo", t.admin);
  expect(reset.status, "reset-demo needs DEMO_TOOLS=on").toBe(200);
  t.admin = await login("admin@aicte.demo");
  t.inst = await login("nodal@kaveri.demo");
  t.officer = await login("ananya.iyer@aicte.demo");
  t.rd = await login("rd.southern@aicte.demo");
  t.head = await login("head.rb@aicte.demo");
}, 180_000);

describe.sequential("FlowPilot demo, step by step", () => {
  it("1. the institution submits; the type picks the route and the least-loaded officer", async () => {
    const types = (await call("GET", "/application-types", t.inst)).body as Json[];
    const intake = types.find((x) => x.name === "Increase in Intake");
    const r = await call("POST", "/applications", t.inst, { applicationTypeId: intake.id, programme: "B.E. Civil Engineering", currentIntake: 60, proposedIntake: 120 });
    expect(r.status).toBe(201);
    app = r.body;
    expect(app.route.name).toBe("Scrutiny + EVC");
    expect(app.currentStage).toBe("SCRUTINY");
    expect(app.assignedTo.name).toBe("Ananya Iyer");
    expect(app.allowedActions).toEqual(["UPLOAD"]);
  });

  it("3. the officer returns it with a reason; the institution resubmits", async () => {
    const ret = await call("POST", `/applications/${app.id}/return`, t.officer, { reason: "Upload the approved building plan for the new civil engineering block." });
    expect(ret.status).toBe(200);
    expect(ret.body.status).toBe("RETURNED");
    expect((await call("POST", `/applications/${app.id}/advance`, t.officer, {})).status).toBe(409);
    const re = await call("POST", `/applications/${app.id}/resubmit`, t.inst, { remarks: "Plan uploaded" });
    expect(re.body.status).toBe("IN_STAGE");
    expect(re.body.blockers.map((b: Json) => b.ruleCode)).not.toContain("DEFICIENCY_OPEN");
  });

  it("4. a stuck case explains itself and refuses to move", async () => {
    const mine = (await call("GET", "/applications?mine=true", t.officer)).body.items as Json[];
    stuck = mine.find((a) => a.applicationType.name === "Increase in Intake" && a.institution.name.startsWith("Kaveri") && a.daysInStage > 20);
    const d = (await call("GET", `/applications/${stuck.id}`, t.officer)).body;
    const blocking = d.blockers.find((b: Json) => b.severity === "BLOCKING");
    expect(blocking.ruleCode).toBe("UNDERTAKING_OVERDUE");
    expect(blocking.responsibleName).toBe("Kaveri College of Engineering");
    const adv = await call("POST", `/applications/${stuck.id}/advance`, t.officer, {});
    expect(adv.status).toBe(409);
    expect(adv.body.code).toBe("BLOCKED");
  });

  it("6. a lease renewal: OCR reads the date, the officer verifies, the old lease is marked renewed", async () => {
    const docs = (await call("GET", "/documents", t.inst)).body as Json[];
    const lease = docs.find((x) => x.docType === "LEASE_DEED");
    expect(lease.validity.status).toBe("EXPIRING");
    const form = new FormData();
    form.set("docType", "LEASE_DEED");
    form.set("renewsDocumentId", lease.id);
    form.set("file", new Blob(["%PDF-1.4 renewal"], { type: "application/pdf" }), "lease_renewal_valid_till_31-03-2056.pdf");
    const up = await call("POST", "/documents", t.inst, form);
    expect(up.status).toBe(201);
    expect(up.body.ocr.fields.find((f: Json) => f.key === "validUntil").value).toBe("2056-03-31");
    const fields = up.body.ocr.fields.map((f: Json) => ({ key: f.key, value: f.value }));
    const v = await call("POST", `/documents/${up.body.id}/verify`, t.officer, { fields });
    expect(v.body.validity.status).toBe("VALID");
    const old = ((await call("GET", "/documents", t.inst)).body as Json[]).find((x) => x.id === lease.id);
    expect(old.validity.status).toBe("RENEWED");
  });

  it("5/7. advancing the clock raises escalations and moves compliance scores", async () => {
    const c7 = await call("POST", "/admin/clock/advance", t.admin, { days: 7 });
    expect(c7.status).toBe(200);
    expect(c7.body.lastJob.escalationsRaised).toBeGreaterThan(0);
    expect((await call("GET", "/notifications", t.rd)).body.unread).toBeGreaterThan(0);
    const before = ((await call("GET", "/institutions", t.head)).body as Json[]).find((i) => i.name.startsWith("Godavari"));
    expect(before.rag).toBe("AMBER");
    await call("POST", "/admin/clock/advance", t.admin, { days: 30 });
    const after = ((await call("GET", "/institutions", t.head)).body as Json[]).find((i) => i.name.startsWith("Godavari"));
    expect(after.complianceScore).toBe(before.complianceScore - 10);
    expect(after.rag).toBe("RED");
  }, 120_000);

  it("8. the admin changes an SLA rule; a ladder out of order is refused", async () => {
    const rules = (await call("GET", "/admin/sla-rules", t.admin)).body as Json[];
    const evc = rules.find((r) => r.entityType === "EVC_VISIT");
    const ok = await call("PUT", `/admin/sla-rules/${evc.id}`, t.admin, { warnBeforeDays: [2], dueDays: 7, escalationLevels: evc.escalationLevels });
    expect(ok.status).toBe(200);
    expect(ok.body.dueDays).toBe(7);
    const bad = await call("PUT", `/admin/sla-rules/${evc.id}`, t.admin, {
      warnBeforeDays: [2],
      dueDays: 7,
      escalationLevels: [
        { level: 1, afterDays: 5, notify: ["ASSIGNEE"], channels: ["IN_APP"] },
        { level: 2, afterDays: 3, notify: ["BUREAU_HEAD"], channels: ["EMAIL"] },
      ],
    });
    expect(bad.status).toBe(400);
  }, 120_000);

  it("9. an edit made directly in the database breaks the audit chain at that row", async () => {
    expect((await call("GET", "/audit/verify", t.head)).body.ok).toBe(true);
    const { tamperedSeq } = (await call("POST", "/audit/dev/tamper", t.admin)).body;
    const v = (await call("GET", "/audit/verify", t.head)).body;
    expect(v.ok).toBe(false);
    expect(v.firstBrokenSeq).toBe(tamperedSeq);
  });

  it("roles hold: officers cannot move the clock, admins cannot decide", async () => {
    expect((await call("POST", "/admin/clock/advance", t.officer, { days: 1 })).status).toBe(403);
    expect((await call("POST", `/applications/${stuck.id}/decision`, t.admin, { outcome: "APPROVED", reason: "just approve it now" })).status).toBe(403);
  });
});
