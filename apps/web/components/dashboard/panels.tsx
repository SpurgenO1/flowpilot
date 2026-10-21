"use client";

import { SirenIcon } from "@phosphor-icons/react/dist/ssr";
import { ROLE_LABEL, STAGE_LABEL, type ApplicationSummary } from "@flowpilot/shared";
import Link from "next/link";
import { RiskBar } from "@/components/applications/RiskMeter";
import { RULE_ICON } from "@/components/blockers/BlockerCard";
import { Empty, Loading, SectionHead } from "@/components/paper/marks";
import { useNow } from "@/lib/auth";
import { fmtShort, relDays } from "@/lib/format";
import { useApplications, useEscalations, usePendency, useWorkload } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { AgeingBars, AgeingLegend, ChartCard, Heatmap, WorkloadBars } from "./charts";

export function PendencyCharts({ highlight }: { highlight?: string }) {
  const { data } = usePendency();
  if (!data) return <Loading rows={2} />;
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <ChartCard
        className="lg:col-span-7"
        kicker="Bottlenecks"
        title="Pending files by region and stage"
        table={{ columns: ["Region", ...data.stages.map((s) => STAGE_LABEL[s])], rows: data.regions.map((r) => [r.region.name, ...r.counts]) }}
      >
        <Heatmap pendency={data} highlight={highlight} />
      </ChartCard>
      <ChartCard
        className="lg:col-span-5"
        kicker="Colour-coded ageing"
        title="How long files have sat at each stage"
        legend={<AgeingLegend />}
        table={{ columns: ["Stage", "On track", "Nearing", "Past SLA", "Past 2×"], rows: data.ageing.map((a) => [STAGE_LABEL[a.stage], a.ok, a.watch, a.late, a.crit]) }}
      >
        <AgeingBars ageing={data.ageing} />
      </ChartCard>
    </div>
  );
}

export function WorkloadCard({ className }: { className?: string }) {
  const { data } = useWorkload();
  if (!data) return <Loading rows={1} className={className} />;
  const above = data.officers.filter((o) => o.role === "SCRUTINY_OFFICER" && o.ratio > 1.25).length;
  return (
    <ChartCard
      className={className}
      kicker="Officer workload"
      title="Open cases per officer"
      note={above ? `${above} officer${above > 1 ? "s are" : " is"} well above the team average. Reassign before the SLA does it for you.` : "Work is spread evenly."}
      table={{ columns: ["Officer", "Open", "Past SLA", "× average"], rows: data.officers.map((o) => [o.user.name, o.open, o.overdue, o.ratio]) }}
    >
      <WorkloadBars workload={data} />
    </ChartCard>
  );
}

/** Stuck files with the blocker sentence, sorted by delay risk. */
export function AttentionList({ caseBase, mine = false, limit = 8 }: { caseBase: string; mine?: boolean; limit?: number }) {
  const { data, isLoading } = useApplications({ mine, sort: "-risk" });
  const items = (data?.items ?? []).filter((a) => a.topBlocker).slice(0, limit);
  if (isLoading) return <Loading rows={3} />;
  if (!items.length) return <div className="sheet"><Empty title="Nothing is stuck.">Every file in your scope is moving.</Empty></div>;
  return (
    <ul className="sheet divide-y divide-rule overflow-hidden">
      {items.map((a) => (
        <AttentionRow key={a.id} a={a} caseBase={caseBase} />
      ))}
    </ul>
  );
}

function AttentionRow({ a, caseBase }: { a: ApplicationSummary; caseBase: string }) {
  const b = a.topBlocker!;
  const Icon = RULE_ICON[b.ruleCode];
  const blocking = b.severity === "BLOCKING";
  return (
    <li>
      <Link href={`${caseBase}/${a.id}`} className="group grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-sheet-2 md:grid-cols-[auto_1fr_auto]">
        <span className={cn("mt-0.5 flex h-8 w-8 items-center justify-center rounded-full", blocking ? "bg-tape-wash text-tape" : "bg-manila text-manila-ink")}>
          <Icon weight="bold" className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[14px] font-semibold text-ink group-hover:underline">{a.institution.name}</span>
            <span className="font-mono text-[11px] text-ink-3">
              {a.appNo} · {a.region.name}
            </span>
          </div>
          <p className="mt-0.5 text-[14px] text-ink-2">{b.explanation.replace(/\.$/, "")}.</p>
          <p className="mt-1.5 text-[13px]">
            <span className="text-ink-3">Responsible </span>
            <span className="font-medium text-ink">{ROLE_LABEL[b.responsibleRole]}</span>
            {b.responsibleName && <span className="text-ink-2"> · {b.responsibleName}</span>}
            <span className="text-ink-3"> · Next </span>
            <span className="text-ink">{b.nextAction}</span>
          </p>
          {a.openBlockers.blocking + a.openBlockers.warning > 1 && (
            <p className="mt-1 text-[12px] text-ink-3">+{a.openBlockers.blocking + a.openBlockers.warning - 1} more on the file</p>
          )}
        </div>
        <div className="col-start-2 mt-2 flex items-center gap-3 md:col-start-3 md:mt-0 md:flex-col md:items-end md:gap-1.5">
          <RiskBar score={a.riskScore} band={a.riskBand} />
          <span className="text-[11px] text-ink-3">{a.riskBand.toLowerCase()} delay risk</span>
        </div>
      </Link>
    </li>
  );
}

/** Open escalations, highest level first. */
export function EscalationList({ caseBase, limit }: { caseBase: string; limit?: number }) {
  const now = useNow();
  const { data, isLoading } = useEscalations();
  if (isLoading) return <Loading rows={3} />;
  const items = (data ?? []).slice(0, limit);
  if (!items.length) return <div className="sheet"><Empty title="No open escalations." /></div>;
  return (
    <ul className="sheet divide-y divide-rule">
      {items.map((e) => {
        const row = (
          <div className="flex items-start gap-3 px-5 py-3">
            <span className={cn("mt-0.5 flex h-7 min-w-9 items-center justify-center rounded-[4px] font-mono text-[12px] font-semibold", e.level >= 3 ? "bg-crit text-white" : e.level === 2 ? "bg-tape-wash text-tape" : "bg-sheet-2 text-ink-2")}>
              L{e.level}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] text-ink">{e.subject}</div>
              <div className="text-[12px] text-ink-3">
                {e.reason} · to {e.escalatedTo.name} · {fmtShort(e.createdAt)} ({relDays(e.createdAt, now)})
              </div>
            </div>
            <SirenIcon className={cn("mt-1 size-4 shrink-0", e.level >= 2 ? "text-tape" : "text-ink-3")} />
          </div>
        );
        return (
          <li key={e.id} className="hover:bg-sheet-2">
            {e.applicationId ? <Link href={`${caseBase}/${e.applicationId}`}>{row}</Link> : row}
          </li>
        );
      })}
    </ul>
  );
}

export function DashboardSection({ kicker, title, action, children }: { kicker: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <SectionHead kicker={kicker} title={title} action={action} />
      <div className="mt-4">{children}</div>
    </section>
  );
}
