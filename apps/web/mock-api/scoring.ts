import { STAGE_LABEL, type Rag, type Risk, type RiskBand, type RiskFactor } from "@flowpilot/shared";
import { setting, today, userById } from "./core";
import type { ApplicationRow, Db, InstitutionRow } from "./db";
import { openBlockers } from "./blockers";
import { currentDocuments, daysInStage, isActive, regionOf, stageDef } from "./helpers";

/*
  Scoring (modules/scoring). Both scores are plain arithmetic on weights from
  score_settings, so every number on screen can be explained to a judge.
*/

const cap = (x: number) => Math.max(0, Math.min(1, x));
const round1 = (x: number) => Math.round(x * 10) / 10;

export function openCaseCount(db: Db, userId: string) {
  return db.applications.filter((a) => a.assignedTo === userId && isActive(a)).length;
}

function teamAverage(db: Db, role: string) {
  const team = db.users.filter((u) => u.role === role && u.isActive);
  if (!team.length) return 0;
  return team.reduce((s, u) => s + openCaseCount(db, u.id), 0) / team.length;
}

function stageRatio(db: Db, app: ApplicationRow) {
  const sla = stageDef(db, app)?.slaDays;
  const days = daysInStage(db, app);
  return sla && days !== null ? days / sla : 0;
}

export function regionDelayRatio(db: Db, regionId: string) {
  const apps = db.applications.filter((a) => a.regionId === regionId && ["IN_STAGE", "DECISION_PENDING"].includes(a.status));
  if (!apps.length) return 0;
  return apps.reduce((s, a) => s + stageRatio(db, a), 0) / apps.length;
}

export function bandFor(db: Db, score: number): RiskBand {
  if (score >= setting(db, "risk.band.high", 70)) return "HIGH";
  if (score >= setting(db, "risk.band.medium", 40)) return "MEDIUM";
  return "LOW";
}

/** Delay risk = 40·ageing + 20·workload + 20·blocker + 20·region (weights editable). */
export function delayRisk(db: Db, app: ApplicationRow): Risk {
  if (!isActive(app)) return { score: 0, band: "LOW", factors: [] };
  const stage = stageDef(db, app);
  const days = daysInStage(db, app) ?? 0;
  const assignee = userById(db, app.assignedTo);
  const open = assignee ? openCaseCount(db, assignee.id) : 0;
  const avg = assignee ? teamAverage(db, assignee.role) : 0;
  const blockers = openBlockers(db, app.id);
  const regionRatio = regionDelayRatio(db, app.regionId);

  const parts: Omit<RiskFactor, "points">[] = [
    {
      key: "ageing",
      label:
        app.status === "RETURNED"
          ? "With the institution for corrections; stage clock paused"
          : `${stage ? STAGE_LABEL[stage.code] : "Stage"} for ${days} of ${stage?.slaDays ?? "–"} SLA days`,
      ratio: app.status === "RETURNED" ? 0 : cap(stage ? days / stage.slaDays : 0),
      weight: setting(db, "risk.weight.ageing", 40),
    },
    {
      key: "workload",
      label: assignee ? `${assignee.name} has ${open} open cases (team average ${round1(avg)})` : "Not assigned yet",
      ratio: avg ? cap(open / avg) : 0,
      weight: setting(db, "risk.weight.workload", 20),
    },
    {
      key: "blocker",
      label: blockers.length ? `${blockers.length} open blocker${blockers.length > 1 ? "s" : ""}` : "No open blockers",
      ratio: blockers.length ? 1 : 0,
      weight: setting(db, "risk.weight.blocker", 20),
    },
    {
      key: "region",
      label: `${regionOf(db, app.regionId).name} region uses ${Math.round(regionRatio * 100)}% of its SLA days on average`,
      ratio: cap(regionRatio),
      weight: setting(db, "risk.weight.region", 20),
    },
  ];
  const factors = parts.map((p) => ({ ...p, ratio: Math.round(p.ratio * 100) / 100, points: Math.round(p.weight * p.ratio) }));
  const score = Math.min(100, factors.reduce((s, f) => s + f.points, 0));
  return { score, band: bandFor(db, score), factors };
}

/** Compliance = 100 − 10·overdue undertakings − 15·expired documents − 5·late submissions (weights editable). */
export function compliance(db: Db, inst: InstitutionRow): { score: number; rag: Rag; deductions: { label: string; count: number; each: number; points: number }[] } {
  const overdue = db.undertakings.filter((u) => u.institutionId === inst.id && ["OVERDUE", "PENDING", "REJECTED"].includes(u.status) && u.dueDate < today(db)).length;
  const expired = currentDocuments(db, inst.id).filter(({ validity }) => validity.validUntil && validity.validUntil < today(db)).length;
  const rows = [
    { label: "Overdue undertakings", count: overdue, each: setting(db, "compliance.deduct.overdueUndertaking", 10) },
    { label: "Expired documents", count: expired, each: setting(db, "compliance.deduct.expiredDocument", 15) },
    { label: "Late submissions, last 12 months", count: inst.lateSubmissions12m, each: setting(db, "compliance.deduct.lateSubmission", 5) },
  ].map((r) => ({ ...r, points: r.count * r.each }));
  const score = Math.max(0, setting(db, "compliance.start", 100) - rows.reduce((s, r) => s + r.points, 0));
  const rag: Rag = score >= setting(db, "compliance.rag.green", 80) ? "GREEN" : score >= setting(db, "compliance.rag.amber", 50) ? "AMBER" : "RED";
  return { score, rag, deductions: rows };
}

export function refreshRiskScores(db: Db) {
  for (const app of db.applications) app.riskScore = delayRisk(db, app).score;
}
