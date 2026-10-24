import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import type { Blocker } from "@flowpilot/shared";
import Link from "next/link";
import { StageTimeline } from "@/components/applications/StageTimeline";
import { BlockerCard } from "@/components/blockers/BlockerCard";
import { Logo } from "@/components/brand/Logo";
import { PencilArrow, Stamp, Underline } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { FileJourney } from "./FileJourney";

const MODULES = [
  { letter: "A", title: "Workflow automation", points: ["APH routes stored as versioned data", "Automatic stage movement with prerequisite checks", "Return for deficiency with recorded reasons", "React Flow builder for stages and timelines"] },
  { letter: "B", title: "Dashboard & pendency", points: ["Role-based dashboards, scoped by region", "Colour-coded ageing against each stage's SLA", "Region × stage bottleneck heatmap", "Officer workload against the team average"] },
  { letter: "C", title: "EVC scheduling", points: ["Cases join the EVC queue automatically", "Panel and visit date, tracked to the report", "Reminders and escalation for late scheduling"] },
  { letter: "D", title: "Undertaking tracking", points: ["Created by every conditional approval", "Online evidence upload by the institution", "Officer verification or rejection with reasons", "Overdue escalation and a compliance score"] },
  { letter: "E", title: "Document validity", points: ["Lease and certificate expiry tracking", "OCR reads the expiry date; officer confirms", "Reminders at 90, 60 and 30 days", "Renewals verified and linked to the original"] },
  { letter: "F", title: "Alerts, reports & audit", points: ["Email, SMS and in-app notifications", "Three-level escalation ladder", "CSV / PDF reports for six views", "SHA-256 hash-chained audit trail"] },
];

const USPS = [
  { title: "Explainable blocker detection", body: "Seven small rules say why a case is stuck, who is responsible and what to do next, instead of a bare “pending”." },
  { title: "Rules live in the database", body: "Routes, stage order, SLA days, reminder days, escalation levels and score weights are configuration. The APH changes; the code doesn't." },
  { title: "Delay risk you can audit", body: "40 × ageing + 20 × workload + 20 × blocker + 20 × regional delay. Every point is shown on screen." },
  { title: "Institution compliance score", body: "Starts at 100, loses points per overdue undertaking, expired document and late submission. Green, amber or red." },
  { title: "Tamper-evident audit trail", body: "Each row's hash covers the row before it. Edit one in the database and verify points to it." },
  { title: "AI that waits for a human", body: "OCR, classification and case summaries cut the typing. Everything extracted is marked “needs verification” until an official confirms it." },
];

const STACK = [
  ["Repo", "pnpm workspaces + Turborepo"],
  ["Frontend", "Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Recharts, React Flow"],
  ["Backend", "NestJS modular monolith, Prisma, PostgreSQL 16"],
  ["Jobs", "Redis + BullMQ worker: reminders, deadlines, escalations"],
  ["Files", "MinIO (S3-compatible), signed URLs only"],
  ["Real-time", "Socket.IO"],
  ["AI service", "FastAPI + PaddleOCR (Tesseract fallback) + LLM"],
  ["Shared", "Zod schemas and enums used by web and API"],
  ["Run", "Docker Compose + Nginx, one command"],
];

const DEMO = [
  "Institution submits; it auto-routes to Scrutiny + EVC",
  "Switch roles: officer queue, regional pendency, national view",
  "Officer returns with a reason; institution resubmits to the same stage",
  "A stuck case explains what, why, who and next",
  "Advance the clock 7 days: EVC delay alert, then escalation",
  "Lease expiring: renewal uploaded, OCR reads the date, officer verifies",
  "An undertaking passes its date; the score turns red",
  "Admin changes an SLA rule; deadlines move instantly",
  "Edit an audit row; verify flags it",
];

const EXAMPLE: Blocker = {
  id: "example",
  ruleCode: "UNDERTAKING_OVERDUE",
  severity: "BLOCKING",
  explanation: "“Renew the Fire NOC before it lapses” undertaking overdue by 12 days",
  responsibleRole: "INSTITUTION",
  responsibleName: "Kaveri College of Engineering",
  nextAction: "Upload evidence for the undertaking",
  entityType: "UNDERTAKING",
  entityId: "example",
  applicationId: null,
  appNo: null,
  raisedAt: "2026-10-09T08:00:00.000Z",
  clearedAt: null,
  evidence: [{ label: "Undertaking", detail: "“Renew the Fire NOC before it lapses”, due 27 Sep 2026", documentId: null }],
};

