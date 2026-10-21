import type { CaseAction } from "@flowpilot/shared";
import { inScope, isActive, stageDef, visitIncludes, visitOf, type ScopeUser, type WApp, type World } from "../../common/world";

/** Only the role the route assigns to the current stage may work it (scrutiny: only the assigned officer). */
export function canWorkStage(w: World, app: WApp, user: ScopeUser) {
  const stage = stageDef(w, app);
  if (!stage || stage.assigneeRole !== user.role || !inScope(w, user, app)) return false;
  if (user.role === "SCRUTINY_OFFICER") return app.assignedTo === user.id;
  return true;
}

/** What the current user may do on this case. The web app shows exactly these buttons. */
export function allowedActions(w: World, app: WApp, user: ScopeUser): CaseAction[] {
  const out: CaseAction[] = [];
  const visit = visitOf(w, app.id);
  if (app.status === "IN_STAGE" && app.currentStage !== "DECISION" && canWorkStage(w, app, user)) {
    out.push("ADVANCE");
    if (stageDef(w, app)?.canReturn) out.push("RETURN");
  }
  if (app.status === "DECISION_PENDING" && user.role === "BUREAU_HEAD") out.push("DECIDE");
  if (app.status === "RETURNED" && user.role === "INSTITUTION" && user.institutionId === app.institutionId) out.push("RESUBMIT");
  if (app.currentStage === "EVC" && visit && ["QUEUED", "OVERDUE"].includes(visit.status) && user.role === "REGIONAL_OFFICER" && user.regionId === app.regionId) out.push("SCHEDULE_EVC");
  if (visit?.status === "SCHEDULED" && user.role === "EVC_MEMBER" && visitIncludes(w, app.id, user)) out.push("SUBMIT_EVC_REPORT");
  if (["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(user.role) && inScope(w, user, app)) out.push("VERIFY");
  if (user.role === "INSTITUTION" && user.institutionId === app.institutionId) out.push("UPLOAD");
  if (isActive(app) && ((user.role === "REGIONAL_OFFICER" && user.regionId === app.regionId) || user.role === "BUREAU_HEAD")) out.push("REASSIGN");
  return out;
}
