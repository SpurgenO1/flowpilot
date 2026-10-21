"use client";

import { CheckIcon, PaperclipIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { UNDERTAKING_LABEL, type Undertaking, type UndertakingStatus } from "@flowpilot/shared";
import Link from "next/link";
import { useState } from "react";
import { UploadDocument } from "@/components/documents/UploadDocument";
import { LevelTag } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "@/lib/auth";
import { fmtShort, relDays, type Level } from "@/lib/format";
import { useSubmitEvidence, useVerifyUndertaking } from "@/lib/hooks/actions";
import { cn } from "@/lib/utils";

const STATUS_LEVEL: Record<UndertakingStatus, Level> = {
  PENDING: "ok",
  EVIDENCE_SUBMITTED: "watch",
  VERIFIED: "ok",
  OVERDUE: "crit",
  REJECTED: "late",
};

function EscalationRungs({ level }: { level: number }) {
  const who = ["", "Officer", "RD", "Bureau Head"];
  return (
    <span className="inline-flex items-center gap-1" title={level ? `Escalated to level ${level}` : "Not escalated"}>
      {[1, 2, 3].map((l) => (
        <span key={l} className={cn("h-2 w-4 rounded-[2px]", l <= level ? "bg-tape" : "bg-rule")} />
      ))}
      <span className="ml-1 font-mono text-[11px] text-ink-3">{level ? `L${level} · ${who[level]}` : "—"}</span>
    </span>
  );
}

function VerifyControls({ u }: { u: Undertaking }) {
  const verify = useVerifyUndertaking(u.id);
  const [rejecting, setRejecting] = useState(false);
  const [remarks, setRemarks] = useState("");
  if (rejecting)
    return (
      <form
        className="mt-3 w-full space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          verify.mutate({ decision: "REJECTED", remarks });
        }}
      >
        <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Why is the evidence not enough? The institution reads this." rows={2} />
        <div className="flex gap-2">
          <Button size="sm" variant="destructive" type="submit" disabled={remarks.trim().length < 10 || verify.isPending}>
            Reject evidence
          </Button>
          <Button size="sm" variant="ghost" type="button" onClick={() => setRejecting(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  return (
    <div className="flex gap-2">
      <Button size="sm" onClick={() => verify.mutate({ decision: "VERIFIED" })} disabled={verify.isPending}>
        <CheckIcon weight="bold" /> Verify
      </Button>
      <Button size="sm" variant="outline" onClick={() => setRejecting(true)}>
        <XIcon /> Reject
      </Button>
    </div>
  );
}

function EvidenceUpload({ u }: { u: Undertaking }) {
  const submit = useSubmitEvidence(u.id);
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button size="sm" variant={u.status === "OVERDUE" ? "destructive" : "outline"} onClick={() => setOpen(true)}>
        <PaperclipIcon /> Upload evidence
      </Button>
    );
  return (
    <div className="mt-3 w-full">
      <UploadDocument
        compact
        docType={/fire noc/i.test(u.conditionText) ? "FIRE_NOC" : "EVIDENCE"}
        undertakingId={u.id}
        prompt={`Evidence for “${u.conditionText}”`}
        onUploaded={(doc) => submit.mutate(doc.id)}
      />
    </div>
  );
}

/** Time-bound conditions. Institutions upload evidence; officers verify or reject it. */
export function UndertakingList({ items, mode, caseBase }: { items: Undertaking[]; mode: "officer" | "institution" | "view"; caseBase?: string }) {
  const now = useNow();
  if (!items.length) return <p className="px-1 py-4 text-[13px] text-ink-3">No undertakings for this institution.</p>;
  return (
    <ul className="divide-y divide-rule">
      {items.map((u) => (
        <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
          <div className="min-w-0 flex-[1_1_16rem]">
            <div className="text-[14px] font-medium text-ink">{u.conditionText}</div>
            <div className="text-[12px] text-ink-3">
              {caseBase ? (
                <Link href={`${caseBase}/${u.applicationId}`} className="font-mono hover:underline">
                  {u.appNo}
                </Link>
              ) : (
                <span className="font-mono">{u.appNo}</span>
              )}{" "}
              · {u.institutionName}
              {u.evidence && <> · evidence <span className="font-mono">{u.evidence.fileName}</span></>}
            </div>
            {u.rejectionReason && <div className="mt-1 text-[12px] text-late-ink">Rejected: {u.rejectionReason}</div>}
          </div>
          <span className="text-[13px] text-ink-2">
            due {fmtShort(u.dueDate)} <span className={cn(u.daysToDue < 0 && u.status !== "VERIFIED" ? "text-crit-ink" : "text-ink-3")}>({relDays(u.dueDate, now)})</span>
          </span>
          <LevelTag level={STATUS_LEVEL[u.status]}>{UNDERTAKING_LABEL[u.status]}</LevelTag>
          <EscalationRungs level={u.escalationLevel} />
          {mode === "officer" && u.status === "EVIDENCE_SUBMITTED" && <VerifyControls u={u} />}
          {mode === "institution" && ["PENDING", "OVERDUE", "REJECTED"].includes(u.status) && <EvidenceUpload u={u} />}
        </li>
      ))}
    </ul>
  );
}
