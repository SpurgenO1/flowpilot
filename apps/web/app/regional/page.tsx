"use client";

import Link from "next/link";
import { Greeting } from "@/components/dashboard/Greeting";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { AttentionList, DashboardSection, EscalationList, PendencyCharts, WorkloadCard } from "@/components/dashboard/panels";
import { Button } from "@/components/ui/button";

/** Regional officer: region dashboard, pendency, workload, escalations. */
export default function RegionalDashboard() {
  return (
    <div className="space-y-10">
      <Greeting
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/regional/reports">Reports</Link>
            </Button>
            <Button asChild>
              <Link href="/evc">Schedule EVC visits</Link>
            </Button>
          </>
        }
      />
      <KpiRow
        keys={["active", "blocked", "openEscalations", "expiringDocuments30", "overdueUndertakings"]}
        links={{ active: "/regional/applications", openEscalations: "/regional/escalations", expiringDocuments30: "/regional/compliance", overdueUndertakings: "/regional/compliance" }}
      />
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DashboardSection kicker="Needs attention" title="Stuck files, and why they're stuck">
            <AttentionList caseBase="/regional/applications" />
          </DashboardSection>
        </div>
        <div className="space-y-8 lg:col-span-5">
          <DashboardSection kicker="Escalated to you" title="Open escalations">
            <EscalationList caseBase="/regional/applications" limit={6} />
          </DashboardSection>
          <WorkloadCard />
        </div>
      </div>
      <PendencyCharts />
    </div>
  );
}
