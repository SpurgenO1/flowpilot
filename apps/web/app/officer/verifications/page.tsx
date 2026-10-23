"use client";

import { DocumentList } from "@/components/documents/DocumentList";
import { DashboardSection } from "@/components/dashboard/panels";
import { Empty, Loading, PageHeader } from "@/components/paper/marks";
import { UndertakingList } from "@/components/undertakings/UndertakingList";
import { needsVerification, useDocuments, useUndertakings } from "@/lib/hooks/queries";

/** Evidence and OCR'd documents waiting for an official's confirmation. */
export default function Verifications() {
  const undertakings = useUndertakings({ status: "EVIDENCE_SUBMITTED" });
  const documents = useDocuments();
  const pendingDocs = (documents.data ?? []).filter(needsVerification);
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="AI with human verification"
        title="To verify"
        lede="Institutions uploaded these and the OCR read them. Nothing here counts until you confirm it."
      />
      <DashboardSection kicker="Module D" title="Undertaking evidence">
        <div className="sheet px-5 py-1">
          {undertakings.isLoading ? <Loading rows={2} className="py-4" /> : undertakings.data?.length ? <UndertakingList items={undertakings.data} mode="officer" caseBase="/officer/applications" /> : <Empty title="No evidence waiting." />}
        </div>
      </DashboardSection>
      <DashboardSection kicker="Module E" title="Documents read by OCR">
        <div className="sheet px-5 py-1">
          {documents.isLoading ? <Loading rows={2} className="py-4" /> : pendingDocs.length ? <DocumentList docs={pendingDocs} canVerify /> : <Empty title="Every document is confirmed." />}
        </div>
      </DashboardSection>
    </div>
  );
}
