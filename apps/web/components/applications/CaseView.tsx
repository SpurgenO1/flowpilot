"use client";

import { ArrowLeftIcon, CheckIcon, SparkleIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, STATUS_LABEL, type ApplicationDetail } from "@flowpilot/shared";
import Link from "next/link";
import { useState } from "react";
import { BlockerCard } from "@/components/blockers/BlockerCard";
import { DocumentList } from "@/components/documents/DocumentList";
import { EvcPanel } from "@/components/evc/EvcPanel";
import type { Portal } from "@/components/layout/nav";
import { Avatar, Empty, Loading, SectionHead, Stamp } from "@/components/paper/marks";
import { UndertakingList } from "@/components/undertakings/UndertakingList";
import { Button } from "@/components/ui/button";
import { useNow } from "@/lib/auth";
import { fmtDate, fmtShort, relDays } from "@/lib/format";
import { useApplication } from "@/lib/hooks/queries";
import { ActionsPanel } from "./ActionsPanel";
import { AphChecklist } from "./AphChecklist";
import { NotingSheet } from "./NotingSheet";
import { RiskMeter } from "./RiskMeter";
import { RouteChip, StageTimeline } from "./StageTimeline";
import { StatusMark } from "./StatusTag";

const BACK: Record<Portal, { href: string; label: string }> = {
  institution: { href: "/institution/applications", label: "My applications" },
  officer: { href: "/officer", label: "My queue" },
  regional: { href: "/regional/applications", label: "Applications" },
  evc: { href: "/evc", label: "Visits" },
  committee: { href: "/committee", label: "Hearings" },
  bureau: { href: "/bureau/applications", label: "All applications" },
  admin: { href: "/admin", label: "Admin" },
};

