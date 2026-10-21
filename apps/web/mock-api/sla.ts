import {
  DOC_TYPE_LABEL,
  EXPIRING_DOC_TYPES,
  STAGE_LABEL,
  type DeadlineJobReport,
  type EntityType,
  type MessageTemplate,
  type SlaEntity,
} from "@flowpilot/shared";
import { syncAllBlockers } from "./blockers";
import { daysBetween, fmtDate, now, nowIso, today, userById, writeAudit } from "./core";
import { nextId, type Db } from "./db";
import { institutionOf, isActive, validityOf, validityStatus } from "./helpers";
import { notify, officerFor, regionalOfficer, resolveTargets } from "./notifications";
import { refreshRiskScores } from "./scoring";

/*
  Deadline job (worker/, BullMQ). Runs every hour and right after the clock
  is advanced. Checks stages, EVC visits, undertakings and documents against
  sla_rules, sends reminders, raises escalations level by level, and closes
  escalations whose item is done.
*/

interface Tracked {
  kind: SlaEntity;
  entityType: EntityType;
  entityId: string;
  applicationId: string | null;
  institutionId: string;
  regionId: string;
  assigneeId: string | null;
  due: string; // ISO date or datetime
  vars: Record<string, string | number>;
  templates: { reminder: MessageTemplate; overdue: MessageTemplate; escalated: MessageTemplate };
}

function tracked(db: Db): Tracked[] {
  const out: Tracked[] = [];

  for (const app of db.applications) {
    if (!["IN_STAGE", "DECISION_PENDING"].includes(app.status) || !app.stageDueAt) continue;
    const inst = institutionOf(db, app.institutionId);
    out.push({
      kind: "STAGE",
      entityType: "APPLICATION",
      entityId: app.id,
      applicationId: app.id,
      institutionId: inst.id,
      regionId: app.regionId,
      assigneeId: app.assignedTo,
      due: app.stageDueAt,
      vars: { appNo: app.appNo, institution: inst.name, stage: STAGE_LABEL[app.currentStage!], assignee: userById(db, app.assignedTo)?.name ?? "unassigned", dueDate: fmtDate(app.stageDueAt) },
      templates: { reminder: "STAGE_REMINDER", overdue: "STAGE_OVERDUE", escalated: "STAGE_ESCALATED" },
    });
  }

  for (const v of db.evcVisits) {
    if (!["QUEUED", "OVERDUE"].includes(v.status)) continue;
    const app = db.applications.find((a) => a.id === v.applicationId)!;
    if (!isActive(app) || app.currentStage !== "EVC") continue;
    const inst = institutionOf(db, app.institutionId);
    out.push({
      kind: "EVC_VISIT",
      entityType: "EVC_VISIT",
      entityId: v.id,
      applicationId: app.id,
      institutionId: inst.id,
      regionId: app.regionId,
      assigneeId: app.assignedTo ?? regionalOfficer(db, app.regionId)?.id ?? null,
      due: v.dueBy,
      vars: { appNo: app.appNo, institution: inst.name, queuedAt: fmtDate(v.queuedAt), dueDate: fmtDate(v.dueBy) },
      templates: { reminder: "EVC_SCHEDULING_REMINDER", overdue: "EVC_ESCALATED", escalated: "EVC_ESCALATED" },
    });
  }

  for (const u of db.undertakings) {
    if (!["PENDING", "OVERDUE", "REJECTED"].includes(u.status)) continue;
    const inst = institutionOf(db, u.institutionId);
    out.push({
      kind: "UNDERTAKING",
      entityType: "UNDERTAKING",
      entityId: u.id,
      applicationId: u.applicationId,
      institutionId: inst.id,
      regionId: inst.regionId,
      assigneeId: officerFor(db, inst.id)?.id ?? null,
      due: u.dueDate,
      vars: { institution: inst.name, condition: u.conditionText, dueDate: fmtDate(u.dueDate) },
      templates: { reminder: "UNDERTAKING_REMINDER", overdue: "UNDERTAKING_OVERDUE", escalated: "UNDERTAKING_ESCALATED" },
    });
  }

  for (const d of db.documents) {
    const v = validityOf(db, d.id);
    if (!v?.validUntil || !d.verifiedAt || v.status === "RENEWED" || !EXPIRING_DOC_TYPES.includes(d.docType)) continue;
    const inst = institutionOf(db, d.institutionId);
    out.push({
      kind: "DOCUMENT",
      entityType: "DOCUMENT",
      entityId: d.id,
      applicationId: d.applicationId,
      institutionId: inst.id,
      regionId: inst.regionId,
      assigneeId: officerFor(db, inst.id)?.id ?? null,
      due: v.validUntil,
      vars: { institution: inst.name, docType: DOC_TYPE_LABEL[d.docType], validUntil: fmtDate(v.validUntil) },
      templates: { reminder: "DOC_EXPIRY_REMINDER", overdue: "DOC_EXPIRED", escalated: "DOC_ESCALATED" },
    });
  }
  return out;
}

