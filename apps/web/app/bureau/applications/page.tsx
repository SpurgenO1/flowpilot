"use client";

import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { PageHeader } from "@/components/paper/marks";

export default function BureauApplications() {
  return (
    <div className="space-y-6">
      <PageHeader kicker="All regions" title="All applications" lede="Every application in the country: route position, ageing against the stage SLA, and delay risk." />
      <ApplicationsTable caseBase="/bureau/applications" />
    </div>
  );
}
