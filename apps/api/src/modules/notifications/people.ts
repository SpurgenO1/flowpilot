import type { NotifyTarget } from "@flowpilot/shared";
import { userById, type World, type WUser } from "../../common/world";

/* Who is responsible for what, and who an escalation level notifies. */

export const institutionUsers = (w: World, institutionId: string) =>
  w.users.filter((u) => u.isActive && u.role === "INSTITUTION" && u.institutionId === institutionId);

export const regionalOfficer = (w: World, regionId: string) =>
  w.users.find((u) => u.isActive && u.role === "REGIONAL_OFFICER" && u.regionId === regionId) ?? null;

export const bureauHeads = (w: World) => w.users.filter((u) => u.isActive && u.role === "BUREAU_HEAD");

export function supervisorOf(w: World, user: WUser | null): WUser | null {
  if (!user) return null;
  if (user.role === "SCRUTINY_OFFICER" && user.regionId) return regionalOfficer(w, user.regionId);
  if (["REGIONAL_OFFICER", "COMMITTEE_MEMBER", "EVC_MEMBER"].includes(user.role)) return bureauHeads(w)[0] ?? null;
  return null;
}

/** The scrutiny officer who looks after an institution's compliance: whoever last handled its files. */
export function officerFor(w: World, institutionId: string): WUser | null {
  const inst = w.institutions.find((i) => i.id === institutionId);
  const apps = w.applications.filter((a) => a.institutionId === institutionId).reverse();
  for (const a of apps) {
    const u = userById(w, a.assignedTo);
    if (u?.role === "SCRUTINY_OFFICER") return u;
  }
  return w.users.find((u) => u.role === "SCRUTINY_OFFICER" && u.regionId === inst?.regionId && u.isActive) ?? null;
}

export function resolveTargets(w: World, targets: NotifyTarget[], ctx: { assigneeId: string | null; regionId: string; institutionId: string }): WUser[] {
  const out = new Map<string, WUser>();
  const assignee = userById(w, ctx.assigneeId);
  for (const t of targets) {
    const found =
      t === "ASSIGNEE" ? [assignee]
      : t === "SUPERVISOR" ? [supervisorOf(w, assignee)]
      : t === "REGIONAL_OFFICER" ? [regionalOfficer(w, ctx.regionId)]
      : t === "BUREAU_HEAD" ? bureauHeads(w)
      : institutionUsers(w, ctx.institutionId);
    for (const u of found) if (u) out.set(u.id, u);
  }
  return [...out.values()];
}
