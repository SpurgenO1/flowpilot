"use client";

import { ComplianceView } from "@/components/compliance/ComplianceView";
import { PageHeader } from "@/components/paper/marks";

export default function RegionalCompliance() {
  return (
    <div>
      <PageHeader
        kicker="Modules D & E · continuous monitoring"
        title="Compliance"
        lede="Conditions institutions agreed to, documents that run out, and a red / amber / green score for each institution's track record."
      />
      <ComplianceView caseBase="/regional/applications" />
    </div>
  );
}
