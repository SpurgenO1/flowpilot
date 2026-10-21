import {
  OUTCOME_LABEL,
  STAGE_LABEL,
  type CaseAction,
  type CreateApplicationBody,
  type DecisionBody,
  type Role,
  type StageCode,
  type WorkflowAction,
} from "@flowpilot/shared";
import { openBlockers, syncAllBlockers, syncBlockers } from "./blockers";
import { addDays, addDaysDate, conflict, forbidden, HttpError, nowIso, today, userById, writeAudit } from "./core";
import { nextId, type ApplicationRow, type Db, type UserRow } from "./db";
import { inScope, institutionOf, isActive, regionOf, routeOf, stageDef, visitIncludes, visitOf } from "./helpers";
import { institutionUsers, notify } from "./notifications";
import { openCaseCount } from "./scoring";

/*
  Workflow engine (modules/workflow). The only code allowed to change an
  application's status or stage. Each function checks the actor, writes the
  stage history, the audit entry and the notifications together.
*/

const NATIONAL_ROLES: Role[] = ["COMMITTEE_MEMBER", "BUREAU_HEAD"];

export function pickAssignee(db: Db, role: Role, regionId: string): UserRow | null {
  const pool = db.users.filter((u) => u.isActive && u.role === role && (NATIONAL_ROLES.includes(role) || u.regionId === regionId));
  return pool.sort((a, b) => openCaseCount(db, a.id) - openCaseCount(db, b.id))[0] ?? null;
}

function event(db: Db, app: ApplicationRow, action: WorkflowAction, actor: UserRow | null, remarks: string | null = null) {
  const at = nowIso(db);
  db.stageHistory.push({ id: nextId(db, "stg"), applicationId: app.id, stageCode: app.currentStage, enteredAt: at, exitedAt: at, actorId: actor?.id ?? null, action, remarks });
}

function closeStint(db: Db, app: ApplicationRow) {
  const stint = [...db.stageHistory].reverse().find((h) => h.applicationId === app.id && !h.exitedAt);
  if (stint) stint.exitedAt = nowIso(db);
}

function resolveEscalations(db: Db, entityId: string, actor: UserRow | null) {
  for (const e of db.escalations.filter((e) => e.entityId === entityId && !e.resolvedAt)) {
    e.resolvedAt = nowIso(db);
    writeAudit(db, { actor, action: "ESCALATION_CLOSED", entityType: e.entityType, entityId: e.entityId, after: { level: e.level } });
  }
}

const snapshot = (app: ApplicationRow) => ({ status: app.status, stage: app.currentStage, assignedTo: app.assignedTo });

function vars(db: Db, app: ApplicationRow, extra: Record<string, string | number> = {}) {
  return {
    appNo: app.appNo,
    institution: institutionOf(db, app.institutionId).name,
    stage: app.currentStage ? STAGE_LABEL[app.currentStage] : "–",
    route: routeOf(db, app).name,
    ...extra,
  };
}

/** Put the case into a stage: fresh deadline, an assignee, a history row, and an EVC visit if needed. */
function enterStage(db: Db, app: ApplicationRow, code: StageCode, actor: UserRow | null, opts: { keepAssignee?: boolean; action?: WorkflowAction } = {}) {
  const stage = stageDef(db, app, code);
  if (!stage) throw new HttpError(500, `Stage ${code} is not in this route`);
  const before = snapshot(app);
  app.currentStage = code;
  app.status = code === "DECISION" ? "DECISION_PENDING" : "IN_STAGE";
  app.stageEnteredAt = nowIso(db);
  app.stageDueAt = addDays(app.stageEnteredAt, stage.slaDays);
  if (!opts.keepAssignee) app.assignedTo = pickAssignee(db, stage.assigneeRole, app.regionId)?.id ?? null;
  db.stageHistory.push({
    id: nextId(db, "stg"),
    applicationId: app.id,
    stageCode: code,
    enteredAt: app.stageEnteredAt,
    exitedAt: null,
    actorId: actor?.id ?? null,
    action: opts.action ?? "ENTER_STAGE",
    remarks: null,
  });
  if (code === "EVC" && !["SCHEDULED", "COMPLETED"].includes(visitOf(db, app.id)?.status ?? "")) {
    const rule = db.slaRules.find((r) => r.entityType === "EVC_VISIT");
    db.evcVisits.push({
      id: nextId(db, "evc"),
      applicationId: app.id,
      queuedAt: nowIso(db),
      dueBy: addDaysDate(today(db), rule?.dueDays ?? 10),
      scheduledOn: null,
      members: [],
      status: "QUEUED",
      report: null,
      reportDocumentId: null,
      completedAt: null,
    });
  }
  writeAudit(db, { actor, action: "STAGE_ENTERED", entityType: "APPLICATION", entityId: app.id, before, after: { ...snapshot(app), dueAt: app.stageDueAt } });
  notify(db, [userById(db, app.assignedTo)], "APPLICATION_ADVANCED", vars(db, app), { applicationId: app.id });
}

