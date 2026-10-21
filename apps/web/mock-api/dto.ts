import {
  DOC_TYPE_LABEL,
  STAGE_LABEL,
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
  type Undertaking,
  type User,
} from "@flowpilot/shared";
import { openBlockers } from "./blockers";
import { daysBetween, fmtDate, nowIso, ref, today, userById } from "./core";
import type { ApplicationRow, AuditRow, BlockerRow, Db, DocumentRow, EscalationRow, EvcVisitRow, InstitutionRow, NotificationRow, RouteTemplateRow, UndertakingRow, UserRow } from "./db";
import { daysInStage, institutionOf, regionOf, routeOf, stageDef, typeOf, validityOf, visitOf } from "./helpers";
import { compliance, delayRisk } from "./scoring";
import { allowedActions } from "./workflow";

/* Row → API response shape. Every function here returns exactly what the shared Zod schema describes. */

export const toUser = (u: UserRow): User => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  title: u.title,
  regionId: u.regionId,
  institutionId: u.institutionId,
  isActive: u.isActive,
});

export function toBlocker(db: Db, b: BlockerRow): Blocker {
  const app = db.applications.find((a) => a.id === b.applicationId);
  return {
    id: b.id,
    ruleCode: b.ruleCode,
    severity: b.severity,
    explanation: b.explanation,
    responsibleRole: b.responsibleRole,
    responsibleName: b.responsibleName,
    nextAction: b.nextAction,
    entityType: b.entityType,
    entityId: b.entityId,
    applicationId: b.applicationId,
    appNo: app?.appNo ?? null,
    raisedAt: b.raisedAt,
    clearedAt: b.clearedAt,
  };
}

const sortBlockers = (a: Blocker, b: Blocker) => (a.severity === b.severity ? a.raisedAt.localeCompare(b.raisedAt) : a.severity === "BLOCKING" ? -1 : 1);

export function toSummary(db: Db, app: ApplicationRow): ApplicationSummary {
  const inst = institutionOf(db, app.institutionId);
  const region = regionOf(db, app.regionId);
  const route = routeOf(db, app);
  const blockers = openBlockers(db, app.id).map((b) => toBlocker(db, b)).sort(sortBlockers);
  const risk = delayRisk(db, app);
  return {
    id: app.id,
    appNo: app.appNo,
    institution: { id: inst.id, name: inst.name, city: inst.city, state: inst.state, aicteId: inst.aicteId },
    applicationType: { id: app.applicationTypeId, name: typeOf(db, app).name },
    route: { id: route.id, code: route.code, name: route.name, version: route.version, stages: route.stages.map((s) => s.code) },
    currentStage: app.currentStage,
    status: app.status,
    region: { id: region.id, name: region.name, code: region.code },
    assignedTo: ref(userById(db, app.assignedTo)),
    submittedAt: app.submittedAt,
    stageEnteredAt: app.stageEnteredAt,
    stageDueAt: app.stageDueAt,
    daysInStage: daysInStage(db, app),
    slaDays: stageDef(db, app)?.slaDays ?? null,
    riskScore: risk.score,
    riskBand: risk.band,
    openBlockers: {
      blocking: blockers.filter((b) => b.severity === "BLOCKING").length,
      warning: blockers.filter((b) => b.severity === "WARNING").length,
    },
    topBlocker: blockers[0] ?? null,
  };
}

export function toUndertaking(db: Db, u: UndertakingRow): Undertaking {
  const app = db.applications.find((a) => a.id === u.applicationId)!;
  const doc = db.documents.find((d) => d.id === u.evidenceDocumentId);
  const level = Math.max(0, ...db.escalations.filter((e) => e.entityId === u.id && !e.resolvedAt).map((e) => e.level));
  return {
    id: u.id,
    applicationId: u.applicationId,
    appNo: app.appNo,
    institutionId: u.institutionId,
    institutionName: institutionOf(db, u.institutionId).name,
    conditionText: u.conditionText,
    dueDate: u.dueDate,
    daysToDue: daysBetween(today(db), u.dueDate),
    status: u.status,
    evidence: doc ? { documentId: doc.id, fileName: doc.fileName, uploadedAt: doc.uploadedAt } : null,
    verifiedBy: ref(userById(db, u.verifiedBy)),
    verifiedAt: u.verifiedAt,
    rejectionReason: u.rejectionReason,
    escalationLevel: level,
  };
}

