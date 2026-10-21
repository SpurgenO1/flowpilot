"use client";

import { FunnelSimpleIcon, MagnifyingGlassIcon, ScissorsIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, STATUS_LABEL, type ApplicationStatus, type StageCode } from "@flowpilot/shared";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { BlockerLine } from "@/components/blockers/BlockerCard";
import { Avatar, Empty, Loading } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNow } from "@/lib/auth";
import { fmtShort, relDays } from "@/lib/format";
import { useApplications } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { RiskBar } from "./RiskMeter";
import { RouteChip, StageTimeline } from "./StageTimeline";
import { StatusMark } from "./StatusTag";

const SORTS = [
  ["-risk", "delay risk"],
  ["-ageing", "ageing"],
  ["due", "due date"],
  ["-submitted", "newest"],
] as const;

/** Every file in scope: route position, time at stage against SLA, delay risk. Filters go to the API. */
export function ApplicationsTable({ caseBase, mine = false, showRegion = true }: { caseBase: string; mine?: boolean; showRegion?: boolean }) {
  const now = useNow();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<StageCode | "all">("all");
  const [status, setStatus] = useState<ApplicationStatus | "all">("all");
  const [blocked, setBlocked] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [sort, setSort] = useState<string>("-risk");
  const term = useDeferredValue(q);
  const { data, isLoading, isFetching } = useApplications({
    mine,
    q: term || undefined,
    stage: stage === "all" ? undefined : stage,
    status: status === "all" ? undefined : status,
    blocked: blocked || undefined,
    overdue: overdue || undefined,
    sort,
  });
  const filtered = !!q || stage !== "all" || status !== "all" || blocked || overdue;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Institution, file no., city" className="pl-9" aria-label="Search" />
        </div>
        <Select value={stage} onValueChange={(v) => setStage(v as StageCode | "all")}>
          <SelectTrigger className={cn("w-40", stage !== "all" && "border-ink")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Stage: all</SelectItem>
            {(Object.keys(STAGE_LABEL) as StageCode[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STAGE_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as ApplicationStatus | "all")}>
          <SelectTrigger className={cn("w-48", status !== "all" && "border-ink")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Status: all</SelectItem>
            {(Object.keys(STATUS_LABEL) as ApplicationStatus[]).map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" aria-pressed={blocked} onClick={() => setBlocked((b) => !b)} className={cn(blocked && "border-tape bg-tape-wash text-tape")}>
          <ScissorsIcon /> Blocked
        </Button>
        <Button variant="outline" aria-pressed={overdue} onClick={() => setOverdue((b) => !b)} className={cn(overdue && "border-late bg-late-wash text-late-ink")}>
          Past SLA
        </Button>
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => {
              setQ("");
              setStage("all");
              setStatus("all");
              setBlocked(false);
              setOverdue(false);
            }}
          >
            Clear
          </Button>
        )}
        <div className="ml-auto flex items-center gap-1 text-[13px] text-ink-3">
          <FunnelSimpleIcon className="size-4" /> Sort
          {SORTS.map(([k, l]) => (
            <button key={k} onClick={() => setSort(k)} className={cn("rounded px-1.5 py-0.5", sort === k ? "bg-ink/8 font-medium text-ink" : "hover:text-ink")}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className={cn("sheet mt-4 overflow-hidden transition-opacity", isFetching && !isLoading && "opacity-70")}>
        <div className="caps hidden grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)_5rem] gap-4 border-b border-rule bg-sheet-2 px-5 py-2.5 lg:grid">
          <span>File</span>
          <span>Route &amp; position</span>
          <span>Time at stage</span>
          <span>With</span>
          <span>Stage due</span>
          <span className="text-right">Risk</span>
        </div>
        {isLoading ? (
          <Loading rows={4} className="p-4" />
        ) : !data?.items.length ? (
          <Empty title="Nothing in this drawer.">No application matches these filters.</Empty>
        ) : (
          <ul className="divide-y divide-rule">
            {data.items.map((a) => (
              <li key={a.id}>
                <Link
                  href={`${caseBase}/${a.id}`}
                  className="group grid gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-sheet-2 lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.8fr)_5rem] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold text-ink group-hover:underline">{a.institution.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-3">
                      {a.appNo} · {a.applicationType.name}
                      {showRegion && <> · {a.region.name}</>}
                    </div>
                    {a.topBlocker && (
                      <div className="mt-1.5">
                        <BlockerLine blocker={a.topBlocker} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <RouteChip code={a.route.code} name={a.route.name} />
                    <StageTimeline
                      routeCode={a.route.code}
                      stages={a.route.stages}
                      current={a.currentStage}
                      status={a.status}
                      blocked={a.openBlockers.blocking > 0}
                      size="sm"
                      className="mt-2 max-w-[200px]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-start lg:gap-1">
                    {a.currentStage && a.status !== "RETURNED" ? (
                      <span className="text-[13px] text-ink">
                        {STAGE_LABEL[a.currentStage]} · <span className="num font-medium">{a.daysInStage}d</span>
                        <span className="text-ink-3"> / {a.slaDays}d</span>
                      </span>
                    ) : (
                      <span className="text-[13px] text-ink-2">{STATUS_LABEL[a.status]}</span>
                    )}
                    <StatusMark status={a.status} daysInStage={a.daysInStage} slaDays={a.slaDays} />
                  </div>
                  <div className="flex items-center gap-2 text-[13px] text-ink-2">
                    {a.status === "RETURNED" ? (
                      <span>Institution</span>
                    ) : a.assignedTo ? (
                      <>
                        <Avatar name={a.assignedTo.name} size={24} />
                        <span className="truncate">{a.assignedTo.name}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </div>
                  <div className="text-[13px]">
                    {a.stageDueAt ? (
                      <>
                        <span className="text-ink">{fmtShort(a.stageDueAt)}</span>
                        <span className={cn("block text-[12px]", a.stageDueAt < now ? "text-crit-ink" : "text-ink-3")}>{relDays(a.stageDueAt, now)}</span>
                      </>
                    ) : (
                      <span className="text-ink-3">—</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 lg:justify-end">
                    <span className="text-[12px] text-ink-3 lg:hidden">Delay risk</span>
                    <RiskBar score={a.riskScore} band={a.riskBand} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {data && (
        <p className="mt-3 text-[12px] text-ink-3">
          {data.items.length} of {data.total} files · ageing is measured against each stage&apos;s SLA · delay risk is rule-based; open a file to see each point
        </p>
      )}
    </div>
  );
}

