import { STAGE_LABEL, type Rag, type Risk, type RiskBand, type RiskFactor } from "@flowpilot/shared";
import { currentDocuments, daysInStage, isActive, regionOf, setting, stageDef, today, userById, type WApp, type WInstitution, type World } from "../../common/world";
import { openBlockers } from "../blockers/rules";

/*
  Scoring (modules/scoring). Both scores are plain arithmetic on weights from
  score_settings, so every number on screen can be explained to a judge.
*/

const cap = (x: number) => Math.max(0, Math.min(1, x));

export function openCaseCount(w: World, userId: string) {
  return w.applications.filter((a) => a.assignedTo === userId && isActive(a)).length;
}

export function teamAverage(w: World, role: string) {
  const team = w.users.filter((u) => u.role === role && u.isActive);
  if (!team.length) return 0;
  return team.reduce((s, u) => s + openCaseCount(w, u.id), 0) / team.length;
}

function stageRatio(w: World, app: WApp) {
  const sla = stageDef(w, app)?.slaDays;
  const days = daysInStage(w, app);
  return sla && days !== null ? days / sla : 0;
}

export function regionDelayRatio(w: World, regionId: string) {
  const apps = w.applications.filter((a) => a.regionId === regionId && ["IN_STAGE", "DECISION_PENDING"].includes(a.status));
  if (!apps.length) return 0;
  return apps.reduce((s, a) => s + stageRatio(w, a), 0) / apps.length;
}

export function bandFor(w: World, score: number): RiskBand {
  if (score >= setting(w, "risk.band.high", 70)) return "HIGH";
  if (score >= setting(w, "risk.band.medium", 40)) return "MEDIUM";
  return "LOW";
}

/** Delay risk = 40·ageing + 20·workload + 20·blocker + 20·region (weights editable in score_settings). */
export function delayRisk(w: World, app: WApp): Risk {
  if (!isActive(app)) return { score: 0, band: "LOW", factors: [] };
  const stage = stageDef(w, app);
  const days = daysInStage(w, app) ?? 0;
  const assignee = userById(w, app.assignedTo);
  const open = assignee ? openCaseCount(w, assignee.id) : 0;
  const avg = assignee ? teamAverage(w, assignee.role) : 0;
  const blockers = openBlockers(w, app.id);
  const regionRatio = regionDelayRatio(w, app.regionId);

  const parts: Omit<RiskFactor, "points">[] = [
    {
      key: "ageing",
      label: app.status === "RETURNED" ? "With the institution for corrections; stage clock paused" : `${stage ? STAGE_LABEL[stage.code] : "Stage"} for ${days} of ${stage?.slaDays ?? "–"} SLA days`,
      ratio: app.status === "RETURNED" ? 0 : cap(stage ? days / stage.slaDays : 0),
      weight: setting(w, "risk.weight.ageing", 40),
    },
    {
      key: "workload",
      label: assignee ? `${assignee.name} has ${open} open cases (team average ${Math.round(avg * 10) / 10})` : "Not assigned yet",
      ratio: avg ? cap(open / avg) : 0,
      weight: setting(w, "risk.weight.workload", 20),
    },
    {
      key: "blocker",
      label: blockers.length ? `${blockers.length} open blocker${blockers.length > 1 ? "s" : ""}` : "No open blockers",
      ratio: blockers.length ? 1 : 0,
      weight: setting(w, "risk.weight.blocker", 20),
    },
    {
      key: "region",
      label: `${regionOf(w, app.regionId).name} region uses ${Math.round(regionRatio * 100)}% of its SLA days on average`,
      ratio: cap(regionRatio),
      weight: setting(w, "risk.weight.region", 20),
    },
  ];
  const factors = parts.map((p) => ({ ...p, ratio: Math.round(p.ratio * 100) / 100, points: Math.round(p.weight * p.ratio) }));
  const score = Math.min(100, factors.reduce((s, f) => s + f.points, 0));
  return { score, band: bandFor(w, score), factors };
}

/** Compliance = 100 − 10·overdue undertakings − 15·expired documents − 5·late submissions (weights editable). */
export function compliance(w: World, inst: WInstitution): { score: number; rag: Rag; deductions: { label: string; count: number; each: number; points: number }[] } {
  const overdue = w.undertakings.filter((u) => u.institutionId === inst.id && ["OVERDUE", "PENDING", "REJECTED"].includes(u.status) && u.dueDate < today(w)).length;
  const expired = currentDocuments(w, inst.id).filter(({ validity }) => validity.validUntil && validity.validUntil < today(w)).length;
  const rows = [
    { label: "Overdue undertakings", count: overdue, each: setting(w, "compliance.deduct.overdueUndertaking", 10) },
    { label: "Expired documents", count: expired, each: setting(w, "compliance.deduct.expiredDocument", 15) },
    { label: "Late submissions, last 12 months", count: inst.lateSubmissions12m, each: setting(w, "compliance.deduct.lateSubmission", 5) },
  ].map((r) => ({ ...r, points: r.count * r.each }));
  const score = Math.max(0, setting(w, "compliance.start", 100) - rows.reduce((s, r) => s + r.points, 0));
  const rag: Rag = score >= setting(w, "compliance.rag.green", 80) ? "GREEN" : score >= setting(w, "compliance.rag.amber", 50) ? "AMBER" : "RED";
  return { score, rag, deductions: rows };
}
