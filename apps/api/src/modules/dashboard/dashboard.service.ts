import { Injectable } from "@nestjs/common";
import { DOC_TYPE_LABEL, istDate, STAGE_LABEL, type AgeingBand, type DashboardSummary, type Pendency, type ReportType, type StageCode, type Workload } from "@flowpilot/shared";
import type { Actor } from "../../common/auth";
import { daysBetween } from "../../common/dates";
import { notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { currentDocuments, daysInStage, inDeskScope, inScope, institutionOf, isActive, loadWorld, regionOf, scopeLabel, stageDef, today, userById, type WApp, type World } from "../../common/world";
import { toUndertaking, toVisit } from "../applications/mapper";
import { openBlockers } from "../blockers/rules";
import { ClockService } from "../clock/clock.service";
import { openCaseCount } from "../scoring/scoring";
import { renderTablePdf } from "../reports/pdf";

const STAGES: StageCode[] = ["SCRUTINY", "EVC", "SAC_SHC", "DECISION"];

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const deskApps = (w: World, user: Actor) => w.applications.filter((a) => inDeskScope(w, user, a));

function scopeInstitutions(w: World, user: Actor) {
  if (user.role === "INSTITUTION") return w.institutions.filter((i) => i.id === user.institutionId);
  if (user.role === "REGIONAL_OFFICER" || user.role === "SCRUTINY_OFFICER") return w.institutions.filter((i) => i.regionId === user.regionId);
  if (user.role === "BUREAU_HEAD" || user.role === "ADMIN") return w.institutions;
  const ids = new Set(deskApps(w, user).map((a) => a.institutionId));
  return w.institutions.filter((i) => ids.has(i.id));
}

function band(w: World, apps: WApp[]): AgeingBand {
  const out = { ok: 0, watch: 0, late: 0, crit: 0 };
  for (const a of apps) {
    const r = (daysInStage(w, a) ?? 0) / (stageDef(w, a)?.slaDays ?? 1);
    if (r > 2) out.crit++;
    else if (r > 1) out.late++;
    else if (r >= 0.75) out.watch++;
    else out.ok++;
  }
  return out;
}

export function summary(w: World, user: Actor): DashboardSummary {
  const apps = deskApps(w, user);
  const active = apps.filter(isActive);
  const insts = new Set(scopeInstitutions(w, user).map((i) => i.id));
  const expiring = [...insts].flatMap((id) => currentDocuments(w, id)).filter(({ validity }) => {
    if (!validity.validUntil) return false;
    const left = daysBetween(today(w), validity.validUntil);
    return left >= 0 && left <= 30;
  });
  const appIds = new Set(apps.map((a) => a.id));
  const escalated = new Set(
    w.escalations.filter((e) => (e.applicationId && appIds.has(e.applicationId)) || e.escalatedTo === user.id).map((e) => `${e.entityId}:${e.level}`),
  );
  return {
    asOf: w.now,
    scopeLabel: user.role === "SCRUTINY_OFFICER" ? "Your cases" : scopeLabel(w, user),
    kpis: {
      active: active.length,
      blocked: active.filter((a) => openBlockers(w, a.id).some((b) => b.severity === "BLOCKING")).length,
      decisionPending: active.filter((a) => a.status === "DECISION_PENDING").length,
      overdueUndertakings: w.undertakings.filter((u) => insts.has(u.institutionId) && u.status === "OVERDUE").length,
      expiringDocuments30: expiring.length,
      openEscalations: escalated.size,
      medianDaysInStage: median(active.filter((a) => a.status !== "RETURNED").map((a) => daysInStage(w, a) ?? 0)),
      returned: active.filter((a) => a.status === "RETURNED").length,
    },
  };
}

export function pendency(w: World, user: Actor): Pendency {
  const pending = w.applications.filter((a) => ["IN_STAGE", "DECISION_PENDING"].includes(a.status) && inScope(w, user, a));
  const regions = user.role === "REGIONAL_OFFICER" || user.role === "SCRUTINY_OFFICER" ? w.regions.filter((r) => r.id === user.regionId) : w.regions;
  return {
    stages: STAGES,
    regions: regions.map((r) => ({
      region: { id: r.id, name: r.name, code: r.code },
      counts: STAGES.map((s) => pending.filter((a) => a.regionId === r.id && a.currentStage === s).length),
    })),
    ageing: STAGES.map((s) => {
      const atStage = pending.filter((a) => a.currentStage === s && regions.some((r) => r.id === a.regionId));
      const sla = atStage[0]
        ? stageDef(w, atStage[0])?.slaDays ?? 0
        : w.routeTemplates.find((t) => t.isActive && t.stages.some((x) => x.code === s))?.stages.find((x) => x.code === s)?.slaDays ?? 0;
      return { stage: s, slaDays: sla, ...band(w, atStage) };
    }),
  };
}

export function workload(w: World, user: Actor): Workload {
  const officers = w.users.filter(
    (u) => u.isActive && ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(u.role) && (user.role === "BUREAU_HEAD" || user.role === "ADMIN" || u.regionId === user.regionId),
  );
  const scrutiny = officers.filter((u) => u.role === "SCRUTINY_OFFICER");
  const avg = scrutiny.length ? scrutiny.reduce((s, u) => s + openCaseCount(w, u.id), 0) / scrutiny.length : 0;
  return {
    teamAverage: Math.round(avg * 10) / 10,
    officers: officers.map((u) => {
      const open = openCaseCount(w, u.id);
      const overdue = w.applications.filter((a) => a.assignedTo === u.id && a.stageDueAt && a.stageDueAt < w.now && isActive(a)).length;
      return {
        user: { id: u.id, name: u.name },
        role: u.role,
        region: u.regionId ? { id: u.regionId, name: regionOf(w, u.regionId).name } : null,
        open,
        overdue,
        ratio: avg ? Math.round((open / avg) * 100) / 100 : 0,
      };
    }),
  };
}

/* ── Reports: one table each, rendered as CSV or PDF ─────────────── */

type Cell = string | number | null;
interface Table {
  title: string;
  columns: string[];
  rows: Cell[][];
  empty: string;
}

function table(w: World, user: Actor, type: ReportType): Table {
  const apps = w.applications.filter((a) => inScope(w, user, a));
  switch (type) {
    case "pendency": {
      const p = pendency(w, user);
      return {
        title: "Pendency by region and stage",
        columns: ["Region", ...p.stages.map((s) => STAGE_LABEL[s]), "Total"],
        rows: p.regions.map((r) => [r.region.name, ...r.counts, r.counts.reduce((a, b) => a + b, 0)]),
        empty: "No pending applications.",
      };
    }
    case "evc":
      return {
        title: "EVC visits",
        columns: ["Application", "Institution", "Region", "Status", "Queued", "Schedule by", "Visit on", "Panel", "Report filed"],
        rows: w.evcVisits
          .filter((v) => apps.some((a) => a.id === v.applicationId))
          .map((v) => toVisit(w, v))
          .map((v) => [v.appNo, v.institution.name, v.region.name, v.status, istDate(v.queuedAt), v.dueBy, v.scheduledOn, v.members.join("; "), v.completedAt ? istDate(v.completedAt) : null]),
        empty: "No EVC visits in your scope.",
      };
    case "undertakings":
      return {
        title: "Undertakings",
        columns: ["Application", "Institution", "Condition", "Due", "Status", "Escalation level"],
        rows: w.undertakings
          .filter((u) => apps.some((a) => a.institutionId === u.institutionId))
          .map((u) => toUndertaking(w, u))
          .map((u) => [u.appNo, u.institutionName, u.conditionText, u.dueDate, u.status, u.escalationLevel]),
        empty: "No undertakings in your scope.",
      };
    case "documents":
      return {
        title: "Tracked documents and validity",
        columns: ["Institution", "Document", "Valid until", "Days left", "Status", "Verified"],
        rows: [...new Set(apps.map((a) => a.institutionId))].flatMap((id) =>
          currentDocuments(w, id).map(({ doc, validity }) => [
            institutionOf(w, id).name,
            DOC_TYPE_LABEL[doc.docType],
            validity.validUntil,
            validity.validUntil ? daysBetween(today(w), validity.validUntil) : null,
            validity.status,
            doc.verifiedAt ? "yes" : "no",
          ]),
        ),
        empty: "No tracked documents in your scope.",
      };
    case "overdue":
      return {
        title: "Files past their stage SLA",
        columns: ["Application", "Institution", "Stage", "Days in stage", "SLA days", "Assigned to", "Open blockers"],
        rows: apps
          .filter((a) => a.stageDueAt && a.stageDueAt < w.now && isActive(a))
          .map((a) => [
            a.appNo,
            institutionOf(w, a.institutionId).name,
            a.currentStage ? STAGE_LABEL[a.currentStage] : null,
            daysInStage(w, a),
            stageDef(w, a)?.slaDays ?? null,
            userById(w, a.assignedTo)?.name ?? null,
            openBlockers(w, a.id).map((b) => b.explanation).join(" | "),
          ]),
        empty: "Nothing is past its SLA.",
      };
    case "region-performance":
      return {
        title: "Region performance",
        columns: ["Region", "Active", "Past SLA", "Decided (all time)", "Median days in stage"],
        rows: w.regions.map((r) => {
          const inRegion = apps.filter((a) => a.regionId === r.id);
          const active = inRegion.filter(isActive);
          return [r.name, active.length, active.filter((a) => a.stageDueAt && a.stageDueAt < w.now).length, inRegion.filter((a) => a.decision).length, median(active.map((a) => daysInStage(w, a) ?? 0))];
        }),
        empty: "No regions.",
      };
    default:
      throw notFound("Report");
  }
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  private world() {
    return loadWorld(this.prisma, this.clock.nowIso());
  }

  async summary(user: Actor) {
    return summary(await this.world(), user);
  }

  async pendency(user: Actor) {
    return pendency(await this.world(), user);
  }

  async workload(user: Actor) {
    return workload(await this.world(), user);
  }

  async report(user: Actor, type: ReportType, format: "csv" | "pdf") {
    const w = await this.world();
    const t = table(w, user, type);
    const fileName = `flowpilot-${type}-${today(w)}.${format}`;
    if (format === "csv") {
      // BOM so Excel opens the Indian names and dashes correctly
      const csv = "﻿" + [t.columns, ...t.rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
      return { fileName, contentType: "text/csv; charset=utf-8", body: Buffer.from(csv, "utf8") };
    }
    const pdf = await renderTablePdf({
      title: t.title,
      subtitle: `${scopeLabel(w, user)}  ·  as of ${new Date(w.now).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}  ·  prepared for ${user.name}`,
      columns: t.columns,
      rows: t.rows,
      footer: `FlowPilot report: ${t.title}`,
      empty: t.empty,
    });
    return { fileName, contentType: "application/pdf", body: pdf };
  }
}
