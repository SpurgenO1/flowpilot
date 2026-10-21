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

/**
 * JSON with keys sorted at every level. PostgreSQL JSONB does not keep key
 * order, so the hash must not depend on it.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`)
    .join(",")}}`;
}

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
  return [e.prevHash, e.seq, e.actorId ?? "SYSTEM", e.action, e.entityId, canonicalJson(e.after), e.createdAt].join("|");
}
