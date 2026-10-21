"use client";

import Link from "next/link";
import { Greeting } from "@/components/dashboard/Greeting";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { AttentionList, DashboardSection, EscalationList, PendencyCharts, WorkloadCard } from "@/components/dashboard/panels";
import { Button } from "@/components/ui/button";

/** Bureau Head: national view, decisions and escalations. */
export default function BureauDashboard() {
  return (
    <div className="space-y-10">
      <Greeting
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/bureau/reports">Reports</Link>
            </Button>
            <Button asChild>
              <Link href="/bureau/decisions">Decisions waiting</Link>
            </Button>
          </>
        }
      />
      <KpiRow
        keys={["active", "blocked", "decisionPending", "openEscalations", "overdueUndertakings"]}
        links={{ active: "/bureau/applications", decisionPending: "/bureau/decisions", openEscalations: "/bureau/escalations", overdueUndertakings: "/bureau/compliance" }}
      />
      <PendencyCharts />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DashboardSection kicker="Needs attention" title="Stuck files across all regions">
            <AttentionList caseBase="/bureau/applications" limit={10} />
          </DashboardSection>
        </div>
        <div className="space-y-8 lg:col-span-5">
          <DashboardSection
            kicker="Escalated to the Bureau"
            title="Open escalations"
            action={
              <Link href="/bureau/escalations" className="link-ink text-[13px] text-ink-2">
                All
              </Link>
            }
          >
            <EscalationList caseBase="/bureau/applications" limit={6} />
          </DashboardSection>
          <WorkloadCard />
        </div>
      </div>
    </div>
  );
}
