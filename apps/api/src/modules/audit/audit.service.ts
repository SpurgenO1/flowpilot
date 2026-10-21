import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { auditHashInput, GENESIS_HASH, type EntityType } from "@flowpilot/shared";
import { createHash } from "node:crypto";
import type { Db, Tx } from "../../common/prisma.service";
import { ClockService } from "../clock/clock.service";

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** JSON-safe copy (Dates → ISO strings, undefined dropped) so what we hash is exactly what JSONB stores. */
const toJson = (v: unknown) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));

/**
 * Tamper-evident audit chain (modules/audit).
 * hash = SHA-256(prev_hash + seq + actor_id + action + entity_id + after + created_at)
 */
@Injectable()
export class AuditService {
  constructor(private readonly clock: ClockService) {}

  /** Writes one entry inside the caller's transaction. An advisory lock keeps seq and the chain strictly ordered. */
  async write(tx: Tx, e: { actorId: string | null; action: string; entityType: EntityType; entityId: string; before?: unknown; after?: unknown }) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(424242)`;
    const prev = await tx.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { seq: true, hash: true } });
    const seq = (prev?.seq ?? 0) + 1;
    const prevHash = prev?.hash ?? GENESIS_HASH;
    const createdAt = this.clock.nowIso();
    const after = toJson(e.after);
    const before = toJson(e.before);
    const hash = sha256(auditHashInput({ prevHash, seq, actorId: e.actorId, action: e.action, entityId: e.entityId, after, createdAt }));
    await tx.auditLog.create({
      data: {
        seq,
        actorId: e.actorId,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        before: before === null ? Prisma.JsonNull : before,
        after: after === null ? Prisma.JsonNull : after,
        prevHash,
        hash,
        createdAt: new Date(createdAt),
      },
    });
  }

  /** GET /audit/verify — recompute every hash and link; report the first row that does not match. */
  async verify(db: Db) {
    let prevHash = GENESIS_HASH;
    let checked = 0;
    let cursor = 0;
    for (;;) {
      const rows = await db.auditLog.findMany({ where: { seq: { gt: cursor } }, orderBy: { seq: "asc" }, take: 1000 });
      if (!rows.length) break;
      for (const r of rows) {
        const expected = sha256(
          auditHashInput({ prevHash, seq: r.seq, actorId: r.actorId, action: r.action, entityId: r.entityId, after: r.after, createdAt: r.createdAt.toISOString() }),
        );
        checked++;
        if (r.prevHash !== prevHash || r.hash !== expected) return { ok: false, checked, firstBrokenSeq: r.seq };
        prevHash = r.hash;
        cursor = r.seq;
      }
    }
    return { ok: true, checked, firstBrokenSeq: null };
  }
}
