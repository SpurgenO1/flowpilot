import {
  EXPIRING_DOC_TYPES,
  istDate,
  type ApplicationStatus,
  type BlockerRule,
  type BlockerSeverity,
  type DecisionOutcome,
  type DocType,
  type DocValidityStatus,
  type EntityType,
  type EscalationStep,
  type EvcRecommendation,
  type EvcVisitStatus,
  type OcrResult,
  type Role,
  type RouteStage,
  type ScoreSetting,
  type SlaRule,
  type StageCode,
  type UndertakingStatus,
} from "@flowpilot/shared";
import { daysBetween, dateOnly, dateOnlyOrNull, iso, isoOrNull } from "./dates";
import type { Db } from "./prisma.service";

/*
  The "world": the rows the engines reason about, loaded in one go (inside the
  caller's transaction when writing). Times are ISO strings and dates are
  YYYY-MM-DD, so rule code is plain arithmetic that unit tests can drive.
*/

export interface WRegion { id: string; name: string; code: string; office: string }
export interface WUser {
  id: string; name: string; email: string; role: Role; title: string | null;
  regionId: string | null; institutionId: string | null; isActive: boolean; isDemo: boolean;
}
export interface WInstitution {
  id: string; aicteId: string; name: string; city: string; state: string; regionId: string;
  lateSubmissions12m: number; complianceScore: number;
}
export interface WRoute { id: string; code: string; name: string; version: number; isActive: boolean; stages: RouteStage[]; updatedAt: string }
export interface WType { id: string; name: string; routeTemplateId: string }
export interface WApp {
  id: string; appNo: string; institutionId: string; applicationTypeId: string; routeTemplateId: string;
  currentStage: StageCode | null; status: ApplicationStatus; regionId: string; assignedTo: string | null;
  submittedAt: string; stageEnteredAt: string | null; stageDueAt: string | null; riskScore: number;
  details: Record<string, string | number>;
  decision: { outcome: DecisionOutcome; reason: string; decidedBy: string; decidedAt: string } | null;
}
export interface WDeficiency { id: string; applicationId: string; stageCode: StageCode; reason: string; raisedBy: string; raisedAt: string; resolvedAt: string | null }
export interface WVisit {
  id: string; applicationId: string; queuedAt: string; dueBy: string; scheduledOn: string | null; members: string[];
  status: EvcVisitStatus; report: { summary: string; recommendation: EvcRecommendation } | null;
  reportDocumentId: string | null; completedAt: string | null;
}
export interface WUndertaking {
  id: string; applicationId: string; institutionId: string; conditionText: string; dueDate: string; status: UndertakingStatus;
  evidenceDocumentId: string | null; verifiedBy: string | null; verifiedAt: string | null; rejectionReason: string | null;
}
export interface WDocument {
  id: string; institutionId: string; applicationId: string | null; undertakingId: string | null; docType: DocType;
  fileName: string; fileKey: string; sha256: string; ocrData: OcrResult | null; uploadedAt: string; uploadedBy: string;
  verifiedBy: string | null; verifiedAt: string | null;
  review: { confirmed: string[]; failed: string[] } | null; rejectedBy: string | null; rejectedAt: string | null; rejectReason: string | null;
  referredBy: string | null; referredAt: string | null; referReason: string | null; purgedAt: string | null;
}
export interface WValidity { id: string; documentId: string; validFrom: string | null; validUntil: string | null; status: DocValidityStatus; renewsDocumentId: string | null }
export interface WBlocker {
  id: string; entityType: EntityType; entityId: string; applicationId: string; ruleCode: BlockerRule; explanation: string;
  responsibleRole: Role; responsibleName: string | null; nextAction: string; severity: BlockerSeverity; raisedAt: string; clearedAt: string | null;
}
export interface WEscalation {
  id: string; entityType: EntityType; entityId: string; applicationId: string | null; level: number; escalatedTo: string;
  reason: string; episode: string; raisedAt: string; resolvedAt: string | null;
}

export interface World {
  now: string;
  regions: WRegion[];
  users: WUser[];
  institutions: WInstitution[];
  routeTemplates: WRoute[];
  applicationTypes: WType[];
  slaRules: SlaRule[];
  scoreSettings: ScoreSetting[];
  applications: WApp[];
  deficiencies: WDeficiency[];
  evcVisits: WVisit[];
  undertakings: WUndertaking[];
  documents: WDocument[];
  documentValidity: WValidity[];
  /** open blockers only */
  blockers: WBlocker[];
  /** open escalations only */
  escalations: WEscalation[];
}

