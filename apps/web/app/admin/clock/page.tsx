"use client";

import { ArrowCounterClockwiseIcon, ClockClockwiseIcon, FastForwardIcon } from "@phosphor-icons/react/dist/ssr";
import { Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { fmtDate, fmtTime, fmtWeekday } from "@/lib/format";
import { useAdvanceClock, useResetDemo } from "@/lib/hooks/actions";
import { useClock } from "@/lib/hooks/queries";

/** Demo time travel (modules/clock): move the clock, the deadline job runs immediately. */
export default function Clock() {
  const { data } = useClock();
  const advance = useAdvanceClock();
  const reset = useResetDemo();
  if (!data) return <Loading rows={3} />;
  const job = data.lastJob;
  return (
    <div className="space-y-8">
      <PageHeader
        kicker="ClockService.now() = real time + clock_offset_days"
        title="Demo clock"
        lede="Move time forward to show reminders, overdue alerts and escalations live. Every screen reads the same clock, so the whole system jumps together."
      />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="sheet p-6">
          <div className="caps">System date</div>
          <div className="display mt-2 text-[2.4rem] leading-none text-ink">
            {fmtWeekday(data.now)}, {fmtDate(data.now)}
          </div>
          <div className="mt-2 font-mono text-[13px] text-ink-3">
            {fmtTime(data.now)} UTC · offset {data.offsetDays >= 0 ? "+" : ""}
            {data.offsetDays} day{Math.abs(data.offsetDays) === 1 ? "" : "s"}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            {[1, 7, 30].map((d) => (
              <Button key={d} size="lg" variant={d === 7 ? "default" : "outline"} disabled={advance.isPending} onClick={() => advance.mutate(d)}>
                <FastForwardIcon /> Advance {d} day{d > 1 ? "s" : ""}
              </Button>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-ink-2">
            <span className="hand text-[19px]">Demo step 5:</span> advance 7 days, then open the Regional Director&apos;s bell or Mailpit at <span className="font-mono">localhost:8025</span>.
          </p>
        </section>
        <section className="sheet p-6">
          <div className="caps flex items-center gap-1.5">
            <ClockClockwiseIcon className="size-3.5" /> Last deadline job
          </div>
          {job ? (
            <>
              <div className="mt-1 font-mono text-[12px] text-ink-3">
                {fmtDate(job.ranAt)} {fmtTime(job.ranAt)}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-4">
                {[
                  ["Reminders", job.remindersSent],
                  ["Escalations raised", job.escalationsRaised],
                  ["Notifications sent", job.notificationsSent],
                  ["Blockers opened / cleared", `${job.blockersOpened} / ${job.blockersCleared}`],
                ].map(([k, v]) => (
                  <div key={k as string}>
                    <dt className="text-[12px] text-ink-3">{k}</dt>
                    <dd className="text-[1.6rem] leading-tight font-semibold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : (
            <p className="mt-3 text-[13px] text-ink-3">Not run yet.</p>
          )}
          <div className="mt-6 border-t border-rule pt-4">
            <Button variant="ghost" size="sm" onClick={() => reset.mutate()} disabled={reset.isPending}>
              <ArrowCounterClockwiseIcon /> Rebuild demo data
            </Button>
            <p className="mt-1 text-[11px] text-ink-3">Mock API only: resets the clock and reseeds, so every rehearsal starts the same way.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
