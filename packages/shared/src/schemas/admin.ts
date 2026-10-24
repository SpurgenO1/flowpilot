import { z } from "zod";
import { DocType, NotificationChannel, NotifyTarget, Role, SlaEntity, StageCode } from "../enums";
import { Id, IsoDateTime, Ref } from "./common";

/* ── Route templates (APH routes as data) ───────────────────────── */

export const RouteStage = z.object({
  code: StageCode,
  sequence: z.number().int().min(1),
  slaDays: z.number().int().min(1).max(365),
  assigneeRole: Role,
  canReturn: z.boolean(),
  humanOnly: z.boolean().default(false),
});
export type RouteStage = z.infer<typeof RouteStage>;

const stagesRules = (stages: { code: string; humanOnly?: boolean }[], ctx: z.RefinementCtx) => {
  const codes = stages.map((s) => s.code);
  if (new Set(codes).size !== codes.length) {
    ctx.addIssue({ code: "custom", message: "A stage can appear only once in a route", path: ["stages"] });
  }
  const last = stages[stages.length - 1];
  if (!last || last.code !== "DECISION") {
    ctx.addIssue({ code: "custom", message: "Every route must end with the Decision stage", path: ["stages"] });
  } else if (!last.humanOnly) {
    ctx.addIssue({ code: "custom", message: "The Decision stage is always a human decision", path: ["stages"] });
  }
};

export const RouteTemplate = z.object({
  id: Id,
  code: z.string(),
  name: z.string(),
  version: z.number().int().min(1),
  isActive: z.boolean(),
  stages: z.array(RouteStage).min(1),
  applicationTypes: z.array(Ref),
  inUse: z.number().int(),
  updatedAt: IsoDateTime,
});
export type RouteTemplate = z.infer<typeof RouteTemplate>;

/** POST /admin/routes and PUT /admin/routes/:id. Saving creates a new version; cases in progress keep theirs. */
export const RouteTemplateBody = z
  .object({
    code: z.string().regex(/^[A-Z][A-Z0-9_]+$/, "Use UPPER_SNAKE_CASE, e.g. SCRUTINY_EVC"),
    name: z.string().trim().min(3),
    stages: z.array(RouteStage).min(1),
  })
  .superRefine((b, ctx) => stagesRules(b.stages, ctx));
export type RouteTemplateBody = z.infer<typeof RouteTemplateBody>;

export const ApplicationType = z.object({ id: Id, name: z.string(), routeTemplateId: Id, routeName: z.string() });
export type ApplicationType = z.infer<typeof ApplicationType>;

export const ApplicationTypeBody = z.object({ routeTemplateId: Id });

/* ── SLA and escalation rules ─────────────────────────────────── */

export const EscalationStep = z.object({
  level: z.number().int().min(1).max(3),
  afterDays: z.number().int().min(0).max(90),
  notify: z.array(NotifyTarget).min(1),
  channels: z.array(NotificationChannel).min(1),
});
export type EscalationStep = z.infer<typeof EscalationStep>;

export const SlaRule = z.object({
  id: Id,
  entityType: SlaEntity,
  stageCode: StageCode.nullable(),
  label: z.string(),
  warnBeforeDays: z.array(z.number().int().min(1).max(365)).max(5),
  dueDays: z.number().int().min(1).max(365).nullable(),
  escalationLevels: z.array(EscalationStep),
});
export type SlaRule = z.infer<typeof SlaRule>;

export const SlaRuleBody = SlaRule.pick({ warnBeforeDays: true, dueDays: true, escalationLevels: true }).superRefine((b, ctx) => {
  const days = b.escalationLevels.map((l) => l.afterDays);
  if (days.some((d, i) => i > 0 && d <= days[i - 1])) {
    ctx.addIssue({ code: "custom", message: "Each escalation level must come after the previous one", path: ["escalationLevels"] });
  }
});
export type SlaRuleBody = z.infer<typeof SlaRuleBody>;

/* ── Score settings (weights, deductions, thresholds, clock offset) ── */

export const ScoreSetting = z.object({
  key: z.string(),
  value: z.number(),
  label: z.string(),
  group: z.enum(["RISK", "COMPLIANCE", "RETENTION", "CLOCK"]),
});
export type ScoreSetting = z.infer<typeof ScoreSetting>;

export const ScoreSettingsBody = z.object({
  values: z.array(z.object({ key: z.string(), value: z.number().min(0).max(1000) })).min(1),
});
export type ScoreSettingsBody = z.infer<typeof ScoreSettingsBody>;

/* ── Users ─────────────────────────────────────────── */

export const UserBody = z
  .object({
    name: z.string().trim().min(3),
    email: z.email(),
    role: Role,
    title: z.string().trim().optional(),
    regionId: Id.optional(),
    institutionId: Id.optional(),
  })
  .refine((u) => !["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(u.role) || !!u.regionId, {
    message: "Regional roles need a region",
    path: ["regionId"],
  })
  .refine((u) => u.role !== "INSTITUTION" || !!u.institutionId, {
    message: "Institution users need an institution",
    path: ["institutionId"],
  });
export type UserBody = z.infer<typeof UserBody>;

/** Users are never deleted: they are deactivated. */
export const UserPatch = z.object({ isActive: z.boolean().optional(), title: z.string().optional() });

/* ── OCR learning ─────────────────────────────────────────── */

/** GET /admin/ocr-learning — how the OCR is doing, field by field, and the corrections it has learned. */
export const OcrLearningReport = z.object({
  verifiedReadings: z.number().int(),
  fields: z.array(
    z.object({
      docType: DocType,
      fieldKey: z.string(),
      label: z.string(),
      checked: z.number().int(),
      corrected: z.number().int(),
    }),
  ),
  corrections: z.array(
    z.object({
      docType: DocType,
      fieldKey: z.string(),
      label: z.string(),
      from: z.string(),
      to: z.string(),
      times: z.number().int(),
      /** used on new uploads (enough agreement, not switched off) */
      active: z.boolean(),
      ignored: z.boolean(),
    }),
  ),
});
export type OcrLearningReport = z.infer<typeof OcrLearningReport>;

/** POST /admin/ocr-learning/forget — stop applying a learned correction (or allow it again). */
export const OcrCorrectionToggle = z.object({ docType: DocType, fieldKey: z.string(), from: z.string(), ignored: z.boolean() });
export type OcrCorrectionToggle = z.infer<typeof OcrCorrectionToggle>;

/* ── Simulated clock ─────────────────────────────────────────── */

export const ClockAdvanceBody = z.object({ days: z.number().int().min(1).max(365) });
export type ClockAdvanceBody = z.infer<typeof ClockAdvanceBody>;

export const DeadlineJobReport = z.object({
  ranAt: IsoDateTime,
  remindersSent: z.number().int(),
  escalationsRaised: z.number().int(),
  blockersOpened: z.number().int(),
  blockersCleared: z.number().int(),
  notificationsSent: z.number().int(),
  /** stored files removed under the retention rule in this run */
  filesPurged: z.number().int().default(0),
});
export type DeadlineJobReport = z.infer<typeof DeadlineJobReport>;

export const ClockState = z.object({
  now: IsoDateTime,
  offsetDays: z.number().int(),
  lastJob: DeadlineJobReport.nullable(),
});
export type ClockState = z.infer<typeof ClockState>;
