import { auditHashInput, canonicalJson, GENESIS_HASH } from "@flowpilot/shared";
import { describe, expect, it } from "vitest";
import { AuditService, sha256 } from "../../src/modules/audit/audit.service";
import type { ClockService } from "../../src/modules/clock/clock.service";

/** Builds a valid chain the way AuditService.write does, as rows the verifier reads. */
function chain(entries: { action: string; after: unknown }[]) {
  let prevHash = GENESIS_HASH;
  return entries.map((e, i) => {
    const createdAt = new Date(Date.UTC(2026, 9, 1, 9, i)).toISOString();
    const row = { seq: i + 1, actorId: "u-head", action: e.action, entityId: "a-1", after: e.after, prevHash, createdAt: new Date(createdAt), hash: "" };
    row.hash = sha256(auditHashInput({ prevHash, seq: row.seq, actorId: row.actorId, action: row.action, entityId: row.entityId, after: e.after, createdAt }));
    prevHash = row.hash;
    return row;
  });
}

/** Just enough of Prisma for verify(): auditLog.findMany with a seq cursor. */
function fakeDb(rows: ReturnType<typeof chain>) {
  return {
    auditLog: {
      findMany: async ({ where, take }: { where: { seq: { gt: number } }; take: number }) => rows.filter((r) => r.seq > where.seq.gt).slice(0, take),
    },
  } as never;
}

const service = new AuditService({ nowIso: () => new Date().toISOString() } as ClockService);

describe("audit hash chain", () => {
  it("hashes JSON the same way whatever the key order (JSONB reorders keys)", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(canonicalJson({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  });

  it("verifies an untouched chain", async () => {
    const rows = chain([
      { action: "APPLICATION_SUBMITTED", after: { appNo: "APP-26-SR-01407" } },
      { action: "DECISION_RECORDED", after: { outcome: "APPROVED", reason: "All documents in order." } },
    ]);
    expect(await service.verify(fakeDb(rows))).toEqual({ ok: true, checked: 2, firstBrokenSeq: null });
  });

  it("finds the first row edited behind its back", async () => {
    const rows = chain([
      { action: "APPLICATION_SUBMITTED", after: { appNo: "APP-26-SR-01407" } },
      { action: "DECISION_RECORDED", after: { outcome: "APPROVED", reason: "All documents in order." } },
      { action: "UNDERTAKING_VERIFIED", after: { status: "VERIFIED" } },
    ]);
    rows[1].after = { outcome: "APPROVED", reason: "Edited quietly after the fact" };
    expect(await service.verify(fakeDb(rows))).toEqual({ ok: false, checked: 2, firstBrokenSeq: 2 });
  });
});
