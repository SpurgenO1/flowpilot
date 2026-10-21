"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtNum } from "@/lib/format";
import { useSummary } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

type Key = "active" | "blocked" | "decisionPending" | "overdueUndertakings" | "expiringDocuments30" | "openEscalations" | "medianDaysInStage" | "returned";

const LABEL: Record<Key, string> = {
  active: "Active applications",
  blocked: "Blocked files",
  decisionPending: "Waiting for a decision",
  overdueUndertakings: "Overdue undertakings",
  expiringDocuments30: "Documents expiring ≤ 30 days",
  openEscalations: "Open escalations",
  medianDaysInStage: "Median days at current stage",
  returned: "With institutions for corrections",
};

const BAD: Key[] = ["blocked", "overdueUndertakings", "expiringDocuments30", "openEscalations"];

/** KPI cards for the user's scope (GET /dashboard/summary). */
export function KpiRow({ keys, links = {} }: { keys: Key[]; links?: Partial<Record<Key, string>> }) {
  const { data } = useSummary();
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" aria-label="Key numbers">
      {keys.map((k) => {
        const v = data?.kpis[k];
        const body = (
          <>
            <div className="text-[13px] text-ink-2">{LABEL[k]}</div>
            {v === undefined ? (
              <Skeleton className="mt-2 h-8 w-16 bg-rule/60" />
            ) : (
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className={cn("text-[2rem] leading-none font-semibold tracking-tight", BAD.includes(k) && v > 0 ? "text-tape" : "text-ink")}>{fmtNum(v)}</span>
                {k === "medianDaysInStage" && <span className="text-[13px] text-ink-3">days</span>}
              </div>
            )}
          </>
        );
        const href = links[k];
        return href ? (
          <Link key={k} href={href} className="sheet block p-4 transition-shadow hover:shadow-lift">
            {body}
          </Link>
        ) : (
          <div key={k} className="sheet p-4">
            {body}
          </div>
        );
      })}
    </section>
  );
}
