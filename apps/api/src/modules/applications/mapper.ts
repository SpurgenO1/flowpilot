import {
  DOC_TYPE_LABEL,
  STAGE_LABEL,
  type AiSummary,
  type ApplicationDetail,
  type ApplicationSummary,
  type AuditEntry,
  type Blocker,
  type DocumentRecord,
  type Escalation,
  type EvcVisit,
  type InstitutionSummary,
  type Notification,
  type RouteTemplate,
  type StageHistoryEntry,
  type Undertaking,
  type User,
} from "@flowpilot/shared";
import type { AuditLog, Notification as NotificationRow, StageHistory } from "@prisma/client";
import { daysBetween, fmtDate, iso, isoOrNull } from "../../common/dates";
import {
  daysInStage,
  institutionOf,
  regionOf,
  ref,
  routeOf,
  stageDef,
  today,
  typeOf,
  userById,
  validityOf,
  visitOf,
  type ScopeUser,
  type WApp,
  type WBlocker,
  type WDocument,
  type WEscalation,
  type WInstitution,
  type World,
  type WRoute,
  type WUndertaking,
  type WUser,
  type WVisit,
} from "../../common/world";
import { openBlockers } from "../blockers/rules";
import { compliance, delayRisk } from "../scoring/scoring";
import { allowedActions } from "../workflow/permissions";

/* Row → API response. Each function returns exactly what the shared Zod schema describes. */

export const toUser = (u: WUser): User => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  title: u.title,
  regionId: u.regionId,
  institutionId: u.institutionId,
  isActive: u.isActive,
});

type Evidence = Blocker["evidence"][number];
const by = (w: World, userId: string | null, at: string) => `${userById(w, userId)?.name ?? "someone"}, ${fmtDate(at)}`;

function documentEvidence(w: World, docId: string | null, label = "Document on file"): Evidence[] {
  const d = w.documents.find((x) => x.id === docId);
  if (!d) return [];
  const v = w.documentValidity.find((x) => x.documentId === d.id);
  const out: Evidence[] = [{ label, detail: `${d.fileName} · uploaded ${fmtDate(d.uploadedAt)}${d.purgedAt ? " · file removed under the retention rule" : ""}`, documentId: d.purgedAt ? null : d.id }];
  if (v?.validUntil) out.push({ label: "Validity on record", detail: `valid till ${fmtDate(v.validUntil)}${d.verifiedAt ? ` · confirmed by ${by(w, d.verifiedBy, d.verifiedAt)}` : " · not yet confirmed by an officer"}`, documentId: null });
  if (d.referredAt) out.push({ label: "Sent for inspection", detail: `${d.referReason ?? ""} (${by(w, d.referredBy, d.referredAt)})`, documentId: null });
  return out;
}

/** What a blocker rests on, read from the same records the rule looked at. */
function blockerEvidence(w: World, b: WBlocker): Evidence[] {
  switch (b.entityType) {
    case "DOCUMENT":
      return documentEvidence(w, b.entityId);
    case "UNDERTAKING": {
      const u = w.undertakings.find((x) => x.id === b.entityId);
      if (!u) return [];
      return [
        { label: "Undertaking", detail: `“${u.conditionText}”, due ${fmtDate(u.dueDate)}`, documentId: null },
        ...documentEvidence(w, u.evidenceDocumentId, "Evidence uploaded"),
        ...(u.rejectionReason ? [{ label: "Last evidence rejected", detail: u.rejectionReason, documentId: null }] : []),
      ];
    }
    case "EVC_VISIT": {
      const v = w.evcVisits.find((x) => x.id === b.entityId);
      return v ? [{ label: "Visit queue", detail: `queued ${fmtDate(v.queuedAt)}, to be scheduled by ${fmtDate(v.dueBy)}`, documentId: null }] : [];
    }
    default: {
      const d = w.deficiencies.find((x) => x.id === b.entityId);
      if (d) return [{ label: "Deficiency raised", detail: `${d.reason} (${by(w, d.raisedBy, d.raisedAt)})`, documentId: null }];
      const app = w.applications.find((a) => a.id === b.entityId);
      if (app?.stageEnteredAt)
        return [{ label: "Stage clock", detail: `entered ${app.currentStage ? STAGE_LABEL[app.currentStage] : "the stage"} on ${fmtDate(app.stageEnteredAt)}${app.stageDueAt ? `, due ${fmtDate(app.stageDueAt)}` : ""}`, documentId: null }];
      return [];
    }
  }
}

