"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, type ApplicationDetail, type StageHistoryEntry } from "@flowpilot/shared";
import { fmtDate, fmtTime } from "@/lib/format";
import { useAudit } from "@/lib/hooks/queries";

function line(h: StageHistoryEntry) {
  const stage = h.stageCode ? STAGE_LABEL[h.stageCode] : "";
  switch (h.action) {
    case "SUBMIT":
      return "Application submitted";
    case "ENTER_STAGE":
      return `Entered ${stage}`;
    case "ADVANCE":
      return `Forwarded from ${stage}`;
    case "RETURN":
      return `Returned for deficiency at ${stage}`;
    case "RESUBMIT":
      return stage ? `Back at ${stage} after resubmission` : "Resubmitted";
    case "DECIDE":
      return "Decision recorded";
    case "WITHDRAW":
      return "Withdrawn";
    case "REASSIGN":
      return "Reassigned";
    default:
      return h.action;
  }
}

/** The file's history, written like a government noting sheet: numbered paragraphs, initials in the margin. */
export function NotingSheet({ app }: { app: ApplicationDetail }) {
  const audit = useAudit(app.id);
  const entries = [...app.history].sort((a, b) => a.enteredAt.localeCompare(b.enteredAt));

  return (
    <div className="ruled rounded-[3px] border border-rule shadow-paper">
      <div className="flex items-center justify-between border-b border-rule bg-sheet/80 py-2.5 pr-4 pl-14">
        <span className="caps">Noting sheet · {entries.length} entries</span>
        {audit.data && (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-ok-ink">
            <CheckCircleIcon weight="fill" className="size-3.5" /> {audit.data.length} audit entries, hash-chained
          </span>
        )}
      </div>
      <ol>
        {entries.map((h, i) => {
          const human = h.actor && !["Institution"].includes(h.actor.name);
          return (
            <li key={h.id} className="relative grid grid-cols-[1fr_auto] gap-x-4 py-2 pr-4 pl-14 leading-[24px]">
              <span className="absolute top-2 left-3.5 font-mono text-[11px] text-tape/70">{i + 1}.</span>
              <div className="min-w-0">
                <p className="text-[14px] text-ink">
                  <span className="font-medium">{line(h)}</span>
                  {h.remarks && <span className="text-ink-2">: {h.remarks}</span>}
                </p>
                <p className="text-[12px] text-ink-3">
                  {h.actor?.name ?? "FlowPilot"} · {fmtDate(h.enteredAt)}, {fmtTime(h.enteredAt)}
                  {h.action === "ENTER_STAGE" && h.exitedAt && <> · left {fmtDate(h.exitedAt)}</>}
                </p>
              </div>
              <div className="flex flex-col items-end">
                {human && h.actor ? (
                  <span className="hand -rotate-3 text-[19px] !text-blue-deep">{h.actor.name.split(" ").slice(-1)[0]}</span>
                ) : (
                  <span className="caps !text-[10px]">auto</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
