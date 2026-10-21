import { Injectable } from "@nestjs/common";
import type { CompleteVisitBody, ScheduleEvcBody } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { asDate, fmtDate } from "../../common/dates";
import { badRequest, conflict, forbidden, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { appById, inScope, institutionOf, loadWorld, regionOf, today, typeOf, userById, visitOf } from "../../common/world";
import { toVisit } from "../applications/mapper";
import { AuditService, sha256 } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { ClockService } from "../clock/clock.service";
import { StorageService } from "../documents/storage.service";
import { NotificationsService } from "../notifications/notifications.service";
import { institutionUsers } from "../notifications/people";
import { RealtimeService } from "../notifications/realtime.service";
import { renderEvcReportPdf } from "../reports/pdf";

/** EVC scheduling (modules/evc). Regional officers schedule visits; panel members file the report. */
@Injectable()
export class EvcService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly blockers: BlockersService,
    private readonly storage: StorageService,
    private readonly realtime: RealtimeService,
  ) {}

  async queue(actor: Actor) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return w.evcVisits
      .filter((v) => {
        const a = appById(w, v.applicationId)!;
        if (!inScope(w, actor, a)) return false;
        return actor.role === "EVC_MEMBER" ? v.members.includes(actor.name) : true;
      })
      .map((v) => toVisit(w, v))
      .sort((a, b) => (a.scheduledOn ?? a.dueBy).localeCompare(b.scheduledOn ?? b.dueBy));
  }

  async members() {
    const users = await this.prisma.user.findMany({ where: { role: "EVC_MEMBER", isActive: true }, orderBy: { name: "asc" } });
    return users.map((u) => ({ id: u.id, name: u.name, title: u.title }));
  }

  schedule(actor: Actor, applicationId: string, body: ScheduleEvcBody) {
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const app = appById(w, applicationId);
      if (!app || !inScope(w, actor, app)) throw notFound("Application");
      if (actor.role !== "REGIONAL_OFFICER" || actor.regionId !== app.regionId) throw forbidden("Only the regional officer for this region schedules EVC visits");
      const visit = visitOf(w, app.id);
      if (app.currentStage !== "EVC" || !visit || !["QUEUED", "OVERDUE"].includes(visit.status)) throw conflict("This case is not waiting for an EVC visit", "BAD_STATE");
      if (body.scheduledOn < today(w)) throw badRequest("Pick a visit date from today onwards", "BAD_DATE");
      const panel = w.users.filter((u) => u.isActive && u.role === "EVC_MEMBER" && body.members.includes(u.name));
      if (panel.length !== new Set(body.members).size) throw badRequest("Pick panel members from the EVC list", "BAD_MEMBERS");
      await uow.tx.evcVisit.update({ where: { id: visit.id }, data: { status: "SCHEDULED", scheduledOn: asDate(body.scheduledOn), members: body.members } });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "EVC_SCHEDULED",
        entityType: "EVC_VISIT",
        entityId: visit.id,
        before: { status: visit.status },
        after: { scheduledOn: body.scheduledOn, members: body.members },
      });
      await uow.tx.escalation.updateMany({ where: { entityId: visit.id, resolvedAt: null }, data: { resolvedAt: this.clock.now() } });
      const inst = institutionOf(w, app.institutionId);
      await this.notifications.notify(uow, [...institutionUsers(w, inst.id), ...panel], "EVC_SCHEDULED", { institution: inst.name, scheduledOn: fmtDate(body.scheduledOn) }, { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      uow.afterCommit.push(() => this.realtime.applicationChanged(app));
      return visit.id;
    });
  }

  async complete(actor: Actor, visitId: string, body: CompleteVisitBody) {
    // Checks first, then the PDF and its upload outside the transaction, then the state change.
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    const visit = w.evcVisits.find((v) => v.id === visitId);
    if (!visit) throw notFound("EVC visit");
    if (actor.role !== "EVC_MEMBER" || !visit.members.includes(actor.name)) throw forbidden("Only a member of this visit's panel can file the report");
    if (visit.status !== "SCHEDULED") throw conflict("This visit is not scheduled", "BAD_STATE");
    if (visit.scheduledOn && visit.scheduledOn > today(w)) throw conflict(`The visit is on ${fmtDate(visit.scheduledOn)}; file the report after it happens`, "TOO_EARLY");
    const app = appById(w, visit.applicationId)!;
    const inst = institutionOf(w, app.institutionId);
    const pdf = await renderEvcReportPdf({
      appNo: app.appNo,
      institution: `${inst.name}, ${inst.city}`,
      applicationType: typeOf(w, app).name,
      region: regionOf(w, app.regionId).name,
      scheduledOn: visit.scheduledOn,
      members: visit.members,
      filedBy: actor.name,
      filedAt: w.now,
      recommendation: body.recommendation,
      summary: body.summary,
    });
    const fileKey = `evc/${visit.id}/evc_report_${app.appNo}.pdf`;
    await this.storage.put(fileKey, pdf, "application/pdf");

    return this.prisma.work(async (uow) => {
      const fresh = await uow.tx.evcVisit.findUnique({ where: { id: visit.id } });
      if (fresh?.status !== "SCHEDULED") throw conflict("This visit is not scheduled", "BAD_STATE");
      const now = this.clock.now();
      const digest = sha256(pdf);
      const doc = await uow.tx.document.create({
        data: {
          institutionId: app.institutionId,
          applicationId: app.id,
          docType: "EVC_REPORT",
          fileName: `evc_report_${app.appNo}.pdf`,
          fileKey,
          sha256: digest,
          uploadedBy: actor.id,
          uploadedAt: now,
          verifiedBy: actor.id,
          verifiedAt: now,
        },
      });
      await uow.tx.evcVisit.update({
        where: { id: visit.id },
        data: { status: "COMPLETED", reportSummary: body.summary, recommendation: body.recommendation, reportDocumentId: doc.id, completedAt: now },
      });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "EVC_REPORT_SUBMITTED",
        entityType: "EVC_VISIT",
        entityId: visit.id,
        before: { status: "SCHEDULED" },
        after: { recommendation: body.recommendation, reportDocumentId: doc.id, sha256: digest },
      });
      await this.notifications.notify(uow, [userById(w, app.assignedTo)], "APPLICATION_ADVANCED", { appNo: app.appNo, institution: inst.name, stage: "EVC (report in)" }, { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      uow.afterCommit.push(() => this.realtime.applicationChanged(app));
      return visit.id;
    });
  }

  async get(actor: Actor, visitId: string) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    const v = w.evcVisits.find((x) => x.id === visitId);
    if (!v || !inScope(w, actor, appById(w, v.applicationId)!)) throw notFound("EVC visit");
    return toVisit(w, v);
  }
}
