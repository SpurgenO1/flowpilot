"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, STATUS_LABEL } from "@flowpilot/shared";
import Link from "next/link";
import { BlockerLine } from "@/components/blockers/BlockerCard";
import { StageTimeline } from "@/components/applications/StageTimeline";
import { StatusMark } from "@/components/applications/StatusTag";
import { Empty, Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/format";
import { useApplications } from "@/lib/hooks/queries";

export default function InstitutionApplications() {
  const { data, isLoading } = useApplications({ sort: "-submitted" });
  return (
    <div className="space-y-8">
      <PageHeader
        kicker="My applications"
        title="Applications"
        lede="Every application you have made, where it is on its route, and what (if anything) AICTE needs from you."
        actions={
          <Button asChild>
            <Link href="/institution/applications/new">
              <PlusIcon /> New application
            </Link>
          </Button>
        }
      />
      {isLoading ? (
        <Loading rows={4} />
      ) : !data?.items.length ? (
        <div className="sheet">
          <Empty title="No applications yet." />
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {data.items.map((a) => (
            <li key={a.id}>
              <Link href={`/institution/applications/${a.id}`} className="sheet flex h-full flex-col p-5 transition-shadow hover:shadow-lift">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold text-ink">{a.applicationType.name}</div>
                    <div className="font-mono text-[11px] text-ink-3">
                      {a.appNo} · submitted {fmtDate(a.submittedAt)}
                    </div>
                  </div>
                  <StatusMark status={a.status} daysInStage={a.daysInStage} slaDays={a.slaDays} />
                </div>
                <div className="mt-2 text-[13px] text-ink-2">
                  {STATUS_LABEL[a.status]}
                  {a.currentStage && a.status === "IN_STAGE" && <> · {STAGE_LABEL[a.currentStage]}</>}
                </div>
                {a.topBlocker && a.topBlocker.responsibleRole === "INSTITUTION" && (
                  <div className="mt-2">
                    <BlockerLine blocker={a.topBlocker} />
                  </div>
                )}
                <StageTimeline className="mt-5" routeCode={a.route.code} stages={a.route.stages} current={a.currentStage} status={a.status} blocked={a.openBlockers.blocking > 0} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