function HeroDesk() {
  return (
    <div className="relative mx-auto w-full max-w-[520px] pt-6 pb-10 lg:pt-2">
      <div className="relative rotate-[1.5deg] rounded-[6px] bg-manila p-1.5 shadow-lift">
        <div className="absolute -top-6 left-6 rounded-t-[6px] bg-manila px-4 pt-1.5 pb-1 font-mono text-[11px] text-manila-ink">APP-26-SR-01442</div>
        <div className="rounded-[4px] border border-manila-2 bg-[#efe5cc] px-5 pt-5 pb-6">
          <div className="caps !text-manila-ink">File cover · Southern Region</div>
          <div className="display mt-1.5 text-[1.45rem] leading-tight text-ink">Kaveri College of Engineering</div>
          <div className="mt-0.5 text-[13px] text-ink-2">Increase in Intake · B.E. 120 → 180 · Tiruchirappalli</div>
          <div className="mt-6">
            <StageTimeline routeCode="SCRUTINY_EVC" stages={["SCRUTINY", "EVC", "DECISION"]} current="SCRUTINY" status="IN_STAGE" blocked note="27 of 15 days" />
          </div>
          <Stamp className="absolute -top-4 right-3 bg-[#efe5cc] sm:top-5 sm:right-5 sm:bg-transparent" tilt={8}>
            Escalated · L3
          </Stamp>
        </div>
      </div>
      <div className="relative z-10 -mt-6 ml-auto w-[88%] -rotate-[1.2deg] sm:-mt-4">
        <BlockerCard blocker={EXAMPLE} />
      </div>
      <div className="pointer-events-none absolute -bottom-2 -left-2 hidden items-end gap-1 sm:flex lg:-left-24" aria-hidden>
        <span className="hand -rotate-3 text-[22px]">
          12 days late, and
          <br />
          now everyone knows why
        </span>
        <PencilArrow className="mb-6 h-9 w-12 -scale-y-100 rotate-[-20deg]" />
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="overflow-x-clip">
      <div className="border-b border-manila-2 bg-manila">
        <p className="caps mx-auto max-w-[1200px] px-4 py-2 text-center !text-manila-ink md:px-8">Smart India Hackathon · Problem statement SIH26262 · AICTE Regulation Bureau</p>
      </div>

      <header className="mx-auto flex h-[72px] max-w-[1200px] items-center gap-8 px-4 md:px-8">
        <Link href="/">
          <Logo />
        </Link>
        <nav className="hidden gap-6 text-[14px] text-ink-2 md:flex" aria-label="Sections">
          <a href="#how" className="hover:text-ink">How it works</a>
          <a href="#modules" className="hover:text-ink">Modules</a>
          <a href="#different" className="hover:text-ink">What&apos;s different</a>
          <a href="#stack" className="hover:text-ink">Stack</a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button asChild>
            <Link href="/login">Open the demo</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pt-10 pb-20 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
        <div className="animate-rise">
          <div className="caps">Approval workflow · Compliance · Alerts</div>
          <h1 className="display mt-5 text-[2.9rem] leading-[1.02] font-medium text-ink sm:text-[3.6rem] lg:text-[4.1rem]">
            Cut the{" "}
            <span className="relative inline-block">
              red tape.
              <Underline className="-bottom-1.5 left-0 h-3 w-full" />
            </span>
            <br />
            <span className="italic" style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1' }}>
              Keep
            </span>{" "}
            the scrutiny.
          </h1>
          <p className="mt-7 max-w-[34rem] text-[17px] leading-relaxed text-ink-2">
            FlowPilot turns the Approval Process Handbook into routes a computer can follow and keeps watch over every undertaking and expiry date. When a file stops moving, it says <em className="font-medium text-ink not-italic">why</em>,{" "}
            <em className="font-medium text-ink not-italic">whose move it is</em> and <em className="font-medium text-ink not-italic">what happens next</em>.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/login">
                Try a role <ArrowRightIcon weight="bold" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#how">Follow one file</a>
            </Button>
          </div>
          <p className="mt-8 max-w-md border-l-2 border-tape pl-4 text-[14px] leading-relaxed text-ink-2">
            Humans make decisions. The engine routes, checks and alerts; approve, return and reject always need an authorised official&apos;s click.
          </p>
        </div>
        <HeroDesk />
      </section>

      <section className="border-y border-rule bg-sheet">
        <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-8 md:py-20">
          <p className="display max-w-4xl text-[1.7rem] leading-snug text-ink md:text-[2.2rem]">
            Today a file&apos;s status says <span className="font-mono text-[0.8em] text-ink-3">“pending”</span>. Pending <span className="marker">with whom</span>? <span className="marker">Since when</span>?{" "}
            <span className="marker">Waiting for what</span>? Somebody finds out by phoning around.
          </p>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 py-20 md:px-8">
        <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="caps">How it works</div>
            <h2 className="display mt-2 text-[2.2rem] leading-tight text-ink md:text-[2.6rem]">Follow one file through</h2>
          </div>
          <p className="max-w-sm text-[14px] text-ink-2">Kaveri College asked to raise its intake. Click a station to see what FlowPilot did at each step.</p>
        </div>
        <FileJourney />
      </section>

      <section id="modules" className="scroll-mt-8 border-t border-rule bg-sheet-2">
        <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-8">
          <div className="caps">Key features</div>
          <h2 className="display mt-2 max-w-2xl text-[2.2rem] leading-tight text-ink md:text-[2.6rem]">Six modules, one for each part of the problem statement</h2>
          <div className="mt-12 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {MODULES.map((m) => (
              <article key={m.letter} className="relative pt-5">
                <span className="absolute top-0 left-4 rounded-t-[5px] bg-manila px-3 pt-1 pb-1.5 font-mono text-[12px] font-semibold text-manila-ink">Part {m.letter}</span>
                <div className="sheet relative h-full p-6 pt-5">
                  <h3 className="display text-[1.3rem] text-ink">{m.title}</h3>
                  <ul className="mt-4 space-y-2 text-[14px] text-ink-2">
                    {m.points.map((p) => (
                      <li key={p} className="flex gap-2.5">
                        <span className="mt-[9px] h-px w-3 shrink-0 bg-ink-3" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="different" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 py-20 md:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="lg:sticky lg:top-10 lg:self-start">
            <div className="caps">What&apos;s different</div>
            <h2 className="display mt-2 text-[2.2rem] leading-tight text-ink md:text-[2.6rem]">Not another tracker that says “pending”</h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink-2">
              Adapted from risk-based monitoring at Australia&apos;s TEQSA and the UK&apos;s Office for Students, and digital file flow from NIC eOffice, applied to AICTE&apos;s own routes and rules.
            </p>
          </div>
          <ol className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
            {USPS.map((u, i) => (
              <li key={u.title} className="border-t border-ink pt-4">
                <span className="display text-[2rem] leading-none text-tape italic">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-3 text-[16px] font-semibold text-ink">{u.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{u.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-ink text-sheet">
        <div className="mx-auto max-w-[1200px] px-4 py-20 md:px-8">
          <h2 className="display max-w-3xl text-[2.2rem] leading-tight md:text-[2.8rem]">
            Automation moves the file.
            <br />
            <span className="text-[#f0b9a8] italic">People make the call.</span>
          </h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              ["FlowPilot does", ["Routing by APH rules", "Checks before every stage move", "Reminders, escalation, reports", "Keeping the audit chain"]],
              ["Officials keep", ["Statutory scrutiny", "Expert visits and committee hearings", "Verification of evidence and dates", "Every approval decision"]],
              ["The admin configures", ["Routes and stage order", "SLA and reminder days", "Escalation ladder and score weights", "…but never decides a case"]],
            ].map(([head, items]) => (
              <div key={head as string} className="border-t border-sheet/25 pt-5">
                <h3 className="caps !text-[#c9bfa8]">{head as string}</h3>
                <ul className="mt-4 space-y-2.5 text-[15px] text-sheet/85">
                  {(items as string[]).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="stack" className="mx-auto max-w-[1200px] scroll-mt-8 px-4 py-20 md:px-8">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <div className="caps">Locked decisions</div>
            <h2 className="display mt-2 text-[2rem] leading-tight text-ink">TypeScript end to end</h2>
            <dl className="ruled mt-8 rounded-[4px] border border-rule py-2 pr-5 pl-16 shadow-paper">
              {STACK.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-3 py-[7px] text-[14px] leading-[18px]">
                  <dt className="font-medium text-ink">{k}</dt>
                  <dd className="text-ink-2">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <div className="caps">The demo, in order</div>
            <h2 className="display mt-2 text-[2rem] leading-tight text-ink">Nine steps, each proving a criterion</h2>
            <ol className="mt-8 space-y-3">
              {DEMO.map((t, i) => (
                <li key={t} className="flex items-start gap-4 text-[15px] text-ink">
                  <span className="mt-0.5 font-mono text-[12px] text-tape">{String(i + 1).padStart(2, "0")}</span>
                  {t}
                </li>
              ))}
            </ol>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Button asChild size="lg">
                <Link href="/login">
                  Open the demo <ArrowRightIcon weight="bold" />
                </Link>
              </Button>
              <span className="hand text-[20px]">one account per role</span>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-8 text-[13px] text-ink-3 md:flex-row md:items-center md:justify-between md:px-8">
          <Logo className="opacity-80" />
          <p>Prototype for Smart India Hackathon (SIH26262). Not an official AICTE system. All institutions, people and figures are fictional.</p>
        </div>
      </footer>
    </div>
  );
}
