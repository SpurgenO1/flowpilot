import type { ClockAdvanceBody, RouteTemplateBody, ScoreSettingsBody, SlaRuleBody, UserBody } from "@flowpilot/shared";
import { conflict, HttpError, notFound, nowIso, offsetDays, writeAudit } from "./core";
import { nextId, type Db, type UserRow } from "./db";
import { runDeadlineJob } from "./sla";

/*
  Admin console (modules/admin + modules/clock). Admins change configuration
  only: they cannot advance, return or decide on any application.
*/

/** Saving a route makes a new version; cases in progress keep the version they started with. */
export function saveRoute(db: Db, actor: UserRow, body: RouteTemplateBody, id?: string) {
  const stages = body.stages.map((s, i) => ({ ...s, sequence: i + 1 }));
  if (id) {
    const current = db.routeTemplates.find((r) => r.id === id);
    if (!current) throw notFound("Route");
    if (!current.isActive) throw conflict("Edit the active version of this route", "OLD_VERSION");
    current.isActive = false;
    const next = { id: nextId(db, "route"), code: current.code, name: body.name, version: current.version + 1, isActive: true, stages, updatedAt: nowIso(db) };
    db.routeTemplates.push(next);
    for (const t of db.applicationTypes.filter((t) => t.routeTemplateId === current.id)) t.routeTemplateId = next.id;
    writeAudit(db, { actor, action: "ROUTE_VERSION_PUBLISHED", entityType: "ROUTE_TEMPLATE", entityId: next.id, before: { version: current.version, stages: current.stages }, after: { version: next.version, stages } });
    return next;
  }
  if (db.routeTemplates.some((r) => r.code === body.code)) throw conflict("A route with this code already exists", "DUPLICATE");
  const route = { id: nextId(db, "route"), code: body.code, name: body.name, version: 1, isActive: true, stages, updatedAt: nowIso(db) };
  db.routeTemplates.push(route);
  writeAudit(db, { actor, action: "ROUTE_CREATED", entityType: "ROUTE_TEMPLATE", entityId: route.id, after: { code: route.code, stages } });
  return route;
}

export function setApplicationTypeRoute(db: Db, actor: UserRow, typeId: string, routeTemplateId: string) {
  const type = db.applicationTypes.find((t) => t.id === typeId);
  const route = db.routeTemplates.find((r) => r.id === routeTemplateId && r.isActive);
  if (!type || !route) throw notFound("Application type or route");
  const before = { routeTemplateId: type.routeTemplateId };
  type.routeTemplateId = route.id;
  writeAudit(db, { actor, action: "APPLICATION_TYPE_ROUTED", entityType: "APPLICATION_TYPE", entityId: type.id, before, after: { routeTemplateId: route.id, route: route.name } });
  return type;
}

/** SLA and escalation timings apply to every open item from the next deadline-job run. */
export function updateSlaRule(db: Db, actor: UserRow, id: string, body: SlaRuleBody) {
  const rule = db.slaRules.find((r) => r.id === id);
  if (!rule) throw notFound("SLA rule");
  const before = { warnBeforeDays: rule.warnBeforeDays, dueDays: rule.dueDays, escalationLevels: rule.escalationLevels };
  Object.assign(rule, body);
  writeAudit(db, { actor, action: "SLA_RULE_UPDATED", entityType: "SLA_RULE", entityId: rule.id, before, after: body });
  const job = runDeadlineJob(db);
  return { rule, job };
}

export function updateScoreSettings(db: Db, actor: UserRow, body: ScoreSettingsBody) {
  for (const { key, value } of body.values) {
    if (key === "clock_offset_days") throw new HttpError(400, "Use the clock controls to move time", "USE_CLOCK");
    const row = db.scoreSettings.find((s) => s.key === key);
    if (!row) throw notFound(`Setting ${key}`);
    if (row.value === value) continue;
    writeAudit(db, { actor, action: "SCORE_SETTING_UPDATED", entityType: "SCORE_SETTING", entityId: key, before: { value: row.value }, after: { value } });
    row.value = value;
  }
  return db.scoreSettings;
}

export function createUser(db: Db, actor: UserRow, body: UserBody) {
  if (db.users.some((u) => u.email.toLowerCase() === body.email.toLowerCase())) throw conflict("A user with this email already exists", "DUPLICATE");
  const user: UserRow = {
    id: nextId(db, "usr"),
    name: body.name,
    email: body.email,
    password: "change-me",
    role: body.role,
    title: body.title ?? null,
    regionId: body.regionId ?? null,
    institutionId: body.institutionId ?? null,
    isActive: true,
    isDemo: false,
  };
  db.users.push(user);
  writeAudit(db, { actor, action: "USER_CREATED", entityType: "USER", entityId: user.id, after: { name: user.name, email: user.email, role: user.role } });
  return user;
}

/** Users are never deleted, only deactivated. */
export function updateUser(db: Db, actor: UserRow, id: string, patch: { isActive?: boolean; title?: string }) {
  const user = db.users.find((u) => u.id === id);
  if (!user) throw notFound("User");
  if (user.id === actor.id && patch.isActive === false) throw conflict("You cannot deactivate yourself", "SELF");
  const before = { isActive: user.isActive, title: user.title };
  if (patch.isActive !== undefined) user.isActive = patch.isActive;
  if (patch.title !== undefined) user.title = patch.title;
  writeAudit(db, { actor, action: "USER_UPDATED", entityType: "USER", entityId: user.id, before, after: { isActive: user.isActive, title: user.title } });
  return user;
}

export function advanceClock(db: Db, actor: UserRow, body: ClockAdvanceBody) {
  const row = db.scoreSettings.find((s) => s.key === "clock_offset_days")!;
  const before = row.value;
  row.value = before + body.days;
  writeAudit(db, { actor, action: "CLOCK_ADVANCED", entityType: "CLOCK", entityId: "clock", before: { offsetDays: before }, after: { offsetDays: row.value } });
  return runDeadlineJob(db);
}

export function clockState(db: Db) {
  return { now: nowIso(db), offsetDays: offsetDays(db), lastJob: db.lastJob };
}
