import {
  AdvanceBody,
  ApplicationsQuery,
  ApplicationTypeBody,
  ClockAdvanceBody,
  CompleteVisitBody,
  CreateApplicationBody,
  DecisionBody,
  EvidenceBody,
  ExpiringQuery,
  LoginBody,
  ReassignBody,
  ReportType,
  ResubmitBody,
  ReturnBody,
  RouteTemplateBody,
  ScheduleEvcBody,
  ScoreSettingsBody,
  SlaRuleBody,
  UndertakingsQuery,
  UploadDocumentFields,
  UserBody,
  UserPatch,
  VerifyDocumentBody,
  VerifyUndertakingBody,
  can,
  type Permission,
  type Role,
} from "@flowpilot/shared";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import * as admin from "./admin";
import { issueAccessToken, login, REFRESH_COOKIE, userFromRefresh, userFromToken } from "./auth";
import { syncBlockers } from "./blockers";
import { completeVisit, scheduleVisit } from "./evc";
import { submitEvidence, uploadDocument, verifyDocument, verifyUndertaking } from "./compliance";
import { forbidden, HttpError, notFound, now, nowIso, today, verifyAudit, daysBetween } from "./core";
import { pendency, report, summary, workload } from "./dashboard";
import type { Db, UserRow } from "./db";
import * as dto from "./dto";
import { currentDocuments, inDeskScope, inScope, isActive, regionOf, scopeLabel } from "./helpers";
import { runDeadlineJob } from "./sla";
import { getDb, resetDb } from "./store";
import * as workflow from "./workflow";

/*
  Dispatches /api/v1/* to the mock modules with the same paths, roles and
  status codes the NestJS API will use (RolesGuard + ScopeGuard + Zod pipes).
*/

interface Ctx {
  db: Db;
  req: NextRequest;
  params: Record<string, string>;
  query: URLSearchParams;
  user: UserRow;
}

type Result = unknown | Response;
type Handler = (ctx: Ctx) => Result | Promise<Result>;

interface RouteDef {
  method: string;
  path: string;
  handler: Handler;
  public?: boolean;
  roles?: Role[];
  permission?: Permission;
}

const routes: RouteDef[] = [];
const on = (method: string, path: string, handler: Handler, opts: Omit<RouteDef, "method" | "path" | "handler"> = {}) =>
  routes.push({ method, path, handler, ...opts });

async function body<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  let raw: unknown = {};
  try {
    raw = await req.json();
  } catch {
    raw = {};
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request", "VALIDATION", parsed.error.issues);
  return parsed.data;
}

function query<S extends z.ZodType>(q: URLSearchParams, schema: S): z.infer<S> {
  const parsed = schema.safeParse(Object.fromEntries(q.entries()));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid query", "VALIDATION", parsed.error.issues);
  return parsed.data;
}

function app(ctx: Ctx, id = ctx.params.id) {
  const a = ctx.db.applications.find((x) => x.id === id || x.appNo === id);
  if (!a || !inScope(ctx.db, ctx.user, a)) throw notFound("Application");
  return a;
}

const json = (data: unknown, init?: ResponseInit) => Response.json(data, init);

/* ── Auth ─────────────────────────────────────────── */

on("POST", "/auth/login", async ({ db, req }) => {
  const b = await body(req, LoginBody);
  const user = login(db, b.email, b.password);
  return json(
    { accessToken: issueAccessToken(user), user: dto.toUser(user) },
    { headers: { "Set-Cookie": `${REFRESH_COOKIE}=${user.id}; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=604800` } },
  );
}, { public: true });

on("POST", "/auth/refresh", ({ db, req }) => {
  const user = userFromRefresh(db, req.cookies.get(REFRESH_COOKIE)?.value);
  return { accessToken: issueAccessToken(user) };
}, { public: true });

