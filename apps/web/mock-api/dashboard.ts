import { DOC_TYPE_LABEL, STAGE_LABEL, type AgeingBand, type DashboardSummary, type Pendency, type ReportType, type StageCode, type Workload } from "@flowpilot/shared";
import { openBlockers } from "./blockers";
import { daysBetween, HttpError, nowIso, today, userById } from "./core";
import type { ApplicationRow, Db, UserRow } from "./db";
import { toUndertaking, toVisit } from "./dto";
import { currentDocuments, daysInStage, inDeskScope, inScope, institutionOf, isActive, regionOf, scopeLabel, stageDef } from "./helpers";
import { openCaseCount } from "./scoring";

const STAGES: StageCode[] = ["SCRUTINY", "EVC", "SAC_SHC", "DECISION"];

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function deskApps(db: Db, user: UserRow) {
  return db.applications.filter((a) => inDeskScope(db, user, a));
}

function scopeInstitutions(db: Db, user: UserRow) {
  if (user.role === "INSTITUTION") return db.institutions.filter((i) => i.id === user.institutionId);
  if (user.role === "REGIONAL_OFFICER" || user.role === "SCRUTINY_OFFICER") return db.institutions.filter((i) => i.regionId === user.regionId);
  if (user.role === "BUREAU_HEAD" || user.role === "ADMIN") return db.institutions;
  const ids = new Set(deskApps(db, user).map((a) => a.institutionId));
  return db.institutions.filter((i) => ids.has(i.id));
}

export function summary(db: Db, user: UserRow): DashboardSummary {
  const apps = deskApps(db, user);
  const active = apps.filter(isActive);
  const insts = new Set(scopeInstitutions(db, user).map((i) => i.id));
  const expiring = [...insts].flatMap((id) => currentDocuments(db, id)).filter(({ validity }) => {
    if (!validity.validUntil) return false;
    const left = daysBetween(today(db), validity.validUntil);
    return left >= 0 && left <= 30;
  });
  const appIds = new Set(apps.map((a) => a.id));
  const escalated = new Set(
    db.escalations
      .filter((e) => !e.resolvedAt && ((e.applicationId && appIds.has(e.applicationId)) || e.escalatedTo === user.id))
      .map((e) => `${e.entityId}:${e.level}`),
  );
  return {
    asOf: nowIso(db),
    scopeLabel: user.role === "SCRUTINY_OFFICER" ? "Your cases" : scopeLabel(db, user),
    kpis: {
      active: active.length,
      blocked: active.filter((a) => openBlockers(db, a.id).some((b) => b.severity === "BLOCKING")).length,
      decisionPending: active.filter((a) => a.status === "DECISION_PENDING").length,
      overdueUndertakings: db.undertakings.filter((u) => insts.has(u.institutionId) && u.status === "OVERDUE").length,
      expiringDocuments30: expiring.length,
      openEscalations: escalated.size,
      medianDaysInStage: median(active.filter((a) => a.status !== "RETURNED").map((a) => daysInStage(db, a) ?? 0)),
      returned: active.filter((a) => a.status === "RETURNED").length,
    },
  };
}

function band(db: Db, apps: ApplicationRow[]): AgeingBand {
  const out = { ok: 0, watch: 0, late: 0, crit: 0 };
  for (const a of apps) {
    const r = (daysInStage(db, a) ?? 0) / (stageDef(db, a)?.slaDays ?? 1);
    if (r > 2) out.crit++;
    else if (r > 1) out.late++;
    else if (r >= 0.75) out.watch++;
    else out.ok++;
  }
  return out;
}

export function pendency(db: Db, user: UserRow): Pendency {
  const pending = db.applications.filter((a) => ["IN_STAGE", "DECISION_PENDING"].includes(a.status) && inScope(db, user, a));
  const regions = user.role === "REGIONAL_OFFICER" || user.role === "SCRUTINY_OFFICER" ? db.regions.filter((r) => r.id === user.regionId) : db.regions;
  return {
    stages: STAGES,
    regions: regions.map((r) => ({
      region: { id: r.id, name: r.name, code: r.code },
      counts: STAGES.map((s) => pending.filter((a) => a.regionId === r.id && a.currentStage === s).length),
    })),
    ageing: STAGES.map((s) => {
      const atStage = pending.filter((a) => a.currentStage === s && regions.some((r) => r.id === a.regionId));
      const sla = atStage[0] ? stageDef(db, atStage[0])?.slaDays ?? 0 : db.routeTemplates.find((t) => t.isActive && t.stages.some((x) => x.code === s))?.stages.find((x) => x.code === s)?.slaDays ?? 0;
      return { stage: s, slaDays: sla, ...band(db, atStage) };
    }),
  };
}

