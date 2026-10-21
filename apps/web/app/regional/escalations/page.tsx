"use client";

import { EscalationLadder } from "@/components/dashboard/EscalationLadder";
import { DashboardSection, EscalationList } from "@/components/dashboard/panels";
import { PageHeader } from "@/components/paper/marks";

export default function RegionalEscalations() {
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Alerts & escalation"
        title="Escalations"
        lede="Overdue items climb one rung at a time until someone with the authority to unblock them has seen them. Each closes on its own when the item is done."
      />
      <EscalationLadder />
      <DashboardSection kicker="Open now" title="What is escalated in your region">
        <EscalationList caseBase="/regional/applications" />
      </DashboardSection>
    </div>
  );
}