/** Mock + dev only: one-click demo sign-in link (sets the refresh and role cookies, then redirects). */
on("GET", "/auth/demo", ({ db, req, query: q }) => {
  if (process.env.NODE_ENV === "production" && process.env.MOCK_DEMO_LINKS !== "on") throw notFound("Endpoint");
  const user = db.users.find((u) => u.email === q.get("email") && u.isDemo);
  if (!user) throw notFound("Demo account");
  const next = q.get("next")?.startsWith("/") ? q.get("next")! : "/";
  const headers = new Headers({ Location: new URL(next, req.url).toString() });
  headers.append("Set-Cookie", `${REFRESH_COOKIE}=${user.id}; HttpOnly; Path=/api/v1/auth; SameSite=Lax; Max-Age=604800`);
  headers.append("Set-Cookie", `fp_role=${user.role}; Path=/; SameSite=Lax; Max-Age=604800`);
  return new Response(null, { status: 302, headers });
}, { public: true });

on("POST", "/auth/logout", () => json({ ok: true }, { headers: { "Set-Cookie": `${REFRESH_COOKIE}=; HttpOnly; Path=/api/v1/auth; Max-Age=0` } }), { public: true });

on("GET", "/auth/me", ({ db, user }) => ({
  user: dto.toUser(user),
  scope: {
    label: scopeLabel(db, user),
    regionId: user.regionId,
    regionName: user.regionId ? regionOf(db, user.regionId).name : null,
    institutionId: user.institutionId,
    institutionName: db.institutions.find((i) => i.id === user.institutionId)?.name ?? null,
  },
  now: nowIso(db),
  clockOffsetDays: admin.clockState(db).offsetDays,
}));

/* ── Applications & workflow ─────────────────────────────── */

on("GET", "/applications", ({ db, user, query: q }) => {
  const f = query(q, ApplicationsQuery);
  const mine = q.get("mine") === "true";
  const term = f.q?.toLowerCase();
  let items = db.applications.filter((a) => (mine ? inDeskScope(db, user, a) : inScope(db, user, a)));
  if (f.region) items = items.filter((a) => a.regionId === f.region);
  if (f.stage) items = items.filter((a) => a.currentStage === f.stage);
  if (f.status) items = items.filter((a) => a.status === f.status);
  if (f.overdue) items = items.filter((a) => a.stageDueAt && a.stageDueAt < nowIso(db) && isActive(a));
  let rows = items.map((a) => dto.toSummary(db, a));
  if (f.blocked) rows = rows.filter((r) => r.openBlockers.blocking > 0);
  if (term) rows = rows.filter((r) => [r.appNo, r.institution.name, r.institution.city, r.applicationType.name].some((s) => s.toLowerCase().includes(term)));
  const sort = f.sort ?? "-risk";
  const dir = sort.startsWith("-") ? -1 : 1;
  const key = sort.replace(/^-/, "");
  rows.sort((a, b) => {
    const va = key === "risk" ? a.riskScore : key === "submitted" ? a.submittedAt : key === "due" ? a.stageDueAt ?? "9" : (a.daysInStage ?? -1) / (a.slaDays ?? 1);
    const vb = key === "risk" ? b.riskScore : key === "submitted" ? b.submittedAt : key === "due" ? b.stageDueAt ?? "9" : (b.daysInStage ?? -1) / (b.slaDays ?? 1);
    return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
  });
  const start = (f.page - 1) * f.limit;
  return { items: rows.slice(start, start + f.limit), total: rows.length, page: f.page, limit: f.limit };
});

on("POST", "/applications", async (ctx) => {
  const created = workflow.submit(ctx.db, ctx.user, await body(ctx.req, CreateApplicationBody));
  return json(dto.toDetail(ctx.db, created, ctx.user), { status: 201 });
}, { permission: "SUBMIT_APPLICATION" });

on("GET", "/applications/:id", (ctx) => {
  const a = app(ctx);
  syncBlockers(ctx.db, a);
  return dto.toDetail(ctx.db, a, ctx.user);
});