export function toBlocker(w: World, b: WBlocker): Blocker {
  return { ...b, appNo: w.applications.find((a) => a.id === b.applicationId)?.appNo ?? null, evidence: blockerEvidence(w, b) };
}

const sortBlockers = (a: Blocker, b: Blocker) => (a.severity === b.severity ? a.raisedAt.localeCompare(b.raisedAt) : a.severity === "BLOCKING" ? -1 : 1);

export function toSummary(w: World, app: WApp): ApplicationSummary {
  const inst = institutionOf(w, app.institutionId);
  const region = regionOf(w, app.regionId);
  const route = routeOf(w, app);
  const blockers = openBlockers(w, app.id).map((b) => toBlocker(w, b)).sort(sortBlockers);
  const risk = delayRisk(w, app);
  return {
    id: app.id,
    appNo: app.appNo,
    institution: { id: inst.id, name: inst.name, city: inst.city, state: inst.state, aicteId: inst.aicteId },
    applicationType: { id: app.applicationTypeId, name: typeOf(w, app).name },
    route: { id: route.id, code: route.code, name: route.name, version: route.version, stages: route.stages.map((s) => s.code) },
    currentStage: app.currentStage,
    status: app.status,
    region: { id: region.id, name: region.name, code: region.code },
    assignedTo: ref(userById(w, app.assignedTo)),
    submittedAt: app.submittedAt,
    stageEnteredAt: app.stageEnteredAt,
    stageDueAt: app.stageDueAt,
    daysInStage: daysInStage(w, app),
    slaDays: stageDef(w, app)?.slaDays ?? null,
    riskScore: risk.score,
    riskBand: risk.band,
    openBlockers: { blocking: blockers.filter((b) => b.severity === "BLOCKING").length, warning: blockers.filter((b) => b.severity === "WARNING").length },
    topBlocker: blockers[0] ?? null,
  };
}

export function toUndertaking(w: World, u: WUndertaking): Undertaking {
  const app = w.applications.find((a) => a.id === u.applicationId)!;
  const doc = w.documents.find((d) => d.id === u.evidenceDocumentId);
  const level = Math.max(0, ...w.escalations.filter((e) => e.entityId === u.id).map((e) => e.level));
  return {
    id: u.id,
    applicationId: u.applicationId,
    appNo: app.appNo,
    institutionId: u.institutionId,
    institutionName: institutionOf(w, u.institutionId).name,
    conditionText: u.conditionText,
    dueDate: u.dueDate,
    daysToDue: daysBetween(today(w), u.dueDate),
    status: u.status,
    evidence: doc ? { documentId: doc.id, fileName: doc.fileName, uploadedAt: doc.uploadedAt } : null,
    verifiedBy: ref(userById(w, u.verifiedBy)),
    verifiedAt: u.verifiedAt,
    rejectionReason: u.rejectionReason,
    escalationLevel: level,
  };
}

