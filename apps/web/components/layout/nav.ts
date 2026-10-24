import {
  BuildingsIcon,
  CalendarCheckIcon,
  ChartLineUpIcon,
  ClockClockwiseIcon,
  FileTextIcon,
  FilesIcon,
  FlowArrowIcon,
  GavelIcon,
  HandshakeIcon,
  SealCheckIcon,
  ScanIcon,
  ShieldCheckIcon,
  SirenIcon,
  SlidersHorizontalIcon,
  SquaresFourIcon,
  TimerIcon,
  TrayIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/dist/ssr";
import type { Role } from "@flowpilot/shared";

export type Portal = "institution" | "officer" | "regional" | "evc" | "committee" | "bureau" | "admin";

export interface NavItem {
  href: string;
  label: string;
  Icon: typeof SquaresFourIcon;
  /** Only show to these roles (the EVC portal is shared by regional officers and EVC members). */
  roles?: Role[];
  /** Show how many items in this list are waiting on the user. */
  badge?: NavBadge;
}

/** Sidebar counts of work waiting on the user (computed in useNavCounts). */
export type NavBadge = "verify" | "undertakings" | "decisions" | "escalations";

export const PORTAL_TITLE: Record<Portal, string> = {
  institution: "Institution portal",
  officer: "Scrutiny desk",
  regional: "Regional office",
  evc: "Expert Visit Committee",
  committee: "SAC / SHC",
  bureau: "Regulation Bureau",
  admin: "Admin console",
};

export const NAV: Record<Portal, NavItem[]> = {
  institution: [
    { href: "/institution", label: "What AICTE needs", Icon: SquaresFourIcon },
    { href: "/institution/applications", label: "My applications", Icon: FilesIcon },
    { href: "/institution/undertakings", label: "Undertakings", Icon: HandshakeIcon, badge: "undertakings" },
    { href: "/institution/documents", label: "Documents", Icon: FileTextIcon },
  ],
  officer: [
    { href: "/officer", label: "My queue", Icon: TrayIcon },
    { href: "/officer/verifications", label: "To verify", Icon: SealCheckIcon, badge: "verify" },
    { href: "/officer/applications", label: "Region's files", Icon: FilesIcon },
  ],
  regional: [
    { href: "/regional", label: "Region dashboard", Icon: SquaresFourIcon },
    { href: "/regional/applications", label: "Applications", Icon: FilesIcon },
    { href: "/evc", label: "EVC scheduling", Icon: CalendarCheckIcon },
    { href: "/regional/escalations", label: "Escalations", Icon: SirenIcon, badge: "escalations" },
    { href: "/regional/compliance", label: "Compliance", Icon: SealCheckIcon },
    { href: "/regional/reports", label: "Reports", Icon: ChartLineUpIcon },
  ],
  evc: [
    { href: "/evc", label: "Visits", Icon: CalendarCheckIcon },
    { href: "/regional", label: "Back to region", Icon: BuildingsIcon, roles: ["REGIONAL_OFFICER"] },
  ],
  committee: [{ href: "/committee", label: "Hearings", Icon: GavelIcon }],
  bureau: [
    { href: "/bureau", label: "National dashboard", Icon: SquaresFourIcon },
    { href: "/bureau/decisions", label: "Decisions", Icon: GavelIcon, badge: "decisions" },
    { href: "/bureau/applications", label: "All applications", Icon: FilesIcon },
    { href: "/bureau/escalations", label: "Escalations", Icon: SirenIcon, badge: "escalations" },
    { href: "/bureau/compliance", label: "Compliance", Icon: SealCheckIcon },
    { href: "/bureau/reports", label: "Reports", Icon: ChartLineUpIcon },
    { href: "/bureau/audit", label: "Audit trail", Icon: ShieldCheckIcon },
  ],
  admin: [
    { href: "/admin", label: "Overview", Icon: SquaresFourIcon },
    { href: "/admin/workflows", label: "Workflow builder", Icon: FlowArrowIcon },
    { href: "/admin/sla-rules", label: "SLA & escalation", Icon: TimerIcon },
    { href: "/admin/scores", label: "Score weights", Icon: SlidersHorizontalIcon },
    { href: "/admin/ocr", label: "OCR learning", Icon: ScanIcon },
    { href: "/admin/users", label: "Users", Icon: UsersThreeIcon },
    { href: "/admin/clock", label: "Demo clock", Icon: ClockClockwiseIcon },
    { href: "/admin/audit", label: "Audit trail", Icon: ShieldCheckIcon },
  ],
};

/** Where a case opens from each portal. */
export const CASE_BASE: Record<Portal, string> = {
  institution: "/institution/applications",
  officer: "/officer/applications",
  regional: "/regional/applications",
  evc: "/evc/applications",
  committee: "/committee/applications",
  bureau: "/bureau/applications",
  admin: "/bureau/applications",
};