/* ── Permissions on a single case ─────────────────────────────── */

function canWorkStage(db: Db, app: ApplicationRow, user: UserRow) {
  const stage = stageDef(db, app);
  if (!stage || stage.assigneeRole !== user.role || !inScope(db, user, app)) return false;
  if (user.role === "SCRUTINY_OFFICER") return app.assignedTo === user.id;
  return true;
}

export function allowedActions(db: Db, app: ApplicationRow, user: UserRow): CaseAction[] {
  const out: CaseAction[] = [];
  const visit = visitOf(db, app.id);
  if (app.status === "IN_STAGE" && app.currentStage !== "DECISION" && canWorkStage(db, app, user)) {
    out.push("ADVANCE");
    if (stageDef(db, app)?.canReturn) out.push("RETURN");
  }
  if (app.status === "DECISION_PENDING" && user.role === "BUREAU_HEAD") out.push("DECIDE");
  if (app.status === "RETURNED" && user.role === "INSTITUTION" && user.institutionId === app.institutionId) out.push("RESUBMIT");
  if (app.currentStage === "EVC" && visit && ["QUEUED", "OVERDUE"].includes(visit.status) && user.role === "REGIONAL_OFFICER" && user.regionId === app.regionId) out.push("SCHEDULE_EVC");
  if (visit?.status === "SCHEDULED" && user.role === "EVC_MEMBER" && visitIncludes(db, app.id, user)) out.push("SUBMIT_EVC_REPORT");
  if (["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(user.role) && inScope(db, user, app)) out.push("VERIFY");
  if (user.role === "INSTITUTION" && user.institutionId === app.institutionId) out.push("UPLOAD");
  if (isActive(app) && ((user.role === "REGIONAL_OFFICER" && user.regionId === app.regionId) || user.role === "BUREAU_HEAD")) out.push("REASSIGN");
  return out;
}

function requireBlockersClear(db: Db, app: ApplicationRow) {
  const blocking = openBlockers(db, app.id).filter((b) => b.severity === "BLOCKING");
  if (blocking.length) {
    throw conflict(
      `This case cannot move while ${blocking.length} blocking issue${blocking.length > 1 ? "s are" : " is"} open`,
      "BLOCKED",
      blocking.map((b) => ({ ruleCode: b.ruleCode, explanation: b.explanation })),
    );
  }
}

/* ── Transitions ─────────────────────────────────────────── */

export function submit(db: Db, actor: UserRow, body: CreateApplicationBody) {
  if (actor.role !== "INSTITUTION" || !actor.institutionId) throw forbidden("Only institutions submit applications");
  const type = db.applicationTypes.find((t) => t.id === body.applicationTypeId);
  if (!type) throw new HttpError(400, "Unknown application type", "BAD_TYPE");
  const route = db.routeTemplates.find((r) => r.id === type.routeTemplateId)!;
  const inst = institutionOf(db, actor.institutionId);
  const region = regionOf(db, inst.regionId);
  db.counters[`app-${region.code}`] = (db.counters[`app-${region.code}`] ?? 1400) + 7;
  const submittedAt = nowIso(db);
  const app: ApplicationRow = {
    id: nextId(db, "app"),
    appNo: `APP-${submittedAt.slice(2, 4)}-${region.code}-${String(db.counters[`app-${region.code}`]).padStart(5, "0")}`,
    institutionId: inst.id,
    applicationTypeId: type.id,
    routeTemplateId: route.id,
    currentStage: null,
    status: "SUBMITTED",
    regionId: inst.regionId,
    assignedTo: null,
    submittedAt,
    stageEnteredAt: null,
    stageDueAt: null,
    riskScore: 0,
    details: Object.fromEntries(
      Object.entries({ programme: body.programme, currentIntake: body.currentIntake, proposedIntake: body.proposedIntake, remarks: body.remarks }).filter(
        ([, v]) => v !== undefined && v !== "",
      ),
    ) as Record<string, string | number>,
    decision: null,
  };
  db.applications.push(app);
  event(db, app, "SUBMIT", actor, `Routed to “${route.name}” (v${route.version}) because the type is ${type.name}`);
  writeAudit(db, { actor, action: "APPLICATION_SUBMITTED", entityType: "APPLICATION", entityId: app.id, after: { appNo: app.appNo, type: type.name, route: route.code, routeVersion: route.version } });
  enterStage(db, app, route.stages[0].code, null);
  notify(db, institutionUsers(db, inst.id), "APPLICATION_SUBMITTED", vars(db, app), { applicationId: app.id });
  syncBlockers(db, app);
  return app;
}

export function advance(db: Db, app: ApplicationRow, actor: UserRow, remarks?: string) {
  if (app.status !== "IN_STAGE" || app.currentStage === "DECISION") throw conflict("Only a case that is in a review stage can be advanced", "BAD_STATE");
  if (!canWorkStage(db, app, actor)) throw forbidden(`Only the ${stageDef(db, app)?.assigneeRole.replace("_", " ").toLowerCase()} working this stage can advance it`);
  syncBlockers(db, app);
  requireBlockersClear(db, app);
  if (app.currentStage === "EVC" && visitOf(db, app.id)?.status !== "COMPLETED") throw conflict("The EVC visit report has not been submitted yet", "TASKS_PENDING");

  const route = routeOf(db, app);
  const idx = route.stages.findIndex((s) => s.code === app.currentStage);
  const next = route.stages[idx + 1];
  const from = app.currentStage!;
  closeStint(db, app);
  event(db, app, "ADVANCE", actor, remarks ?? null);
  writeAudit(db, { actor, action: "APPLICATION_ADVANCED", entityType: "APPLICATION", entityId: app.id, before: { stage: from }, after: { stage: next.code, remarks: remarks ?? null } });
  resolveEscalations(db, app.id, actor);
  enterStage(db, app, next.code, actor);
  notify(db, institutionUsers(db, app.institutionId), "APPLICATION_ADVANCED", vars(db, app), { applicationId: app.id });
  syncBlockers(db, app);
  return app;
}

export function returnForDeficiency(db: Db, app: ApplicationRow, actor: UserRow, reason: string) {
  if (app.status !== "IN_STAGE") throw conflict("Only a case in a review stage can be returned", "BAD_STATE");
  if (!canWorkStage(db, app, actor)) throw forbidden("Only the official working this stage can return it");
  if (!stageDef(db, app)?.canReturn) throw conflict("This stage cannot return cases", "NO_RETURN");
  const before = snapshot(app);
  db.deficiencies.push({ id: nextId(db, "def"), applicationId: app.id, stageCode: app.currentStage!, reason, raisedBy: actor.id, raisedAt: nowIso(db), resolvedAt: null });
  closeStint(db, app);
  event(db, app, "RETURN", actor, reason);
  app.status = "RETURNED";
  app.stageDueAt = null;
  writeAudit(db, { actor, action: "APPLICATION_RETURNED", entityType: "APPLICATION", entityId: app.id, before, after: { ...snapshot(app), reason } });
  resolveEscalations(db, app.id, actor);
  notify(db, institutionUsers(db, app.institutionId), "APPLICATION_RETURNED", vars(db, app, { actor: actor.name, reason }), {
    applicationId: app.id,
    channels: ["IN_APP", "EMAIL", "SMS"],
  });
  syncBlockers(db, app);
  return app;
}

export function resubmit(db: Db, app: ApplicationRow, actor: UserRow, remarks?: string) {
  if (app.status !== "RETURNED") throw conflict("Only a returned application can be resubmitted", "BAD_STATE");
  if (actor.role !== "INSTITUTION" || actor.institutionId !== app.institutionId) throw forbidden("Only the institution can resubmit");
  for (const d of db.deficiencies.filter((d) => d.applicationId === app.id && !d.resolvedAt)) d.resolvedAt = nowIso(db);
  event(db, app, "RESUBMIT", actor, remarks ?? null);
  writeAudit(db, { actor, action: "APPLICATION_RESUBMITTED", entityType: "APPLICATION", entityId: app.id, before: { status: "RETURNED" }, after: { stage: app.currentStage, remarks: remarks ?? null } });
  enterStage(db, app, app.currentStage!, actor, { keepAssignee: true, action: "RESUBMIT" });
  notify(db, [userById(db, app.assignedTo)], "APPLICATION_RESUBMITTED", vars(db, app), { applicationId: app.id });
  syncBlockers(db, app);
  return app;
}

export function decide(db: Db, app: ApplicationRow, actor: UserRow, body: DecisionBody & { undertakings: { conditionText: string; dueDate: string }[] }) {
  if (app.status !== "DECISION_PENDING") throw conflict("This case is not waiting for a decision", "BAD_STATE");
  if (actor.role !== "BUREAU_HEAD") throw forbidden("Only the competent authority records decisions");
  syncBlockers(db, app);
  if (body.outcome !== "REJECTED") requireBlockersClear(db, app);
  const before = snapshot(app);
  closeStint(db, app);
  event(db, app, "DECIDE", actor, `${OUTCOME_LABEL[body.outcome]}: ${body.reason}`);
  app.status = body.outcome;
  app.decision = { outcome: body.outcome, reason: body.reason, decidedBy: actor.id, decidedAt: nowIso(db) };
  app.currentStage = null;
  app.stageDueAt = null;
  const created = body.undertakings.map((u) => {
    const row = {
      id: nextId(db, "und"),
      applicationId: app.id,
      institutionId: app.institutionId,
      conditionText: u.conditionText,
      dueDate: u.dueDate,
      status: "PENDING" as const,
      evidenceDocumentId: null,
      verifiedBy: null,
      verifiedAt: null,
      rejectionReason: null,
    };
    db.undertakings.push(row);
    return row;
  });
  writeAudit(db, {
    actor,
    action: "DECISION_RECORDED",
    entityType: "APPLICATION",
    entityId: app.id,
    before,
    after: { outcome: body.outcome, reason: body.reason, undertakings: created.map((u) => ({ id: u.id, condition: u.conditionText, dueDate: u.dueDate })) },
  });
  resolveEscalations(db, app.id, actor);
  notify(db, institutionUsers(db, app.institutionId), "DECISION_RECORDED", vars(db, app, { outcome: OUTCOME_LABEL[body.outcome], reason: body.reason, actor: actor.name }), {
    applicationId: app.id,
    channels: ["IN_APP", "EMAIL", "SMS"],
  });
  syncAllBlockers(db, app.institutionId);
  return app;
}

/** Used by the seed only: the blueprint lists WITHDRAWN but no endpoint yet. */
export function withdraw(db: Db, app: ApplicationRow, actor: UserRow) {
  const before = snapshot(app);
  closeStint(db, app);
  event(db, app, "WITHDRAW", actor, "Withdrawn by the institution");
  app.status = "WITHDRAWN";
  app.currentStage = null;
  app.stageDueAt = null;
  writeAudit(db, { actor, action: "APPLICATION_WITHDRAWN", entityType: "APPLICATION", entityId: app.id, before, after: snapshot(app) });
  resolveEscalations(db, app.id, actor);
  syncBlockers(db, app);
  return app;
}

export function reassign(db: Db, app: ApplicationRow, actor: UserRow, userId: string) {
  if (!allowedActions(db, app, actor).includes("REASSIGN")) throw forbidden();
  const target = userById(db, userId);
  const stage = stageDef(db, app);
  if (!target || !stage || target.role !== stage.assigneeRole) throw new HttpError(400, "Pick an official who works this stage", "BAD_ASSIGNEE");
  const before = snapshot(app);
  app.assignedTo = target.id;
  event(db, app, "REASSIGN", actor, `Reassigned to ${target.name}`);
  writeAudit(db, { actor, action: "APPLICATION_REASSIGNED", entityType: "APPLICATION", entityId: app.id, before, after: snapshot(app) });
  notify(db, [target], "APPLICATION_ADVANCED", vars(db, app), { applicationId: app.id });
  return app;
}