export async function loadWorld(db: Db, now: string): Promise<World> {
  const [regions, users, institutions, routes, types, slaRules, settings, apps, deficiencies, visits, undertakings, documents, validity, blockers, escalations] =
    await Promise.all([
      db.region.findMany({ orderBy: { code: "asc" } }),
      db.user.findMany({ orderBy: { createdAt: "asc" } }),
      db.institution.findMany({ orderBy: { createdAt: "asc" } }),
      db.routeTemplate.findMany({ include: { stages: { orderBy: { sequence: "asc" } } }, orderBy: [{ code: "asc" }, { version: "asc" }] }),
      db.applicationType.findMany({ orderBy: { createdAt: "asc" } }),
      db.slaRule.findMany({ orderBy: { createdAt: "asc" } }),
      db.scoreSetting.findMany({ orderBy: { createdAt: "asc" } }),
      db.application.findMany({ orderBy: { submittedAt: "asc" } }),
      db.deficiency.findMany({ orderBy: { raisedAt: "asc" } }),
      db.evcVisit.findMany({ orderBy: { queuedAt: "asc" } }),
      db.undertaking.findMany({ orderBy: { dueDate: "asc" } }),
      db.document.findMany({ orderBy: { uploadedAt: "asc" } }),
      db.documentValidity.findMany(),
      db.blocker.findMany({ where: { clearedAt: null }, orderBy: { raisedAt: "asc" } }),
      db.escalation.findMany({ where: { resolvedAt: null }, orderBy: { raisedAt: "asc" } }),
    ]);

  return {
    now,
    regions: regions.map((r) => ({ id: r.id, name: r.name, code: r.code, office: r.office })),
    users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, regionId: u.regionId, institutionId: u.institutionId, isActive: u.isActive, isDemo: u.isDemo })),
    institutions: institutions.map((i) => ({
      id: i.id, aicteId: i.aicteId, name: i.name, city: i.city, state: i.state, regionId: i.regionId,
      lateSubmissions12m: i.lateSubmissions12m, complianceScore: i.complianceScore,
    })),
    routeTemplates: routes.map((r) => ({
      id: r.id, code: r.code, name: r.name, version: r.version, isActive: r.isActive, updatedAt: iso(r.updatedAt),
      stages: r.stages.map((s) => ({ code: s.stageCode, sequence: s.sequence, slaDays: s.slaDays, assigneeRole: s.assigneeRole, canReturn: s.canReturn, humanOnly: s.humanOnly })),
    })),
    applicationTypes: types.map((t) => ({ id: t.id, name: t.name, routeTemplateId: t.routeTemplateId })),
    slaRules: slaRules.map((r) => ({
      id: r.id, entityType: r.entityType, stageCode: r.stageCode, label: r.label, warnBeforeDays: r.warnBeforeDays, dueDays: r.dueDays,
      escalationLevels: r.escalationLevels as unknown as EscalationStep[],
    })),
    scoreSettings: settings.map((s) => ({ key: s.key, value: s.value, label: s.label, group: s.group as ScoreSetting["group"] })),
    applications: apps.map((a) => ({
      id: a.id, appNo: a.appNo, institutionId: a.institutionId, applicationTypeId: a.applicationTypeId, routeTemplateId: a.routeTemplateId,
      currentStage: a.currentStage, status: a.status, regionId: a.regionId, assignedTo: a.assignedTo,
      submittedAt: iso(a.submittedAt), stageEnteredAt: isoOrNull(a.stageEnteredAt), stageDueAt: isoOrNull(a.stageDueAt), riskScore: a.riskScore,
      details: (a.details ?? {}) as Record<string, string | number>,
      decision:
        a.decidedAt && a.decidedBy && ["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED"].includes(a.status)
          ? { outcome: a.status as DecisionOutcome, reason: a.decisionReason ?? "", decidedBy: a.decidedBy, decidedAt: iso(a.decidedAt) }
          : null,
    })),
    deficiencies: deficiencies.map((d) => ({ id: d.id, applicationId: d.applicationId, stageCode: d.stageCode, reason: d.reason, raisedBy: d.raisedBy, raisedAt: iso(d.raisedAt), resolvedAt: isoOrNull(d.resolvedAt) })),
    evcVisits: visits.map((v) => ({
      id: v.id, applicationId: v.applicationId, queuedAt: iso(v.queuedAt), dueBy: dateOnly(v.dueBy), scheduledOn: dateOnlyOrNull(v.scheduledOn),
      members: (v.members as string[]) ?? [], status: v.status,
      report: v.reportSummary ? { summary: v.reportSummary, recommendation: v.recommendation as EvcRecommendation } : null,
      reportDocumentId: v.reportDocumentId, completedAt: isoOrNull(v.completedAt),
    })),
    undertakings: undertakings.map((u) => ({
      id: u.id, applicationId: u.applicationId, institutionId: u.institutionId, conditionText: u.conditionText, dueDate: dateOnly(u.dueDate), status: u.status,
      evidenceDocumentId: u.evidenceDocumentId, verifiedBy: u.verifiedBy, verifiedAt: isoOrNull(u.verifiedAt), rejectionReason: u.rejectionReason,
    })),
    documents: documents.map((d) => ({
      id: d.id, institutionId: d.institutionId, applicationId: d.applicationId, undertakingId: d.undertakingId, docType: d.docType, fileName: d.fileName,
      fileKey: d.fileKey, sha256: d.sha256, ocrData: (d.ocrData as OcrResult | null) ?? null, uploadedAt: iso(d.uploadedAt), uploadedBy: d.uploadedBy,
      verifiedBy: d.verifiedBy, verifiedAt: isoOrNull(d.verifiedAt),
      review: (d.review as { confirmed: string[]; failed: string[] } | null) ?? null, rejectedBy: d.rejectedBy, rejectedAt: isoOrNull(d.rejectedAt), rejectReason: d.rejectReason,
      referredBy: d.referredBy, referredAt: isoOrNull(d.referredAt), referReason: d.referReason, purgedAt: isoOrNull(d.purgedAt),
    })),
    documentValidity: validity.map((v) => ({ id: v.id, documentId: v.documentId, validFrom: dateOnlyOrNull(v.validFrom), validUntil: dateOnlyOrNull(v.validUntil), status: v.status, renewsDocumentId: v.renewsDocumentId })),
    blockers: blockers.map((b) => ({
      id: b.id, entityType: b.entityType as EntityType, entityId: b.entityId, applicationId: b.applicationId, ruleCode: b.ruleCode as BlockerRule,
      explanation: b.explanation, responsibleRole: b.responsibleRole, responsibleName: b.responsibleName, nextAction: b.nextAction, severity: b.severity,
      raisedAt: iso(b.raisedAt), clearedAt: isoOrNull(b.clearedAt),
    })),
    escalations: escalations.map((e) => ({
      id: e.id, entityType: e.entityType as EntityType, entityId: e.entityId, applicationId: e.applicationId, level: e.level, escalatedTo: e.escalatedTo,
      reason: e.reason, episode: e.episode, raisedAt: iso(e.raisedAt), resolvedAt: isoOrNull(e.resolvedAt),
    })),
  };
}

