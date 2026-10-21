import { z } from "zod";
import { Role, StageCode } from "../enums";
import { IsoDateTime, Ref, RegionRef } from "./common";

export const DashboardSummary = z.object({
  asOf: IsoDateTime,
  scopeLabel: z.string(),
  kpis: z.object({
    active: z.number().int(),
    blocked: z.number().int(),
    decisionPending: z.number().int(),
    overdueUndertakings: z.number().int(),
    expiringDocuments30: z.number().int(),
    openEscalations: z.number().int(),
    medianDaysInStage: z.number(),
    returned: z.number().int(),
  }),
});
export type DashboardSummary = z.infer<typeof DashboardSummary>;

export const AgeingBand = z.object({ ok: z.number().int(), watch: z.number().int(), late: z.number().int(), crit: z.number().int() });
export type AgeingBand = z.infer<typeof AgeingBand>;

/** GET /dashboard/pendency — ageing by stage and region. */
export const Pendency = z.object({
  stages: z.array(StageCode),
  regions: z.array(z.object({ region: RegionRef, counts: z.array(z.number().int()) })),
  ageing: z.array(AgeingBand.extend({ stage: StageCode, slaDays: z.number().int() })),
});
export type Pendency = z.infer<typeof Pendency>;

/** GET /dashboard/workload — open cases per officer against the team average. */
export const Workload = z.object({
  teamAverage: z.number(),
  officers: z.array(
    z.object({
      user: Ref,
      role: Role,
      region: Ref.nullable(),
      open: z.number().int(),
      overdue: z.number().int(),
      ratio: z.number(),
    }),
  ),
});
export type Workload = z.infer<typeof Workload>;

export const ReportType = z.enum(["pendency", "evc", "undertakings", "documents", "overdue", "region-performance"]);
export type ReportType = z.infer<typeof ReportType>;
