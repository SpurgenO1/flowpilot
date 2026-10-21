import { z } from "zod";
import { DecisionOutcome } from "../enums";
import { Id, IsoDate } from "./common";

/* Request bodies for the workflow engine. State only ever changes through these. */

export const AdvanceBody = z.object({
  remarks: z.string().trim().max(1000).optional(),
});
export type AdvanceBody = z.infer<typeof AdvanceBody>;

export const ReturnBody = z.object({
  reason: z.string().trim().min(10, "Write the reason in at least 10 characters; the institution reads it word for word"),
});
export type ReturnBody = z.infer<typeof ReturnBody>;

export const ResubmitBody = z.object({
  remarks: z.string().trim().max(1000).optional(),
});
export type ResubmitBody = z.infer<typeof ResubmitBody>;

export const NewUndertaking = z.object({
  conditionText: z.string().trim().min(5, "Describe the condition"),
  dueDate: IsoDate,
});
export type NewUndertaking = z.infer<typeof NewUndertaking>;

export const DecisionBody = z
  .object({
    outcome: DecisionOutcome,
    reason: z.string().trim().min(10, "Record the reason in at least 10 characters"),
    undertakings: z.array(NewUndertaking).default([]),
  })
  .refine((b) => b.outcome !== "CONDITIONALLY_APPROVED" || b.undertakings.length > 0, {
    message: "A conditional approval must create at least one undertaking",
    path: ["undertakings"],
  });
export type DecisionBody = z.input<typeof DecisionBody>;

export const ReassignBody = z.object({ userId: Id });
export type ReassignBody = z.infer<typeof ReassignBody>;
