import { z } from "zod";
import { ApplicationStatus, CaseAction, DecisionOutcome, RiskBand, StageCode, WorkflowAction } from "../enums";
import { RouteStage } from "./admin";
import { Blocker } from "./blockers";
import { Id, IsoDateTime, ListQuery, Ref, RegionRef } from "./common";
import { DocumentRecord, Undertaking } from "./compliance";
import { EvcVisit } from "./evc";

/* ── Delay risk (transparent, every point explained) ───────────────── */

export const RiskFactor = z.object({
  key: z.enum(["ageing", "workload", "blocker", "region"]),
  label: z.string(),
  ratio: z.number().min(0).max(1),
  weight: z.number(),
  points: z.number(),
});
export type RiskFactor = z.infer<typeof RiskFactor>;

export const Risk = z.object({
  score: z.number().min(0).max(100),
  band: RiskBand,
  factors: z.array(RiskFactor),
});
export type Risk = z.infer<typeof Risk>;

/* ── Applications ─────────────────────────────────────────── */

export const ApplicationSummary = z.object({
  id: Id,
  appNo: z.string(),
  institution: Ref.extend({ city: z.string(), state: z.string(), aicteId: z.string() }),
  applicationType: Ref,
  route: z.object({ id: Id, code: z.string(), name: z.string(), version: z.number().int(), stages: z.array(StageCode) }),
  currentStage: StageCode.nullable(),
  status: ApplicationStatus,
  region: RegionRef,
  assignedTo: Ref.nullable(),
  submittedAt: IsoDateTime,
  stageEnteredAt: IsoDateTime.nullable(),
  stageDueAt: IsoDateTime.nullable(),
  daysInStage: z.number().int().nullable(),
  slaDays: z.number().int().nullable(),
  riskScore: z.number(),
  riskBand: RiskBand,
  openBlockers: z.object({ blocking: z.number().int(), warning: z.number().int() }),
  topBlocker: Blocker.nullable(),
});
export type ApplicationSummary = z.infer<typeof ApplicationSummary>;

export const StageHistoryEntry = z.object({
  id: Id,
  stageCode: StageCode.nullable(),
  action: WorkflowAction,
  enteredAt: IsoDateTime,
  exitedAt: IsoDateTime.nullable(),
  actor: Ref.nullable(),
  remarks: z.string().nullable(),
});
export type StageHistoryEntry = z.infer<typeof StageHistoryEntry>;

export const Deficiency = z.object({
  id: Id,
  stageCode: StageCode,
  reason: z.string(),
  raisedBy: Ref,
  raisedAt: IsoDateTime,
  resolvedAt: IsoDateTime.nullable(),
});
export type Deficiency = z.infer<typeof Deficiency>;

export const AiSummary = z.object({
  paragraphs: z.array(z.string()),
  source: z.enum(["LLM", "CACHED"]),
  generatedAt: IsoDateTime,
});
export type AiSummary = z.infer<typeof AiSummary>;

export const ApplicationDetail = ApplicationSummary.extend({
  details: z.record(z.string(), z.union([z.string(), z.number()])),
  routeStages: z.array(RouteStage),
  history: z.array(StageHistoryEntry),
  deficiencies: z.array(Deficiency),
  blockers: z.array(Blocker),
  risk: Risk,
  undertakings: z.array(Undertaking),
  documents: z.array(DocumentRecord),
  evcVisit: EvcVisit.nullable(),
  decision: z.object({ outcome: DecisionOutcome, reason: z.string(), decidedBy: Ref, decidedAt: IsoDateTime }).nullable(),
  aiSummary: AiSummary.nullable(),
  allowedActions: z.array(CaseAction),
});
export type ApplicationDetail = z.infer<typeof ApplicationDetail>;

export const ApplicationsQuery = ListQuery.extend({
  region: Id.optional(),
  stage: StageCode.optional(),
  status: ApplicationStatus.optional(),
  overdue: z.coerce.boolean().optional(),
  blocked: z.coerce.boolean().optional(),
  q: z.string().optional(),
});
export type ApplicationsQuery = z.infer<typeof ApplicationsQuery>;

/** POST /applications — an institution submits; the route is picked from application_types. */
export const CreateApplicationBody = z.object({
  applicationTypeId: Id,
  programme: z.string().trim().min(3, "Name the programme, e.g. B.E. Computer Science"),
  currentIntake: z.number().int().min(0).max(2000).optional(),
  proposedIntake: z.number().int().min(0).max(2000).optional(),
  remarks: z.string().trim().max(1000).optional(),
  /** Answers to the Approval Process Handbook questions for this type (see aph.ts), kept in the application's details. */
  answers: z
    .record(z.string().max(40), z.union([z.string().trim().max(1000), z.number()]))
    .refine((a) => Object.keys(a).length <= 40, "Too many answers")
    .optional(),
});
export type CreateApplicationBody = z.infer<typeof CreateApplicationBody>;

export const TimelineEntry = z.object({
  at: IsoDateTime,
  kind: z.enum(["STAGE", "AUDIT"]),
  title: z.string(),
  detail: z.string().nullable(),
  actor: Ref.nullable(),
  hash: z.string().nullable(),
});
export type TimelineEntry = z.infer<typeof TimelineEntry>;
