"use client";

import { ComplianceView } from "@/components/compliance/ComplianceView";
import { PageHeader } from "@/components/paper/marks";

export default function BureauCompliance() {
  return (
    <div>
      <PageHeader
        kicker="Modules D & E · continuous monitoring"
        title="Compliance"
        lede="Undertakings, document validity and the red / amber / green score of every institution."
      />
      <ComplianceView caseBase="/bureau/applications" />
    </div>
  );
}
