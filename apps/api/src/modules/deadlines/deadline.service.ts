import { Injectable, Logger } from "@nestjs/common";
import { DOC_TYPE_LABEL, EXPIRING_DOC_TYPES, STAGE_LABEL, type DeadlineJobReport, type EntityType, type MessageTemplate, type SlaEntity } from "@flowpilot/shared";
import { daysBetween, fmtDate } from "../../common/dates";
import { PrismaService, type Uow } from "../../common/prisma.service";
import { currentDocuments, institutionOf, isActive, loadWorld, setting, today, userById, validityStatus, type World } from "../../common/world";
import { AuditService } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { StorageService } from "../documents/storage.service";
import { ClockService } from "../clock/clock.service";
import { NotificationsService } from "../notifications/notifications.service";
import { officerFor, regionalOfficer, resolveTargets } from "../notifications/people";
import { QueueService } from "../notifications/queue.service";
import { RealtimeService } from "../notifications/realtime.service";
import { compliance, delayRisk } from "../scoring/scoring";

/*
  Deadline job. The worker runs it every hour (BullMQ job scheduler) and the
  API asks for it right after the clock is advanced or an SLA rule changes.
  It checks stages, EVC visits, undertakings and documents against sla_rules,
  sends reminders, raises escalations one level at a time, and closes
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
  due: string; // YYYY-MM-DD or ISO time
  vars: Record<string, string | number>;
  templates: { reminder: MessageTemplate; overdue: MessageTemplate; escalated: MessageTemplate };
}

function tracked(w: World): Tracked[] {
  const out: Tracked[] = [];

  for (const app of w.applications) {
    if (!["IN_STAGE", "DECISION_PENDING"].includes(app.status) || !app.stageDueAt) continue;
    const inst = institutionOf(w, app.institutionId);
    out.push({
      kind: "STAGE",
      entityType: "APPLICATION",
      entityId: app.id,
      applicationId: app.id,
      institutionId: inst.id,
      regionId: app.regionId,
      assigneeId: app.assignedTo,
      due: app.stageDueAt,
      vars: { appNo: app.appNo, institution: inst.name, stage: STAGE_LABEL[app.currentStage!], assignee: userById(w, app.assignedTo)?.name ?? "unassigned", dueDate: fmtDate(app.stageDueAt) },
      templates: { reminder: "STAGE_REMINDER", overdue: "STAGE_OVERDUE", escalated: "STAGE_ESCALATED" },
    });
  }

  for (const v of w.evcVisits) {
    if (!["QUEUED", "OVERDUE"].includes(v.status)) continue;
    const app = w.applications.find((a) => a.id === v.applicationId)!;
    if (!isActive(app) || app.currentStage !== "EVC") continue;
    const inst = institutionOf(w, app.institutionId);
    out.push({
      kind: "EVC_VISIT",
      entityType: "EVC_VISIT",
      entityId: v.id,
      applicationId: app.id,
      institutionId: inst.id,
      regionId: app.regionId,
      assigneeId: app.assignedTo ?? regionalOfficer(w, app.regionId)?.id ?? null,
      due: v.dueBy,
      vars: { appNo: app.appNo, institution: inst.name, queuedAt: fmtDate(v.queuedAt), dueDate: fmtDate(v.dueBy) },
      templates: { reminder: "EVC_SCHEDULING_REMINDER", overdue: "EVC_ESCALATED", escalated: "EVC_ESCALATED" },
    });
  }

  for (const u of w.undertakings) {
    if (!["PENDING", "OVERDUE", "REJECTED"].includes(u.status)) continue;
    const inst = institutionOf(w, u.institutionId);
    out.push({
      kind: "UNDERTAKING",
      entityType: "UNDERTAKING",
      entityId: u.id,
      applicationId: u.applicationId,
      institutionId: inst.id,
      regionId: inst.regionId,
      assigneeId: officerFor(w, inst.id)?.id ?? null,
      due: u.dueDate,
      vars: { institution: inst.name, condition: u.conditionText, dueDate: fmtDate(u.dueDate) },
      templates: { reminder: "UNDERTAKING_REMINDER", overdue: "UNDERTAKING_OVERDUE", escalated: "UNDERTAKING_ESCALATED" },
    });
  }

  for (const d of w.documents) {
    const v = w.documentValidity.find((x) => x.documentId === d.id);
    if (!v?.validUntil || !d.verifiedAt || v.status === "RENEWED" || !EXPIRING_DOC_TYPES.includes(d.docType)) continue;
    const inst = institutionOf(w, d.institutionId);
    out.push({
      kind: "DOCUMENT",
      entityType: "DOCUMENT",
      entityId: d.id,
      applicationId: d.applicationId,
      institutionId: inst.id,
      regionId: inst.regionId,
      assigneeId: officerFor(w, inst.id)?.id ?? null,
      due: v.validUntil,
      vars: { institution: inst.name, docType: DOC_TYPE_LABEL[d.docType], validUntil: fmtDate(v.validUntil) },
      templates: { reminder: "DOC_EXPIRY_REMINDER", overdue: "DOC_EXPIRED", escalated: "DOC_ESCALATED" },
    });
  }
  return out;
}

@Injectable()
export class DeadlineService {
  private readonly log = new Logger("Deadlines");

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly blockers: BlockersService,
    private readonly queues: QueueService,
    private readonly realtime: RealtimeService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Retention (Admin > Score weights): stored files past their keeping period are removed. The document
   * record, its SHA-256 and the audit trail stay for good, so what was filed can still be proven.
   * Files leave storage only after the transaction commits.
   */
  private async applyRetention(uow: Uow, w: World) {
    const t = today(w);
    const rejectedDays = setting(w, "retention.rejectedFileDays", 365);
    const closedDays = Math.round(setting(w, "retention.closedCaseYears", 8) * 365.25);
    const closedOn = new Map(w.applications.filter((a) => a.decision || a.status === "WITHDRAWN").map((a) => [a.id, (a.decision?.decidedAt ?? a.submittedAt).slice(0, 10)]));
    const inUse = new Set(w.institutions.flatMap((i) => currentDocuments(w, i.id).map((c) => c.doc.id)));
    const due = w.documents.flatMap((d) => {
      if (d.purgedAt || inUse.has(d.id)) return [];
      if (d.rejectedAt && daysBetween(d.rejectedAt, t) > rejectedDays) return [{ d, rule: `rejected more than ${rejectedDays} day${rejectedDays === 1 ? "" : "s"} ago` }];
      const closed = d.applicationId ? closedOn.get(d.applicationId) : undefined;
      if (closed && daysBetween(closed, t) > closedDays) return [{ d, rule: `case closed more than ${setting(w, "retention.closedCaseYears", 8)} years ago` }];
      return [];
    });
    for (const { d, rule } of due) {
      await uow.tx.document.update({ where: { id: d.id }, data: { purgedAt: this.clock.now() } });
      await this.audit.write(uow.tx, { actorId: null, action: "DOCUMENT_PURGED", entityType: "DOCUMENT", entityId: d.id, after: { fileName: d.fileName, sha256: d.sha256, rule } });
      uow.afterCommit.push(() => this.storage.delete(d.fileKey).catch((e) => this.log.warn(`could not remove ${d.fileKey}: ${(e as Error).message}`)));
    }
    return due.length;
  }

  /** Statuses that follow from the date alone: overdue undertakings, expiring documents, late EVC scheduling. */
  private async updateStatuses(uow: Uow, w: World) {
    const t = today(w);
    for (const u of w.undertakings) {
      if (u.status === "PENDING" && u.dueDate < t) {
        await uow.tx.undertaking.update({ where: { id: u.id }, data: { status: "OVERDUE" } });
        await this.audit.write(uow.tx, { actorId: null, action: "UNDERTAKING_OVERDUE", entityType: "UNDERTAKING", entityId: u.id, before: { status: "PENDING" }, after: { status: "OVERDUE" } });
        u.status = "OVERDUE";
      }
    }
    for (const v of w.documentValidity) {
      const next = validityStatus(w, v);
      if (next !== v.status) {
        await uow.tx.documentValidity.update({ where: { id: v.id }, data: { status: next } });
        await this.audit.write(uow.tx, { actorId: null, action: "DOCUMENT_VALIDITY_CHANGED", entityType: "DOCUMENT", entityId: v.documentId, before: { status: v.status }, after: { status: next } });
        v.status = next;
      }
    }
    for (const v of w.evcVisits) {
      if (v.status === "QUEUED" && v.dueBy < t) {
        await uow.tx.evcVisit.update({ where: { id: v.id }, data: { status: "OVERDUE" } });
        await this.audit.write(uow.tx, { actorId: null, action: "EVC_SCHEDULING_OVERDUE", entityType: "EVC_VISIT", entityId: v.id, before: { status: "QUEUED" }, after: { status: "OVERDUE" } });
        v.status = "OVERDUE";
      }
    }
  }

  /** Cached scores on applications and institutions, so lists can sort without recomputing. */
  private async refreshScores(uow: Uow) {
    const w = await loadWorld(uow.tx, this.clock.nowIso());
    for (const app of w.applications) {
      const score = delayRisk(w, app).score;
      if (score !== app.riskScore) await uow.tx.application.update({ where: { id: app.id }, data: { riskScore: score } });
    }
    for (const inst of w.institutions) {
      const score = compliance(w, inst).score;
      if (score !== inst.complianceScore) await uow.tx.institution.update({ where: { id: inst.id }, data: { complianceScore: score } });
    }
  }

  async run(): Promise<DeadlineJobReport> {
    await this.clock.refresh(true);
    const report = await this.prisma.work(async (uow) => {
      // one run at a time, whoever started it (worker schedule, clock advance, SLA change)
      await uow.tx.$executeRaw`SELECT pg_advisory_xact_lock(424243)`;
      let remindersSent = 0;
      let escalationsRaised = 0;
      let notificationsSent = 0;
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      await this.updateStatuses(uow, w);
      const filesPurged = await this.applyRetention(uow, w);
      const t = today(w);
      const items = tracked(w);

      const sentReminders = new Set(
        (await uow.tx.notification.findMany({ where: { dedupeKey: { startsWith: "R:" } }, select: { dedupeKey: true }, distinct: ["dedupeKey"] })).map((n) => n.dedupeKey),
      );
      const raised = new Set((await uow.tx.escalation.findMany({ select: { entityId: true, episode: true, level: true } })).map((e) => `${e.entityId}:${e.episode}:${e.level}`));

      for (const item of items) {
        const rule = w.slaRules.find((r) => r.entityType === item.kind);
        if (!rule) continue;
        const episode = item.due.slice(0, 10);
        const daysToDue = daysBetween(t, item.due);
        const ctx = { assigneeId: item.assigneeId, regionId: item.regionId, institutionId: item.institutionId };

        // Level 0: reminders before the due date. After a clock jump, only the most urgent window is sent.
        if (daysToDue >= 0) {
          const window = [...rule.warnBeforeDays].sort((a, b) => a - b).find((d) => daysToDue <= d);
          const key = window !== undefined ? `R:${item.entityId}:${episode}:${window}` : null;
          if (key && !sentReminders.has(key)) {
            sentReminders.add(key);
            const to = item.kind === "STAGE" || item.kind === "EVC_VISIT" ? resolveTargets(w, ["ASSIGNEE"], ctx) : resolveTargets(w, ["INSTITUTION", "ASSIGNEE"], ctx);
            notificationsSent += await this.notifications.notify(uow, to, item.templates.reminder, { ...item.vars, days: daysToDue }, { level: 0, applicationId: item.applicationId, dedupeKey: key });
            remindersSent++;
          }
        }

        // Levels 1–3: once the due date has passed, climb one rung at a time.
        if (daysToDue < 0) {
          const daysOver = -daysToDue;
          for (const step of rule.escalationLevels) {
            if (daysOver < step.afterDays || raised.has(`${item.entityId}:${episode}:${step.level}`)) continue;
            raised.add(`${item.entityId}:${episode}:${step.level}`);
            const to = resolveTargets(w, step.notify, ctx);
            const reason = step.level === 1 ? "Due date passed" : `${daysOver} days past due`;
            if (to.length) {
              await uow.tx.escalation.createMany({
                data: to.map((u) => ({
                  entityType: item.entityType,
                  entityId: item.entityId,
                  applicationId: item.applicationId,
                  level: step.level,
                  escalatedTo: u.id,
                  reason,
                  episode,
                  raisedAt: this.clock.now(),
                })),
              });
            }
            await this.audit.write(uow.tx, {
              actorId: null,
              action: `ESCALATED_L${step.level}`,
              entityType: item.entityType,
              entityId: item.entityId,
              after: { level: step.level, to: to.map((u) => u.name), reason },
            });
            notificationsSent += await this.notifications.notify(uow, to, step.level === 1 ? item.templates.overdue : item.templates.escalated, { ...item.vars, level: step.level, daysOver }, {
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
      const stale = w.escalations.filter((e) => live.get(e.entityId) !== e.episode);
      if (stale.length) {
        await uow.tx.escalation.updateMany({ where: { id: { in: stale.map((e) => e.id) } }, data: { resolvedAt: this.clock.now() } });
        const closed = new Map(stale.map((e) => [`${e.entityId}:${e.level}`, e]));
        for (const e of closed.values()) {
          await this.audit.write(uow.tx, { actorId: null, action: "ESCALATION_CLOSED", entityType: e.entityType, entityId: e.entityId, after: { level: e.level } });
        }
      }

      const { opened, cleared } = await this.blockers.sync(uow);
      await this.refreshScores(uow);
      uow.afterCommit.push(() => this.realtime.dashboardsChanged());
      return { ranAt: this.clock.nowIso(), remindersSent, escalationsRaised, blockersOpened: opened, blockersCleared: cleared, notificationsSent, filesPurged };
    });
    await this.queues.saveLastJob(report);
    if (report.escalationsRaised || report.remindersSent) this.log.log(`reminders ${report.remindersSent}, escalations ${report.escalationsRaised}, blockers +${report.blockersOpened}/-${report.blockersCleared}`);
    return report;
  }

  /** Clock advance / SLA change: prefer the worker (blueprint), run here if no worker is up. */
  async runNow(): Promise<DeadlineJobReport> {
    return (await this.queues.runDeadlineScanOnWorker()) ?? this.run();
  }
}
