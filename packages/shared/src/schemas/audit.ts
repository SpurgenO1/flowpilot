import { z } from "zod";
import { EntityType } from "../enums";
import { Id, IsoDateTime, Ref } from "./common";

/**
 * A row of `audit_logs`.
 * hash = SHA-256(prev_hash + seq + actor_id + action + entity_id + after + created_at)
 */
export const AuditEntry = z.object({
  seq: z.number().int().min(1),
  actor: Ref.nullable(),
  action: z.string(),
  entityType: EntityType,
  entityId: Id,
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  prevHash: z.string(),
  hash: z.string(),
  createdAt: IsoDateTime,
});
export type AuditEntry = z.infer<typeof AuditEntry>;

export const AuditVerifyResult = z.object({
  ok: z.boolean(),
  checked: z.number().int(),
  firstBrokenSeq: z.number().int().nullable(),
  verifiedAt: IsoDateTime,
});
export type AuditVerifyResult = z.infer<typeof AuditVerifyResult>;

export const GENESIS_HASH = "0".repeat(64);

/** The exact string that is hashed for an entry — the API and any verifier must agree on it. */
export function auditHashInput(e: {
  prevHash: string;
  seq: number;
  actorId: string | null;
  action: string;
  entityId: string;
  after: unknown;
  createdAt: string;
}) {
  return [e.prevHash, e.seq, e.actorId ?? "SYSTEM", e.action, e.entityId, JSON.stringify(e.after ?? null), e.createdAt].join("|");
}
