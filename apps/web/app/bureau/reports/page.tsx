"use client";

import { PageHeader } from "@/components/paper/marks";
import { ReportsList } from "@/components/reports/ReportsList";

export default function BureauReports() {
  return (
    <div>
      <PageHeader kicker="Module F · consolidated reports" title="Reports" lede="National reports, as CSV for spreadsheets or PDF for the file." />
      <ReportsList />
    </div>
  );
}
