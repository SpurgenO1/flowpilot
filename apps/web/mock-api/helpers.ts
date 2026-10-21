import { EXPIRING_DOC_TYPES, type ApplicationStatus, type DocValidityStatus, type StageCode } from "@flowpilot/shared";
import { daysBetween, nowIso, setting, today } from "./core";
import type { ApplicationRow, Db, DocumentRow, DocumentValidityRow, UserRow } from "./db";

export const ACTIVE_STATUSES: ApplicationStatus[] = ["IN_STAGE", "RETURNED", "DECISION_PENDING"];
export const isActive = (a: ApplicationRow) => ACTIVE_STATUSES.includes(a.status);

export const institutionOf = (db: Db, id: string) => db.institutions.find((i) => i.id === id)!;
export const regionOf = (db: Db, id: string) => db.regions.find((r) => r.id === id)!;
export const routeOf = (db: Db, app: ApplicationRow) => db.routeTemplates.find((r) => r.id === app.routeTemplateId)!;
export const typeOf = (db: Db, app: ApplicationRow) => db.applicationTypes.find((t) => t.id === app.applicationTypeId)!;

export function stageDef(db: Db, app: ApplicationRow, code: StageCode | null = app.currentStage) {
  return code ? routeOf(db, app).stages.find((s) => s.code === code) ?? null : null;
}

export function daysInStage(db: Db, app: ApplicationRow) {
  return app.stageEnteredAt && isActive(app) ? daysBetween(app.stageEnteredAt, nowIso(db)) : null;
}

/** The newest EVC visit for an application. */
export const visitOf = (db: Db, appId: string) => [...db.evcVisits].reverse().find((v) => v.applicationId === appId) ?? null;

export const validityOf = (db: Db, documentId: string) => db.documentValidity.find((v) => v.documentId === documentId) ?? null;

/** Status a validity row should have today. EXPIRING = inside the widest warning window. */
export function validityStatus(db: Db, v: DocumentValidityRow): DocValidityStatus {
  if (v.status === "RENEWED") return "RENEWED";
  if (!v.validUntil) return "VALID";
  const left = daysBetween(today(db), v.validUntil);
  const rule = db.slaRules.find((r) => r.entityType === "DOCUMENT");
  const window = Math.max(...(rule?.warnBeforeDays ?? [90]));
  if (left < 0) return "EXPIRED";
  if (left <= window) return "EXPIRING";
  return "VALID";
}

/** Verified, tracked documents of an institution that have not been superseded by a verified renewal. */
export function currentDocuments(db: Db, institutionId: string): { doc: DocumentRow; validity: DocumentValidityRow }[] {
  return db.documents
    .filter((d) => d.institutionId === institutionId && EXPIRING_DOC_TYPES.includes(d.docType) && d.verifiedAt)
    .map((doc) => ({ doc, validity: validityOf(db, doc.id)! }))
    .filter((x) => x.validity && x.validity.status !== "RENEWED");
}

export const pendingRenewal = (db: Db, documentId: string) =>
  db.documentValidity.find((v) => v.renewsDocumentId === documentId && !db.documents.find((d) => d.id === v.documentId)?.verifiedAt) ?? null;

/* ── Scope (ScopeGuard) ─────────────────────────────────────────── */

export function visitIncludes(db: Db, appId: string, user: UserRow) {
  return db.evcVisits.some((v) => v.applicationId === appId && v.members.includes(user.name));
}

/** Can this user read this application at all? */
export function inScope(db: Db, user: UserRow, app: ApplicationRow) {
  switch (user.role) {
    case "INSTITUTION":
      return app.institutionId === user.institutionId;
    case "SCRUTINY_OFFICER":
    case "REGIONAL_OFFICER":
      return app.regionId === user.regionId;
    case "EVC_MEMBER":
      return visitIncludes(db, app.id, user);
    case "COMMITTEE_MEMBER":
      return routeOf(db, app).stages.some((s) => s.code === "SAC_SHC") && db.stageHistory.some((h) => h.applicationId === app.id && h.stageCode === "SAC_SHC");
    default:
      return true;
  }
}

/** Narrower "my work" scope used for queues and dashboards (blueprint: own cases / own region / own visits / own hearings). */
export function inDeskScope(db: Db, user: UserRow, app: ApplicationRow) {
  if (user.role === "SCRUTINY_OFFICER") return app.assignedTo === user.id;
  if (user.role === "COMMITTEE_MEMBER") return inScope(db, user, app) && (app.assignedTo === user.id || app.currentStage !== "SAC_SHC");
  return inScope(db, user, app);
}

export function scopeLabel(db: Db, user: UserRow) {
  if (user.role === "INSTITUTION") return db.institutions.find((i) => i.id === user.institutionId)?.name ?? "Your institution";
  if (user.regionId) return `${regionOf(db, user.regionId).name} Region`;
  if (user.role === "EVC_MEMBER") return "Your visits";
  if (user.role === "COMMITTEE_MEMBER") return "Your hearings";
  return "All regions";
}

export const riskWeight = (db: Db, key: string) => setting(db, `risk.weight.${key}`);
