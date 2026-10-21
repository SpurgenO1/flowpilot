import type { Role } from "./enums";

/*
  The role matrix from the blueprint (§Roles and Permissions).
  The API enforces it with RolesGuard + ScopeGuard; the web app uses the same
  table only to decide which buttons and pages to show.
*/

export const PERMISSIONS = {
  SUBMIT_APPLICATION: ["INSTITUTION"],
  UPLOAD_EVIDENCE: ["INSTITUTION"],
  ADVANCE_OR_RETURN_SCRUTINY: ["SCRUTINY_OFFICER"],
  SCHEDULE_EVC: ["REGIONAL_OFFICER"],
  SUBMIT_EVC_REPORT: ["EVC_MEMBER"],
  RECORD_COMMITTEE_OUTCOME: ["COMMITTEE_MEMBER"],
  VERIFY_EVIDENCE: ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"],
  FINAL_DECISION: ["BUREAU_HEAD"],
  REASSIGN_CASES: ["REGIONAL_OFFICER", "BUREAU_HEAD"],
  EDIT_RULES: ["ADMIN"],
  MANAGE_USERS: ["ADMIN"],
  ADVANCE_CLOCK: ["ADMIN"],
  VIEW_AUDIT: ["INSTITUTION", "SCRUTINY_OFFICER", "REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN"],
  VIEW_REPORTS: ["REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, permission: Permission) {
  return !!role && (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Which records each role sees (ScopeGuard). */
export const SCOPE: Record<Role, "OWN_RECORDS" | "OWN_CASES" | "OWN_REGION" | "OWN_VISITS" | "OWN_HEARINGS" | "ALL"> = {
  INSTITUTION: "OWN_RECORDS",
  SCRUTINY_OFFICER: "OWN_CASES",
  REGIONAL_OFFICER: "OWN_REGION",
  EVC_MEMBER: "OWN_VISITS",
  COMMITTEE_MEMBER: "OWN_HEARINGS",
  BUREAU_HEAD: "ALL",
  ADMIN: "ALL",
};

/** Home portal for each role in the web app. */
export const PORTAL: Record<Role, string> = {
  INSTITUTION: "/institution",
  SCRUTINY_OFFICER: "/officer",
  REGIONAL_OFFICER: "/regional",
  EVC_MEMBER: "/evc",
  COMMITTEE_MEMBER: "/committee",
  BUREAU_HEAD: "/bureau",
  ADMIN: "/admin",
};

/** Portals each role may open. Regional officers also schedule visits from the EVC portal. */
export const PORTAL_ACCESS: Record<Role, readonly string[]> = {
  INSTITUTION: ["/institution"],
  SCRUTINY_OFFICER: ["/officer"],
  REGIONAL_OFFICER: ["/regional", "/evc"],
  EVC_MEMBER: ["/evc"],
  COMMITTEE_MEMBER: ["/committee"],
  BUREAU_HEAD: ["/bureau"],
  ADMIN: ["/admin"],
};

export const ALL_PORTALS = ["/institution", "/officer", "/regional", "/evc", "/committee", "/bureau", "/admin"] as const;
