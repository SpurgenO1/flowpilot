import type { Metadata } from "next";
import { PORTAL_TITLE } from "@/components/layout/nav";
import { PortalShell } from "@/components/layout/PortalShell";

export const metadata: Metadata = { title: PORTAL_TITLE.institution };

/* Portals render after the browser restores the session (access token in memory), so there is no meaningful static shell to validate. */
export const instant = false;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <PortalShell portal="institution">{children}</PortalShell>;
}