export function workload(db: Db, user: UserRow): Workload {
  const officers = db.users.filter(
    (u) =>
      u.isActive &&
      ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(u.role) &&
      (user.role === "BUREAU_HEAD" || user.role === "ADMIN" || u.regionId === user.regionId),
  );
  const scrutiny = officers.filter((u) => u.role === "SCRUTINY_OFFICER");
  const avg = scrutiny.length ? scrutiny.reduce((s, u) => s + openCaseCount(db, u.id), 0) / scrutiny.length : 0;
  return {
    teamAverage: Math.round(avg * 10) / 10,
    officers: officers.map((u) => {
      const open = openCaseCount(db, u.id);
      const overdue = db.applications.filter((a) => a.assignedTo === u.id && a.stageDueAt && a.stageDueAt < nowIso(db) && isActive(a)).length;
      return {
        user: { id: u.id, name: u.name },
        role: u.role,
        region: u.regionId ? { id: u.regionId, name: regionOf(db, u.regionId).name } : null,
        open,
        overdue,
        ratio: avg ? Math.round((open / avg) * 100) / 100 : 0,
      };
    }),
  };
}

/* ── Reports (CSV here; the API renders PDFs too) ─────────────────── */

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows: (string | number | null)[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n");

export function report(db: Db, user: UserRow, type: ReportType) {
  const apps = db.applications.filter((a) => inScope(db, user, a));
  switch (type) {
    case "pendency": {
      const p = pendency(db, user);
      return toCsv([["Region", ...p.stages.map((s) => STAGE_LABEL[s]), "Total"], ...p.regions.map((r) => [r.region.name, ...r.counts, r.counts.reduce((a, b) => a + b, 0)])]);
    }
    case "evc":
      return toCsv([
        ["Application", "Institution", "Region", "Status", "Queued", "Schedule by", "Visit on", "Panel", "Report filed"],
        ...db.evcVisits
          .filter((v) => apps.some((a) => a.id === v.applicationId))
          .map((v) => toVisit(db, v))
          .map((v) => [v.appNo, v.institution.name, v.region.name, v.status, v.queuedAt.slice(0, 10), v.dueBy, v.scheduledOn, v.members.join("; "), v.completedAt?.slice(0, 10) ?? null]),
      ]);
    case "undertakings":
      return toCsv([
        ["Undertaking", "Application", "Institution", "Condition", "Due", "Status", "Escalation level"],
        ...db.undertakings
          .filter((u) => apps.some((a) => a.institutionId === u.institutionId))
          .map((u) => toUndertaking(db, u))
          .map((u) => [u.id, u.appNo, u.institutionName, u.conditionText, u.dueDate, u.status, u.escalationLevel]),
      ]);
    case "documents":
      return toCsv([
        ["Institution", "Document", "Valid until", "Days left", "Status", "Verified"],
        ...[...new Set(apps.map((a) => a.institutionId))].flatMap((id) =>
          currentDocuments(db, id).map(({ doc, validity }) => [
            institutionOf(db, id).name,
            DOC_TYPE_LABEL[doc.docType],
            validity.validUntil,
            validity.validUntil ? daysBetween(today(db), validity.validUntil) : null,
            validity.status,
            doc.verifiedAt ? "yes" : "no",
          ]),
        ),
      ]);
    case "overdue":
      return toCsv([
        ["Application", "Institution", "Stage", "Days in stage", "SLA days", "Assigned to", "Open blockers"],
        ...apps
          .filter((a) => a.stageDueAt && a.stageDueAt < nowIso(db) && isActive(a))
          .map((a) => [
            a.appNo,
            institutionOf(db, a.institutionId).name,
            a.currentStage ? STAGE_LABEL[a.currentStage] : null,
            daysInStage(db, a),
            stageDef(db, a)?.slaDays ?? null,
            userById(db, a.assignedTo)?.name ?? null,
            openBlockers(db, a.id).map((b) => b.explanation).join(" | "),
          ]),
      ]);
    case "region-performance":
      return toCsv([
        ["Region", "Active", "Past SLA", "Decided (all time)", "Median days in stage"],
        ...db.regions.map((r) => {
          const inRegion = apps.filter((a) => a.regionId === r.id);
          const active = inRegion.filter(isActive);
          return [
            r.name,
            active.length,
            active.filter((a) => a.stageDueAt && a.stageDueAt < nowIso(db)).length,
            inRegion.filter((a) => a.decision).length,
            median(active.map((a) => daysInStage(db, a) ?? 0)),
          ];
        }),
      ]);
    default:
      throw new HttpError(404, "Unknown report");
  }
}