export function toDocument(w: World, d: WDocument): DocumentRecord {
  const v = validityOf(w, d.id);
  return {
    id: d.id,
    institutionId: d.institutionId,
    institutionName: institutionOf(w, d.institutionId).name,
    applicationId: d.applicationId,
    appNo: w.applications.find((a) => a.id === d.applicationId)?.appNo ?? null,
    undertakingId: d.undertakingId,
    docType: d.docType,
    fileName: d.fileName,
    sha256: d.sha256,
    uploadedAt: d.uploadedAt,
    ocr: d.ocrData,
    verifiedBy: ref(userById(w, d.verifiedBy)),
    verifiedAt: d.verifiedAt,
    confirmedChecks: d.review?.confirmed ?? [],
    referral: d.referredAt ? { reason: d.referReason ?? "", by: ref(userById(w, d.referredBy)), at: d.referredAt } : null,
    purgedAt: d.purgedAt,
    rejection: d.rejectedAt ? { reason: d.rejectReason ?? "", failedChecks: d.review?.failed ?? [], by: ref(userById(w, d.rejectedBy)), at: d.rejectedAt } : null,
    validity: v
      ? { validFrom: v.validFrom, validUntil: v.validUntil, status: v.status, daysLeft: v.validUntil ? daysBetween(today(w), v.validUntil) : null, renewsDocumentId: v.renewsDocumentId }
      : null,
  };
}

export function toVisit(w: World, v: WVisit): EvcVisit {
  const app = w.applications.find((a) => a.id === v.applicationId)!;
  const inst = institutionOf(w, app.institutionId);
  const region = regionOf(w, app.regionId);
  return {
    id: v.id,
    applicationId: app.id,
    appNo: app.appNo,
    institution: { id: inst.id, name: inst.name, city: inst.city },
    region: { id: region.id, name: region.name },
    queuedAt: v.queuedAt,
    dueBy: v.dueBy,
    scheduledOn: v.scheduledOn,
    members: v.members,
    status: v.status,
    report: v.report,
    reportDocumentId: v.reportDocumentId,
    completedAt: v.completedAt,
  };
}

export const toHistory = (w: World, h: StageHistory): StageHistoryEntry => ({
  id: h.id,
  stageCode: h.stageCode,
  action: h.action as StageHistoryEntry["action"],
  enteredAt: iso(h.enteredAt),
  exitedAt: isoOrNull(h.exitedAt),
  actor: ref(userById(w, h.actorId)),
  remarks: h.remarks,
});

/** The facts the AI service (or the cached fallback) summarises. */
export function caseFacts(w: World, app: WApp) {
  const inst = institutionOf(w, app.institutionId);
  const stage = app.currentStage ? STAGE_LABEL[app.currentStage] : null;
  const docs = w.documents.filter((d) => d.institutionId === inst.id && d.docType !== "EVC_REPORT");
  return {
    institution: `${inst.name}, ${inst.city}`,
    applicationType: typeOf(w, app).name,
    intake: app.details.currentIntake !== undefined ? `${app.details.currentIntake} → ${app.details.proposedIntake}` : null,
    submittedOn: fmtDate(app.submittedAt),
    route: routeOf(w, app).name,
    status: app.status,
    stage,
    daysInStage: daysInStage(w, app),
    slaDays: stageDef(w, app)?.slaDays ?? null,
    decision: app.decision ? `${app.decision.outcome.replaceAll("_", " ").toLowerCase()} on ${fmtDate(app.decision.decidedAt)}: ${app.decision.reason}` : null,
    openIssues: openBlockers(w, app.id).map((b) => b.explanation),
    documents: { total: docs.length, verified: docs.filter((d) => d.verifiedAt).length },
  };
}

export function toDetail(w: World, app: WApp, viewer: ScopeUser, history: StageHistory[], aiSummary: AiSummary | null): ApplicationDetail {
  const visit = visitOf(w, app.id);
  return {
    ...toSummary(w, app),
    details: app.details,
    routeStages: routeOf(w, app).stages,
    history: history.map((h) => toHistory(w, h)),
    deficiencies: w.deficiencies
      .filter((d) => d.applicationId === app.id)
      .map((d) => ({ id: d.id, stageCode: d.stageCode, reason: d.reason, raisedBy: ref(userById(w, d.raisedBy))!, raisedAt: d.raisedAt, resolvedAt: d.resolvedAt })),
    blockers: openBlockers(w, app.id).map((b) => toBlocker(w, b)).sort(sortBlockers),
    risk: delayRisk(w, app),
    undertakings: w.undertakings.filter((u) => u.institutionId === app.institutionId).map((u) => toUndertaking(w, u)),
    documents: w.documents.filter((d) => d.institutionId === app.institutionId && (d.docType !== "EVC_REPORT" || d.applicationId === app.id)).map((d) => toDocument(w, d)),
    evcVisit: visit ? toVisit(w, visit) : null,
    decision: app.decision ? { outcome: app.decision.outcome, reason: app.decision.reason, decidedBy: ref(userById(w, app.decision.decidedBy))!, decidedAt: app.decision.decidedAt } : null,
    aiSummary: viewer.role === "INSTITUTION" ? null : aiSummary,
    allowedActions: allowedActions(w, app, viewer),
  };
}

