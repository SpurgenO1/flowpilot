import type {
  ApplicationStatus,
  BlockerRule,
  DecisionOutcome,
  DocType,
  DocValidityStatus,
  EvcVisitStatus,
  NotificationChannel,
  OcrEngine,
  Role,
  StageCode,
  UndertakingStatus,
} from "./enums";

/* Human wording for every code, in one place. */

export const ROLE_LABEL: Record<Role, string> = {
  INSTITUTION: "Institution",
  SCRUTINY_OFFICER: "Scrutiny Officer",
  REGIONAL_OFFICER: "Regional Officer",
  EVC_MEMBER: "EVC Member",
  COMMITTEE_MEMBER: "Committee Member (SAC/SHC)",
  BUREAU_HEAD: "Bureau Head",
  ADMIN: "Admin",
};

export const STAGE_LABEL: Record<StageCode, string> = {
  SCRUTINY: "Scrutiny",
  EVC: "EVC",
  SAC_SHC: "SAC / SHC",
  DECISION: "Decision",
};

export const STAGE_LONG: Record<StageCode, string> = {
  SCRUTINY: "Document scrutiny",
  EVC: "Expert Visit Committee",
  SAC_SHC: "Standing Appellate / Hearing Committee",
  DECISION: "Decision by the competent authority",
};

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  SUBMITTED: "Submitted",
  IN_STAGE: "In progress",
  RETURNED: "Returned for deficiency",
  DECISION_PENDING: "Decision pending",
  APPROVED: "Approved",
  CONDITIONALLY_APPROVED: "Conditionally approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export const OUTCOME_LABEL: Record<DecisionOutcome, string> = {
  APPROVED: "Approve",
  CONDITIONALLY_APPROVED: "Approve with conditions",
  REJECTED: "Reject",
};

export const UNDERTAKING_LABEL: Record<UndertakingStatus, string> = {
  PENDING: "Pending",
  EVIDENCE_SUBMITTED: "Evidence submitted",
  VERIFIED: "Verified",
  OVERDUE: "Overdue",
  REJECTED: "Evidence rejected",
};

export const VALIDITY_LABEL: Record<DocValidityStatus, string> = {
  VALID: "Valid",
  EXPIRING: "Expiring",
  EXPIRED: "Expired",
  RENEWED: "Renewed",
};

export const EVC_LABEL: Record<EvcVisitStatus, string> = {
  QUEUED: "Waiting to be scheduled",
  SCHEDULED: "Scheduled",
  COMPLETED: "Report submitted",
  OVERDUE: "Overdue",
};

export const RULE_LABEL: Record<BlockerRule, string> = {
  DEFICIENCY_OPEN: "Deficiency not resolved",
  UNDERTAKING_OVERDUE: "Undertaking overdue",
  DOC_EXPIRED: "Document expired",
  DOC_EXPIRING: "Document expiring",
  EVC_NOT_SCHEDULED: "EVC not scheduled",
  STAGE_SLA_BREACH: "Stage past its SLA",
  EVIDENCE_UNVERIFIED: "Evidence not verified",
};

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  LEASE_DEED: "Land lease deed",
  FIRE_NOC: "Fire NOC",
  BUILDING_COMPLETION: "Building completion certificate",
  AFFIDAVIT: "Affidavit (Appendix 13)",
  AUDITED_ACCOUNTS: "Audited accounts",
  EVIDENCE: "Evidence",
  EVC_REPORT: "EVC visit report",
  OTHER: "Other document",
};

export const OCR_ENGINE_LABEL: Record<OcrEngine, string> = {
  PADDLEOCR: "Read by OCR (PaddleOCR)",
  TESSERACT: "Read by OCR (Tesseract)",
  TEXT_LAYER: "Read from the file's own text",
  MOCK: "Read by the offline reader",
};

export const CHANNEL_LABEL: Record<NotificationChannel, string> = {
  IN_APP: "In-app",
  EMAIL: "Email",
  SMS: "SMS",
};
