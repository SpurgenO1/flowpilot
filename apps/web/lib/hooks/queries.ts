"use client";

import {
  ApplicationDetail,
  ApplicationSummary,
  ApplicationType,
  AuditEntry,
  ClockState,
  DashboardSummary,
  DocumentRecord,
  Escalation,
  EvcVisit,
  InstitutionSummary,
  NotificationsResponse,
  Pendency,
  RouteTemplate,
  OcrLearningReport,
  ScoreSetting,
  SlaRule,
  Undertaking,
  User,
  Workload,
  pageOf,
  type ApplicationStatus,
  type StageCode,
} from "@flowpilot/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import type { NavBadge } from "@/components/layout/nav";
import { api } from "../api";

/*
  One hook per endpoint. Keys start with the module name so a mutation can
  invalidate a whole area. Lists poll gently until Socket.IO is connected.
*/

const POLL = 30_000;

/** Query string for GET /applications (ApplicationsQuery in packages/shared, plus mine=true for "my desk"). */
export interface ApplicationListParams {
  mine?: boolean;
  q?: string;
  stage?: StageCode;
  status?: ApplicationStatus;
  region?: string;
  overdue?: boolean;
  blocked?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export const useApplications = (q: ApplicationListParams = {}, enabled = true) =>
  useQuery({
    queryKey: ["applications", q],
    queryFn: () => api("/applications", { schema: pageOf(ApplicationSummary), query: { ...q, limit: q.limit ?? 100 } }),
    placeholderData: keepPreviousData,
    enabled,
  });

/** Files waiting for the Bureau Head's decision (the Decisions page and its sidebar count). */
export const DECISIONS_QUERY: ApplicationListParams = { status: "DECISION_PENDING", sort: "due" };

export const useApplication = (id: string) =>
  useQuery({ queryKey: ["applications", "detail", id], queryFn: () => api(`/applications/${id}`, { schema: ApplicationDetail }) });

export const useApplicationTypes = () =>
  useQuery({ queryKey: ["application-types"], queryFn: () => api("/application-types", { schema: z.array(ApplicationType) }), staleTime: 60_000 });

export const useEvcQueue = () => useQuery({ queryKey: ["evc", "queue"], queryFn: () => api("/evc/queue", { schema: z.array(EvcVisit) }) });

export const useEvcMembers = (enabled = true) =>
  useQuery({
    queryKey: ["evc", "members"],
    queryFn: () => api("/evc/members", { schema: z.array(z.object({ id: z.string(), name: z.string(), title: z.string().nullable() })) }),
    enabled,
    staleTime: 300_000,
  });

export const useUndertakings = (q: { status?: string; due?: "overdue" | "soon" } = {}, enabled = true) =>
  useQuery({ queryKey: ["undertakings", q], queryFn: () => api("/undertakings", { schema: z.array(Undertaking), query: q }), enabled });

export const useDocuments = (enabled = true) =>
  useQuery({ queryKey: ["documents"], queryFn: () => api("/documents", { schema: z.array(DocumentRecord) }), enabled });

/** A document the OCR read that no official has confirmed yet (the "To verify" list). */
export const needsVerification = (d: DocumentRecord) => !d.verifiedAt && !d.rejection;

/** An undertaking the institution still has to act on within 30 days (its home page and sidebar). */
export const isOpenUndertaking = (u: Undertaking) => ["PENDING", "OVERDUE", "REJECTED"].includes(u.status) && u.daysToDue <= 30;

export const useExpiring = (days = 90) =>
  useQuery({ queryKey: ["documents", "expiring", days], queryFn: () => api("/documents/expiring", { schema: z.array(DocumentRecord), query: { days } }) });

export const useInstitutions = () => useQuery({ queryKey: ["institutions"], queryFn: () => api("/institutions", { schema: z.array(InstitutionSummary) }) });

export const useSummary = () =>
  useQuery({ queryKey: ["dashboard", "summary"], queryFn: () => api("/dashboard/summary", { schema: DashboardSummary }), refetchInterval: POLL });

/**
 * Sidebar counts: how many items in a list wait on the user. Uses the same query keys as the
 * pages, so a page and its sidebar count share one request and always agree.
 */
export function useNavCounts(badges: NavBadge[]): Partial<Record<NavBadge, number>> {
  const wants = (b: NavBadge) => badges.includes(b);
  const evidence = useUndertakings({ status: "EVIDENCE_SUBMITTED" }, wants("verify")).data;
  const docs = useDocuments(wants("verify")).data;
  const undertakings = useUndertakings({}, wants("undertakings")).data;
  const decisions = useApplications(DECISIONS_QUERY, wants("decisions")).data;
  const escalations = useEscalations(wants("escalations")).data;
  return {
    verify: evidence && docs ? evidence.length + docs.filter(needsVerification).length : undefined,
    undertakings: undertakings?.filter(isOpenUndertaking).length,
    decisions: decisions?.total,
    escalations: escalations?.length,
  };
}

export const usePendency = () => useQuery({ queryKey: ["dashboard", "pendency"], queryFn: () => api("/dashboard/pendency", { schema: Pendency }) });

export const useWorkload = (enabled = true) =>
  useQuery({ queryKey: ["dashboard", "workload"], queryFn: () => api("/dashboard/workload", { schema: Workload }), enabled });

export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: () => api("/notifications", { schema: NotificationsResponse }), refetchInterval: POLL });

export const useEscalations = (enabled = true) =>
  useQuery({ queryKey: ["escalations"], queryFn: () => api("/escalations", { schema: z.array(Escalation) }), enabled });

export const useAudit = (entityId?: string, limit = 200) =>
  useQuery({ queryKey: ["audit", entityId ?? "all", limit], queryFn: () => api("/audit", { schema: z.array(AuditEntry), query: { entityId, limit } }) });

/* ── Admin ─────────────────────────────────────────── */

export const useRoutes = () => useQuery({ queryKey: ["admin", "routes"], queryFn: () => api("/admin/routes", { schema: z.array(RouteTemplate) }) });

export const useAdminApplicationTypes = () =>
  useQuery({ queryKey: ["admin", "application-types"], queryFn: () => api("/admin/application-types", { schema: z.array(ApplicationType) }) });

export const useSlaRules = () => useQuery({ queryKey: ["admin", "sla-rules"], queryFn: () => api("/admin/sla-rules", { schema: z.array(SlaRule) }) });

export const useScoreSettings = () =>
  useQuery({ queryKey: ["admin", "score-settings"], queryFn: () => api("/admin/score-settings", { schema: z.array(ScoreSetting) }) });

export const useOcrLearning = () => useQuery({ queryKey: ["admin", "ocr-learning"], queryFn: () => api("/admin/ocr-learning", { schema: OcrLearningReport }) });

export const useUsers = () => useQuery({ queryKey: ["admin", "users"], queryFn: () => api("/admin/users", { schema: z.array(User) }) });

export const useClock = () => useQuery({ queryKey: ["admin", "clock"], queryFn: () => api("/admin/clock", { schema: ClockState }) });
