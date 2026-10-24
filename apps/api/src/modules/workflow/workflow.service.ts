import { Injectable } from "@nestjs/common";
import { OUTCOME_LABEL, STAGE_LABEL, type CreateApplicationBody, type DecisionOutcome, type Role, type StageCode, type WorkflowAction } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { addDays, addDaysDate, asDate } from "../../common/dates";
import { badRequest, conflict, forbidden, notFound } from "../../common/errors";
import { PrismaService, type Uow } from "../../common/prisma.service";
import { appById, institutionOf, loadWorld, regionOf, routeOf, stageDef, today, userById, visitOf, type WApp, type World } from "../../common/world";
import { AuditService } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { openBlockers } from "../blockers/rules";
import { ClockService } from "../clock/clock.service";
import { NotificationsService } from "../notifications/notifications.service";
import { institutionUsers } from "../notifications/people";
import { RealtimeService } from "../notifications/realtime.service";
import { openCaseCount } from "../scoring/scoring";
import { allowedActions, canWorkStage } from "./permissions";

const NATIONAL_ROLES: Role[] = ["COMMITTEE_MEMBER", "BUREAU_HEAD"];

/**
 * Workflow engine (modules/workflow). The only code that changes an
 * application's status or stage. Each transition checks the actor, writes the
 * stage history, the audit entry and the notifications in one transaction.
 */
