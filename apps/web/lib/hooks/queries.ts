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

export const useApplications = (q: ApplicationListParams = {}) =>
  useQuery({
    queryKey: ["applications", q],
    queryFn: () => api("/applications", { schema: pageOf(ApplicationSummary), query: { ...q, limit: q.limit ?? 100 } }),
    placeholderData: keepPreviousData,
  });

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

export const useUndertakings = (q: { status?: string; due?: "overdue" | "soon" } = {}) =>
  useQuery({ queryKey: ["undertakings", q], queryFn: () => api("/undertakings", { schema: z.array(Undertaking), query: q }) });

export const useDocuments = () => useQuery({ queryKey: ["documents"], queryFn: () => api("/documents", { schema: z.array(DocumentRecord) }) });

export const useExpiring = (days = 90) =>
  useQuery({ queryKey: ["documents", "expiring", days], queryFn: () => api("/documents/expiring", { schema: z.array(DocumentRecord), query: { days } }) });

export const useInstitutions = () => useQuery({ queryKey: ["institutions"], queryFn: () => api("/institutions", { schema: z.array(InstitutionSummary) }) });

export const useSummary = () =>
  useQuery({ queryKey: ["dashboard", "summary"], queryFn: () => api("/dashboard/summary", { schema: DashboardSummary }), refetchInterval: POLL });

export const usePendency = () => useQuery({ queryKey: ["dashboard", "pendency"], queryFn: () => api("/dashboard/pendency", { schema: Pendency }) });

export const useWorkload = (enabled = true) =>
  useQuery({ queryKey: ["dashboard", "workload"], queryFn: () => api("/dashboard/workload", { schema: Workload }), enabled });

export const useNotifications = () =>
  useQuery({ queryKey: ["notifications"], queryFn: () => api("/notifications", { schema: NotificationsResponse }), refetchInterval: POLL });

export const useEscalations = () => useQuery({ queryKey: ["escalations"], queryFn: () => api("/escalations", { schema: z.array(Escalation) }) });

export const useAudit = (entityId?: string, limit = 200) =>
  useQuery({ queryKey: ["audit", entityId ?? "all", limit], queryFn: () => api("/audit", { schema: z.array(AuditEntry), query: { entityId, limit } }) });

/* ── Admin ─────────────────────────────────────────── */

export const useRoutes = () => useQuery({ queryKey: ["admin", "routes"], queryFn: () => api("/admin/routes", { schema: z.array(RouteTemplate) }) });

export const useAdminApplicationTypes = () =>
  useQuery({ queryKey: ["admin", "application-types"], queryFn: () => api("/admin/application-types", { schema: z.array(ApplicationType) }) });

export const useSlaRules = () => useQuery({ queryKey: ["admin", "sla-rules"], queryFn: () => api("/admin/sla-rules", { schema: z.array(SlaRule) }) });

export const useScoreSettings = () =>
  useQuery({ queryKey: ["admin", "score-settings"], queryFn: () => api("/admin/score-settings", { schema: z.array(ScoreSetting) }) });

export const useUsers = () => useQuery({ queryKey: ["admin", "users"], queryFn: () => api("/admin/users", { schema: z.array(User) }) });

export const useClock = () => useQuery({ queryKey: ["admin", "clock"], queryFn: () => api("/admin/clock", { schema: ClockState }) });
