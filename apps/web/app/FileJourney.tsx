"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Step {
  key: string;
  title: string;
  short: string;
  body: string;
  example: ReactNode;
}

const STEPS: Step[] = [
  {
    key: "submit",
    title: "Submission",
    short: "OCR reads the dates",
    body: "The institution submits its application and documents. FlowPilot records the type, region and deadlines, and the AI service reads the details officers usually re-type, such as lease expiry dates. Nothing it reads counts until an officer confirms it.",
    example: (
      <div className="space-y-2 text-[13px]">
        <div className="caps">land_lease_deed.pdf</div>
        {[
          ["Lessor", "Registered Educational Trust", "97%"],
          ["Survey no.", "214/3B", "91%"],
          ["Valid till", "31 Mar 2041", "96%"],
        ].map(([k, v, c]) => (
          <div key={k} className="flex items-center justify-between gap-3 border-b border-dashed border-rule pb-1.5">
            <span className="text-ink-3">{k}</span>
            <span className="font-mono text-ink">{v}</span>
            <span className="font-mono text-[11px] text-ink-3">{c}</span>
          </div>
        ))}
        <div className="pt-1 text-[12px] text-watch-ink">Extracted, needs verification</div>
      </div>
    ),
  },
  {
    key: "route",
    title: "Routing",
    short: "APH rules pick the route",
    body: "The application type decides the route: Only Scrutiny, Scrutiny + EVC, EVC + SAC/SHC, or Only EVC. Routes are data in the database, versioned, and edited by the admin without a developer.",
    example: (
      <div className="text-[13px]">
        <div className="caps mb-2">application_types</div>
        <p className="leading-relaxed text-ink-2">
          <b className="text-ink">Increase in Intake</b> → <b className="text-ink">Scrutiny + EVC</b> (v3)
        </p>
        <p className="mt-1 text-ink-2">Scrutiny 15d → EVC 30d → Decision 7d</p>
      </div>
    ),
  },
  {
    key: "check",
    title: "Checks",
    short: "Nothing moves on a missing paper",
    body: "Before any stage change the workflow engine runs the blocker rules: open deficiencies, overdue undertakings, expired documents. A BLOCKING result holds the case; a WARNING just says so.",
    example: (
      <ul className="space-y-1.5 text-[13px]">
        <li className="text-ok-ink">✓ Faculty undertaking verified</li>
        <li className="text-ok-ink">✓ Lease valid till 2041</li>
        <li className="text-late-ink">! Lease expires in 23 days (warning)</li>
        <li className="font-medium text-tape">✗ Fire NOC undertaking overdue: move held</li>
      </ul>
    ),
  },
  {
    key: "blocker",
    title: "Blocker detection",
    short: "What, why, who, next",
    body: "Instead of “pending”, every stuck case carries a sentence: what is holding it, who has to act, and what they need to do. Delay risk is plain arithmetic that anyone can check.",
    example: (
      <div className="text-[13px] leading-relaxed">
        <span className="caps !text-tape">Blocked · undertaking overdue</span>
        <p className="display mt-1 text-[16px] text-ink">“Renew the Fire NOC” undertaking overdue by 12 days.</p>
        <p className="mt-1 text-ink-2">
          Responsible: <b className="text-ink">Institution</b> · Next: <b className="text-ink">upload evidence</b>
        </p>
      </div>
    ),
  },
  {
    key: "alert",
    title: "Alerts & escalation",
    short: "Officer → RD → Bureau Head",
    body: "The worker checks every deadline each hour. It reminds before the due date, then escalates level by level: assignee and supervisor, then the Regional Director, then the Bureau Head. Each rung is logged, and none is sent twice.",
    example: (
      <ol className="space-y-1.5 text-[13px]">
        {[
          ["before due", "Reminder (L0)"],
          ["due date", "Assignee + supervisor (L1)"],
          ["+3 days", "Regional Director (L2)"],
          ["+7 days", "Bureau Head (L3)"],
        ].map(([w, who], i) => (
          <li key={w} className="flex items-center gap-3">
            <span className="w-16 font-mono text-[11px] text-ink-3">{w}</span>
            <span className={cn("h-2 w-2 rounded-full", i === 3 ? "bg-tape" : "bg-ink-3")} />
            <span className={cn(i === 3 ? "font-medium text-ink" : "text-ink-2")}>{who}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    key: "decide",
    title: "Decision",
    short: "Always a human, always logged",
    body: "The competent authority approves, approves with conditions, or rejects, with reasons. A conditional approval creates undertakings that compliance monitoring then tracks. Every action is hash-linked to the one before it.",
    example: (
      <div className="font-mono text-[12px] text-ink-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-sheet-2 px-1.5 py-0.5">#9c2e…41</span>
          <span className="text-ink-3">→</span>
          <span className="rounded bg-sheet-2 px-1.5 py-0.5">#a41f…07</span>
          <span className="text-ink-3">→</span>
          <span className="rounded bg-ok-wash px-1.5 py-0.5 text-ok-ink">#e803…bd</span>
        </div>
        <p className="mt-2 font-sans text-[13px] text-ink">Approved with conditions by the Bureau Head</p>
        <p className="font-sans text-[12px] text-ink-3">1 undertaking created · chain verified</p>
      </div>
    ),
  },
];

export function FileJourney() {
  const [active, setActive] = useState(3);
  const step = STEPS[active];
  return (
    <div>
      <ol className="relative grid grid-cols-6 gap-1" role="tablist" aria-label="How a file moves">
        <span aria-hidden className="absolute top-[13px] right-[8.33%] left-[8.33%] h-[4px] rounded bg-rule-2" />
        <span aria-hidden className="absolute top-[13px] left-[8.33%] h-[4px] rounded bg-ink transition-[width] duration-500" style={{ width: `${(active / (STEPS.length - 1)) * 83.33}%` }} />
        {STEPS.map((s, i) => (
          <li key={s.key} className="relative flex flex-col items-center text-center">
            <button role="tab" aria-selected={i === active} onClick={() => setActive(i)} className="group flex flex-col items-center outline-none">
              <span
                className={cn(
                  "relative z-10 flex h-[30px] w-[30px] items-center justify-center rounded-full border-[3px] font-mono text-[12px] font-semibold transition-all",
                  i < active && "border-ink bg-ink text-sheet",
                  i === active && "scale-110 border-tape bg-sheet text-tape ring-4 ring-tape/15",
                  i > active && "border-rule-2 bg-sheet text-ink-3 group-hover:border-ink-3",
                  "group-focus-visible:ring-4 group-focus-visible:ring-blue/30",
                )}
              >
                {i + 1}
              </span>
              <span className={cn("mt-3 hidden text-[13px] leading-tight sm:block md:text-[15px]", i === active ? "font-semibold text-ink" : "text-ink-2")}>{s.title}</span>
              <span className="mt-0.5 hidden text-[12px] text-ink-3 md:block">{s.short}</span>
            </button>
          </li>
        ))}
      </ol>
      <div key={step.key} className="animate-rise mt-10 grid gap-6 md:grid-cols-[1.1fr_1fr] md:gap-10" role="tabpanel">
        <div>
          <div className="caps">
            Step {active + 1} of {STEPS.length}
          </div>
          <h3 className="display mt-2 text-[1.75rem] leading-tight text-ink">{step.title}</h3>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{step.body}</p>
          <div className="mt-5 flex gap-2">
            <Button variant="outline" size="sm" disabled={active === 0} onClick={() => setActive((a) => Math.max(0, a - 1))}>
              ← Previous
            </Button>
            <Button size="sm" disabled={active === STEPS.length - 1} onClick={() => setActive((a) => Math.min(STEPS.length - 1, a + 1))}>
              Next step →
            </Button>
          </div>
        </div>
        <div className="ruled relative rounded-[4px] border border-rule py-5 pr-5 pl-16 shadow-paper">
          <span className="absolute top-5 left-4 font-mono text-[11px] text-tape/70">{String(active + 1).padStart(2, "0")}.</span>
          {step.example}
        </div>
      </div>
    </div>
  );
}
