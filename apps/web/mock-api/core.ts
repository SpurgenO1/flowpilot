import { createHash } from "node:crypto";
import { auditHashInput, DAY_MS, GENESIS_HASH, type EntityType } from "@flowpilot/shared";
import type { Db, UserRow } from "./db";

/* ── HttpError: the NestJS exception filter shape ─────────────────── */

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`, "NOT_FOUND");
export const forbidden = (message = "Your role cannot do this") => new HttpError(403, message, "FORBIDDEN");
export const conflict = (message: string, code = "CONFLICT", details?: unknown) => new HttpError(409, message, code, details);

/* ── ClockService: all time comes from here, never new Date() ─────── */

export function offsetDays(db: Db) {
  return db.scoreSettings.find((s) => s.key === "clock_offset_days")?.value ?? 0;
}

export function now(db: Db): Date {
  if (db.clockOverride !== null) return new Date(db.clockOverride);
  return new Date(Date.now() + offsetDays(db) * DAY_MS);
}

export const nowIso = (db: Db) => now(db).toISOString();
export const today = (db: Db) => nowIso(db).slice(0, 10);

export function addDays(iso: string, days: number) {
  return new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();
}

export function addDaysDate(isoDate: string, days: number) {
  return addDays(`${isoDate.slice(0, 10)}T00:00:00.000Z`, days).slice(0, 10);
}

/** Whole calendar days from a to b (UTC dates). */
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / DAY_MS);
}

export function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/* ── Settings ─────────────────────────────────────────── */

export function setting(db: Db, key: string, fallback = 0) {
  return db.scoreSettings.find((s) => s.key === key)?.value ?? fallback;
}

/* ── Audit chain: every write calls this in the same "transaction" ─── */

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

export function writeAudit(
  db: Db,
  e: { actor: UserRow | null; action: string; entityType: EntityType; entityId: string; before?: unknown; after?: unknown },
) {
  const prev = db.auditLogs[db.auditLogs.length - 1];
  const seq = (prev?.seq ?? 0) + 1;
  const prevHash = prev?.hash ?? GENESIS_HASH;
  const createdAt = nowIso(db);
  const after = e.after ?? null;
  const actorId = e.actor?.id ?? null;
  const hash = sha256(auditHashInput({ prevHash, seq, actorId, action: e.action, entityId: e.entityId, after, createdAt }));
  db.auditLogs.push({ seq, actorId, action: e.action, entityType: e.entityType, entityId: e.entityId, before: e.before ?? null, after, prevHash, hash, createdAt });
}

/** GET /audit/verify — recompute every hash and every link; report the first row that does not match. */
export function verifyAudit(db: Db) {
  let prevHash = GENESIS_HASH;
  for (const row of db.auditLogs) {
    const expected = sha256(
      auditHashInput({ prevHash, seq: row.seq, actorId: row.actorId, action: row.action, entityId: row.entityId, after: row.after, createdAt: row.createdAt }),
    );
    if (row.prevHash !== prevHash || row.hash !== expected) {
      return { ok: false, checked: db.auditLogs.length, firstBrokenSeq: row.seq };
    }
    prevHash = row.hash;
  }
  return { ok: true, checked: db.auditLogs.length, firstBrokenSeq: null };
}

/* ── Lookups ─────────────────────────────────────────── */

export const userById = (db: Db, id: string | null | undefined) => (id ? db.users.find((u) => u.id === id) ?? null : null);
export const ref = (u: { id: string; name: string } | null | undefined) => (u ? { id: u.id, name: u.name } : null);