@Injectable()
export class WorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly blockers: BlockersService,
    private readonly realtime: RealtimeService,
  ) {}

  private world(uow: Uow) {
    return loadWorld(uow.tx, this.clock.nowIso());
  }

  pickAssignee(w: World, role: Role, regionId: string) {
    const pool = w.users.filter((u) => u.isActive && u.role === role && (NATIONAL_ROLES.includes(role) || u.regionId === regionId));
    return [...pool].sort((a, b) => openCaseCount(w, a.id) - openCaseCount(w, b.id))[0] ?? null;
  }

  private vars(w: World, app: WApp, extra: Record<string, string | number> = {}) {
    return {
      appNo: app.appNo,
      institution: institutionOf(w, app.institutionId).name,
      stage: app.currentStage ? STAGE_LABEL[app.currentStage] : "–",
      route: routeOf(w, app).name,
      ...extra,
    };
  }

  private async event(uow: Uow, app: WApp, action: WorkflowAction, actorId: string | null, remarks: string | null = null) {
    const at = this.clock.now();
    await uow.tx.stageHistory.create({ data: { applicationId: app.id, stageCode: app.currentStage, enteredAt: at, exitedAt: at, actorId, action, remarks } });
  }

  private async closeStint(uow: Uow, appId: string) {
    const stint = await uow.tx.stageHistory.findFirst({ where: { applicationId: appId, exitedAt: null }, orderBy: { enteredAt: "desc" } });
    if (stint) await uow.tx.stageHistory.update({ where: { id: stint.id }, data: { exitedAt: this.clock.now() } });
  }

  private async resolveEscalations(uow: Uow, entityId: string, actorId: string | null) {
    const open = await uow.tx.escalation.findMany({ where: { entityId, resolvedAt: null } });
    if (!open.length) return;
    await uow.tx.escalation.updateMany({ where: { entityId, resolvedAt: null }, data: { resolvedAt: this.clock.now() } });
    for (const level of new Set(open.map((e) => e.level))) {
      await this.audit.write(uow.tx, { actorId, action: "ESCALATION_CLOSED", entityType: open[0].entityType as never, entityId, after: { level } });
    }
  }

  private changed(uow: Uow, app: { id: string; regionId: string; institutionId: string }) {
    uow.afterCommit.push(() => this.realtime.applicationChanged(app));
  }

  private snapshot = (app: Pick<WApp, "status" | "currentStage" | "assignedTo">) => ({ status: app.status, stage: app.currentStage, assignedTo: app.assignedTo });

  /** Put the case into a stage: fresh deadline, an assignee, a history row, and an EVC visit if needed. */
  private async enterStage(uow: Uow, w: World, app: WApp, code: StageCode, actorId: string | null, opts: { keepAssignee?: boolean; action?: WorkflowAction } = {}) {
    const stage = stageDef(w, app, code);
    if (!stage) throw badRequest(`Stage ${code} is not in this route`);
    const before = this.snapshot(app);
    const enteredAt = this.clock.nowIso();
    const assignedTo = opts.keepAssignee ? app.assignedTo : this.pickAssignee(w, stage.assigneeRole, app.regionId)?.id ?? null;
    const status = code === "DECISION" ? "DECISION_PENDING" : "IN_STAGE";
    const stageDueAt = addDays(enteredAt, stage.slaDays);
    await uow.tx.application.update({ where: { id: app.id }, data: { currentStage: code, status, stageEnteredAt: new Date(enteredAt), stageDueAt: new Date(stageDueAt), assignedTo } });
    Object.assign(app, { currentStage: code, status, stageEnteredAt: enteredAt, stageDueAt, assignedTo });
    await uow.tx.stageHistory.create({ data: { applicationId: app.id, stageCode: code, enteredAt: new Date(enteredAt), actorId, action: opts.action ?? "ENTER_STAGE" } });

    const visit = visitOf(w, app.id);
    if (code === "EVC" && !["SCHEDULED", "COMPLETED"].includes(visit?.status ?? "")) {
      const rule = w.slaRules.find((r) => r.entityType === "EVC_VISIT");
      await uow.tx.evcVisit.create({
        data: { applicationId: app.id, queuedAt: new Date(enteredAt), dueBy: asDate(addDaysDate(today(w), rule?.dueDays ?? 10)), members: [], status: "QUEUED" },
      });
    }
    await this.audit.write(uow.tx, { actorId, action: "STAGE_ENTERED", entityType: "APPLICATION", entityId: app.id, before, after: { ...this.snapshot(app), dueAt: stageDueAt } });
    await this.notifications.notify(uow, [userById(w, assignedTo)], "APPLICATION_ADVANCED", this.vars(w, app), { applicationId: app.id });
  }

  private requireBlockersClear(w: World, app: WApp) {
    const blocking = openBlockers(w, app.id).filter((b) => b.severity === "BLOCKING");
    if (blocking.length) {
      throw conflict(
        `This case cannot move while ${blocking.length} blocking issue${blocking.length > 1 ? "s are" : " is"} open`,
        "BLOCKED",
        blocking.map((b) => ({ ruleCode: b.ruleCode, explanation: b.explanation })),
      );
    }
  }

  private load(w: World, id: string) {
    const app = appById(w, id);
    if (!app) throw notFound("Application");
    return app;
  }

  /* ── Transitions ─────────────────────────────────────────── */

  submit(actor: Actor, body: CreateApplicationBody) {
    return this.prisma.work(async (uow) => {
      if (actor.role !== "INSTITUTION" || !actor.institutionId) throw forbidden("Only institutions submit applications");
      const w = await this.world(uow);
      const type = w.applicationTypes.find((t) => t.id === body.applicationTypeId);
      if (!type) throw badRequest("Unknown application type", "BAD_TYPE");
      const route = w.routeTemplates.find((r) => r.id === type.routeTemplateId)!;
      const inst = institutionOf(w, actor.institutionId);
      const region = regionOf(w, inst.regionId);
      const submittedAt = this.clock.nowIso();
      const inRegion = w.applications.filter((a) => a.regionId === region.id).length;
      const details = Object.fromEntries(
        // handbook answers first, so they can never overwrite the core fields
        Object.entries({ ...body.answers, programme: body.programme, currentIntake: body.currentIntake, proposedIntake: body.proposedIntake, remarks: body.remarks }).filter(
          ([, v]) => v !== undefined && v !== "",
        ),
      ) as Record<string, string | number>;
      const created = await uow.tx.application.create({
        data: {
          appNo: `APP-${submittedAt.slice(2, 4)}-${region.code}-${String(1407 + inRegion * 7).padStart(5, "0")}`,
          institutionId: inst.id,
          applicationTypeId: type.id,
          routeTemplateId: route.id,
          status: "SUBMITTED",
          regionId: inst.regionId,
          submittedAt: new Date(submittedAt),
          details,
        },
      });
      const app: WApp = {
        id: created.id, appNo: created.appNo, institutionId: inst.id, applicationTypeId: type.id, routeTemplateId: route.id, currentStage: null,
        status: "SUBMITTED", regionId: inst.regionId, assignedTo: null, submittedAt, stageEnteredAt: null, stageDueAt: null, riskScore: 0, details, decision: null,
      };
      w.applications.push(app);
      await this.event(uow, app, "SUBMIT", actor.id, `Routed to “${route.name}” (v${route.version}) because the type is ${type.name}`);
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_SUBMITTED", entityType: "APPLICATION", entityId: app.id, after: { appNo: app.appNo, type: type.name, route: route.code, routeVersion: route.version } });
      await this.enterStage(uow, w, app, route.stages[0].code, null);
      await this.notifications.notify(uow, institutionUsers(w, inst.id), "APPLICATION_SUBMITTED", this.vars(w, app), { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }

  advance(actor: Actor, id: string, remarks?: string) {
    return this.prisma.work(async (uow) => {
      await this.blockers.sync(uow, { applicationIds: [id] });
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (app.status !== "IN_STAGE" || app.currentStage === "DECISION") throw conflict("Only a case that is in a review stage can be advanced", "BAD_STATE");
      if (!canWorkStage(w, app, actor)) throw forbidden(`Only the ${stageDef(w, app)?.assigneeRole.replaceAll("_", " ").toLowerCase()} working this stage can advance it`);
      this.requireBlockersClear(w, app);
      if (app.currentStage === "EVC" && visitOf(w, app.id)?.status !== "COMPLETED") throw conflict("The EVC visit report has not been submitted yet", "TASKS_PENDING");
      const route = routeOf(w, app);
      const next = route.stages[route.stages.findIndex((s) => s.code === app.currentStage) + 1];
      const from = app.currentStage!;
      await this.closeStint(uow, app.id);
      await this.event(uow, app, "ADVANCE", actor.id, remarks ?? null);
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_ADVANCED", entityType: "APPLICATION", entityId: app.id, before: { stage: from }, after: { stage: next.code, remarks: remarks ?? null } });
      await this.resolveEscalations(uow, app.id, actor.id);
      await this.enterStage(uow, w, app, next.code, actor.id);
      await this.notifications.notify(uow, institutionUsers(w, app.institutionId), "APPLICATION_ADVANCED", this.vars(w, app), { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }

  returnForDeficiency(actor: Actor, id: string, reason: string) {
    return this.prisma.work(async (uow) => {
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (app.status !== "IN_STAGE") throw conflict("Only a case in a review stage can be returned", "BAD_STATE");
      if (!canWorkStage(w, app, actor)) throw forbidden("Only the official working this stage can return it");
      if (!stageDef(w, app)?.canReturn) throw conflict("This stage cannot return cases", "NO_RETURN");
      const before = this.snapshot(app);
      await uow.tx.deficiency.create({ data: { applicationId: app.id, stageCode: app.currentStage!, reason, raisedBy: actor.id, raisedAt: this.clock.now() } });
      await this.closeStint(uow, app.id);
      await this.event(uow, app, "RETURN", actor.id, reason);
      await uow.tx.application.update({ where: { id: app.id }, data: { status: "RETURNED", stageDueAt: null } });
      app.status = "RETURNED";
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_RETURNED", entityType: "APPLICATION", entityId: app.id, before, after: { ...this.snapshot(app), reason } });
      await this.resolveEscalations(uow, app.id, actor.id);
      await this.notifications.notify(uow, institutionUsers(w, app.institutionId), "APPLICATION_RETURNED", this.vars(w, app, { actor: actor.name, reason }), {
        applicationId: app.id,
        channels: ["IN_APP", "EMAIL", "SMS"],
      });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }

  resubmit(actor: Actor, id: string, remarks?: string) {
    return this.prisma.work(async (uow) => {
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (app.status !== "RETURNED") throw conflict("Only a returned application can be resubmitted", "BAD_STATE");
      if (actor.role !== "INSTITUTION" || actor.institutionId !== app.institutionId) throw forbidden("Only the institution can resubmit");
      await uow.tx.deficiency.updateMany({ where: { applicationId: app.id, resolvedAt: null }, data: { resolvedAt: this.clock.now() } });
      await this.event(uow, app, "RESUBMIT", actor.id, remarks ?? null);
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_RESUBMITTED", entityType: "APPLICATION", entityId: app.id, before: { status: "RETURNED" }, after: { stage: app.currentStage, remarks: remarks ?? null } });
      await this.enterStage(uow, w, app, app.currentStage!, actor.id, { keepAssignee: true, action: "RESUBMIT" });
      await this.notifications.notify(uow, [userById(w, app.assignedTo)], "APPLICATION_RESUBMITTED", this.vars(w, app), { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }

  decide(actor: Actor, id: string, body: { outcome: DecisionOutcome; reason: string; undertakings: { conditionText: string; dueDate: string }[] }) {
    return this.prisma.work(async (uow) => {
      await this.blockers.sync(uow, { applicationIds: [id] });
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (app.status !== "DECISION_PENDING") throw conflict("This case is not waiting for a decision", "BAD_STATE");
      if (actor.role !== "BUREAU_HEAD") throw forbidden("Only the competent authority records decisions");
      if (body.outcome !== "REJECTED") this.requireBlockersClear(w, app);
      const before = this.snapshot(app);
      const decidedAt = this.clock.now();
      await this.closeStint(uow, app.id);
      await this.event(uow, app, "DECIDE", actor.id, `${OUTCOME_LABEL[body.outcome]}: ${body.reason}`);
      await uow.tx.application.update({
        where: { id: app.id },
        data: { status: body.outcome, currentStage: null, stageDueAt: null, decisionReason: body.reason, decidedBy: actor.id, decidedAt },
      });
      const created = [];
      for (const u of body.undertakings) {
        created.push(
          await uow.tx.undertaking.create({
            data: { applicationId: app.id, institutionId: app.institutionId, conditionText: u.conditionText, dueDate: asDate(u.dueDate), status: "PENDING" },
          }),
        );
      }
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "DECISION_RECORDED",
        entityType: "APPLICATION",
        entityId: app.id,
        before,
        after: { outcome: body.outcome, reason: body.reason, undertakings: created.map((u) => ({ id: u.id, condition: u.conditionText, dueDate: u.dueDate.toISOString().slice(0, 10) })) },
      });
      await this.resolveEscalations(uow, app.id, actor.id);
      await this.notifications.notify(uow, institutionUsers(w, app.institutionId), "DECISION_RECORDED", this.vars(w, app, { outcome: OUTCOME_LABEL[body.outcome], reason: body.reason, actor: actor.name }), {
        applicationId: app.id,
        channels: ["IN_APP", "EMAIL", "SMS"],
      });
      await this.blockers.sync(uow, { institutionId: app.institutionId });
      this.changed(uow, app);
      return app.id;
    });
  }

  /** Withdrawal (status WITHDRAWN): used by the seed; the blueprint lists no endpoint for it yet. */
  withdraw(actor: Actor, id: string) {
    return this.prisma.work(async (uow) => {
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (actor.role !== "INSTITUTION" || actor.institutionId !== app.institutionId) throw forbidden("Only the institution can withdraw");
      const before = this.snapshot(app);
      await this.closeStint(uow, app.id);
      await this.event(uow, app, "WITHDRAW", actor.id, "Withdrawn by the institution");
      await uow.tx.application.update({ where: { id: app.id }, data: { status: "WITHDRAWN", currentStage: null, stageDueAt: null } });
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_WITHDRAWN", entityType: "APPLICATION", entityId: app.id, before, after: { status: "WITHDRAWN" } });
      await this.resolveEscalations(uow, app.id, actor.id);
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }

  reassign(actor: Actor, id: string, userId: string) {
    return this.prisma.work(async (uow) => {
      const w = await this.world(uow);
      const app = this.load(w, id);
      if (!allowedActions(w, app, actor).includes("REASSIGN")) throw forbidden();
      const target = userById(w, userId);
      const stage = stageDef(w, app);
      if (!target || !stage || target.role !== stage.assigneeRole) throw badRequest("Pick an official who works this stage", "BAD_ASSIGNEE");
      const before = this.snapshot(app);
      await uow.tx.application.update({ where: { id: app.id }, data: { assignedTo: target.id } });
      app.assignedTo = target.id;
      await this.event(uow, app, "REASSIGN", actor.id, `Reassigned to ${target.name}`);
      await this.audit.write(uow.tx, { actorId: actor.id, action: "APPLICATION_REASSIGNED", entityType: "APPLICATION", entityId: app.id, before, after: this.snapshot(app) });
      await this.notifications.notify(uow, [target], "APPLICATION_ADVANCED", this.vars(w, app), { applicationId: app.id });
      await this.blockers.sync(uow, { applicationIds: [app.id] });
      this.changed(uow, app);
      return app.id;
    });
  }
}
