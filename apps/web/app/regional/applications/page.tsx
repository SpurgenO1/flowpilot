"use client";

import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { PageHeader } from "@/components/paper/marks";
import { useMe } from "@/lib/auth";

export default function RegionalApplications() {
  const me = useMe();
  return (
    <div className="space-y-6">
      <PageHeader kicker={me.scope.label} title="Applications" lede="Where every file in the region is on its route, how long it has sat there, and how likely it is to miss its deadline." />
      <ApplicationsTable caseBase="/regional/applications" showRegion={false} />
    </div>
  );
}
