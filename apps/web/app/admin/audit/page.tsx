"use client";

import { AuditTrail } from "@/components/audit/AuditTrail";
import { PageHeader } from "@/components/paper/marks";

export default function AdminAudit() {
  return (
    <div>
      <PageHeader
        kicker="Module F · tamper-evident"
        title="Audit trail"
        lede="Configuration changes are logged here too: every route version, SLA edit and clock move."
      />
      <AuditTrail />
    </div>
  );
}
