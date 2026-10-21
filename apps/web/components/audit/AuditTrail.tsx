"use client";

import { CheckCircleIcon, PencilSimpleLineIcon, ShieldCheckIcon, WarningOctagonIcon } from "@phosphor-icons/react/dist/ssr";
import type { AuditVerifyResult } from "@flowpilot/shared";
import { useState } from "react";
import { Loading } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/auth";
import { fmtShort, fmtTime } from "@/lib/format";
import { useTamper, useVerifyAudit } from "@/lib/hooks/actions";
import { useAudit } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const short = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;

function summarise(after: unknown) {
  if (!after || typeof after !== "object") return null;
  return Object.entries(after as Record<string, unknown>)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v).slice(0, 60) : String(v).slice(0, 80)}`)
    .join(" · ");
}

/**
 * Hash-chained audit log (GET /audit, GET /audit/verify).
 * hash = SHA-256(prev_hash + seq + actor_id + action + entity_id + after + created_at)
 */
export function AuditTrail() {
  const me = useMe();
  const { data, isLoading } = useAudit(undefined, 250);
  const verify = useVerifyAudit();
  const tamper = useTamper();
  const [result, setResult] = useState<AuditVerifyResult | null>(null);
  const run = () => verify.mutate(undefined, { onSuccess: setResult });
  const broken = result?.firstBrokenSeq ?? null;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="sheet overflow-hidden">
        {isLoading ? (
          <Loading rows={6} className="p-4" />
        ) : (
          <ol className="divide-y divide-rule">
            {data?.map((e) => (
              <li key={e.seq} className={cn("grid grid-cols-[3.5rem_1fr_auto] gap-3 px-4 py-2.5", broken !== null && e.seq >= broken && "bg-crit-wash/40", e.seq === broken && "bg-crit-wash")}>
                <span className="font-mono text-[12px] text-ink-3">#{e.seq}</span>
                <div className="min-w-0">
                  <div className="text-[13px] text-ink">
                    <span className="font-medium">{e.action.replaceAll("_", " ").toLowerCase()}</span>
                    <span className="text-ink-3"> · {e.entityType.toLowerCase()} {e.entityId}</span>
                  </div>
                  {summarise(e.after) && <div className="truncate text-[12px] text-ink-2">{summarise(e.after)}</div>}
                  <div className="text-[11px] text-ink-3">
                    {e.actor?.name ?? "FlowPilot (system)"} · {fmtShort(e.createdAt)} {fmtTime(e.createdAt)}
                  </div>
                </div>
                <div className="text-right font-mono text-[10px] leading-4 text-ink-3">
                  <div>prev {short(e.prevHash)}</div>
                  <div className={cn(broken !== null && e.seq >= broken ? "text-crit-ink line-through" : "text-ink-2")}>hash {short(e.hash)}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="sheet p-5">
          <div className="caps">Chain check</div>
          <div className="mt-3 flex items-center gap-3">
            {result?.ok && <CheckCircleIcon weight="fill" className="size-9 text-ok" />}
            {result && !result.ok && <WarningOctagonIcon weight="fill" className="size-9 text-crit" />}
            {!result && <ShieldCheckIcon className="size-9 text-ink-3" />}
            <div>
              <div className="text-[15px] font-semibold text-ink">
                {!result ? "Not checked yet" : result.ok ? "Chain intact" : `Broken at row #${result.firstBrokenSeq}`}
              </div>
              <div className="text-[12px] text-ink-3">{result ? `${result.checked} rows recomputed` : "SHA-256 over every row"}</div>
            </div>
          </div>
          <Button className="mt-4 w-full" onClick={run} disabled={verify.isPending}>
            {verify.isPending ? "Recomputing…" : "Verify every link"}
          </Button>
          {result && !result.ok && (
            <p className="mt-3 text-[12px] text-crit-ink">Row #{result.firstBrokenSeq} no longer matches its hash, so every row after it is untrusted. Someone edited history outside FlowPilot.</p>
          )}
          {me.user.role === "ADMIN" && (
            <div className="mt-5 border-t border-rule pt-4 text-[13px] leading-relaxed text-ink-2">
              <p>
                <span className="hand text-[19px]">Demo step 9:</span> edit a row directly in the database, then verify.
              </p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => tamper.mutate(undefined, { onSuccess: () => setResult(null) })} disabled={tamper.isPending}>
                <PencilSimpleLineIcon /> Simulate a direct DB edit
              </Button>
              <p className="mt-2 text-[11px] text-ink-3">Mock API only. With PostgreSQL, run an UPDATE on audit_logs instead.</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
