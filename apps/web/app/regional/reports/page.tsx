"use client";

import { PageHeader } from "@/components/paper/marks";
import { ReportsList } from "@/components/reports/ReportsList";

export default function RegionalReports() {
  return (
    <div>
      <PageHeader kicker="Module F · consolidated reports" title="Reports" lede="Every report covers exactly what you can see: your region." />
      <ReportsList />
    </div>
  );
}
