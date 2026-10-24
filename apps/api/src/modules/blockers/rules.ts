import { DOC_TYPE_LABEL, RULE_SEVERITY, STAGE_LABEL, type BlockerRule, type BlockerRuleResult, type EntityType, type Role } from "@flowpilot/shared";
import { daysBetween, fmtDate } from "../../common/dates";
import {
  currentDocuments,
  daysInStage,
  institutionOf,
  isActive,
  pendingRenewal,
  regionOf,
  stageDef,
  today,
  userById,
  visitOf,
  type WApp,
  type World,
} from "../../common/world";
import { officerFor, regionalOfficer } from "../notifications/people";

/*
  The blocker registry (blueprint §Core Engines 2). Each rule is small and
  returns { blocked, severity, explanation, responsibleRole, nextAction }.
*/

export interface Hit {
  rule: BlockerRule;
  entityType: EntityType;
  entityId: string;
  responsibleName: string | null;
  result: BlockerRuleResult;
}

const hit = (rule: BlockerRule, entityType: EntityType, entityId: string, explanation: string, responsibleRole: Role, responsibleName: string | null, nextAction: string): Hit => ({
  rule,
  entityType,
  entityId,
  responsibleName,
  result: { blocked: true, severity: RULE_SEVERITY[rule], explanation, responsibleRole, nextAction },
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type Rule = (w: World, app: WApp) => Hit[];

export const RULES: Record<BlockerRule, Rule> = {
  DEFICIENCY_OPEN: (w, app) =>
    w.deficiencies
      .filter((d) => d.applicationId === app.id && !d.resolvedAt)
      .map((d) =>
        hit("DEFICIENCY_OPEN", "APPLICATION", d.id, `Returned at ${STAGE_LABEL[d.stageCode]} on ${fmtDate(d.raisedAt)}: ${d.reason}`, "INSTITUTION", institutionOf(w, app.institutionId).name, "Fix the deficiency and resubmit the application"),
      ),

  UNDERTAKING_OVERDUE: (w, app) =>
    w.undertakings
      .filter((u) => u.institutionId === app.institutionId && ["PENDING", "OVERDUE", "REJECTED"].includes(u.status) && u.dueDate < today(w))
      .map((u) =>
        hit(
          "UNDERTAKING_OVERDUE",
          "UNDERTAKING",
          u.id,
          `“${u.conditionText}” undertaking overdue by ${plural(daysBetween(u.dueDate, today(w)), "day")}`,
          "INSTITUTION",
          institutionOf(w, app.institutionId).name,
          u.status === "REJECTED" ? "Upload fresh evidence; the last upload was rejected" : "Upload evidence for the undertaking",
        ),
      ),

  DOC_EXPIRED: (w, app) =>
    currentDocuments(w, app.institutionId)
      .filter(({ validity }) => validity.validUntil && validity.validUntil < today(w))
      .map(({ doc, validity }) => {
        const label = DOC_TYPE_LABEL[doc.docType];
        return pendingRenewal(w, doc.id)
          ? hit("DOC_EXPIRED", "DOCUMENT", doc.id, `${label} expired on ${fmtDate(validity.validUntil!)}; a renewal is uploaded but not verified`, "SCRUTINY_OFFICER", officerFor(w, app.institutionId)?.name ?? null, "Verify the uploaded renewal")
          : hit("DOC_EXPIRED", "DOCUMENT", doc.id, `${label} expired ${plural(daysBetween(validity.validUntil!, today(w)), "day")} ago (${fmtDate(validity.validUntil!)})`, "INSTITUTION", institutionOf(w, app.institutionId).name, `Upload the renewed ${label.toLowerCase()}`);
      }),

  DOC_EXPIRING: (w, app) => {
    const window = Math.min(...(w.slaRules.find((r) => r.entityType === "DOCUMENT")?.warnBeforeDays ?? [30]));
    return currentDocuments(w, app.institutionId)
      .filter(({ validity }) => {
        if (!validity.validUntil) return false;
        const left = daysBetween(today(w), validity.validUntil);
        return left >= 0 && left <= window;
      })
      .filter(({ doc }) => !pendingRenewal(w, doc.id))
      .map(({ doc, validity }) =>
        hit(
          "DOC_EXPIRING",
          "DOCUMENT",
          doc.id,
          `${DOC_TYPE_LABEL[doc.docType]} expires in ${plural(daysBetween(today(w), validity.validUntil!), "day")} (${fmtDate(validity.validUntil!)})`,
          "INSTITUTION",
          institutionOf(w, app.institutionId).name,
          `Upload the renewal before ${fmtDate(validity.validUntil!)}`,
        ),
      );
  },

  EVC_NOT_SCHEDULED: (w, app) => {
    if (app.currentStage !== "EVC" || app.status !== "IN_STAGE") return [];
    const v = visitOf(w, app.id);
    if (!v || !["QUEUED", "OVERDUE"].includes(v.status) || v.dueBy >= today(w)) return [];
    const ro = userById(w, app.assignedTo) ?? regionalOfficer(w, app.regionId);
    return [
      hit(
        "EVC_NOT_SCHEDULED",
        "EVC_VISIT",
        v.id,
        `Waiting ${plural(daysBetween(v.queuedAt, w.now), "day")} for an EVC visit; it had to be scheduled by ${fmtDate(v.dueBy)}`,
        "REGIONAL_OFFICER",
        ro?.name ?? `${regionOf(w, app.regionId).name} Regional Office`,
        "Schedule the EVC visit and name the panel",
      ),
    ];
  },

  STAGE_SLA_BREACH: (w, app) => {
    if (!app.stageDueAt || !["IN_STAGE", "DECISION_PENDING"].includes(app.status) || w.now <= app.stageDueAt) return [];
    const stage = stageDef(w, app)!;
    const visit = visitOf(w, app.id);
    const next =
      stage.code === "SCRUTINY" ? "Complete scrutiny, or reassign the case"
      : stage.code === "EVC" ? (visit?.status === "COMPLETED" ? "Advance the case: the EVC report is in" : "Get the visit done and the report filed")
      : stage.code === "SAC_SHC" ? "Record the committee's outcome"
      : "Record the decision with reasons";
    return [
      hit("STAGE_SLA_BREACH", "APPLICATION", app.id, `${STAGE_LABEL[stage.code]} at ${plural(daysInStage(w, app) ?? 0, "day")} against a ${stage.slaDays}-day SLA`, stage.assigneeRole, userById(w, app.assignedTo)?.name ?? null, next),
    ];
  },

  EVIDENCE_UNVERIFIED: (w, app) => {
    const officer = officerFor(w, app.institutionId);
    const evidence = w.undertakings
      .filter((u) => u.institutionId === app.institutionId && u.status === "EVIDENCE_SUBMITTED")
      .map((u) => {
        const doc = w.documents.find((d) => d.id === u.evidenceDocumentId);
        const ago = doc ? daysBetween(doc.uploadedAt, w.now) : 0;
        return hit("EVIDENCE_UNVERIFIED", "UNDERTAKING", u.id, `Evidence for “${u.conditionText}” uploaded ${ago === 0 ? "today" : `${plural(ago, "day")} ago`}, not yet verified`, "SCRUTINY_OFFICER", officer?.name ?? null, "Check the evidence and verify or reject it");
      });
    const renewals = w.documents
      .filter((d) => d.institutionId === app.institutionId && !d.verifiedAt && !d.rejectedAt && !d.referredAt && d.ocrData && d.docType !== "EVIDENCE" && d.docType !== "EVC_REPORT")
      .map((d) => hit("EVIDENCE_UNVERIFIED", "DOCUMENT", d.id, `${DOC_TYPE_LABEL[d.docType]} uploaded; the dates read by OCR are not yet confirmed`, "SCRUTINY_OFFICER", officer?.name ?? null, "Confirm the extracted dates against the document"));
    const ro = regionalOfficer(w, app.regionId);
    const inspections = w.documents
      .filter((d) => d.institutionId === app.institutionId && !d.verifiedAt && !d.rejectedAt && d.referredAt)
      .map((d) =>
        hit(
          "EVIDENCE_UNVERIFIED",
          "DOCUMENT",
          d.id,
          `${DOC_TYPE_LABEL[d.docType]} sent for inspection on ${fmtDate(d.referredAt!)}: ${d.referReason ?? "the file alone could not settle it"}`,
          "REGIONAL_OFFICER",
          ro?.name ?? `${regionOf(w, app.regionId).name} Regional Office`,
          "Have it checked on site, then verify or reject the document",
        ),
      );
    return [...evidence, ...renewals, ...inspections];
  },
};

export function evaluate(w: World, app: WApp): Hit[] {
  if (!isActive(app)) return [];
  return (Object.keys(RULES) as BlockerRule[]).flatMap((r) => RULES[r](w, app));
}

export const openBlockers = (w: World, appId: string) => w.blockers.filter((b) => b.applicationId === appId && !b.clearedAt);
