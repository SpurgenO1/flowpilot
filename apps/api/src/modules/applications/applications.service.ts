import { Injectable } from "@nestjs/common";
import type { ApplicationsQuery, TimelineEntry } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { inDeskScope, inScope, isActive, loadWorld, type World } from "../../common/world";
import { BlockersService } from "../blockers/blockers.service";
import { ClockService } from "../clock/clock.service";
import { AiClient } from "../documents/ai.client";
import { caseFacts, toAudit, toDetail, toHistory, toSummary } from "./mapper";

/** Read side of applications: lists, the case file, its timeline. Writes live in WorkflowService. */
@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly blockers: BlockersService,
    private readonly ai: AiClient,
  ) {}

  private world() {
    return loadWorld(this.prisma, this.clock.nowIso());
  }

  /** ScopeGuard: an application outside the user's scope does not exist for them (404, not 403). */
  private find(w: World, actor: Actor, idOrNo: string) {
    const app = w.applications.find((a) => a.id === idOrNo || a.appNo === idOrNo);
    if (!app || !inScope(w, actor, app)) throw notFound("Application");
    return app;
  }

  async list(actor: Actor, f: ApplicationsQuery, mine: boolean) {
    const w = await this.world();
    const term = f.q?.trim().toLowerCase();
    let items = w.applications.filter((a) => (mine ? inDeskScope(w, actor, a) : inScope(w, actor, a)));
    if (f.region) items = items.filter((a) => a.regionId === f.region);
    if (f.stage) items = items.filter((a) => a.currentStage === f.stage);
    if (f.status) items = items.filter((a) => a.status === f.status);
    if (f.overdue) items = items.filter((a) => a.stageDueAt && a.stageDueAt < w.now && isActive(a));
    let rows = items.map((a) => toSummary(w, a));
    if (f.blocked) rows = rows.filter((r) => r.openBlockers.blocking > 0);
    if (term) rows = rows.filter((r) => [r.appNo, r.institution.name, r.institution.city, r.applicationType.name].some((s) => s.toLowerCase().includes(term)));
    const sort = f.sort ?? "-risk";
    const dir = sort.startsWith("-") ? -1 : 1;
    const key = sort.replace(/^-/, "");
    const value = (r: (typeof rows)[number]) =>
      key === "risk" ? r.riskScore : key === "submitted" ? r.submittedAt : key === "due" ? r.stageDueAt ?? "9" : (r.daysInStage ?? -1) / (r.slaDays ?? 1);
    rows.sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * dir;
    });
    const start = (f.page - 1) * f.limit;
    return { items: rows.slice(start, start + f.limit), total: rows.length, page: f.page, limit: f.limit };
  }

  async detail(actor: Actor, idOrNo: string) {
    let w = await this.world();
    const app = this.find(w, actor, idOrNo);
    // time-based rules may have changed since the last event; bring blockers up to date first
    const { opened, cleared } = await this.prisma.work((uow) => this.blockers.sync(uow, { applicationIds: [app.id] }));
    if (opened || cleared) w = await this.world();
    const fresh = w.applications.find((a) => a.id === app.id)!;
    const history = await this.prisma.stageHistory.findMany({ where: { applicationId: app.id }, orderBy: [{ enteredAt: "asc" }, { createdAt: "asc" }] });
    const summary = actor.role === "INSTITUTION" ? null : await this.ai.summarize(app.id, caseFacts(w, fresh), w.now);
    return toDetail(w, fresh, actor, history, summary);
  }

  async blockersOf(actor: Actor, idOrNo: string) {
    const detail = await this.detail(actor, idOrNo);
    return detail.blockers;
  }

  async timeline(actor: Actor, idOrNo: string): Promise<TimelineEntry[]> {
    const w = await this.world();
    const app = this.find(w, actor, idOrNo);
    const [history, audit] = await Promise.all([
      this.prisma.stageHistory.findMany({ where: { applicationId: app.id }, orderBy: { enteredAt: "asc" } }),
      this.prisma.auditLog.findMany({ where: { entityId: app.id }, orderBy: { seq: "asc" } }),
    ]);
    return [
      ...history.map((h) => toHistory(w, h)).map((h) => ({ at: h.enteredAt, kind: "STAGE" as const, title: h.action, detail: h.remarks, actor: h.actor, hash: null })),
      ...audit.map((l) => toAudit(w, l)).map((l) => ({ at: l.createdAt, kind: "AUDIT" as const, title: l.action, detail: null, actor: l.actor, hash: l.hash })),
    ].sort((x, y) => x.at.localeCompare(y.at));
  }

  async types() {
    const types = await this.prisma.applicationType.findMany({ include: { routeTemplate: true }, orderBy: { name: "asc" } });
    return types.map((t) => ({ id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: t.routeTemplate.name }));
  }

  /** Id lookups for the workflow endpoints: the same 404 rule as reads. */
  async resolveId(actor: Actor, idOrNo: string) {
    const w = await this.world();
    return this.find(w, actor, idOrNo).id;
  }
}