on("GET", "/applications/:id/timeline", (ctx) => {
  const a = app(ctx);
  const detail = dto.toDetail(ctx.db, a, ctx.user);
  const audit = ctx.db.auditLogs.filter((l) => l.entityId === a.id);
  return [
    ...detail.history.map((h) => ({ at: h.enteredAt, kind: "STAGE", title: h.action, detail: h.remarks, actor: h.actor, hash: null })),
    ...audit.map((l) => ({ at: l.createdAt, kind: "AUDIT", title: l.action, detail: null, actor: dto.toAudit(ctx.db, l).actor, hash: l.hash })),
  ].sort((x, y) => x.at.localeCompare(y.at));
});

on("GET", "/applications/:id/blockers", (ctx) => dto.toDetail(ctx.db, app(ctx), ctx.user).blockers);

on("POST", "/applications/:id/advance", async (ctx) => {
  const b = await body(ctx.req, AdvanceBody);
  return dto.toDetail(ctx.db, workflow.advance(ctx.db, app(ctx), ctx.user, b.remarks), ctx.user);
});

on("POST", "/applications/:id/return", async (ctx) => {
  const b = await body(ctx.req, ReturnBody);
  return dto.toDetail(ctx.db, workflow.returnForDeficiency(ctx.db, app(ctx), ctx.user, b.reason), ctx.user);
});

on("POST", "/applications/:id/resubmit", async (ctx) => {
  const b = await body(ctx.req, ResubmitBody);
  return dto.toDetail(ctx.db, workflow.resubmit(ctx.db, app(ctx), ctx.user, b.remarks), ctx.user);
}, { permission: "SUBMIT_APPLICATION" });

on("POST", "/applications/:id/decision", async (ctx) => {
  const b = await body(ctx.req, DecisionBody);
  return dto.toDetail(ctx.db, workflow.decide(ctx.db, app(ctx), ctx.user, b), ctx.user);
}, { permission: "FINAL_DECISION" });

on("POST", "/applications/:id/reassign", async (ctx) => {
  const b = await body(ctx.req, ReassignBody);
  return dto.toDetail(ctx.db, workflow.reassign(ctx.db, app(ctx), ctx.user, b.userId), ctx.user);
}, { permission: "REASSIGN_CASES" });

on("GET", "/application-types", ({ db }) =>
  db.applicationTypes.map((t) => ({ id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: db.routeTemplates.find((r) => r.id === t.routeTemplateId)!.name })),
);

/* ── EVC ─────────────────────────────────────────── */

on("GET", "/evc/queue", ({ db, user }) =>
  db.evcVisits
    .filter((v) => {
      const a = db.applications.find((x) => x.id === v.applicationId)!;
      if (!inScope(db, user, a)) return false;
      return user.role === "EVC_MEMBER" ? v.members.includes(user.name) : true;
    })
    .map((v) => dto.toVisit(db, v))
    .sort((a, b) => (a.scheduledOn ?? a.dueBy).localeCompare(b.scheduledOn ?? b.dueBy)),
);

on("GET", "/evc/members", ({ db }) => db.users.filter((u) => u.role === "EVC_MEMBER" && u.isActive).map((u) => ({ id: u.id, name: u.name, title: u.title })), {
  roles: ["REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN"],
});

on("POST", "/evc/:applicationId/schedule", async (ctx) =>
  dto.toVisit(ctx.db, scheduleVisit(ctx.db, ctx.user, app(ctx, ctx.params.applicationId).id, await body(ctx.req, ScheduleEvcBody))),
  { permission: "SCHEDULE_EVC" },
);

on("POST", "/evc/visits/:id/complete", async (ctx) => dto.toVisit(ctx.db, completeVisit(ctx.db, ctx.user, ctx.params.id, await body(ctx.req, CompleteVisitBody))), {
  permission: "SUBMIT_EVC_REPORT",
});

/* ── Undertakings & documents ─────────────────────────────── */

const visibleInstitution = (db: Db, user: UserRow, institutionId: string) =>
  user.role === "INSTITUTION" ? user.institutionId === institutionId : ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(user.role) ? db.institutions.find((i) => i.id === institutionId)?.regionId === user.regionId : true;

