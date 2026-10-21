import { Injectable } from "@nestjs/common";
import type { VerifyUndertakingBody } from "@flowpilot/shared";
import type { z } from "zod";
import type { UndertakingsQuery } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { conflict, forbidden, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { institutionOf, loadWorld, today, visibleInstitution } from "../../common/world";
import { toUndertaking } from "../applications/mapper";
import { AuditService } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { ClockService } from "../clock/clock.service";
import { NotificationsService } from "../notifications/notifications.service";
import { officerFor } from "../notifications/people";
import { RealtimeService } from "../notifications/realtime.service";

/** Undertakings (modules/undertakings): conditions attached to approvals, with evidence and officer verification. */
@Injectable()
export class UndertakingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly blockers: BlockersService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(actor: Actor, f: z.infer<typeof UndertakingsQuery>) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return w.undertakings
      .filter((u) => visibleInstitution(w, actor, u.institutionId))
      .filter((u) => !f.status || u.status === f.status)
      .filter((u) => !f.institutionId || u.institutionId === f.institutionId)
      .map((u) => toUndertaking(w, u))
      .filter((u) => !f.due || (f.due === "overdue" ? u.status === "OVERDUE" : u.daysToDue >= 0 && u.daysToDue <= 14 && u.status !== "VERIFIED"))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  async get(actor: Actor, id: string) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    const u = w.undertakings.find((x) => x.id === id);
    if (!u || !visibleInstitution(w, actor, u.institutionId)) throw notFound("Undertaking");
    return toUndertaking(w, u);
  }

  submitEvidence(actor: Actor, id: string, documentId: string) {
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const u = w.undertakings.find((x) => x.id === id);
      if (!u) throw notFound("Undertaking");
      if (actor.role !== "INSTITUTION" || actor.institutionId !== u.institutionId) throw forbidden("Only the institution uploads its evidence");
      if (!["PENDING", "OVERDUE", "REJECTED"].includes(u.status)) throw conflict("Evidence is already with AICTE", "BAD_STATE");
      const doc = w.documents.find((d) => d.id === documentId && d.institutionId === u.institutionId);
      if (!doc) throw notFound("Evidence document");
      await uow.tx.document.update({ where: { id: doc.id }, data: { undertakingId: u.id } });
      await uow.tx.undertaking.update({ where: { id: u.id }, data: { status: "EVIDENCE_SUBMITTED", evidenceDocumentId: doc.id, rejectionReason: null } });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "EVIDENCE_SUBMITTED",
        entityType: "UNDERTAKING",
        entityId: u.id,
        before: { status: u.status },
        after: { status: "EVIDENCE_SUBMITTED", documentId: doc.id, sha256: doc.sha256 },
      });
      const inst = institutionOf(w, u.institutionId);
      await this.notifications.notify(uow, [officerFor(w, inst.id)], "EVIDENCE_SUBMITTED", { institution: inst.name, condition: u.conditionText }, { applicationId: u.applicationId });
      await this.blockers.sync(uow, { institutionId: u.institutionId });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(inst.regionId));
      return u.id;
    });
  }

  verify(actor: Actor, id: string, body: VerifyUndertakingBody) {
    if (!["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(actor.role)) throw forbidden("Only scrutiny or regional officers verify evidence");
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const u = w.undertakings.find((x) => x.id === id);
      if (!u) throw notFound("Undertaking");
      const inst = institutionOf(w, u.institutionId);
      if (actor.regionId !== inst.regionId) throw forbidden("This undertaking is outside your region");
      if (u.status !== "EVIDENCE_SUBMITTED") throw conflict("There is no evidence waiting to be verified", "BAD_STATE");
      const now = this.clock.now();
      let status: "VERIFIED" | "OVERDUE" | "REJECTED";
      if (body.decision === "VERIFIED") {
        status = "VERIFIED";
        await uow.tx.undertaking.update({ where: { id: u.id }, data: { status, verifiedBy: actor.id, verifiedAt: now } });
        await uow.tx.escalation.updateMany({ where: { entityId: u.id, resolvedAt: null }, data: { resolvedAt: now } });
      } else {
        status = u.dueDate < today(w) ? "OVERDUE" : "REJECTED";
        await uow.tx.undertaking.update({ where: { id: u.id }, data: { status, rejectionReason: body.remarks ?? null } });
      }
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: body.decision === "VERIFIED" ? "UNDERTAKING_VERIFIED" : "EVIDENCE_REJECTED",
        entityType: "UNDERTAKING",
        entityId: u.id,
        before: { status: u.status },
        after: { status, remarks: body.remarks ?? null },
      });
      await this.blockers.sync(uow, { institutionId: u.institutionId });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(inst.regionId));
      return u.id;
    });
  }
}
