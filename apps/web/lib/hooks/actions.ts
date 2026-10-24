"use client";

import {
  ApplicationDetail,
  ApplicationType,
  AuditVerifyResult,
  ClockState,
  DocumentRecord,
  EvcVisit,
  ReferDocumentBody,
  RejectDocumentBody,
  RouteTemplate,
  OcrLearningReport,
  ScoreSetting,
  SlaRule,
  Undertaking,
  User,
  type CompleteVisitBody,
  type CreateApplicationBody,
  type DecisionBody,
  type OcrCorrectionToggle,
  type RouteTemplateBody,
  type ScheduleEvcBody,
  type SlaRuleBody,
  type UploadDocumentFields,
  type UserBody,
  type VerifyDocumentBody,
  type VerifyUndertakingBody,
} from "@flowpilot/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { api, ApiError } from "../api";

/*
  Every write. On success the whole cache is refreshed (the server is the
  source of truth for blockers, scores and escalations), and the person gets
  a short toast saying what happened.
*/

function useAction<V, R>(fn: (v: V) => Promise<R>, success?: (r: R, v: V) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r, v) => {
      await qc.invalidateQueries();
      if (success) toast.success(success(r, v));
    },
    onError: (e) => {
      const err = e as ApiError;
      const details = Array.isArray(err.details) ? (err.details as { explanation?: string }[]).map((d) => d.explanation).filter(Boolean).join(" · ") : undefined;
      toast.error(err.message ?? "Something went wrong", details ? { description: details } : undefined);
    },
  });
}

/* ── Workflow ─────────────────────────────────────────── */

export const useSubmitApplication = () =>
  useAction((b: CreateApplicationBody) => api("/applications", { method: "POST", body: b, schema: ApplicationDetail }), (r) => `${r.appNo} submitted and routed to “${r.route.name}”`);

export const useAdvance = (id: string) =>
  useAction((remarks?: string) => api(`/applications/${id}/advance`, { method: "POST", body: { remarks }, schema: ApplicationDetail }), (r) =>
    r.status === "DECISION_PENDING" ? `${r.appNo} sent for decision` : `${r.appNo} moved to the next stage`,
  );

export const useReturn = (id: string) =>
  useAction((reason: string) => api(`/applications/${id}/return`, { method: "POST", body: { reason }, schema: ApplicationDetail }), (r) => `${r.appNo} returned to the institution`);

export const useResubmit = (id: string) =>
  useAction((remarks?: string) => api(`/applications/${id}/resubmit`, { method: "POST", body: { remarks }, schema: ApplicationDetail }), (r) => `${r.appNo} resubmitted; back with the officer`);

export const useDecision = (id: string) =>
  useAction((b: DecisionBody) => api(`/applications/${id}/decision`, { method: "POST", body: b, schema: ApplicationDetail }), (r) => `Decision recorded on ${r.appNo}`);

export const useReassign = (id: string) =>
  useAction((userId: string) => api(`/applications/${id}/reassign`, { method: "POST", body: { userId }, schema: ApplicationDetail }), (r) => `${r.appNo} reassigned to ${r.assignedTo?.name}`);

/* ── EVC ─────────────────────────────────────────── */

export const useScheduleEvc = (applicationId: string) =>
  useAction((b: ScheduleEvcBody) => api(`/evc/${applicationId}/schedule`, { method: "POST", body: b, schema: EvcVisit }), (r) => `EVC visit fixed for ${r.scheduledOn}`);

export const useCompleteVisit = (visitId: string) =>
  useAction((b: CompleteVisitBody) => api(`/evc/visits/${visitId}/complete`, { method: "POST", body: b, schema: EvcVisit }), () => "Visit report filed");

/* ── Compliance ─────────────────────────────────────────── */

export const useUploadDocument = () =>
  useAction(
    ({ file, fields }: { file: File; fields: UploadDocumentFields }) => {
      const form = new FormData();
      form.set("file", file);
      for (const [k, v] of Object.entries(fields)) if (v) form.set(k, String(v));
      return api("/documents", { method: "POST", form, schema: DocumentRecord });
    },
  );

export const useVerifyDocument = (id: string) =>
  useAction((b: VerifyDocumentBody) => api(`/documents/${id}/verify`, { method: "POST", body: b, schema: DocumentRecord }), () => "Document verified");

