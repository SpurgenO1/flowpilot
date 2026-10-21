"use client";

import type { EvcVisit } from "@flowpilot/shared";
import Link from "next/link";
import { Empty, Loading } from "@/components/paper/marks";
import { useMe } from "@/lib/auth";
import { addDays, daysBetween, fmtShort, fmtWeekday } from "@/lib/format";
import { useEvcQueue } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";
import { EvcPanel } from "./EvcPanel";

function Calendar({ visits, now, caseBase }: { visits: EvcVisit[]; now: string; caseBase: string }) {
  const start = addDays(now, -2);
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  return (
    <section className="sheet overflow-hidden">
      <div className="flex items-center justify-between border-b border-rule px-5 py-3">
        <span className="caps">Visit calendar · next two weeks</span>
        <span className="text-[12px] text-ink-3">{visits.filter((v) => v.scheduledOn && days.includes(v.scheduledOn)).length} visits</span>
      </div>
      <div className="scrollbar-thin overflow-x-auto">
        <div className="grid min-w-[900px] grid-cols-[repeat(14,minmax(0,1fr))]">
          {days.map((d) => {
            const today = d === now.slice(0, 10);
            const weekend = ["Sat", "Sun"].includes(fmtWeekday(d));
            return (
              <div key={d} className={cn("min-h-[120px] border-r border-rule p-1.5 last:border-r-0", weekend && "bg-sheet-2/80", today && "bg-blue-wash/60")}>
                <div className={cn("mb-1.5 flex items-baseline gap-1 px-1", today ? "text-blue-deep" : "text-ink-3")}>
                  <span className="caps !text-[10px] !text-inherit">{fmtWeekday(d)}</span>
                  <span className={cn("text-[13px]", today && "font-semibold")}>{fmtShort(d).split(" ")[0]}</span>
                  {today && <span className="hand ml-auto text-[15px] !text-blue-deep">today</span>}
                </div>
                <div className="space-y-1">
                  {visits
                    .filter((v) => v.scheduledOn === d)
                    .map((v) => (
                      <Link
                        key={v.id}
                        href={`${caseBase}/${v.applicationId}`}
                        className={cn(
                          "block rounded-[3px] border-l-[3px] px-1.5 py-1 text-[11px] leading-tight",
                          v.status === "COMPLETED" ? "border-ok bg-ok-wash text-ok-ink" : "border-blue bg-blue-wash text-blue-deep hover:bg-[#d8e4f3]",
                        )}
                      >
                        <span className="block truncate font-medium">{v.institution.name}</span>
                        <span className="block truncate opacity-80">{v.institution.city}</span>
                      </Link>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function VisitCard({ v, caseBase, canSchedule, canReport }: { v: EvcVisit; caseBase: string; canSchedule: boolean; canReport: boolean }) {
  return (
    <li className="sheet p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`${caseBase}/${v.applicationId}`} className="text-[15px] font-semibold text-ink hover:underline">
            {v.institution.name}
          </Link>
          <div className="font-mono text-[11px] text-ink-3">
            {v.appNo} · {v.institution.city} · {v.region.name}
          </div>
        </div>
      </div>
      <EvcPanel visit={v} canSchedule={canSchedule && ["QUEUED", "OVERDUE"].includes(v.status)} canReport={canReport && v.status === "SCHEDULED"} />
    </li>
  );
}

/** Module C. Regional officers schedule visits; EVC members file reports. */
export function EvcBoard() {
  const me = useMe();
  const { data, isLoading } = useEvcQueue();
  const isRO = me.user.role === "REGIONAL_OFFICER";
  const isMember = me.user.role === "EVC_MEMBER";
  const caseBase = "/evc/applications";
  if (isLoading) return <Loading rows={4} className="mt-8" />;
  const visits = data ?? [];
  const now = me.now;

  const groups: [string, string, EvcVisit[]][] = isMember
    ? [
        ["Report due", "Visits that have happened and still need your report", visits.filter((v) => v.status === "SCHEDULED" && v.scheduledOn && v.scheduledOn <= now.slice(0, 10))],
        ["Coming up", "Your scheduled visits", visits.filter((v) => v.status === "SCHEDULED" && v.scheduledOn && v.scheduledOn > now.slice(0, 10))],
        ["Filed", "Reports you have submitted", visits.filter((v) => v.status === "COMPLETED")],
      ]
    : [
        ["Waiting for a panel", "Queued after preliminary processing. Schedule within the deadline or it escalates.", visits.filter((v) => ["QUEUED", "OVERDUE"].includes(v.status))],
        ["Scheduled", "Visits on the books", visits.filter((v) => v.status === "SCHEDULED")],
        ["Report filed", "Ready for you to forward the case", visits.filter((v) => v.status === "COMPLETED" && daysBetween(v.completedAt ?? now, now) <= 30)],
      ];

  return (
    <div className="mt-8 space-y-10">
      <Calendar visits={visits} now={now} caseBase={caseBase} />
      {groups.map(([title, sub, list]) => (
        <section key={title}>
          <h2 className="display text-[1.3rem] text-ink">
            {title} <span className="num font-sans text-[14px] text-ink-3">· {list.length}</span>
          </h2>
          <p className="text-[13px] text-ink-3">{sub}</p>
          {list.length === 0 ? (
            <div className="sheet mt-3">
              <Empty title="All clear here." />
            </div>
          ) : (
            <ul className="mt-3 grid gap-4 xl:grid-cols-2">
              {list
                .sort((a, b) => (a.scheduledOn ?? a.dueBy).localeCompare(b.scheduledOn ?? b.dueBy))
                .map((v) => (
                  <VisitCard key={v.id} v={v} caseBase={caseBase} canSchedule={isRO} canReport={isMember} />
                ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
