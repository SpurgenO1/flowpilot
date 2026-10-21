import { cn } from "@/lib/utils";

const RUNGS = [
  { level: "Reminder", who: "Officer or institution", when: "Before the due date (documents: 90, 60, 30 days)", channels: "In-app · Email" },
  { level: "Level 1", who: "Assignee + supervisor", when: "Due date passed", channels: "In-app · Email · SMS" },
  { level: "Level 2", who: "Regional Director", when: "3 days after due", channels: "In-app · Email · SMS" },
  { level: "Level 3", who: "Bureau Head", when: "7 days after due", channels: "In-app · Email · SMS" },
];

/** The default ladder (blueprint §Notifications). Admins change the days in SLA rules. */
export function EscalationLadder() {
  return (
    <div>
    <div className="grid gap-3 pt-6 md:grid-cols-4 md:items-end">
      {RUNGS.map((r, i) => (
        <div key={r.level} className="md:pb-[var(--rise)]" style={{ "--rise": `${i * 24}px` } as React.CSSProperties}>
          <div className={cn("sheet border-t-[3px] p-4", i === 0 ? "border-t-rule-2" : i === 3 ? "border-t-crit" : i === 2 ? "border-t-tape" : "border-t-ink")}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-[12px] font-semibold text-ink-3">{r.level}</span>
              <span className="text-right text-[12px] text-ink-3">{r.when}</span>
            </div>
            <div className="display mt-2 text-[1.15rem] text-ink">{r.who}</div>
            <div className="mt-1 text-[12px] text-ink-2">{r.channels}</div>
          </div>
        </div>
      ))}
    </div>
    <p className="mt-3 text-[12px] text-ink-3">These are the default timings. The admin can change them per item type, and changes apply to every open item at the next deadline check.</p>
    </div>
  );
}
