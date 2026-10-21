/*
  TEMPORARY in-memory stand-in for the NestJS API + PostgreSQL.
  The tables below mirror the 19 tables in the blueprint (§Database Design),
  so the backend team can port each engine module one-to-one. Delete the
  whole mock-api/ folder once apps/api serves /api/v1.
*/
import type {
  ApplicationStatus,
  BlockerRule,
  BlockerSeverity,
  DecisionOutcome,
  DeadlineJobReport,
  DocType,
  DocValidityStatus,
  EntityType,
  EvcRecommendation,
  EvcVisitStatus,
  NotificationChannel,
  NotificationStatus,
  OcrResult,
  Role,
  RouteStage,
  ScoreSetting,
  SlaRule,
  StageCode,
  UndertakingStatus,
  WorkflowAction,
} from "@flowpilot/shared";

export interface RegionRow { id: string; name: string; code: string; office: string }
export interface UserRow {
  id: string; name: string; email: string; password: string; role: Role; title: string | null;
  regionId: string | null; institutionId: string | null; isActive: boolean; isDemo: boolean;
}
export interface InstitutionRow {
  id: string; aicteId: string; name: string; city: string; state: string; regionId: string;
  /** In the real DB this is counted from submission history; seeded here. */
  lateSubmissions12m: number;
}
export interface RouteTemplateRow { id: string; code: string; name: string; version: number; isActive: boolean; stages: RouteStage[]; updatedAt: string }
export interface ApplicationTypeRow { id: string; name: string; routeTemplateId: string }
export type SlaRuleRow = SlaRule;
export type ScoreSettingRow = ScoreSetting;

export interface ApplicationRow {
  id: string; appNo: string; institutionId: string; applicationTypeId: string; routeTemplateId: string;
  currentStage: StageCode | null; status: ApplicationStatus; regionId: string; assignedTo: string | null;
  submittedAt: string; stageEnteredAt: string | null; stageDueAt: string | null; riskScore: number;
  details: Record<string, string | number>;
  decision: { outcome: DecisionOutcome; reason: string; decidedBy: string; decidedAt: string } | null;
}
export interface StageHistoryRow {
  id: string; applicationId: string; stageCode: StageCode | null; enteredAt: string; exitedAt: string | null;
  actorId: string | null; action: WorkflowAction; remarks: string | null;
}
export interface DeficiencyRow { id: string; applicationId: string; stageCode: StageCode; reason: string; raisedBy: string; raisedAt: string; resolvedAt: string | null }
export interface EvcVisitRow {
  id: string; applicationId: string; queuedAt: string; dueBy: string; scheduledOn: string | null; members: string[];
  status: EvcVisitStatus; report: { summary: string; recommendation: EvcRecommendation } | null;
  reportDocumentId: string | null; completedAt: string | null;
}
export interface UndertakingRow {
  id: string; applicationId: string; institutionId: string; conditionText: string; dueDate: string; status: UndertakingStatus;
  evidenceDocumentId: string | null; verifiedBy: string | null; verifiedAt: string | null; rejectionReason: string | null;
}
export interface DocumentRow {
  id: string; institutionId: string; applicationId: string | null; undertakingId: string | null; docType: DocType;
  fileName: string; fileKey: string; sha256: string; ocrData: OcrResult | null; uploadedAt: string; uploadedBy: string;
  verifiedBy: string | null; verifiedAt: string | null;
}
export interface DocumentValidityRow { id: string; documentId: string; validFrom: string | null; validUntil: string | null; status: DocValidityStatus; renewsDocumentId: string | null }
export interface BlockerRow {
  id: string; entityType: EntityType; entityId: string; applicationId: string; ruleCode: BlockerRule; explanation: string;
  responsibleRole: Role; responsibleName: string | null; nextAction: string; severity: BlockerSeverity; raisedAt: string; clearedAt: string | null;
}
export interface EscalationRow {
  id: string; entityType: EntityType; entityId: string; applicationId: string | null; level: number; escalatedTo: string;
  reason: string; createdAt: string; resolvedAt: string | null;
  /** The due date this escalation belongs to, so a new deadline starts a fresh ladder. */
  episode: string;
}
export interface NotificationRow {
  id: string; userId: string; channel: NotificationChannel; template: string; subject: string; body: string;
  payload: Record<string, string | number>; status: NotificationStatus; level: number; applicationId: string | null;
  sentAt: string; readAt: string | null;
}
export interface AuditRow {
  seq: number; actorId: string | null; action: string; entityType: EntityType; entityId: string;
  before: unknown; after: unknown; prevHash: string; hash: string; createdAt: string;
}

export interface Db {
  regions: RegionRow[];
  users: UserRow[];
  institutions: InstitutionRow[];
  routeTemplates: RouteTemplateRow[];
  applicationTypes: ApplicationTypeRow[];
  slaRules: SlaRuleRow[];
  scoreSettings: ScoreSettingRow[];
  applications: ApplicationRow[];
  stageHistory: StageHistoryRow[];
  deficiencies: DeficiencyRow[];
  evcVisits: EvcVisitRow[];
  undertakings: UndertakingRow[];
  documents: DocumentRow[];
  documentValidity: DocumentValidityRow[];
  blockers: BlockerRow[];
  escalations: EscalationRow[];
  notifications: NotificationRow[];
  auditLogs: AuditRow[];
  /* bookkeeping that would live in Redis / the worker */
  reminderLog: Set<string>;
  counters: Record<string, number>;
  lastJob: DeadlineJobReport | null;
  lastJobAt: number;
  /** Set only while the seed replays history day by day. */
  clockOverride: number | null;
}

export function emptyDb(): Db {
  return {
    regions: [], users: [], institutions: [], routeTemplates: [], applicationTypes: [], slaRules: [], scoreSettings: [],
    applications: [], stageHistory: [], deficiencies: [], evcVisits: [], undertakings: [], documents: [], documentValidity: [],
    blockers: [], escalations: [], notifications: [], auditLogs: [],
    reminderLog: new Set(), counters: {}, lastJob: null, lastJobAt: 0, clockOverride: null,
  };
}

export function nextId(db: Db, prefix: string) {
  db.counters[prefix] = (db.counters[prefix] ?? 0) + 1;
  return `${prefix}-${String(db.counters[prefix]).padStart(4, "0")}`;
}