/* ── Lookups ─────────────────────────────────────────── */

export const ACTIVE_STATUSES: ApplicationStatus[] = ["IN_STAGE", "RETURNED", "DECISION_PENDING"];
export const isActive = (a: WApp) => ACTIVE_STATUSES.includes(a.status);
export const today = (w: World) => istDate(w.now);

export const userById = (w: World, id: string | null | undefined) => (id ? w.users.find((u) => u.id === id) ?? null : null);
export const ref = (u: { id: string; name: string } | null | undefined) => (u ? { id: u.id, name: u.name } : null);
export const institutionOf = (w: World, id: string) => w.institutions.find((i) => i.id === id)!;
export const regionOf = (w: World, id: string) => w.regions.find((r) => r.id === id)!;
export const routeOf = (w: World, app: WApp) => w.routeTemplates.find((r) => r.id === app.routeTemplateId)!;
export const typeOf = (w: World, app: WApp) => w.applicationTypes.find((t) => t.id === app.applicationTypeId)!;
export const appById = (w: World, id: string | null | undefined) => (id ? w.applications.find((a) => a.id === id) ?? null : null);

export function setting(w: World, key: string, fallback = 0) {
  return w.scoreSettings.find((s) => s.key === key)?.value ?? fallback;
}

export function stageDef(w: World, app: WApp, code: StageCode | null = app.currentStage) {
  return code ? routeOf(w, app).stages.find((s) => s.code === code) ?? null : null;
}

