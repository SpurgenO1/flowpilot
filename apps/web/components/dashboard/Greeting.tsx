"use client";

import type { ReactNode } from "react";
import { useMe } from "@/lib/auth";
import { fmtDate, fmtWeekday } from "@/lib/format";
import { useSummary } from "@/lib/hooks/queries";

const firstName = (name: string) => {
  const parts = name.split(" ");
  return /^(Dr|Prof|Er|Mr|Ms|Mrs)\.?$/.test(parts[0]) ? `${parts[0]} ${parts[parts.length - 1]}` : parts[0];
};

/** "Namaste, Ananya." plus one sentence that says what matters today. */
export function Greeting({ actions }: { actions?: ReactNode }) {
  const me = useMe();
  const { data } = useSummary();
  const k = data?.kpis;
  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <div className="caps mb-2">
          {fmtWeekday(me.now)}, {fmtDate(me.now)} · {me.scope.label}
        </div>
        <h1 className="display text-[2.3rem] leading-[1.08] font-medium text-ink md:text-[2.7rem]">Namaste, {firstName(me.user.name)}.</h1>
        {k && (
          <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
            {k.blocked > 0 ? (
              <>
                <span className="marker font-medium text-ink">
                  {k.blocked} file{k.blocked > 1 ? "s are" : " is"} blocked
                </span>{" "}
                and each one says why.
              </>
            ) : (
              <>Nothing in your scope is blocked.</>
            )}{" "}
            {k.openEscalations > 0
              ? `${k.openEscalations} escalation${k.openEscalations > 1 ? "s are" : " is"} open; FlowPilot is already chasing the people who hold them.`
              : "No escalations are open."}
          </p>
        )}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
