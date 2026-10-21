"use client";

import { DOC_TYPE_LABEL, type DocumentRecord } from "@flowpilot/shared";
import Link from "next/link";
import { useState } from "react";
import { Empty, Loading, RagTag } from "@/components/paper/marks";
import { UndertakingList } from "@/components/undertakings/UndertakingList";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/lib/auth";
import { fmtShort } from "@/lib/format";
import { useExpiring, useInstitutions, useUndertakings } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const COLOUR = { ok: "#3b8654", watch: "#cca914", late: "#d35b2b", crit: "#952039" };

/** Each document gets a runway from today to its expiry, with the 90/60/30-day reminder posts marked. */
function Runway({ docs, caseBase }: { docs: DocumentRecord[]; caseBase: string }) {
  const MIN = -30;
  const MAX = 120;
  const x = (d: number) => `${((Math.max(MIN, Math.min(MAX, d)) - MIN) / (MAX - MIN)) * 100}%`;
  if (!docs.length) return <Empty title="No document expires in the next 120 days." />;
  return (
    <div className="p-5">
      <div className="hidden grid-cols-[minmax(0,15rem)_1fr_minmax(0,9rem)] gap-5 md:grid">
        <span />
        <div className="relative h-5 text-[11px] text-ink-3">
          {[MIN, 0, 30, 60, 90, MAX].map((t) => (
            <span key={t} className="absolute -translate-x-1/2 font-mono" style={{ left: x(t) }}>
              {t === 0 ? "today" : t === MAX ? `${MAX}d+` : `${t > 0 ? "+" : ""}${t}d`}
            </span>
          ))}
        </div>
        <span className="caps self-end">Renewal</span>
      </div>
      <ul className="mt-1 space-y-1">
        {docs.map((doc) => {
          const d = doc.validity?.daysLeft ?? 0;
          const level = d < 0 ? "crit" : d <= 30 ? "late" : d <= 90 ? "watch" : "ok";
          const colour = COLOUR[level];
          const app = doc.applicationId;
          return (
            <li key={doc.id} className="grid gap-x-5 gap-y-2 border-b border-rule/70 py-2.5 last:border-0 md:grid-cols-[minmax(0,15rem)_1fr_minmax(0,9rem)] md:items-center">
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-ink">{DOC_TYPE_LABEL[doc.docType]}</div>
                <div className="truncate text-[12px] text-ink-3">{app ? <Link href={`${caseBase}/${app}`} className="hover:underline">{doc.institutionName}</Link> : doc.institutionName}</div>
              </div>
              <div className="relative h-7" aria-label={`${d < 0 ? `expired ${-d} days ago` : `expires in ${d} days`}`}>
                {[90, 60, 30].map((t) => (
                  <span key={t} aria-hidden className="absolute top-0 bottom-0 w-px bg-rule-2" style={{ left: x(t) }} />
                ))}
                <span aria-hidden className="absolute top-0 bottom-0 w-[2px] bg-ink" style={{ left: x(0) }} />
                <span
                  aria-hidden
                  className="absolute top-1/2 h-[6px] -translate-y-1/2 rounded-full opacity-35"
                  style={{ left: x(Math.min(0, d)), width: `calc(${x(Math.max(0, d))} - ${x(Math.min(0, d))})`, background: colour }}
                />
                <span aria-hidden className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-sheet" style={{ left: x(d), background: colour }} />
                <span
                  className="absolute top-1/2 -translate-y-1/2 pl-3 text-[12px] whitespace-nowrap text-ink-2"
                  style={d > 80 ? { right: `calc(100% - ${x(d)} + 12px)` } : { left: x(d) }}
                >
                  {d < 0 ? `expired ${-d}d ago` : `${d}d left`} · {fmtShort(doc.validity?.validUntil)}
                </span>
              </div>
              <span className="text-[12px] text-ink-3">{doc.validity?.status === "RENEWED" ? "renewed" : d < 0 ? "blocking new approvals" : "reminders running"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-rule pt-3 text-[12px] text-ink-3">
        Reminders go out at 90, 60 and 30 days (grey posts); escalation starts the day after expiry. Dates are read by OCR and count once an officer confirms them.
      </p>
    </div>
  );
}

function Scores() {
  const { data, isLoading } = useInstitutions();
  const [filter, setFilter] = useState<"ALL" | "RED" | "AMBER" | "GREEN">("ALL");
  if (isLoading) return <Loading rows={3} className="p-4" />;
  const rows = (data ?? []).filter((i) => filter === "ALL" || i.rag === filter).sort((a, b) => a.complianceScore - b.complianceScore);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-rule px-5 py-3 text-[13px]">
        {(["ALL", "RED", "AMBER", "GREEN"] as const).map((k) => (
          <button key={k} onClick={() => setFilter(k)} className={cn("rounded-[4px] px-2.5 py-1 capitalize", filter === k ? "bg-ink text-sheet" : "text-ink-2 hover:bg-ink/5")}>
            {k.toLowerCase()} · {k === "ALL" ? data?.length : data?.filter((i) => i.rag === k).length}
          </button>
        ))}
        <span className="ml-auto text-[12px] text-ink-3">Starts at 100; deductions set by the admin</span>
      </div>
      <ul className="divide-y divide-rule">
        {rows.map((i) => (
          <li key={i.id} className="grid gap-x-5 gap-y-2 px-5 py-3 md:grid-cols-[minmax(0,2fr)_7rem_minmax(0,2fr)] md:items-center">
            <div className="min-w-0">
              <div className="truncate text-[14px] font-medium text-ink">{i.name}</div>
              <div className="text-[12px] text-ink-3">
                {i.city} · {i.region.name} · <span className="font-mono">{i.aicteId}</span>
              </div>
            </div>
            <RagTag rag={i.rag} score={i.complianceScore} />
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
              {i.deductions.filter((d) => d.count > 0).length === 0 ? (
                <span className="text-ok-ink">No deductions</span>
              ) : (
                i.deductions
                  .filter((d) => d.count > 0)
                  .map((d) => (
                    <span key={d.label}>
                      {d.label}: <span className="num font-medium text-ink">{d.count}</span> × {d.each} = <span className="num font-medium text-tape">−{d.points}</span>
                    </span>
                  ))
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Modules D & E for officials: undertakings, document validity and institution scores. */
export function ComplianceView({ caseBase }: { caseBase: string }) {
  const me = useMe();
  const undertakings = useUndertakings();
  const expiring = useExpiring(120);
  const canVerify = ["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(me.user.role);
  const overdue = undertakings.data?.filter((u) => u.status === "OVERDUE").length ?? 0;
  const soon = expiring.data?.filter((d) => (d.validity?.daysLeft ?? 99) <= 30).length ?? 0;
  return (
    <Tabs defaultValue="undertakings" className="mt-8">
      <TabsList variant="line" className="w-full justify-start gap-4 border-b border-rule">
        <TabsTrigger value="undertakings">
          Undertakings {overdue > 0 && <span className="ml-1.5 rounded-[3px] bg-tape-wash px-1.5 font-mono text-[11px] text-tape">{overdue}</span>}
        </TabsTrigger>
        <TabsTrigger value="documents">
          Document validity {soon > 0 && <span className="ml-1.5 rounded-[3px] bg-tape-wash px-1.5 font-mono text-[11px] text-tape">{soon}</span>}
        </TabsTrigger>
        <TabsTrigger value="scores">Institution scores</TabsTrigger>
      </TabsList>
      <TabsContent value="undertakings" className="sheet mt-5 px-5 py-1">
        {undertakings.isLoading ? <Loading rows={3} className="py-4" /> : <UndertakingList items={undertakings.data ?? []} mode={canVerify ? "officer" : "view"} caseBase={caseBase} />}
      </TabsContent>
      <TabsContent value="documents" className="sheet mt-5">
        {expiring.isLoading ? <Loading rows={3} className="p-4" /> : <Runway docs={expiring.data ?? []} caseBase={caseBase} />}
      </TabsContent>
      <TabsContent value="scores" className="sheet mt-5">
        <Scores />
      </TabsContent>
    </Tabs>
  );
}