export function daysInStage(w: World, app: WApp) {
  return app.stageEnteredAt && isActive(app) ? daysBetween(app.stageEnteredAt, w.now) : null;
}

/** The newest EVC visit for an application. */
export const visitOf = (w: World, appId: string) => [...w.evcVisits].reverse().find((v) => v.applicationId === appId) ?? null;

export const validityOf = (w: World, documentId: string) => w.documentValidity.find((v) => v.documentId === documentId) ?? null;

/** Status a validity row should have today. EXPIRING = inside the widest reminder window. */
export function validityStatus(w: World, v: Pick<WValidity, "status" | "validUntil">): DocValidityStatus {
  if (v.status === "RENEWED") return "RENEWED";
  if (!v.validUntil) return "VALID";
  const left = daysBetween(today(w), v.validUntil);
  const window = Math.max(...(w.slaRules.find((r) => r.entityType === "DOCUMENT")?.warnBeforeDays ?? [90]));
  if (left < 0) return "EXPIRED";
  if (left <= window) return "EXPIRING";
  return "VALID";
}

/** Verified, tracked documents of an institution that have not been superseded by a verified renewal. */
export function currentDocuments(w: World, institutionId: string): { doc: WDocument; validity: WValidity }[] {
  return w.documents
    .filter((d) => d.institutionId === institutionId && EXPIRING_DOC_TYPES.includes(d.docType) && d.verifiedAt)
    .map((doc) => ({ doc, validity: validityOf(w, doc.id)! }))
    .filter((x) => x.validity && x.validity.status !== "RENEWED");
}

export const pendingRenewal = (w: World, documentId: string) =>
  w.documentValidity.find((v) => {
    if (v.renewsDocumentId !== documentId) return false;
    const renewal = w.documents.find((d) => d.id === v.documentId);
    return !!renewal && !renewal.verifiedAt && !renewal.rejectedAt; // a rejected renewal is not pending
  }) ?? null;

/* ── Scope (ScopeGuard) ─────────────────────────────────────────── */

export interface ScopeUser { id: string; name: string; role: Role; regionId: string | null; institutionId: string | null }

export const visitIncludes = (w: World, appId: string, user: ScopeUser) =>
  w.evcVisits.some((v) => v.applicationId === appId && v.members.includes(user.name));

/** Can this user read this application at all? */
export function inScope(w: World, user: ScopeUser, app: WApp) {
  switch (user.role) {
    case "INSTITUTION":
      return app.institutionId === user.institutionId;
    case "SCRUTINY_OFFICER":
    case "REGIONAL_OFFICER":
      return app.regionId === user.regionId;
    case "EVC_MEMBER":
      return visitIncludes(w, app.id, user);
    case "COMMITTEE_MEMBER": {
      const codes = routeOf(w, app).stages.map((s) => s.code);
      const sac = codes.indexOf("SAC_SHC");
      if (sac < 0) return false;
      return !isActive(app) ? !!app.decision : app.currentStage !== null && codes.indexOf(app.currentStage) >= sac;
    }
    default:
      return true;
  }
}

/** "My work" scope used for queues and dashboards (own cases / own region / own visits / own hearings). */
export function inDeskScope(w: World, user: ScopeUser, app: WApp) {
  if (user.role === "SCRUTINY_OFFICER") return app.assignedTo === user.id;
  return inScope(w, user, app);
}

export function scopeLabel(w: World, user: ScopeUser) {
  if (user.role === "INSTITUTION") return w.institutions.find((i) => i.id === user.institutionId)?.name ?? "Your institution";
  if (user.regionId) return `${regionOf(w, user.regionId).name} Region`;
  if (user.role === "EVC_MEMBER") return "Your visits";
  if (user.role === "COMMITTEE_MEMBER") return "Your hearings";
  return "All regions";
}

export function visibleInstitution(w: World, user: ScopeUser, institutionId: string) {
  if (user.role === "INSTITUTION") return user.institutionId === institutionId;
  if (user.role === "SCRUTINY_OFFICER" || user.role === "REGIONAL_OFFICER") return w.institutions.find((i) => i.id === institutionId)?.regionId === user.regionId;
  return true;
}