on("GET", "/undertakings", ({ db, user, query: q }) => {
  const f = query(q, UndertakingsQuery);
  return db.undertakings
    .filter((u) => visibleInstitution(db, user, u.institutionId))
    .filter((u) => !f.status || u.status === f.status)
    .filter((u) => !f.institutionId || u.institutionId === f.institutionId)
    .map((u) => dto.toUndertaking(db, u))
    .filter((u) => !f.due || (f.due === "overdue" ? u.status === "OVERDUE" : u.daysToDue >= 0 && u.daysToDue <= 14 && u.status !== "VERIFIED"))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
});

on("POST", "/undertakings/:id/evidence", async (ctx) => dto.toUndertaking(ctx.db, submitEvidence(ctx.db, ctx.user, ctx.params.id, (await body(ctx.req, EvidenceBody)).documentId)), {
  permission: "UPLOAD_EVIDENCE",
});

on("POST", "/undertakings/:id/verify", async (ctx) => dto.toUndertaking(ctx.db, verifyUndertaking(ctx.db, ctx.user, ctx.params.id, await body(ctx.req, VerifyUndertakingBody))), {
  permission: "VERIFY_EVIDENCE",
});

on("GET", "/documents", ({ db, user }) =>
  db.documents
    .filter((d) => visibleInstitution(db, user, d.institutionId))
    .map((d) => dto.toDocument(db, d))
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
);

