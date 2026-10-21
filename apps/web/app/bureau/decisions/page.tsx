"use client";

import { GavelIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { RiskBar } from "@/components/applications/RiskMeter";
import { BlockerLine } from "@/components/blockers/BlockerCard";
import { Empty, LevelTag, Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { useNow } from "@/lib/auth";
import { ageingLevel, fmtShort, relDays } from "@/lib/format";
import { useApplications } from "@/lib/hooks/queries";

/** Everything waiting for the competent authority. Approve, approve with conditions, or reject. */
export default function Decisions() {
  const now = useNow();
  const { data, isLoading } = useApplications({ status: "DECISION_PENDING", sort: "due" });
  return (
    <div>
      <PageHeader
        kicker="Decision by authority · always a human decision"
        title="Decisions waiting"
        lede="Each case below has cleared its review stages. Approval is held automatically while a blocking issue is open; rejection is always available."
      />
      <div className="mt-8">
        {isLoading ? (
          <Loading rows={3} />
        ) : !data?.items.length ? (
          <div className="sheet">
            <Empty title="Your desk is clear." />
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {data.items.map((a) => (
              <li key={a.id} className="sheet flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-ink">{a.institution.name}</div>
                    <div className="font-mono text-[11px] text-ink-3">
                      {a.appNo} · {a.applicationType.name} · {a.region.name}
                    </div>
                  </div>
                  <LevelTag level={ageingLevel(a.daysInStage, a.slaDays)}>
                    {a.daysInStage} of {a.slaDays}d
                  </LevelTag>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
                  <span>Route: {a.route.name}</span>
                  <span>
                    Due {fmtShort(a.stageDueAt)} ({relDays(a.stageDueAt, now)})
                  </span>
                  <RiskBar score={a.riskScore} band={a.riskBand} />
                </div>
                {a.topBlocker && (
                  <div className="mt-2">
                    <BlockerLine blocker={a.topBlocker} />
                  </div>
                )}
                <div className="mt-4 flex-1" />
                <Button asChild className="self-start">
                  <Link href={`/bureau/applications/${a.id}`}>
                    <GavelIcon /> Review and decide
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
