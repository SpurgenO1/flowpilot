import { Injectable, Logger } from "@nestjs/common";
import { DAY_MS, IST_OFFSET_MS, istDate } from "@flowpilot/shared";
import { DEFAULT_APPLICATION_TYPES, DEFAULT_ROUTES, DEFAULT_SCORE_SETTINGS, DEFAULT_SLA_RULES } from "@flowpilot/workflow-config";
import { Prisma, type User } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Actor } from "../../common/auth";
import { addDaysDate } from "../../common/dates";
import { PrismaService } from "../../common/prisma.service";
import { config } from "../../config";
import { AuditService } from "../audit/audit.service";
import { ClockService } from "../clock/clock.service";
import { DeadlineService } from "../deadlines/deadline.service";
import { DocumentsService } from "../documents/documents.service";
import { EvcService } from "../evc/evc.service";
import { NotificationsService } from "../notifications/notifications.service";
import { QueueService } from "../notifications/queue.service";
import { RealtimeService } from "../notifications/realtime.service";
import { renderPlainPdf } from "../reports/pdf";
import { UndertakingsService } from "../undertakings/undertakings.service";
import { WorkflowService } from "../workflow/workflow.service";
import { APPS, EVIDENCE, INSTITUTIONS, LEASES, REGIONS, STAFF, type InstKey } from "./seed-data";

const TABLES = [
  "audit_logs", "notifications", "escalations", "blockers", "document_validity", "documents", "undertakings", "evc_visits",
  "deficiencies", "stage_history", "applications", "application_types", "route_stages", "route_templates", "sla_rules",
  "score_settings", "users", "institutions", "regions", "stored_files",
];

const actorOf = (u: User): Actor => ({ id: u.id, name: u.name, email: u.email, role: u.role, title: u.title, regionId: u.regionId, institutionId: u.institutionId, isActive: u.isActive });

/**
 * Demo seed. Configuration comes from packages/workflow-config; history is
 * replayed through the real services with the clock set to each past moment,
 * so stage history, the audit chain, escalations and notifications are all
 * produced by the same code that runs in the demo.
 */