on("POST", "/documents", async ({ db, req, user }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file", "NO_FILE");
  const fields = UploadDocumentFields.safeParse(Object.fromEntries([...form.entries()].filter(([k, v]) => k !== "file" && typeof v === "string" && v)));
  if (!fields.success) throw new HttpError(400, fields.error.issues[0]?.message ?? "Invalid upload", "VALIDATION", fields.error.issues);
  const doc = uploadDocument(db, user, fields.data, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  return json(dto.toDocument(db, doc), { status: 201 });
}, { permission: "UPLOAD_EVIDENCE" });

on("POST", "/documents/:id/verify", async (ctx) => dto.toDocument(ctx.db, verifyDocument(ctx.db, ctx.user, ctx.params.id, await body(ctx.req, VerifyDocumentBody))), {
  permission: "VERIFY_EVIDENCE",
});

on("GET", "/documents/expiring", ({ db, user, query: q }) => {
  const { days } = query(q, ExpiringQuery);
  return db.institutions
    .filter((i) => visibleInstitution(db, user, i.id))
    .flatMap((i) => currentDocuments(db, i.id))
    .filter(({ validity }) => validity.validUntil && daysBetween(today(db), validity.validUntil) <= days)
    .map(({ doc }) => dto.toDocument(db, doc))
    .sort((a, b) => (a.validity?.validUntil ?? "").localeCompare(b.validity?.validUntil ?? ""));
});

on("GET", "/institutions", ({ db, user }) => db.institutions.filter((i) => visibleInstitution(db, user, i.id)).map((i) => dto.toInstitution(db, i)));

/* ── Dashboard, reports, notifications ─────────────────────────── */

on("GET", "/dashboard/summary", ({ db, user }) => summary(db, user));
on("GET", "/dashboard/pendency", ({ db, user }) => pendency(db, user), { roles: ["SCRUTINY_OFFICER", "REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN"] });
on("GET", "/dashboard/workload", ({ db, user }) => workload(db, user), { roles: ["REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN"] });

on("GET", "/reports/:type", ({ db, user, params, query: q }) => {
  const type = ReportType.safeParse(params.type);
  if (!type.success) throw notFound("Report");
  if (q.get("format") === "pdf") throw new HttpError(501, "PDF reports are rendered by the API service; download the CSV for now", "PDF_IN_API");
  const csv = report(db, user, type.data);
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="flowpilot-${type.data}-${today(db)}.csv"` },
  });
}, { permission: "VIEW_REPORTS" });

on("GET", "/notifications", ({ db, user }) => {
  const mine = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return { items: mine.slice(0, 60).map((n) => dto.toNotification(db, n)), unread: mine.filter((n) => n.channel === "IN_APP" && !n.readAt).length };
});

on("PATCH", "/notifications/:id/read", ({ db, user, params }) => {
  const n = db.notifications.find((x) => x.id === params.id && x.userId === user.id);
  if (!n) throw notFound("Notification");
  n.readAt ??= nowIso(db);
  n.status = "READ";
  return dto.toNotification(db, n);
});

on("POST", "/notifications/read-all", ({ db, user }) => {
  for (const n of db.notifications.filter((x) => x.userId === user.id && !x.readAt && x.channel === "IN_APP")) {
    n.readAt = nowIso(db);
    n.status = "READ";
  }
  return { ok: true };
});

on("GET", "/escalations", ({ db, user }) =>
  db.escalations
    .filter((e) => !e.resolvedAt)
    .filter((e) => {
      if (user.role === "BUREAU_HEAD" || user.role === "ADMIN") return true;
      const a = db.applications.find((x) => x.id === e.applicationId);
      return e.escalatedTo === user.id || (!!a && inScope(db, user, a) && user.role === "REGIONAL_OFFICER");
    })
    .map((e) => dto.toEscalation(db, e))
    .sort((a, b) => b.level - a.level || b.createdAt.localeCompare(a.createdAt)),
);

/* ── Admin ─────────────────────────────────────────── */

const ADMIN: Role[] = ["ADMIN"];

on("GET", "/admin/routes", ({ db }) => db.routeTemplates.filter((r) => r.isActive).map((r) => dto.toRoute(db, r)), { roles: ADMIN });
on("POST", "/admin/routes", async (ctx) => json(dto.toRoute(ctx.db, admin.saveRoute(ctx.db, ctx.user, await body(ctx.req, RouteTemplateBody))), { status: 201 }), { roles: ADMIN });
on("PUT", "/admin/routes/:id", async (ctx) => dto.toRoute(ctx.db, admin.saveRoute(ctx.db, ctx.user, await body(ctx.req, RouteTemplateBody), ctx.params.id)), { roles: ADMIN });

on("GET", "/admin/application-types", ({ db }) =>
  db.applicationTypes.map((t) => ({ id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: db.routeTemplates.find((r) => r.id === t.routeTemplateId)!.name })),
  { roles: ADMIN },
);
on("PUT", "/admin/application-types/:id", async (ctx) => {
  const t = admin.setApplicationTypeRoute(ctx.db, ctx.user, ctx.params.id, (await body(ctx.req, ApplicationTypeBody)).routeTemplateId);
  return { id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: ctx.db.routeTemplates.find((r) => r.id === t.routeTemplateId)!.name };
}, { roles: ADMIN });

on("GET", "/admin/sla-rules", ({ db }) => db.slaRules, { roles: ADMIN });
on("PUT", "/admin/sla-rules/:id", async (ctx) => admin.updateSlaRule(ctx.db, ctx.user, ctx.params.id, await body(ctx.req, SlaRuleBody)).rule, { roles: ADMIN });

on("GET", "/admin/score-settings", ({ db }) => db.scoreSettings, { roles: ADMIN });
on("PUT", "/admin/score-settings", async (ctx) => admin.updateScoreSettings(ctx.db, ctx.user, await body(ctx.req, ScoreSettingsBody)), { roles: ADMIN });

on("GET", "/admin/users", ({ db }) => db.users.map(dto.toUser), { roles: ADMIN });
on("POST", "/admin/users", async (ctx) => json(dto.toUser(admin.createUser(ctx.db, ctx.user, await body(ctx.req, UserBody))), { status: 201 }), { roles: ADMIN });
on("PUT", "/admin/users/:id", async (ctx) => dto.toUser(admin.updateUser(ctx.db, ctx.user, ctx.params.id, await body(ctx.req, UserPatch))), { roles: ADMIN });

on("GET", "/admin/clock", ({ db }) => admin.clockState(db), { roles: ADMIN });
on("POST", "/admin/clock/advance", async (ctx) => {
  admin.advanceClock(ctx.db, ctx.user, await body(ctx.req, ClockAdvanceBody));
  return admin.clockState(ctx.db);
}, { permission: "ADVANCE_CLOCK" });

/** Mock only: rebuild the demo data so a rehearsal starts from the same state. */
on("POST", "/admin/clock/reset-demo", () => {
  resetDb();
  return { ok: true };
}, { roles: ADMIN });

/* ── Audit ─────────────────────────────────────────── */

on("GET", "/audit", ({ db, user, query: q }) => {
  const entityId = q.get("entityId");
  const limit = Math.min(Number(q.get("limit") ?? 200), 1000);
  if (!entityId && !["BUREAU_HEAD", "ADMIN"].includes(user.role)) throw forbidden("Only the Bureau Head and Admin see the full audit trail");
  if (entityId) {
    const a = db.applications.find((x) => x.id === entityId);
    if (a && !inScope(db, user, a)) throw notFound("Record");
  }
  const rows = entityId ? db.auditLogs.filter((l) => l.entityId === entityId) : db.auditLogs;
  return rows.slice(-limit).reverse().map((l) => dto.toAudit(db, l));
}, { permission: "VIEW_AUDIT" });

on("GET", "/audit/verify", ({ db }) => ({ ...verifyAudit(db), verifiedAt: nowIso(db) }), { roles: ["BUREAU_HEAD", "ADMIN"] });

/** Mock only: stands in for "edit one row directly in the database" (demo step 9). */
on("POST", "/audit/dev/tamper", ({ db }) => {
  const row = [...db.auditLogs].reverse().find((l) => l.action === "DECISION_RECORDED" || l.action === "APPLICATION_RETURNED");
  if (!row) throw notFound("Row to tamper with");
  row.after = { ...(row.after as Record<string, unknown>), reason: "Edited quietly after the fact" };
  return { tamperedSeq: row.seq };
}, { roles: ["ADMIN"] });

/* ── Dispatcher ─────────────────────────────────────────── */

function match(pattern: string, path: string) {
  const a = pattern.split("/").filter(Boolean);
  const b = path.split("/").filter(Boolean);
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith(":")) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

const HOUR = 3_600_000;

export async function handle(req: NextRequest, segments: string[]): Promise<Response> {
  const path = `/${segments.join("/")}`;
  try {
    const db = getDb();
    const candidates = routes.filter((r) => match(r.path, path));
    const route = candidates.find((r) => r.method === req.method);
    if (!route) {
      throw new HttpError(candidates.length ? 405 : 404, candidates.length ? "Method not allowed" : `No endpoint ${req.method} /api/v1${path}`);
    }
    const params = match(route.path, path)!;

    // The worker runs hourly; in the mock, the first request after an hour of (simulated) time runs it.
    if (now(db).getTime() - db.lastJobAt >= HOUR) runDeadlineJob(db);

    let user: UserRow | null = null;
    if (!route.public) {
      user = userFromToken(db, req.headers.get("authorization"));
      if (!user) throw new HttpError(401, "Sign in to continue", "UNAUTHENTICATED");
      if (route.roles && !route.roles.includes(user.role)) throw forbidden();
      if (route.permission && !can(user.role, route.permission)) throw forbidden();
    }
    const out = await route.handler({ db, req, params, query: req.nextUrl.searchParams, user: user as UserRow });
    return out instanceof Response ? out : Response.json(out);
  } catch (err) {
    if (err instanceof HttpError) {
      return Response.json(
        { statusCode: err.status, error: err.code ?? "ERROR", message: err.message, code: err.code, details: err.details },
        { status: err.status },
      );
    }
    console.error("[mock-api]", err);
    return Response.json({ statusCode: 500, error: "INTERNAL", message: err instanceof Error ? err.message : "Something went wrong" }, { status: 500 });
  }
}
