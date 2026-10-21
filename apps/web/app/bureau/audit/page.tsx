"use client";

import { AuditTrail } from "@/components/audit/AuditTrail";
import { PageHeader } from "@/components/paper/marks";

export default function BureauAudit() {
  return (
    <div>
      <PageHeader
        kicker="Module F · tamper-evident"
        title="Audit trail"
        lede="Every action is hashed together with the hash of the one before it. Edit one old row and every link after it stops matching."
      />
      <AuditTrail />
    </div>
  );
}
