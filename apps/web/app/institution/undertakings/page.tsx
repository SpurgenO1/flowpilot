"use client";

import { Empty, Loading, PageHeader } from "@/components/paper/marks";
import { UndertakingList } from "@/components/undertakings/UndertakingList";
import { useUndertakings } from "@/lib/hooks/queries";

export default function InstitutionUndertakings() {
  const { data, isLoading } = useUndertakings();
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Module D"
        title="Undertakings"
        lede="Conditions attached to your approvals. Upload evidence before the due date; an AICTE officer verifies it. Overdue items are escalated and lower your compliance score."
      />
      <div className="sheet px-5 py-1">{isLoading ? <Loading rows={3} className="py-4" /> : data?.length ? <UndertakingList items={data} mode="institution" caseBase="/institution/applications" /> : <Empty title="No undertakings." />}</div>
    </div>
  );
}
