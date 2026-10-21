import type { CompleteVisitBody, ScheduleEvcBody } from "@flowpilot/shared";
import { syncBlockers } from "./blockers";
import { conflict, forbidden, fmtDate, HttpError, notFound, nowIso, sha256, today, userById, writeAudit } from "./core";
import { nextId, type Db, type UserRow } from "./db";
import { institutionOf, visitOf } from "./helpers";
import { institutionUsers, notify } from "./notifications";

/* EVC scheduling (modules/evc). Regional officers schedule; EVC members file the report. */

export function scheduleVisit(db: Db, actor: UserRow, applicationId: string, body: ScheduleEvcBody) {
  const app = db.applications.find((a) => a.id === applicationId);
  if (!app) throw notFound("Application");
  if (actor.role !== "REGIONAL_OFFICER" || actor.regionId !== app.regionId) throw forbidden("Only the regional officer for this region schedules EVC visits");
  const visit = visitOf(db, app.id);
  if (app.currentStage !== "EVC" || !visit || !["QUEUED", "OVERDUE"].includes(visit.status)) throw conflict("This case is not waiting for an EVC visit", "BAD_STATE");
  if (body.scheduledOn < today(db)) throw new HttpError(400, "Pick a visit date from today onwards", "BAD_DATE");
  const before = { status: visit.status };
  visit.status = "SCHEDULED";
  visit.scheduledOn = body.scheduledOn;
  visit.members = body.members;
  writeAudit(db, { actor, action: "EVC_SCHEDULED", entityType: "EVC_VISIT", entityId: visit.id, before, after: { scheduledOn: body.scheduledOn, members: body.members } });
  for (const e of db.escalations.filter((e) => e.entityId === visit.id && !e.resolvedAt)) e.resolvedAt = nowIso(db);
  const inst = institutionOf(db, app.institutionId);
  const members = db.users.filter((u) => u.role === "EVC_MEMBER" && body.members.includes(u.name));
  notify(db, [...institutionUsers(db, inst.id), ...members], "EVC_SCHEDULED", { institution: inst.name, scheduledOn: fmtDate(body.scheduledOn) }, {
    applicationId: app.id,
  });
  syncBlockers(db, app);
  return visit;
}

export function completeVisit(db: Db, actor: UserRow, visitId: string, body: CompleteVisitBody) {
  const visit = db.evcVisits.find((v) => v.id === visitId);
  if (!visit) throw notFound("EVC visit");
  if (actor.role !== "EVC_MEMBER" || !visit.members.includes(actor.name)) throw forbidden("Only a member of this visit's panel can file the report");
  if (visit.status !== "SCHEDULED") throw conflict("This visit is not scheduled", "BAD_STATE");
  if (visit.scheduledOn && visit.scheduledOn > today(db)) throw conflict(`The visit is on ${fmtDate(visit.scheduledOn)}; file the report after it happens`, "TOO_EARLY");
  const app = db.applications.find((a) => a.id === visit.applicationId)!;
  const text = `EVC report for ${app.appNo}\nRecommendation: ${body.recommendation}\n\n${body.summary}`;
  const reportId = nextId(db, "doc");
  db.documents.push({
    id: reportId,
    institutionId: app.institutionId,
    applicationId: app.id,
    undertakingId: null,
    docType: "EVC_REPORT",
    fileName: `evc_report_${app.appNo}.pdf`,
    fileKey: `evc/${visit.id}/report.pdf`,
    sha256: sha256(text),
    ocrData: null,
    uploadedAt: nowIso(db),
    uploadedBy: actor.id,
    verifiedBy: actor.id,
    verifiedAt: nowIso(db),
  });
  visit.status = "COMPLETED";
  visit.report = { summary: body.summary, recommendation: body.recommendation };
  visit.reportDocumentId = reportId;
  visit.completedAt = nowIso(db);
  writeAudit(db, { actor, action: "EVC_REPORT_SUBMITTED", entityType: "EVC_VISIT", entityId: visit.id, before: { status: "SCHEDULED" }, after: { recommendation: body.recommendation, reportDocumentId: reportId } });
  notify(db, [userById(db, app.assignedTo)], "APPLICATION_ADVANCED", { appNo: app.appNo, institution: institutionOf(db, app.institutionId).name, stage: "EVC (report in)" }, { applicationId: app.id });
  syncBlockers(db, app);
  return visit;
}