export const toNotification = (w: World, n: NotificationRow): Notification => ({
  id: n.id,
  channel: n.channel,
  template: n.template as Notification["template"],
  subject: n.subject,
  body: n.body,
  status: n.status,
  level: n.level,
  applicationId: n.applicationId,
  appNo: w.applications.find((a) => a.id === n.applicationId)?.appNo ?? null,
  sentAt: iso(n.sentAt),
  readAt: isoOrNull(n.readAt),
});

function escalationSubject(w: World, e: WEscalation) {
  const app = w.applications.find((a) => a.id === e.applicationId);
  if (e.entityType === "UNDERTAKING") {
    const u = w.undertakings.find((x) => x.id === e.entityId);
    return u ? `“${u.conditionText}” · ${institutionOf(w, u.institutionId).name}` : "Undertaking";
  }
  if (e.entityType === "DOCUMENT") {
    const d = w.documents.find((x) => x.id === e.entityId);
    return d ? `${DOC_TYPE_LABEL[d.docType]} · ${institutionOf(w, d.institutionId).name}` : "Document";
  }
  const inst = app ? institutionOf(w, app.institutionId).name : "";
  return e.entityType === "EVC_VISIT" ? `EVC scheduling for ${app?.appNo} · ${inst}` : `${app?.appNo} at ${app?.currentStage ? STAGE_LABEL[app.currentStage] : "stage"} · ${inst}`;
}

export const toEscalation = (w: World, e: WEscalation): Escalation => ({
  id: e.id,
  entityType: e.entityType,
  entityId: e.entityId,
  applicationId: e.applicationId,
  appNo: w.applications.find((a) => a.id === e.applicationId)?.appNo ?? null,
  subject: escalationSubject(w, e),
  level: e.level,
  escalatedTo: ref(userById(w, e.escalatedTo)) ?? { id: e.escalatedTo, name: "Unknown" },
  reason: e.reason,
  createdAt: e.raisedAt,
  resolvedAt: e.resolvedAt,
});

export const toAudit = (w: World, a: AuditLog): AuditEntry => ({
  seq: a.seq,
  actor: ref(userById(w, a.actorId)),
  action: a.action,
  entityType: a.entityType as AuditEntry["entityType"],
  entityId: a.entityId,
  before: a.before ?? null,
  after: a.after ?? null,
  prevHash: a.prevHash,
  hash: a.hash,
  createdAt: iso(a.createdAt),
});

export function toInstitution(w: World, i: WInstitution): InstitutionSummary {
  const c = compliance(w, i);
  const region = regionOf(w, i.regionId);
  return {
    id: i.id,
    aicteId: i.aicteId,
    name: i.name,
    city: i.city,
    state: i.state,
    region: { id: region.id, name: region.name, code: region.code },
    complianceScore: c.score,
    rag: c.rag,
    deductions: c.deductions,
  };
}

export function toRoute(w: World, r: WRoute): RouteTemplate {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    version: r.version,
    isActive: r.isActive,
    stages: r.stages,
    applicationTypes: w.applicationTypes.filter((t) => t.routeTemplateId === r.id).map((t) => ({ id: t.id, name: t.name })),
    inUse: w.applications.filter((a) => a.routeTemplateId === r.id && ["IN_STAGE", "RETURNED", "DECISION_PENDING"].includes(a.status)).length,
    updatedAt: r.updatedAt,
  };
}