function updateStatuses(db: Db) {
  const t = today(db);
  for (const u of db.undertakings) {
    if (u.status === "PENDING" && u.dueDate < t) {
      u.status = "OVERDUE";
      writeAudit(db, { actor: null, action: "UNDERTAKING_OVERDUE", entityType: "UNDERTAKING", entityId: u.id, before: { status: "PENDING" }, after: { status: "OVERDUE" } });
    }
  }
  for (const v of db.documentValidity) {
    const next = validityStatus(db, v);
    if (next !== v.status) {
      writeAudit(db, { actor: null, action: "DOCUMENT_VALIDITY_CHANGED", entityType: "DOCUMENT", entityId: v.documentId, before: { status: v.status }, after: { status: next } });
      v.status = next;
    }
  }
  for (const v of db.evcVisits) {
    if (v.status === "QUEUED" && v.dueBy < t) {
      v.status = "OVERDUE";
      writeAudit(db, { actor: null, action: "EVC_SCHEDULING_OVERDUE", entityType: "EVC_VISIT", entityId: v.id, before: { status: "QUEUED" }, after: { status: "OVERDUE" } });
    }
  }
}

export function runDeadlineJob(db: Db): DeadlineJobReport {
  let remindersSent = 0;
  let escalationsRaised = 0;
  let notificationsSent = 0;
  updateStatuses(db);
  const t = today(db);
  const items = tracked(db);

  for (const item of items) {
    const rule = db.slaRules.find((r) => r.entityType === item.kind);
    if (!rule) continue;
    const episode = item.due.slice(0, 10);
    const daysToDue = daysBetween(t, item.due);
    const ctx = { assigneeId: item.assigneeId, regionId: item.regionId, institutionId: item.institutionId };

    // Level 0: reminders before the due date. After a clock jump, send only the most urgent one.
    if (daysToDue >= 0) {
      const due = [...rule.warnBeforeDays].sort((a, b) => a - b).filter((d) => daysToDue <= d);
      const unsent = due.filter((d) => !db.reminderLog.has(`${item.entityId}:${episode}:R${d}`));
      if (unsent.length) {
        for (const d of due) db.reminderLog.add(`${item.entityId}:${episode}:R${d}`);
        const to = item.kind === "STAGE" || item.kind === "EVC_VISIT" ? resolveTargets(db, ["ASSIGNEE"], ctx) : resolveTargets(db, ["INSTITUTION", "ASSIGNEE"], ctx);
        notificationsSent += notify(db, to, item.templates.reminder, { ...item.vars, days: daysToDue }, { level: 0, applicationId: item.applicationId });
        remindersSent++;
      }
    }

    // Levels 1–3: once the due date has passed, climb one rung at a time.
    if (daysToDue < 0) {
      const daysOver = -daysToDue;
      for (const step of rule.escalationLevels) {
        if (daysOver < step.afterDays) continue;
        const exists = db.escalations.some((e) => e.entityId === item.entityId && e.episode === episode && e.level === step.level);
        if (exists) continue;
        const to = resolveTargets(db, step.notify, ctx);
        const reason = step.level === 1 ? "Due date passed" : `${daysOver} days past due`;
        for (const user of to) {
          db.escalations.push({
            id: nextId(db, "esc"),
            entityType: item.entityType,
            entityId: item.entityId,
            applicationId: item.applicationId,
            level: step.level,
            escalatedTo: user.id,
            reason,
            createdAt: nowIso(db),
            resolvedAt: null,
            episode,
          });
        }
        writeAudit(db, { actor: null, action: `ESCALATED_L${step.level}`, entityType: item.entityType, entityId: item.entityId, after: { level: step.level, to: to.map((u) => u.name), reason } });
        notificationsSent += notify(db, to, step.level === 1 ? item.templates.overdue : item.templates.escalated, { ...item.vars, level: step.level, daysOver }, {
          level: step.level,
          channels: step.channels,
          applicationId: item.applicationId,
        });
        escalationsRaised++;
      }
    }
  }

  // Close escalations whose item is finished, or whose deadline moved on.
  const live = new Map(items.map((i) => [i.entityId, i.due.slice(0, 10)]));
  for (const e of db.escalations) {
    if (e.resolvedAt) continue;
    if (live.get(e.entityId) !== e.episode) {
      e.resolvedAt = nowIso(db);
      writeAudit(db, { actor: null, action: "ESCALATION_CLOSED", entityType: e.entityType, entityId: e.entityId, after: { level: e.level } });
    }
  }

  const { opened, cleared } = syncAllBlockers(db);
  refreshRiskScores(db);
  db.lastJobAt = now(db).getTime();
  db.lastJob = { ranAt: nowIso(db), remindersSent, escalationsRaised, blockersOpened: opened, blockersCleared: cleared, notificationsSent };
  return db.lastJob;
}
