import { Injectable } from "@nestjs/common";
import { learnedCorrections, type ClockAdvanceBody, type OcrCorrectionToggle, type OcrLearningReport, type RouteTemplateBody, type ScoreSettingsBody, type SlaRuleBody, type UserBody } from "@flowpilot/shared";
import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { z } from "zod";
import type { UserPatch } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { badRequest, conflict, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { loadWorld } from "../../common/world";
import { config } from "../../config";
import { toRoute, toUser } from "../applications/mapper";
import { AuditService } from "../audit/audit.service";
import { ClockService } from "../clock/clock.service";
import { DeadlineService } from "../deadlines/deadline.service";
import { QueueService } from "../notifications/queue.service";

/*
  Admin console (modules/admin + modules/clock). Admins change configuration
  only: they cannot advance, return or decide on any application.
*/

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly deadlines: DeadlineService,
    private readonly queues: QueueService,
  ) {}

  private world() {
    return loadWorld(this.prisma, this.clock.nowIso());
  }

  /* ── Routes ─────────────────────────────────────────── */

  async routes() {
    const w = await this.world();
    return w.routeTemplates.filter((r) => r.isActive).map((r) => toRoute(w, r));
  }

  /** Saving a route makes a new version; cases in progress keep the version they started with. */
  async saveRoute(actor: Actor, body: RouteTemplateBody, id?: string) {
    const stages = body.stages.map((s, i) => ({ stageCode: s.code, sequence: i + 1, slaDays: s.slaDays, assigneeRole: s.assigneeRole, canReturn: s.canReturn, humanOnly: s.humanOnly }));
    const routeId = await this.prisma.work(async (uow) => {
      if (id) {
        const current = await uow.tx.routeTemplate.findUnique({ where: { id }, include: { stages: { orderBy: { sequence: "asc" } } } });
        if (!current) throw notFound("Route");
        if (!current.isActive) throw conflict("Edit the active version of this route", "OLD_VERSION");
        await uow.tx.routeTemplate.update({ where: { id: current.id }, data: { isActive: false } });
        const next = await uow.tx.routeTemplate.create({ data: { code: current.code, name: body.name, version: current.version + 1, isActive: true, stages: { create: stages } } });
        await uow.tx.applicationType.updateMany({ where: { routeTemplateId: current.id }, data: { routeTemplateId: next.id } });
        await this.audit.write(uow.tx, {
          actorId: actor.id,
          action: "ROUTE_VERSION_PUBLISHED",
          entityType: "ROUTE_TEMPLATE",
          entityId: next.id,
          before: { version: current.version, stages: current.stages.map((s) => ({ code: s.stageCode, slaDays: s.slaDays, assigneeRole: s.assigneeRole })) },
          after: { version: next.version, stages: body.stages },
        });
        return next.id;
      }
      if (await uow.tx.routeTemplate.findFirst({ where: { code: body.code } })) throw conflict("A route with this code already exists", "DUPLICATE");
      const route = await uow.tx.routeTemplate.create({ data: { code: body.code, name: body.name, version: 1, isActive: true, stages: { create: stages } } });
      await this.audit.write(uow.tx, { actorId: actor.id, action: "ROUTE_CREATED", entityType: "ROUTE_TEMPLATE", entityId: route.id, after: { code: route.code, stages: body.stages } });
      return route.id;
    });
    const w = await this.world();
    return toRoute(w, w.routeTemplates.find((r) => r.id === routeId)!);
  }

  async applicationTypes() {
    const types = await this.prisma.applicationType.findMany({ include: { routeTemplate: true }, orderBy: { name: "asc" } });
    return types.map((t) => ({ id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: t.routeTemplate.name }));
  }

  async setApplicationTypeRoute(actor: Actor, typeId: string, routeTemplateId: string) {
    const t = await this.prisma.work(async (uow) => {
      const type = await uow.tx.applicationType.findUnique({ where: { id: typeId } });
      const route = await uow.tx.routeTemplate.findFirst({ where: { id: routeTemplateId, isActive: true } });
      if (!type || !route) throw notFound("Application type or route");
      const updated = await uow.tx.applicationType.update({ where: { id: type.id }, data: { routeTemplateId: route.id }, include: { routeTemplate: true } });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "APPLICATION_TYPE_ROUTED",
        entityType: "APPLICATION_TYPE",
        entityId: type.id,
        before: { routeTemplateId: type.routeTemplateId },
        after: { routeTemplateId: route.id, route: route.name },
      });
      return updated;
    });
    return { id: t.id, name: t.name, routeTemplateId: t.routeTemplateId, routeName: t.routeTemplate.name };
  }

  /* ── SLA rules and score settings ─────────────────────────── */

  async slaRules() {
    return (await this.world()).slaRules;
  }

  /** New timings apply to every open item at once: the deadline job runs right after saving. */
  async updateSlaRule(actor: Actor, id: string, body: SlaRuleBody) {
    await this.prisma.work(async (uow) => {
      const rule = await uow.tx.slaRule.findUnique({ where: { id } });
      if (!rule) throw notFound("SLA rule");
      await uow.tx.slaRule.update({
        where: { id },
        data: { warnBeforeDays: body.warnBeforeDays, dueDays: body.dueDays, escalationLevels: body.escalationLevels as unknown as Prisma.InputJsonValue },
      });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "SLA_RULE_UPDATED",
        entityType: "SLA_RULE",
        entityId: id,
        before: { warnBeforeDays: rule.warnBeforeDays, dueDays: rule.dueDays, escalationLevels: rule.escalationLevels },
        after: body,
      });
    });
    await this.deadlines.runNow();
    return (await this.slaRules()).find((r) => r.id === id)!;
  }

  /** Field-by-field accuracy of the OCR as officers found it, and the corrections it learned from them. */
  async ocrLearning(): Promise<OcrLearningReport> {
    const rows = await this.prisma.ocrFeedback.findMany({ orderBy: { createdAt: "asc" } });
    const labels = new Map<string, string>();
    for (const d of await this.prisma.document.findMany({ where: { verifiedAt: { not: null } }, select: { ocrData: true } })) {
      for (const field of (d.ocrData as { fields?: { key: string; label: string }[] } | null)?.fields ?? []) labels.set(field.key, field.label);
    }
    const label = (key: string) => labels.get(key) ?? key;
    const fields = new Map<string, OcrLearningReport["fields"][number]>();
    for (const r of rows) {
      const k = `${r.docType}:${r.fieldKey}`;
      const x = fields.get(k) ?? { docType: r.docType, fieldKey: r.fieldKey, label: label(r.fieldKey), checked: 0, corrected: 0 };
      x.checked++;
      if (r.shownValue.trim().toLowerCase() !== r.finalValue.trim().toLowerCase()) x.corrected++;
      fields.set(k, x);
    }
    return {
      verifiedReadings: rows.length,
      fields: [...fields.values()].sort((a, b) => b.corrected / b.checked - a.corrected / a.checked),
      corrections: learnedCorrections(rows).map((c) => ({ docType: c.docType, fieldKey: c.fieldKey, label: label(c.fieldKey), from: c.from, to: c.to, times: c.times, active: c.active, ignored: c.ignored })),
    };
  }

  /** A learned correction that is wrong is switched off for every future upload (and can be switched back on). */
  async toggleOcrCorrection(actor: Actor, body: OcrCorrectionToggle) {
    return this.prisma.work(async (uow) => {
      const rows = await uow.tx.ocrFeedback.findMany({ where: { docType: body.docType, fieldKey: body.fieldKey } });
      const ids = rows.filter((r) => r.rawValue.trim().toLowerCase() === body.from.trim().toLowerCase()).map((r) => r.id);
      if (!ids.length) throw notFound("Learned correction");
      await uow.tx.ocrFeedback.updateMany({ where: { id: { in: ids } }, data: { ignored: body.ignored } });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: body.ignored ? "OCR_CORRECTION_SWITCHED_OFF" : "OCR_CORRECTION_SWITCHED_ON",
        entityType: "OCR_CORRECTION",
        entityId: `ocr:${body.docType}:${body.fieldKey}`,
        after: { from: body.from },
      });
      return this.ocrLearning();
    });
  }

  async scoreSettings() {
    return (await this.world()).scoreSettings;
  }

  async updateScoreSettings(actor: Actor, body: ScoreSettingsBody) {
    await this.prisma.work(async (uow) => {
      for (const { key, value } of body.values) {
        if (key === "clock_offset_days") throw badRequest("Use the clock controls to move time", "USE_CLOCK");
        const row = await uow.tx.scoreSetting.findUnique({ where: { key } });
        if (!row) throw notFound(`Setting ${key}`);
        if (row.value === value) continue;
        await uow.tx.scoreSetting.update({ where: { key }, data: { value } });
        await this.audit.write(uow.tx, { actorId: actor.id, action: "SCORE_SETTING_UPDATED", entityType: "SCORE_SETTING", entityId: key, before: { value: row.value }, after: { value } });
      }
    });
    await this.deadlines.runNow(); // refreshes the cached risk and compliance scores
    return this.scoreSettings();
  }

  /* ── Users (never deleted, only deactivated) ─────────────────── */

  async users() {
    const w = await this.world();
    return w.users.map(toUser);
  }

  async createUser(actor: Actor, body: UserBody) {
    const id = await this.prisma.work(async (uow) => {
      if (await uow.tx.user.findFirst({ where: { email: { equals: body.email, mode: "insensitive" } } })) throw conflict("A user with this email already exists", "DUPLICATE");
      const user = await uow.tx.user.create({
        data: {
          name: body.name,
          email: body.email.toLowerCase(),
          // first sign-in uses the deployment's temporary password; the user changes it later
          passwordHash: await bcrypt.hash(config.demoPassword, 10),
          role: body.role,
          title: body.title ?? null,
          regionId: body.regionId ?? null,
          institutionId: body.institutionId ?? null,
        },
      });
      await this.audit.write(uow.tx, { actorId: actor.id, action: "USER_CREATED", entityType: "USER", entityId: user.id, after: { name: user.name, email: user.email, role: user.role } });
      return user.id;
    });
    const w = await this.world();
    return toUser(w.users.find((u) => u.id === id)!);
  }

  async updateUser(actor: Actor, id: string, patch: z.infer<typeof UserPatch>) {
    await this.prisma.work(async (uow) => {
      const user = await uow.tx.user.findUnique({ where: { id } });
      if (!user) throw notFound("User");
      if (user.id === actor.id && patch.isActive === false) throw conflict("You cannot deactivate yourself", "SELF");
      const updated = await uow.tx.user.update({ where: { id }, data: { isActive: patch.isActive ?? user.isActive, title: patch.title ?? user.title } });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "USER_UPDATED",
        entityType: "USER",
        entityId: id,
        before: { isActive: user.isActive, title: user.title },
        after: { isActive: updated.isActive, title: updated.title },
      });
    });
    const w = await this.world();
    return toUser(w.users.find((u) => u.id === id)!);
  }

  /* ── Simulated clock ─────────────────────────────────────────── */

  async clockState() {
    await this.clock.refresh(true);
    return { now: this.clock.nowIso(), offsetDays: Math.round(this.clock.offset), lastJob: await this.queues.lastJob() };
  }

  async advanceClock(actor: Actor, body: ClockAdvanceBody) {
    await this.prisma.work(async (uow) => {
      const row = await uow.tx.scoreSetting.findUnique({ where: { key: "clock_offset_days" } });
      const before = row?.value ?? 0;
      await uow.tx.scoreSetting.upsert({
        where: { key: "clock_offset_days" },
        update: { value: before + body.days },
        create: { key: "clock_offset_days", value: body.days, label: "Simulated clock offset (days)", group: "CLOCK" },
      });
      await this.audit.write(uow.tx, { actorId: actor.id, action: "CLOCK_ADVANCED", entityType: "CLOCK", entityId: "clock", before: { offsetDays: before }, after: { offsetDays: before + body.days } });
    });
    await this.clock.refresh(true);
    const job = await this.deadlines.runNow();
    return { now: this.clock.nowIso(), offsetDays: Math.round(this.clock.offset), lastJob: job };
  }
}