@Injectable()
export class SeedService {
  private readonly log = new Logger("Seed");
  private running: Promise<{ applications: number; auditEntries: number; ms: number }> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly workflow: WorkflowService,
    private readonly documents: DocumentsService,
    private readonly undertakings: UndertakingsService,
    private readonly evc: EvcService,
    private readonly deadlines: DeadlineService,
    private readonly queues: QueueService,
    private readonly realtime: RealtimeService,
  ) {}

  async isEmpty() {
    return (await this.prisma.user.count()) === 0;
  }

  /** Wipe everything and build the demo world again. One run at a time. */
  reset() {
    this.running ??= this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run() {
    const started = Date.now();
    await this.queues.setSeeding(true);
    this.notifications.suppressDelivery = true;
    try {
      await this.prisma.$executeRawUnsafe(`TRUNCATE TABLE ${TABLES.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
      await this.build();
    } finally {
      this.clock.override = null;
      this.notifications.suppressDelivery = false;
      await this.queues.setSeeding(false);
    }
    // the present day: one real run, with delivery on
    await this.clock.refresh(true);
    await this.deadlines.run();
    const [applications, auditEntries] = await Promise.all([this.prisma.application.count(), this.prisma.auditLog.count()]);
    const ms = Date.now() - started;
    this.log.log(`Demo world ready: ${applications} applications, ${auditEntries} audit entries in ${(ms / 1000).toFixed(1)} s`);
    this.realtime.dashboardsChanged();
    return { applications, auditEntries, ms };
  }

  private async build() {
    const anchor = Date.now();
    // History happens in office hours on Indian dates: day N ago at 10:30 IST (+ minutes), never later than now.
    const todayIst = istDate(new Date(anchor).toISOString());
    const midnightIst = Date.parse(todayIst) - IST_OFFSET_MS;
    const at = (daysAgo: number, minute = 0) => Math.min(midnightIst - daysAgo * DAY_MS + (630 + minute) * 60_000, anchor - 60_000);
    const isoDay = (daysFromToday: number) => addDaysDate(todayIst, daysFromToday);
    this.clock.override = at(400);
    const db = this.prisma;

    /* configuration */
    await db.scoreSetting.createMany({ data: DEFAULT_SCORE_SETTINGS.map((s) => ({ key: s.key, value: s.key === "clock_offset_days" ? 0 : s.value, label: s.label, group: s.group })) });
    await db.slaRule.createMany({
      data: DEFAULT_SLA_RULES.map((r) => ({
        entityType: r.entityType,
        stageCode: r.stageCode,
        label: r.label,
        warnBeforeDays: r.warnBeforeDays,
        dueDays: r.dueDays,
        escalationLevels: r.escalationLevels as unknown as Prisma.InputJsonValue,
      })),
    });
    const routeId: Record<string, string> = {};
    for (const r of DEFAULT_ROUTES) {
      const created = await db.routeTemplate.create({
        data: {
          code: r.code,
          name: r.name,
          version: 1,
          stages: { create: r.stages.map((s) => ({ stageCode: s.code, sequence: s.sequence, slaDays: s.slaDays, assigneeRole: s.assigneeRole, canReturn: s.canReturn, humanOnly: s.humanOnly })) },
        },
      });
      routeId[r.code] = created.id;
    }
    await db.applicationType.createMany({ data: DEFAULT_APPLICATION_TYPES.map((t) => ({ name: t.name, routeTemplateId: routeId[t.route] })) });
    const typeId = Object.fromEntries((await db.applicationType.findMany()).map((t) => [t.name, t.id]));

    /* people */
    const regionId: Record<string, string> = {};
    for (const r of REGIONS) regionId[r.key] = (await db.region.create({ data: { name: r.name, code: r.key, office: r.office } })).id;
    const instId: Record<string, string> = {};
    for (const [n, i] of INSTITUTIONS.entries()) {
      const created = await db.institution.create({
        data: { aicteId: `1-${4152 + n * 37}${6378 + n * 211}`, name: i.name, city: i.city, state: i.state, regionId: regionId[i.region], lateSubmissions12m: i.late },
      });
      instId[i.key] = created.id;
    }
    const passwordHash = await bcrypt.hash(config.demoPassword, 10);
    const staff: User[] = [];
    for (const s of STAFF) {
      staff.push(
        await db.user.create({
          data: { name: s.name, email: s.email, passwordHash, role: s.role, title: s.title, regionId: s.region ? regionId[s.region] : null, isDemo: !!s.demo },
        }),
      );
    }
    const nodals: Record<string, User> = {};
    for (const i of INSTITUTIONS) {
      nodals[i.key] = await db.user.create({
        data: { name: i.nodal, email: `nodal@${i.key}.demo`, passwordHash, role: "INSTITUTION", title: `Nodal officer, ${i.name}`, institutionId: instId[i.key], isDemo: i.key === "kaveri" },
      });
    }
    await this.prisma.work(async (uow) => {
      await this.audit.write(uow.tx, { actorId: null, action: "SYSTEM_SEEDED", entityType: "CLOCK", entityId: "seed", after: { regions: REGIONS.length, institutions: INSTITUTIONS.length, routes: DEFAULT_ROUTES.length } });
    });

    const byName = (name: string) => actorOf(staff.find((u) => u.name === name)!);
    const nodal = (key: InstKey) => actorOf(nodals[key]);
    const regionKey = (key: InstKey) => INSTITUTIONS.find((i) => i.key === key)!.region;
    const regional = (region: string) => actorOf(staff.find((u) => u.role === "REGIONAL_OFFICER" && u.regionId === regionId[region])!);
    const scrutiny = (region: string) => actorOf(staff.find((u) => u.role === "SCRUTINY_OFFICER" && u.regionId === regionId[region])!);
    const head = actorOf(staff.find((u) => u.role === "BUREAU_HEAD")!);
    const userById = async (id: string | null) => actorOf((await db.user.findUnique({ where: { id: id ?? "" } }))!);

    /* timeline of events, replayed in order */
    const events: { t: number; run: () => Promise<unknown> }[] = [];
    const on = (t: number, run: () => Promise<unknown>) => events.push({ t, run });

    for (const l of LEASES) {
      const until = isoDay(l.validIn);
      const inst = INSTITUTIONS.find((i) => i.key === l.inst)!;
      let docId = "";
      on(at(l.uploadedAgo), async () => {
        const bytes = await renderPlainPdf("Deed of Lease (Land)", [
          `Lessee: ${inst.name}, ${inst.city}, ${inst.state}`,
          "Lessor: Registered Educational Trust",
          `This lease of the campus land is valid till ${until}.`,
        ]);
        docId = await this.documents.upload(nodal(l.inst), { docType: "LEASE_DEED" }, { name: `land_lease_deed_valid_${until}.pdf`, bytes, mime: "application/pdf" }, { localOcr: true });
      });
      on(at(l.uploadedAgo - 2), () => this.documents.verify(regional(regionKey(l.inst)), docId, { fields: [], checks: [] }, { trusted: true }));
    }

    APPS.forEach((spec, n) => {
      let appId = "";
      const t0 = (day: number, minute = 0) => at(spec.ago - day, 10 + n + minute);
      on(t0(0), async () => {
        appId = await this.workflow.submit(nodal(spec.inst), {
          applicationTypeId: typeId[spec.type],
          programme: spec.programme,
          currentIntake: spec.intake?.[0],
          proposedIntake: spec.intake?.[1],
        });
        const app = await db.application.findUniqueOrThrow({ where: { id: appId } });
        if (spec.assign && app.assignedTo !== byName(spec.assign).id) await this.workflow.reassign(regional(regionKey(spec.inst)), appId, byName(spec.assign).id);
      });
      for (const s of spec.steps ?? []) {
        on(t0(s.day, 1), async () => {
          const app = await db.application.findUniqueOrThrow({ where: { id: appId } });
          switch (s.do) {
            case "advance":
              return this.workflow.advance(await userById(app.assignedTo), appId, s.remarks);
            case "return":
              return this.workflow.returnForDeficiency(await userById(app.assignedTo), appId, s.reason);
            case "resubmit":
              return this.workflow.resubmit(nodal(spec.inst), appId);
            case "schedule":
              return this.evc.schedule(regional(regionKey(spec.inst)), appId, { scheduledOn: istDate(new Date(t0(s.visit)).toISOString()), members: s.panel });
            case "report": {
              const visit = await db.evcVisit.findFirstOrThrow({ where: { applicationId: appId }, orderBy: { queuedAt: "desc" } });
              return this.evc.complete(byName((visit.members as string[])[0]), visit.id, { summary: s.summary, recommendation: s.rec });
            }
            case "decide":
              return this.workflow.decide(head, appId, {
                outcome: s.outcome,
                reason: s.reason,
                undertakings: s.undertaking ? [{ conditionText: s.undertaking.text, dueDate: isoDay(s.undertaking.dueIn) }] : [],
              });
            case "withdraw":
              return this.workflow.withdraw(nodal(spec.inst), appId);
          }
        });
      }
    });

    for (const e of EVIDENCE) {
      on(at(e.uploadedAgo), async () => {
        const u = await db.undertaking.findFirstOrThrow({ where: { institutionId: instId[e.inst] } });
        const bytes = await renderPlainPdf("Compliance evidence", [INSTITUTIONS.find((i) => i.key === e.inst)!.name, `Condition: ${u.conditionText}`, `Enclosure: ${e.file}`]);
        const docId = await this.documents.upload(nodal(e.inst), { docType: "EVIDENCE", undertakingId: u.id }, { name: e.file, bytes, mime: "application/pdf" }, { localOcr: true });
        await this.undertakings.submitEvidence(nodal(e.inst), u.id, docId);
      });
      if (e.verifiedAgo !== undefined) {
        on(at(e.verifiedAgo), async () => {
          const u = await db.undertaking.findFirstOrThrow({ where: { institutionId: instId[e.inst] } });
          await this.undertakings.verify(scrutiny(regionKey(e.inst)), u.id, { decision: "VERIFIED" });
        });
      }
    }

    /* the worker's daily deadline job over the last 30 days */
    for (let d = 30; d >= 1; d--) on(at(d, -60), () => this.deadlines.run());

    events.sort((a, b) => a.t - b.t);
    for (const [i, e] of events.entries()) {
      this.clock.override = e.t;
      await e.run();
      if (i % 50 === 49) this.log.log(`replayed ${i + 1} of ${events.length} events`);
    }
  }
}
