"use client";

import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { KpiRow } from "@/components/dashboard/KpiRow";
import { AttentionList, DashboardSection } from "@/components/dashboard/panels";
import { PageHeader } from "@/components/paper/marks";

/** SAC / SHC member: hearings at the committee stage; record the outcome (advance or return). */
export default function CommitteeDesk() {
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Standing Appellate / Hearing Committee"
        title="Hearings"
        lede="Appeals and restorations that the EVC has visited. Record the committee's outcome: forward for decision, or return with the deficiency in writing."
      />
      <KpiRow keys={["active", "blocked", "openEscalations", "medianDaysInStage", "returned"]} />
      <DashboardSection kicker="Needs attention" title="Hearings past their timeline">
        <AttentionList caseBase="/committee/applications" mine />
      </DashboardSection>
      <DashboardSection kicker="All hearings" title="Cases on your committee's table">
        <ApplicationsTable caseBase="/committee/applications" mine />
      </DashboardSection>
    </div>
  );
}
