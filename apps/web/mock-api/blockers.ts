import {
  DOC_TYPE_LABEL,
  RULE_SEVERITY,
  STAGE_LABEL,
  type BlockerRule,
  type BlockerRuleResult,
  type EntityType,
  type Role,
} from "@flowpilot/shared";
import { daysBetween, fmtDate, nowIso, today, userById } from "./core";
import { nextId, type ApplicationRow, type Db } from "./db";
import {
  currentDocuments,
  daysInStage,
  institutionOf,
  isActive,
  pendingRenewal,
  regionOf,
  stageDef,
  visitOf,
} from "./helpers";
import { officerFor, regionalOfficer } from "./notifications";

/*
  Blocker engine (modules/blockers): a registry of small rules. Each returns
  the blueprint shape { blocked, severity, explanation, responsibleRole, nextAction }.
  Rules run after every relevant event and again in the deadline job.
*/

interface Hit {
  rule: BlockerRule;
  entityType: EntityType;
  entityId: string;
  responsibleName: string | null;
  result: BlockerRuleResult;
}

const hit = (
  rule: BlockerRule,
  entityType: EntityType,
  entityId: string,
  explanation: string,
  responsibleRole: Role,
  responsibleName: string | null,
  nextAction: string,
): Hit => ({
  rule,
  entityType,
  entityId,
  responsibleName,
  result: { blocked: true, severity: RULE_SEVERITY[rule], explanation, responsibleRole, nextAction },
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Rule = (db: Db, app: ApplicationRow) => Hit[];

const RULES: Record<BlockerRule, Rule> = {
  DEFICIENCY_OPEN: (db, app) =>
    db.deficiencies
      .filter((d) => d.applicationId === app.id && !d.resolvedAt)
      .map((d) =>
        hit(
          "DEFICIENCY_OPEN",
          "APPLICATION",
          d.id,
          `Returned at ${STAGE_LABEL[d.stageCode]} on ${fmtDate(d.raisedAt)}: ${d.reason}`,
          "INSTITUTION",
          institutionOf(db, app.institutionId).name,
          "Fix the deficiency and resubmit the application",
        ),
      ),

  UNDERTAKING_OVERDUE: (db, app) =>
    db.undertakings
      .filter((u) => u.institutionId === app.institutionId && ["PENDING", "OVERDUE", "REJECTED"].includes(u.status) && u.dueDate < today(db))
      .map((u) =>
        hit(
          "UNDERTAKING_OVERDUE",
          "UNDERTAKING",
          u.id,
          `“${u.conditionText}” undertaking overdue by ${plural(daysBetween(u.dueDate, today(db)), "day")}`,
          "INSTITUTION",
          institutionOf(db, app.institutionId).name,
          u.status === "REJECTED" ? "Upload fresh evidence; the last upload was rejected" : "Upload evidence for the undertaking",
        ),
      ),

  DOC_EXPIRED: (db, app) =>
    currentDocuments(db, app.institutionId)
      .filter(({ validity }) => validity.validUntil && validity.validUntil < today(db))
      .map(({ doc, validity }) => {
        const renewal = pendingRenewal(db, doc.id);
        const label = DOC_TYPE_LABEL[doc.docType];
        return renewal
          ? hit("DOC_EXPIRED", "DOCUMENT", doc.id, `${label} expired on ${fmtDate(validity.validUntil!)}; a renewal is uploaded but not verified`, "SCRUTINY_OFFICER", officerFor(db, app.institutionId)?.name ?? null, "Verify the uploaded renewal")
          : hit("DOC_EXPIRED", "DOCUMENT", doc.id, `${label} expired ${plural(daysBetween(validity.validUntil!, today(db)), "day")} ago (${fmtDate(validity.validUntil!)})`, "INSTITUTION", institutionOf(db, app.institutionId).name, `Upload the renewed ${label.toLowerCase()}`);
      }),

  DOC_EXPIRING: (db, app) => {
    const window = Math.min(...(db.slaRules.find((r) => r.entityType === "DOCUMENT")?.warnBeforeDays ?? [30]));
    return currentDocuments(db, app.institutionId)
      .filter(({ validity }) => {
        if (!validity.validUntil) return false;
        const left = daysBetween(today(db), validity.validUntil);
        return left >= 0 && left <= window;
      })
      .filter(({ doc }) => !pendingRenewal(db, doc.id))
      .map(({ doc, validity }) =>
        hit(
          "DOC_EXPIRING",
          "DOCUMENT",
          doc.id,
          `${DOC_TYPE_LABEL[doc.docType]} expires in ${plural(daysBetween(today(db), validity.validUntil!), "day")} (${fmtDate(validity.validUntil!)})`,
          "INSTITUTION",
          institutionOf(db, app.institutionId).name,
          `Upload the renewal before ${fmtDate(validity.validUntil!)}`,
        ),
      );
  },

  EVC_NOT_SCHEDULED: (db, app) => {
    if (app.currentStage !== "EVC" || app.status !== "IN_STAGE") return [];
    const v = visitOf(db, app.id);
    if (!v || !["QUEUED", "OVERDUE"].includes(v.status) || v.dueBy >= today(db)) return [];
    const waited = daysBetween(v.queuedAt, nowIso(db));
    const ro = userById(db, app.assignedTo) ?? regionalOfficer(db, app.regionId);
    return [
      hit(
        "EVC_NOT_SCHEDULED",
        "EVC_VISIT",
        v.id,
        `Waiting ${plural(waited, "day")} for an EVC visit; it had to be scheduled by ${fmtDate(v.dueBy)}`,
        "REGIONAL_OFFICER",
        ro?.name ?? `${regionOf(db, app.regionId).name} Regional Office`,
        "Schedule the EVC visit and name the panel",
      ),
    ];
  },

  STAGE_SLA_BREACH: (db, app) => {
    if (!app.stageDueAt || !["IN_STAGE", "DECISION_PENDING"].includes(app.status) || nowIso(db) <= app.stageDueAt) return [];
    const stage = stageDef(db, app)!;
    const assignee = userById(db, app.assignedTo);
    const visit = visitOf(db, app.id);
    const next =
      stage.code === "SCRUTINY" ? "Complete scrutiny, or reassign the case"
      : stage.code === "EVC" ? (visit?.status === "COMPLETED" ? "Advance the case: the EVC report is in" : "Get the visit done and the report filed")
      : stage.code === "SAC_SHC" ? "Record the committee's outcome"
      : "Record the decision with reasons";
    return [
      hit(
        "STAGE_SLA_BREACH",
        "APPLICATION",
        app.id,
        `${STAGE_LABEL[stage.code]} at ${plural(daysInStage(db, app) ?? 0, "day")} against a ${stage.slaDays}-day SLA`,
        stage.assigneeRole,
        assignee?.name ?? null,
        next,
      ),
    ];
  },

  EVIDENCE_UNVERIFIED: (db, app) => {
    const officer = officerFor(db, app.institutionId);
    const evidence = db.undertakings
      .filter((u) => u.institutionId === app.institutionId && u.status === "EVIDENCE_SUBMITTED")
      .map((u) => {
        const doc = db.documents.find((d) => d.id === u.evidenceDocumentId);
        const ago = doc ? daysBetween(doc.uploadedAt, nowIso(db)) : 0;
        return hit(
          "EVIDENCE_UNVERIFIED",
          "UNDERTAKING",
          u.id,
          `Evidence for “${u.conditionText}” uploaded ${ago === 0 ? "today" : `${plural(ago, "day")} ago`}, not yet verified`,
          "SCRUTINY_OFFICER",
          officer?.name ?? null,
          "Check the evidence and verify or reject it",
        );
      });
    const renewals = db.documents
      .filter((d) => d.institutionId === app.institutionId && !d.verifiedAt && d.ocrData && d.docType !== "EVIDENCE" && d.docType !== "EVC_REPORT")
      .map((d) =>
        hit(
          "EVIDENCE_UNVERIFIED",
          "DOCUMENT",
          d.id,
          `${DOC_TYPE_LABEL[d.docType]} uploaded; the dates read by OCR are not yet confirmed`,
          "SCRUTINY_OFFICER",
          officer?.name ?? null,
          "Confirm the extracted dates against the document",
        ),
      );
    return [...evidence, ...renewals];
  },
};

export function evaluate(db: Db, app: ApplicationRow): Hit[] {
  if (!isActive(app)) return [];
  return (Object.keys(RULES) as BlockerRule[]).flatMap((r) => RULES[r](db, app));
}

/** Bring the `blockers` table in line with what the rules say right now. */
export function syncBlockers(db: Db, app: ApplicationRow) {
  const hits = evaluate(db, app);
  const open = db.blockers.filter((b) => b.applicationId === app.id && !b.clearedAt);
  let opened = 0;
  let cleared = 0;
  const key = (rule: string, id: string) => `${rule}:${id}`;
  const wanted = new Map(hits.map((h) => [key(h.rule, h.entityId), h]));

  for (const b of open) {
    const h = wanted.get(key(b.ruleCode, b.entityId));
    if (!h) {
      b.clearedAt = nowIso(db);
      cleared++;
    } else {
      b.explanation = h.result.explanation;
      b.responsibleRole = h.result.responsibleRole;
      b.responsibleName = h.responsibleName;
      b.nextAction = h.result.nextAction;
      wanted.delete(key(b.ruleCode, b.entityId));
    }
  }
  for (const h of wanted.values()) {
    db.blockers.push({
      id: nextId(db, "blk"),
      entityType: h.entityType,
      entityId: h.entityId,
      applicationId: app.id,
      ruleCode: h.rule,
      explanation: h.result.explanation,
      responsibleRole: h.result.responsibleRole,
      responsibleName: h.responsibleName,
      nextAction: h.result.nextAction,
      severity: h.result.severity,
      raisedAt: nowIso(db),
      clearedAt: null,
    });
    opened++;
  }
  return { opened, cleared };
}

export function syncAllBlockers(db: Db, institutionId?: string) {
  let opened = 0;
  let cleared = 0;
  for (const app of db.applications) {
    if (institutionId && app.institutionId !== institutionId) continue;
    if (!isActive(app) && !db.blockers.some((b) => b.applicationId === app.id && !b.clearedAt)) continue;
    const r = syncBlockers(db, app);
    opened += r.opened;
    cleared += r.cleared;
  }
  return { opened, cleared };
}

export const openBlockers = (db: Db, appId: string) => db.blockers.filter((b) => b.applicationId === appId && !b.clearedAt);
