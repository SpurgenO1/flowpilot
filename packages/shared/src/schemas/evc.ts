import { z } from "zod";
import { EvcVisitStatus } from "../enums";
import { Id, IsoDate, IsoDateTime, Ref } from "./common";

export const EvcRecommendation = z.enum(["RECOMMEND", "RECOMMEND_WITH_CONDITIONS", "NOT_RECOMMENDED"]);
export type EvcRecommendation = z.infer<typeof EvcRecommendation>;

export const EvcVisit = z.object({
  id: Id,
  applicationId: Id,
  appNo: z.string(),
  institution: Ref.extend({ city: z.string() }),
  region: Ref,
  queuedAt: IsoDateTime,
  dueBy: IsoDate,
  scheduledOn: IsoDate.nullable(),
  members: z.array(z.string()),
  status: EvcVisitStatus,
  report: z.object({ summary: z.string(), recommendation: EvcRecommendation }).nullable(),
  reportDocumentId: Id.nullable(),
  completedAt: IsoDateTime.nullable(),
});
export type EvcVisit = z.infer<typeof EvcVisit>;

export const ScheduleEvcBody = z.object({
  scheduledOn: IsoDate,
  members: z.array(z.string().trim().min(3)).min(3, "An Expert Visit Committee needs at least three members"),
});
export type ScheduleEvcBody = z.infer<typeof ScheduleEvcBody>;

export const CompleteVisitBody = z.object({
  summary: z.string().trim().min(20, "Write at least a few lines about what the committee found"),
  recommendation: EvcRecommendation,
});
export type CompleteVisitBody = z.infer<typeof CompleteVisitBody>;
