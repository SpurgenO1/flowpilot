import { DEFAULT_ROUTES, DEFAULT_SCORE_SETTINGS, DEFAULT_SLA_RULES } from "@flowpilot/workflow-config";
import type { WApp, WInstitution, WUser, World } from "../../src/common/world";

/* A small, hand-made world: one region, two institutions, a few officials. */

export const NOW = "2026-10-22T09:00:00.000Z";

export const users: WUser[] = [
  { id: "u-ananya", name: "Ananya Iyer", email: "a@x", role: "SCRUTINY_OFFICER", title: null, regionId: "r-sr", institutionId: null, isActive: true, isDemo: true },
  { id: "u-venkat", name: "R. Venkatesh", email: "v@x", role: "SCRUTINY_OFFICER", title: null, regionId: "r-sr", institutionId: null, isActive: true, isDemo: false },
  { id: "u-rd", name: "Dr. S. Raghavan", email: "rd@x", role: "REGIONAL_OFFICER", title: null, regionId: "r-sr", institutionId: null, isActive: true, isDemo: true },
  { id: "u-head", name: "Dr. Meera Kulkarni", email: "h@x", role: "BUREAU_HEAD", title: null, regionId: null, institutionId: null, isActive: true, isDemo: true },
  { id: "u-kaveri", name: "Dr. P. Arulmozhi", email: "k@x", role: "INSTITUTION", title: null, regionId: null, institutionId: "i-kaveri", isActive: true, isDemo: true },
];

export const institutions: WInstitution[] = [
  { id: "i-kaveri", aicteId: "1-1", name: "Kaveri College of Engineering", city: "Tiruchirappalli", state: "Tamil Nadu", regionId: "r-sr", lateSubmissions12m: 3, complianceScore: 85 },
  { id: "i-godavari", aicteId: "1-2", name: "Godavari Valley Institute of Technology", city: "Nashik", state: "Maharashtra", regionId: "r-sr", lateSubmissions12m: 9, complianceScore: 55 },
];

export function app(over: Partial<WApp> = {}): WApp {
  return {
    id: "a-1",
    appNo: "APP-26-SR-01407",
    institutionId: "i-kaveri",
    applicationTypeId: "t-intake",
    routeTemplateId: "route-SCRUTINY_EVC",
    currentStage: "SCRUTINY",
    status: "IN_STAGE",
    regionId: "r-sr",
    assignedTo: "u-ananya",
    submittedAt: "2026-09-25T09:00:00.000Z",
    stageEnteredAt: "2026-09-25T09:00:00.000Z", // 27 days ago
    stageDueAt: "2026-10-10T09:00:00.000Z",
    riskScore: 0,
    details: {},
    decision: null,
    ...over,
  };
}

export function world(over: Partial<World> = {}): World {
  return {
    now: NOW,
    regions: [{ id: "r-sr", name: "Southern", code: "SR", office: "Chennai" }],
    users,
    institutions,
    routeTemplates: DEFAULT_ROUTES.map((r) => ({ id: `route-${r.code}`, code: r.code, name: r.name, version: 1, isActive: true, stages: r.stages, updatedAt: NOW })),
    applicationTypes: [{ id: "t-intake", name: "Increase in Intake", routeTemplateId: "route-SCRUTINY_EVC" }],
    slaRules: DEFAULT_SLA_RULES.map((r, i) => ({ ...r, id: `sla-${i}` })),
    scoreSettings: DEFAULT_SCORE_SETTINGS.map((s) => ({ ...s, value: s.key === "clock_offset_days" ? 0 : s.value })),
    applications: [app()],
    deficiencies: [],
    evcVisits: [],
    undertakings: [],
    documents: [],
    documentValidity: [],
    blockers: [],
    escalations: [],
    ...over,
  };
}
