"use client";

import { DocumentList } from "@/components/documents/DocumentList";
import { UploadDocument } from "@/components/documents/UploadDocument";
import { Loading, PageHeader, SectionHead } from "@/components/paper/marks";
import { useDocuments } from "@/lib/hooks/queries";

export default function InstitutionDocuments() {
  const { data, isLoading } = useDocuments();
  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Module E"
        title="Documents"
        lede="Everything you have uploaded. Leases and certificates are tracked for expiry, with reminders at 90, 60 and 30 days."
      />
      <section>
        <SectionHead kicker="On file" title="Your documents" />
        <div className="sheet mt-4 px-5 py-1">{isLoading ? <Loading rows={3} className="py-4" /> : <DocumentList docs={data ?? []} canVerify={false} canUpload />}</div>
      </section>
      <section className="max-w-xl">
        <SectionHead kicker="New upload" title="Add a lease deed" />
        <div className="mt-4">
          <UploadDocument docType="LEASE_DEED" prompt="Drop a registered lease deed" />
        </div>
      </section>
    </div>
  );
}
