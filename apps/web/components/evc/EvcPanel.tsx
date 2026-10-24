"use client";

import { BinocularsIcon, CalendarPlusIcon, NotePencilIcon, UsersThreeIcon } from "@phosphor-icons/react/dist/ssr";
import { DOC_TYPE_LABEL, EVC_LABEL, istDate, type DocumentRecord, type EvcRecommendation, type EvcVisit } from "@flowpilot/shared";
import { useState } from "react";
import { Avatar, LevelTag } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "@/lib/auth";
import { addDays, fmtDate, relDays, type Level } from "@/lib/format";
import { useCompleteVisit, useScheduleEvc } from "@/lib/hooks/actions";
import { useEvcMembers } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const STATUS_LEVEL: Record<EvcVisit["status"], Level> = { QUEUED: "watch", SCHEDULED: "ok", COMPLETED: "ok", OVERDUE: "crit" };

const REC_LABEL: Record<EvcRecommendation, string> = {
  RECOMMEND: "Recommend approval",
  RECOMMEND_WITH_CONDITIONS: "Recommend with conditions",
  NOT_RECOMMENDED: "Do not recommend",
};

export function ScheduleForm({ visit }: { visit: EvcVisit }) {
  const now = useNow();
  const schedule = useScheduleEvc(visit.applicationId);
  const members = useEvcMembers();
  const [date, setDate] = useState(addDays(now, 7));
  const [panel, setPanel] = useState<string[]>([]);
  const toggle = (name: string) => setPanel((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  const short = Math.max(0, 3 - panel.length);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        schedule.mutate({ scheduledOn: date, members: panel });
      }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <div className="caps">Panel (at least three)</div>
        <span className={cn("text-[12px] font-medium", short ? "text-watch-ink" : "text-ok-ink")}>{panel.length} picked</span>
      </div>
      {/* only registered EVC members: each one signs in later to file the visit report */}
      <div className="flex flex-wrap gap-1.5">
        {members.data?.map((m) => (
          <button
            type="button"
            key={m.id}
            onClick={() => toggle(m.name)}
            aria-pressed={panel.includes(m.name)}
            className={cn("rounded-full border px-2.5 py-1 text-[12px] transition-colors", panel.includes(m.name) ? "border-ink bg-ink text-sheet" : "border-rule-2 text-ink-2 hover:border-ink-3")}
          >
            {m.name}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-ink-3">Tap names to pick them. Someone missing from the list must first be added as an EVC member by the workflow administrator.</p>
      <label className="flex items-center gap-2 text-[13px] text-ink-2">
        Visit on
        <Input type="date" value={date} min={istDate(now)} onChange={(e) => setDate(e.target.value)} className="w-auto" />
      </label>
      <Button type="submit" className="w-full" disabled={panel.length < 3 || schedule.isPending}>
        <CalendarPlusIcon /> Confirm visit and notify the panel
      </Button>
      {short > 0 && (
        <p className="text-center text-[12.5px] text-watch-ink">
          Pick {short} more panel member{short > 1 ? "s" : ""} to confirm the visit.
        </p>
      )}
    </form>
  );
}

export function ReportForm({ visit }: { visit: EvcVisit }) {
  const complete = useCompleteVisit(visit.id);
  const [rec, setRec] = useState<EvcRecommendation>("RECOMMEND");
  const [summary, setSummary] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        complete.mutate({ recommendation: rec, summary });
      }}
    >
      <Select value={rec} onValueChange={(v) => setRec(v as EvcRecommendation)}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(Object.keys(REC_LABEL) as EvcRecommendation[]).map((r) => (
            <SelectItem key={r} value={r}>
              {REC_LABEL[r]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What did the committee see? Labs, faculty, buildings, anything missing." />
      <Button type="submit" className="w-full" disabled={summary.trim().length < 20 || complete.isPending}>
        <NotePencilIcon /> File the visit report
      </Button>
    </form>
  );
}

/** The EVC part of a case: queue → scheduled → report filed. */
export function EvcPanel({ visit, canSchedule, canReport, toInspect = [] }: { visit: EvcVisit; canSchedule: boolean; canReport: boolean; toInspect?: DocumentRecord[] }) {
  const now = useNow();
  return (
    <div className="space-y-4">
      {toInspect.length > 0 && (
        <div className="rounded-[4px] border border-blue/30 bg-blue-wash/50 px-4 py-3 text-[13px]">
          <div className="caps mb-1.5 inline-flex items-center gap-1.5 !text-blue-deep">
            <BinocularsIcon weight="bold" className="size-3.5" /> Check on site at this visit
          </div>
          <ul className="space-y-1">
            {toInspect.map((d) => (
              <li key={d.id} className="text-ink-2">
                <b className="text-ink">{DOC_TYPE_LABEL[d.docType]}</b>: {d.referral?.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px]">
        <LevelTag level={STATUS_LEVEL[visit.status]}>{EVC_LABEL[visit.status]}</LevelTag>
        <span className="text-ink-2">
          In queue since <b className="text-ink">{fmtDate(visit.queuedAt)}</b>
        </span>
        {visit.status !== "COMPLETED" && !visit.scheduledOn && (
          <span className={cn(visit.dueBy < now ? "text-crit-ink" : "text-ink-2")}>
            schedule by {fmtDate(visit.dueBy)} ({relDays(visit.dueBy, now)})
          </span>
        )}
        {visit.scheduledOn && (
          <span className="text-ink-2">
            Visit <b className="text-ink">{fmtDate(visit.scheduledOn)}</b> ({relDays(visit.scheduledOn, now)})
          </span>
        )}
      </div>
      {visit.members.length > 0 && (
        <div className="flex items-center gap-2">
          <UsersThreeIcon className="size-4 text-ink-3" />
          <div className="flex -space-x-1.5">
            {visit.members.map((m) => (
              <Avatar key={m} name={m} size={24} className="ring-2 ring-sheet" />
            ))}
          </div>
          <span className="text-[12px] text-ink-2">{visit.members.join(", ")}</span>
        </div>
      )}
      {visit.report && (
        <blockquote className="rounded-[4px] border-l-[3px] border-blue bg-blue-wash/50 px-4 py-3 text-[14px]">
          <div className="caps mb-1 !text-blue-deep">{REC_LABEL[visit.report.recommendation]}</div>
          <p className="text-ink">{visit.report.summary}</p>
        </blockquote>
      )}
      {canSchedule && <ScheduleForm visit={visit} />}
      {canReport && (visit.scheduledOn && visit.scheduledOn > istDate(now) ? <p className="text-[13px] text-ink-3">You can file the report once the visit has happened.</p> : <ReportForm visit={visit} />)}
    </div>
  );
}
