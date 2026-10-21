"use client";

import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { PageHeader } from "@/components/paper/marks";
import { useMe } from "@/lib/auth";

export default function RegionFiles() {
  const me = useMe();
  return (
    <div className="space-y-6">
      <PageHeader kicker={me.scope.label} title="Region's files" lede="Every application in your region. You can act only on the ones assigned to you." />
      <ApplicationsTable caseBase="/officer/applications" showRegion={false} />
    </div>
  );
}