export function toDocument(db: Db, d: DocumentRow): DocumentRecord {
  const v = validityOf(db, d.id);
  return {
    id: d.id,
    institutionId: d.institutionId,
    institutionName: institutionOf(db, d.institutionId).name,
    applicationId: d.applicationId,
    appNo: db.applications.find((a) => a.id === d.applicationId)?.appNo ?? null,
    undertakingId: d.undertakingId,
    docType: d.docType,
    fileName: d.fileName,
    sha256: d.sha256,
    uploadedAt: d.uploadedAt,
    ocr: d.ocrData,
    verifiedBy: ref(userById(db, d.verifiedBy)),
    verifiedAt: d.verifiedAt,
    validity: v
      ? {
          validFrom: v.validFrom,
          validUntil: v.validUntil,
          status: v.status,
          daysLeft: v.validUntil ? daysBetween(today(db), v.validUntil) : null,
          renewsDocumentId: v.renewsDocumentId,
        }
      : null,
  };
}

export function toVisit(db: Db, v: EvcVisitRow): EvcVisit {
  const app = db.applications.find((a) => a.id === v.applicationId)!;
  const inst = institutionOf(db, app.institutionId);
  const region = regionOf(db, app.regionId);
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

/** Case summary from the AI service. Offline we serve the cached template (blueprint: cached fallback). */
function summarize(db: Db, app: ApplicationRow) {
  const inst = institutionOf(db, app.institutionId);
  const blockers = openBlockers(db, app.id);
  const stage = app.currentStage ? STAGE_LABEL[app.currentStage] : null;
  const intake = app.details.currentIntake !== undefined ? ` (intake ${app.details.currentIntake} → ${app.details.proposedIntake})` : "";
  const p = [
    `${inst.name}, ${inst.city}, applied for ${typeOf(db, app).name.toLowerCase()}${intake} on ${fmtDate(app.submittedAt)}. The type maps to the “${routeOf(db, app).name}” route.`,
  ];
  if (app.decision) p.push(`Decided on ${fmtDate(app.decision.decidedAt)}: ${app.decision.reason}`);
  else if (app.status === "RETURNED") p.push(`It is with the institution for corrections after a return at ${stage}.`);
  else if (stage) p.push(`It has been at ${stage} for ${daysInStage(db, app)} days against a ${stageDef(db, app)?.slaDays}-day SLA.`);
  if (blockers.length) p.push(`Open issues: ${blockers.map((b) => b.explanation.replace(/\.$/, "")).join("; ")}.`);
  else if (!app.decision) p.push("No open blockers.");
  const docs = db.documents.filter((d) => d.institutionId === inst.id && d.docType !== "EVC_REPORT");
  if (docs.length) p.push(`${docs.filter((d) => d.verifiedAt).length} of ${docs.length} documents on file are verified by an officer.`);
  return { paragraphs: p, source: "CACHED" as const, generatedAt: nowIso(db) };
}

export function toDetail(db: Db, app: ApplicationRow, viewer: UserRow): ApplicationDetail {
  const summary = toSummary(db, app);
  const visit = visitOf(db, app.id);
  return {
    ...summary,
    details: app.details,
    routeStages: routeOf(db, app).stages,
    history: db.stageHistory
      .filter((h) => h.applicationId === app.id)
      .map((h) => ({ id: h.id, stageCode: h.stageCode, action: h.action, enteredAt: h.enteredAt, exitedAt: h.exitedAt, actor: ref(userById(db, h.actorId)), remarks: h.remarks })),
    deficiencies: db.deficiencies
      .filter((d) => d.applicationId === app.id)
      .map((d) => ({ id: d.id, stageCode: d.stageCode, reason: d.reason, raisedBy: ref(userById(db, d.raisedBy))!, raisedAt: d.raisedAt, resolvedAt: d.resolvedAt })),
    blockers: openBlockers(db, app.id).map((b) => toBlocker(db, b)).sort(sortBlockers),
    risk: delayRisk(db, app),
    undertakings: db.undertakings.filter((u) => u.institutionId === app.institutionId).map((u) => toUndertaking(db, u)),
    documents: db.documents
      .filter((d) => d.institutionId === app.institutionId && (d.applicationId === app.id || d.applicationId === null || d.docType !== "EVC_REPORT"))
      .map((d) => toDocument(db, d)),
    evcVisit: visit ? toVisit(db, visit) : null,
    decision: app.decision ? { outcome: app.decision.outcome, reason: app.decision.reason, decidedBy: ref(userById(db, app.decision.decidedBy))!, decidedAt: app.decision.decidedAt } : null,
    aiSummary: viewer.role === "INSTITUTION" ? null : summarize(db, app),
    allowedActions: allowedActions(db, app, viewer),
  };
}

export const toNotification = (db: Db, n: NotificationRow): Notification => ({
  id: n.id,
  channel: n.channel,
  template: n.template,
  subject: n.subject,
  body: n.body,
  status: n.status,
  level: n.level,
  applicationId: n.applicationId,
  appNo: db.applications.find((a) => a.id === n.applicationId)?.appNo ?? null,
  sentAt: n.sentAt,
  readAt: n.readAt,
});

function escalationSubject(db: Db, e: EscalationRow) {
  const app = db.applications.find((a) => a.id === e.applicationId);
  if (e.entityType === "UNDERTAKING") {
    const u = db.undertakings.find((x) => x.id === e.entityId)!;
    return `“${u.conditionText}” · ${institutionOf(db, u.institutionId).name}`;
  }
  if (e.entityType === "DOCUMENT") {
    const d = db.documents.find((x) => x.id === e.entityId)!;
    return `${DOC_TYPE_LABEL[d.docType]} · ${institutionOf(db, d.institutionId).name}`;
  }
  const inst = app ? institutionOf(db, app.institutionId).name : "";
  return e.entityType === "EVC_VISIT" ? `EVC scheduling for ${app?.appNo} · ${inst}` : `${app?.appNo} at ${app?.currentStage ? STAGE_LABEL[app.currentStage] : "stage"} · ${inst}`;
}

export const toEscalation = (db: Db, e: EscalationRow): Escalation => ({
  id: e.id,
  entityType: e.entityType,
  entityId: e.entityId,
  applicationId: e.applicationId,
  appNo: db.applications.find((a) => a.id === e.applicationId)?.appNo ?? null,
  subject: escalationSubject(db, e),
  level: e.level,
  escalatedTo: ref(userById(db, e.escalatedTo))!,
  reason: e.reason,
  createdAt: e.createdAt,
  resolvedAt: e.resolvedAt,
});

export const toAudit = (db: Db, a: AuditRow): AuditEntry => ({
  seq: a.seq,
  actor: ref(userById(db, a.actorId)),
  action: a.action,
  entityType: a.entityType,
  entityId: a.entityId,
  before: a.before ?? null,
  after: a.after ?? null,
  prevHash: a.prevHash,
  hash: a.hash,
  createdAt: a.createdAt,
});

export function toInstitution(db: Db, i: InstitutionRow): InstitutionSummary {
  const c = compliance(db, i);
  const region = regionOf(db, i.regionId);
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

export function toRoute(db: Db, r: RouteTemplateRow): RouteTemplate {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    version: r.version,
    isActive: r.isActive,
    stages: r.stages,
    applicationTypes: db.applicationTypes.filter((t) => t.routeTemplateId === r.id).map((t) => ({ id: t.id, name: t.name })),
    inUse: db.applications.filter((a) => a.routeTemplateId === r.id && ["IN_STAGE", "RETURNED", "DECISION_PENDING"].includes(a.status)).length,
    updatedAt: r.updatedAt,
  };
}