function CaseHeader({ app }: { app: ApplicationDetail }) {
  const now = useNow();
  const blocked = app.openBlockers.blocking > 0;
  const stageNote =
    app.status === "RETURNED" ? "with institution" : app.daysInStage !== null && app.slaDays ? `${app.daysInStage} of ${app.slaDays} days` : undefined;
  return (
    <section className="relative mt-10 rounded-[6px] bg-manila p-1.5 shadow-paper">
      <div className="absolute -top-7 left-6 rounded-t-[6px] bg-manila px-4 pt-1.5 pb-1.5 font-mono text-[12px] text-manila-ink">{app.appNo}</div>
      <div className="relative rounded-[4px] border border-manila-2 bg-[#efe5cc] px-5 pt-6 pb-7 md:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="caps !text-manila-ink">
              File cover · {app.region.name} Region · {app.applicationType.name}
            </div>
            <h1 className="display mt-2 text-[2rem] leading-[1.1] font-medium text-ink md:text-[2.4rem]">{app.institution.name}</h1>
            <p className="mt-1.5 text-[14px] text-ink-2">
              {app.institution.city}, {app.institution.state} · AICTE ID <span className="font-mono">{app.institution.aicteId}</span>
              {app.details.programme && <> · {app.details.programme}</>}
              {app.details.currentIntake !== undefined && (
                <>
                  {" "}
                  · intake <b className="num text-ink">{app.details.currentIntake}</b> → <b className="num text-ink">{app.details.proposedIntake}</b>
                </>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3 md:flex-col md:items-end">
            {blocked && <Stamp tilt={6} className="!text-[13px]">Blocked</Stamp>}
            {app.status === "RETURNED" && <Stamp tone="late" tilt={5} className="!text-[13px]">Returned</Stamp>}
            {!blocked && app.status !== "RETURNED" && <StatusMark status={app.status} daysInStage={app.daysInStage} slaDays={app.slaDays} />}
          </div>
        </div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <div>
            <div className="mb-4 flex items-center gap-3">
              <RouteChip code={app.route.code} name={app.route.name} />
              <span className="text-[12px] text-ink-3">version {app.route.version}</span>
            </div>
            <StageTimeline routeCode={app.route.code} stages={app.routeStages.map((s) => s.code)} current={app.currentStage} status={app.status} blocked={blocked} note={stageNote} />
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[13px]">
            <div>
              <dt className="text-ink-3">Submitted</dt>
              <dd className="text-ink">{fmtDate(app.submittedAt)}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Status</dt>
              <dd className="text-ink">{STATUS_LABEL[app.status]}</dd>
            </div>
            <div>
              <dt className="text-ink-3">{app.currentStage ? `${STAGE_LABEL[app.currentStage]} due` : "Closed"}</dt>
              <dd className="text-ink">
                {app.stageDueAt ? (
                  <>
                    {fmtShort(app.stageDueAt)} <span className="text-ink-3">({relDays(app.stageDueAt, now)})</span>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div>
              <dt className="text-ink-3">With</dt>
              <dd className="flex items-center gap-1.5 text-ink">
                {app.assignedTo ? (
                  <>
                    <Avatar name={app.assignedTo.name} size={20} /> {app.assignedTo.name}
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function AiSummary({ app }: { app: ApplicationDetail }) {
  const [reviewed, setReviewed] = useState(false);
  if (!app.aiSummary) return null;
  return (
    <div className="sheet p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="caps inline-flex items-center gap-1.5">
          <SparkleIcon className="size-3.5" /> Case summary · {app.aiSummary.source === "CACHED" ? "cached" : "LLM"}
        </span>
        {reviewed ? (
          <span className="text-[12px] text-ok-ink">Checked by you</span>
        ) : (
          <span className="rounded-[3px] bg-watch-wash px-1.5 py-0.5 text-[11px] font-medium text-watch-ink">Needs a human check</span>
        )}
      </div>
      <div className="mt-3 space-y-2.5 text-[14px] leading-relaxed text-ink-2">
        {app.aiSummary.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {!reviewed && (
        <Button variant="outline" size="sm" className="mt-4" onClick={() => setReviewed(true)}>
          <CheckIcon weight="bold" /> I&apos;ve checked this against the file
        </Button>
      )}
      <p className="mt-3 text-[11px] leading-relaxed text-ink-3">Drafted by the AI service from the documents on file. It may be wrong and is never a reason for a decision.</p>
    </div>
  );
}

export function CaseView({ id, portal }: { id: string; portal: Portal }) {
  const { data: app, error, isLoading } = useApplication(id);
  const back = BACK[portal];

  if (isLoading) return <Loading rows={5} className="mt-10" />;
  if (error || !app)
    return (
      <div className="sheet mt-10">
        <Empty title="This file seems to have been misplaced.">{error?.message ?? "Not found, or outside your scope."}</Empty>
      </div>
    );

  const visit = app.evcVisit;
  const showEvc = !!visit || app.routeStages.some((s) => s.code === "EVC");
  const deficiency = app.deficiencies.find((d) => !d.resolvedAt);

  return (
    <div>
      <Link href={back.href} className="inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
        <ArrowLeftIcon className="size-3.5" /> {back.label}
      </Link>
      <CaseHeader app={app} />

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <div className="space-y-10 lg:col-span-8">
          {deficiency && (
            <section className="max-w-2xl rounded-[4px] border border-late/30 bg-late-wash/60 p-5">
              <div className="caps !text-late-ink">Returned for deficiency at {STAGE_LABEL[deficiency.stageCode]}</div>
              <p className="display mt-1.5 text-[1.1rem] text-ink">{deficiency.reason}</p>
              <p className="mt-1 text-[13px] text-ink-2">
                {deficiency.raisedBy.name} · {fmtDate(deficiency.raisedAt)}
              </p>
            </section>
          )}

          <section>
            <SectionHead kicker="Why this file is or isn't moving" title={app.blockers.length ? "Blockers" : "Nothing is holding this file"} />
            {app.blockers.length ? (
              <div className="mt-6 grid gap-5 md:grid-cols-2">
                {app.blockers.map((b) => (
                  <BlockerCard key={b.id} blocker={b} />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[14px] text-ink-2">All seven blocker rules pass for this case.</p>
            )}
          </section>

          <AphChecklist app={app} />

          {showEvc && visit && (
            <section>
              <SectionHead kicker="Module C" title="Expert Visit Committee" />
              <div className="sheet mt-4 p-5">
                <EvcPanel
                  visit={visit}
                  canSchedule={app.allowedActions.includes("SCHEDULE_EVC")}
                  canReport={app.allowedActions.includes("SUBMIT_EVC_REPORT")}
                  toInspect={app.documents.filter((d) => d.referral && !d.verifiedAt && !d.rejection)}
                />
              </div>
            </section>
          )}

          <section>
            <SectionHead kicker="Module E · read and checked by an officer" title="Documents" />
            <div className="sheet mt-4 px-5 py-1">
              <DocumentList docs={app.documents} canVerify={app.allowedActions.includes("VERIFY")} canUpload={app.allowedActions.includes("UPLOAD")} />
            </div>
          </section>

          <section>
            <SectionHead kicker="Module D" title="Undertakings" />
            <div className="sheet mt-4 px-5 py-1">
              <UndertakingList items={app.undertakings} mode={app.allowedActions.includes("VERIFY") ? "officer" : app.allowedActions.includes("UPLOAD") ? "institution" : "view"} />
            </div>
          </section>

          <section>
            <SectionHead kicker="Module F · tamper-evident" title="File history" />
            <div className="mt-4">
              <NotingSheet app={app} />
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <div className="sheet p-5">
            <div className="caps mb-3">Your move</div>
            <ActionsPanel app={app} />
          </div>
          {portal !== "institution" && (
            <div className="sheet p-5">
              <RiskMeter risk={app.risk} />
            </div>
          )}
          <AiSummary app={app} />
        </aside>
      </div>
    </div>
  );
}
