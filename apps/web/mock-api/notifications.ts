import { renderMessage, type MessageTemplate, type NotificationChannel, type NotifyTarget } from "@flowpilot/shared";
import { nextId, type Db, type UserRow } from "./db";
import { nowIso, userById } from "./core";

/* ── People: who is responsible for what ─────────────────────────── */

export const institutionUsers = (db: Db, institutionId: string) =>
  db.users.filter((u) => u.isActive && u.role === "INSTITUTION" && u.institutionId === institutionId);

export const regionalOfficer = (db: Db, regionId: string) =>
  db.users.find((u) => u.isActive && u.role === "REGIONAL_OFFICER" && u.regionId === regionId) ?? null;

export const bureauHeads = (db: Db) => db.users.filter((u) => u.isActive && u.role === "BUREAU_HEAD");

export function supervisorOf(db: Db, user: UserRow | null): UserRow | null {
  if (!user) return null;
  if (user.role === "SCRUTINY_OFFICER" && user.regionId) return regionalOfficer(db, user.regionId);
  if (["REGIONAL_OFFICER", "COMMITTEE_MEMBER", "EVC_MEMBER"].includes(user.role)) return bureauHeads(db)[0] ?? null;
  return null;
}

/** The scrutiny officer who looks after an institution's compliance: whoever last handled its files. */
export function officerFor(db: Db, institutionId: string): UserRow | null {
  const inst = db.institutions.find((i) => i.id === institutionId);
  const apps = db.applications.filter((a) => a.institutionId === institutionId).reverse();
  for (const a of apps) {
    const u = userById(db, a.assignedTo);
    if (u?.role === "SCRUTINY_OFFICER") return u;
  }
  return db.users.find((u) => u.role === "SCRUTINY_OFFICER" && u.regionId === inst?.regionId && u.isActive) ?? null;
}

export function resolveTargets(
  db: Db,
  targets: NotifyTarget[],
  ctx: { assigneeId: string | null; regionId: string; institutionId: string },
): UserRow[] {
  const out = new Map<string, UserRow>();
  const assignee = userById(db, ctx.assigneeId);
  for (const t of targets) {
    const found =
      t === "ASSIGNEE" ? [assignee]
      : t === "SUPERVISOR" ? [supervisorOf(db, assignee)]
      : t === "REGIONAL_OFFICER" ? [regionalOfficer(db, ctx.regionId)]
      : t === "BUREAU_HEAD" ? bureauHeads(db)
      : institutionUsers(db, ctx.institutionId);
    for (const u of found) if (u) out.set(u.id, u);
  }
  return [...out.values()];
}

/* ── Sending ─────────────────────────────────────────── */

/**
 * Creates one notification per recipient per channel.
 * Officials get level 0–1 items in their daily digest (in-app only here);
 * level 2–3 escalations go out immediately on every channel.
 */
export function notify(
  db: Db,
  users: (UserRow | null)[],
  template: MessageTemplate,
  vars: Record<string, string | number>,
  opts: { channels?: NotificationChannel[]; level?: number; applicationId?: string | null } = {},
) {
  const level = opts.level ?? 0;
  const { subject, body } = renderMessage(template, vars);
  let sent = 0;
  const seen = new Set<string>();
  for (const u of users) {
    if (!u || seen.has(u.id) || !u.isActive) continue;
    seen.add(u.id);
    let channels = opts.channels ?? ["IN_APP", "EMAIL"];
    if (u.role !== "INSTITUTION" && level < 2) channels = channels.filter((c) => c === "IN_APP");
    for (const channel of channels) {
      db.notifications.push({
        id: nextId(db, "ntf"),
        userId: u.id,
        channel,
        template,
        subject,
        body,
        payload: vars,
        status: channel === "IN_APP" ? "SENT" : "DELIVERED",
        level,
        applicationId: opts.applicationId ?? null,
        sentAt: nowIso(db),
        readAt: null,
      });
      sent++;
    }
  }
  return sent;
}