export const useReferDocument = (id: string) =>
  useAction((b: ReferDocumentBody) => api(`/documents/${id}/refer`, { method: "POST", body: b, schema: DocumentRecord }), () => "Sent for inspection; the regional officer has been told");

export const useRejectDocument = (id: string) =>
  useAction((b: z.input<typeof RejectDocumentBody>) => api(`/documents/${id}/reject`, { method: "POST", body: b, schema: DocumentRecord }), () => "Rejected; the institution has been told what to fix");

export const useSubmitEvidence = (undertakingId: string) =>
  useAction((documentId: string) => api(`/undertakings/${undertakingId}/evidence`, { method: "POST", body: { documentId }, schema: Undertaking }), () => "Evidence sent to AICTE for verification");

export const useVerifyUndertaking = (id: string) =>
  useAction((b: VerifyUndertakingBody) => api(`/undertakings/${id}/verify`, { method: "POST", body: b, schema: Undertaking }), (r) =>
    r.status === "VERIFIED" ? "Undertaking verified" : "Evidence rejected; the institution has been told why",
  );

/* ── Notifications ─────────────────────────────────────── */

export const useMarkRead = () => useAction((id: string) => api(`/notifications/${id}/read`, { method: "PATCH" }));
export const useMarkAllRead = () => useAction(() => api("/notifications/read-all", { method: "POST" }));

/* ── Admin ─────────────────────────────────────────── */

export const useSaveRoute = () =>
  useAction(
    ({ id, body }: { id?: string; body: RouteTemplateBody }) => api(id ? `/admin/routes/${id}` : "/admin/routes", { method: id ? "PUT" : "POST", body, schema: RouteTemplate }),
    (r) => `${r.name} saved as version ${r.version}. Cases in progress keep their version.`,
  );

export const useSetTypeRoute = () =>
  useAction(({ id, routeTemplateId }: { id: string; routeTemplateId: string }) => api(`/admin/application-types/${id}`, { method: "PUT", body: { routeTemplateId }, schema: ApplicationType }), (r) => `${r.name} now uses ${r.routeName}`);

export const useUpdateSlaRule = () =>
  useAction(({ id, body }: { id: string; body: SlaRuleBody }) => api(`/admin/sla-rules/${id}`, { method: "PUT", body, schema: SlaRule }), () => "Timelines saved; applied to every open item now");

export const useUpdateScoreSettings = () =>
  useAction((values: { key: string; value: number }[]) => api("/admin/score-settings", { method: "PUT", body: { values }, schema: z.array(ScoreSetting) }), () => "Score settings saved");

export const useToggleOcrCorrection = () =>
  useAction((b: OcrCorrectionToggle) => api("/admin/ocr-learning/toggle", { method: "POST", body: b, schema: OcrLearningReport }), (_r, b) => (b.ignored ? "Correction switched off" : "Correction switched back on"));

export const useCreateUser = () => useAction((b: UserBody) => api("/admin/users", { method: "POST", body: b, schema: User }), (u) => `${u.name} added`);

export const useUpdateUser = () =>
  useAction(({ id, isActive }: { id: string; isActive: boolean }) => api(`/admin/users/${id}`, { method: "PUT", body: { isActive }, schema: User }), (u) =>
    u.isActive ? `${u.name} reactivated` : `${u.name} deactivated (records are kept)`,
  );

export const useAdvanceClock = () =>
  useAction((days: number) => api("/admin/clock/advance", { method: "POST", body: { days }, schema: ClockState }), (r, days) =>
    `Clock moved ${days} day${days > 1 ? "s" : ""}. Deadline job sent ${r.lastJob?.notificationsSent ?? 0} notifications and raised ${r.lastJob?.escalationsRaised ?? 0} escalations.`,
  );

export const useResetDemo = () => useAction(() => api("/admin/clock/reset-demo", { method: "POST" }), () => "Demo data rebuilt");

/* ── Audit ─────────────────────────────────────────── */

export const useVerifyAudit = () => useMutation({ mutationFn: () => api("/audit/verify", { schema: AuditVerifyResult }) });

export const useTamper = () =>
  useAction(() => api("/audit/dev/tamper", { method: "POST", schema: z.object({ tamperedSeq: z.number() }) }), (r) => `Row ${r.tamperedSeq} edited directly, without updating its hash`);
