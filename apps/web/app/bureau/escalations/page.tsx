"use client";

import { EscalationLadder } from "@/components/dashboard/EscalationLadder";
import { DashboardSection, EscalationList } from "@/components/dashboard/panels";
import { PageHeader } from "@/components/paper/marks";

export default function BureauEscalations() {
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Alerts & escalation"
        title="Escalations"
        lede="Level 3 means a file has been overdue long enough to reach the Bureau Head. Every rung is logged in the audit trail and closes on its own when the item is done."
      />
      <EscalationLadder />
      <DashboardSection kicker="Open now" title="Every open escalation, highest level first">
        <EscalationList caseBase="/bureau/applications" />
      </DashboardSection>
    </div>
  );
}
