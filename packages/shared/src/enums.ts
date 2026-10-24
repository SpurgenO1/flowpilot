import { z } from "zod";

/*
  Every status and code in FlowPilot. The database, the API and the web app
  all read these, so a value is never spelled two ways.
*/

export const Role = z.enum([
  "INSTITUTION",
  "SCRUTINY_OFFICER",
  "REGIONAL_OFFICER",
  "EVC_MEMBER",
  "COMMITTEE_MEMBER",
  "BUREAU_HEAD",
  "ADMIN",
]);
export type Role = z.infer<typeof Role>;

export const StageCode = z.enum(["SCRUTINY", "EVC", "SAC_SHC", "DECISION"]);
export type StageCode = z.infer<typeof StageCode>;

export const ApplicationStatus = z.enum([
  "SUBMITTED",
  "IN_STAGE",
  "RETURNED",
  "DECISION_PENDING",
  "APPROVED",
  "CONDITIONALLY_APPROVED",
  "REJECTED",
  "WITHDRAWN",
]);
export type ApplicationStatus = z.infer<typeof ApplicationStatus>;

export const CLOSED_STATUSES: readonly ApplicationStatus[] = ["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED", "WITHDRAWN"];

export const UndertakingStatus = z.enum(["PENDING", "EVIDENCE_SUBMITTED", "VERIFIED", "OVERDUE", "REJECTED"]);
export type UndertakingStatus = z.infer<typeof UndertakingStatus>;

export const DocValidityStatus = z.enum(["VALID", "EXPIRING", "EXPIRED", "RENEWED"]);
export type DocValidityStatus = z.infer<typeof DocValidityStatus>;

export const EvcVisitStatus = z.enum(["QUEUED", "SCHEDULED", "COMPLETED", "OVERDUE"]);
export type EvcVisitStatus = z.infer<typeof EvcVisitStatus>;

export const DecisionOutcome = z.enum(["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED"]);
export type DecisionOutcome = z.infer<typeof DecisionOutcome>;

export const BlockerSeverity = z.enum(["BLOCKING", "WARNING"]);
export type BlockerSeverity = z.infer<typeof BlockerSeverity>;

export const BlockerRule = z.enum([
  "DEFICIENCY_OPEN",
  "UNDERTAKING_OVERDUE",
  "DOC_EXPIRED",
  "DOC_EXPIRING",
  "EVC_NOT_SCHEDULED",
  "STAGE_SLA_BREACH",
  "EVIDENCE_UNVERIFIED",
]);
export type BlockerRule = z.infer<typeof BlockerRule>;

/** Severity is fixed per rule (blueprint §Core Engines 2). */
export const RULE_SEVERITY: Record<BlockerRule, BlockerSeverity> = {
  DEFICIENCY_OPEN: "BLOCKING",
  UNDERTAKING_OVERDUE: "BLOCKING",
  DOC_EXPIRED: "BLOCKING",
  DOC_EXPIRING: "WARNING",
  EVC_NOT_SCHEDULED: "WARNING",
  STAGE_SLA_BREACH: "WARNING",
  EVIDENCE_UNVERIFIED: "WARNING",
};

export const DocType = z.enum([
  "LEASE_DEED",
  "FIRE_NOC",
  "BUILDING_COMPLETION",
  "AFFIDAVIT",
  "AUDITED_ACCOUNTS",
  "EVIDENCE",
  "EVC_REPORT",
  "OTHER",
]);
export type DocType = z.infer<typeof DocType>;

/** How the AI service read a file: OCR engine, the PDF's own text, or the API's offline reader. */
export const OcrEngine = z.enum(["PADDLEOCR", "TESSERACT", "TEXT_LAYER", "MOCK"]);
export type OcrEngine = z.infer<typeof OcrEngine>;

/** Document types whose validity FlowPilot tracks. */
export const EXPIRING_DOC_TYPES: readonly DocType[] = ["LEASE_DEED", "FIRE_NOC", "BUILDING_COMPLETION"];

export const NotificationChannel = z.enum(["IN_APP", "EMAIL", "SMS"]);
export type NotificationChannel = z.infer<typeof NotificationChannel>;

export const NotificationStatus = z.enum(["QUEUED", "SENT", "DELIVERED", "READ", "FAILED"]);
export type NotificationStatus = z.infer<typeof NotificationStatus>;

export const EntityType = z.enum([
  "APPLICATION",
  "UNDERTAKING",
  "DOCUMENT",
  "EVC_VISIT",
  "ROUTE_TEMPLATE",
  "APPLICATION_TYPE",
  "SLA_RULE",
  "SCORE_SETTING",
  "USER",
  "CLOCK",
  "OCR_CORRECTION",
]);
export type EntityType = z.infer<typeof EntityType>;

export const WorkflowAction = z.enum([
  "SUBMIT",
  "ENTER_STAGE",
  "ADVANCE",
  "RETURN",
  "RESUBMIT",
  "DECIDE",
  "WITHDRAW",
  "REASSIGN",
]);
export type WorkflowAction = z.infer<typeof WorkflowAction>;

/** Actions the API tells the web app the current user may take on a case. */
export const CaseAction = z.enum([
  "ADVANCE",
  "RETURN",
  "RESUBMIT",
  "DECIDE",
  "SCHEDULE_EVC",
  "SUBMIT_EVC_REPORT",
  "VERIFY",
  "UPLOAD",
  "REASSIGN",
]);
export type CaseAction = z.infer<typeof CaseAction>;

export const RiskBand = z.enum(["HIGH", "MEDIUM", "LOW"]);
export type RiskBand = z.infer<typeof RiskBand>;

export const Rag = z.enum(["GREEN", "AMBER", "RED"]);
export type Rag = z.infer<typeof Rag>;

export const SlaEntity = z.enum(["STAGE", "UNDERTAKING", "DOCUMENT", "EVC_VISIT"]);
export type SlaEntity = z.infer<typeof SlaEntity>;

/** Who an escalation level notifies: a fixed role, or someone relative to the item. */
export const NotifyTarget = z.enum(["ASSIGNEE", "SUPERVISOR", "REGIONAL_OFFICER", "BUREAU_HEAD", "INSTITUTION"]);
export type NotifyTarget = z.infer<typeof NotifyTarget>;
