"use client";

import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { Greeting } from "@/components/dashboard/Greeting";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { AttentionList, DashboardSection } from "@/components/dashboard/panels";

/** Scrutiny officer: my queue, what's stuck in it, and why. */
export default function OfficerDesk() {
  return (
    <div className="space-y-10">
      <Greeting />
      <KpiRow keys={["active", "blocked", "returned", "openEscalations", "medianDaysInStage"]} links={{ blocked: "#stuck" }} />
      <div id="stuck">
        <DashboardSection kicker="Needs attention" title="Stuck files on your desk, and why">
          <AttentionList caseBase="/officer/applications" mine />
        </DashboardSection>
      </div>
      <DashboardSection kicker="My queue" title="Every file assigned to you">
        <ApplicationsTable caseBase="/officer/applications" mine showRegion={false} />
      </DashboardSection>
    </div>
  );
}
