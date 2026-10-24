import {
  ArrowUUpLeftIcon,
  CalendarXIcon,
  FileXIcon,
  HandshakeIcon,
  HourglassMediumIcon,
  MagnifyingGlassIcon,
  WarningIcon,
} from "@phosphor-icons/react/dist/ssr";
import { ROLE_LABEL, RULE_LABEL, type Blocker, type BlockerRule } from "@flowpilot/shared";
import type { ReactNode } from "react";
import { OpenFile } from "@/components/documents/DocumentList";
import { Pin } from "@/components/paper/marks";
import { fmtShort } from "@/lib/format";
import { cn } from "@/lib/utils";

export const RULE_ICON: Record<BlockerRule, typeof FileXIcon> = {
  DEFICIENCY_OPEN: ArrowUUpLeftIcon,
  UNDERTAKING_OVERDUE: HandshakeIcon,
  DOC_EXPIRED: FileXIcon,
  DOC_EXPIRING: WarningIcon,
  EVC_NOT_SCHEDULED: CalendarXIcon,
  STAGE_SLA_BREACH: HourglassMediumIcon,
  EVIDENCE_UNVERIFIED: MagnifyingGlassIcon,
};

/**
 * The explainable blocker, written the way an officer would pin a slip to a
 * file: what's wrong, whose move it is, what to do next. Blocking issues get
 * the red pin; warnings get a pencil-grey one.
 */
export function BlockerCard({ blocker, actions, className }: { blocker: Blocker; actions?: ReactNode; className?: string }) {
  const Icon = RULE_ICON[blocker.ruleCode];
  const blocking = blocker.severity === "BLOCKING";
  return (
    <div
      className={cn(
        "relative rounded-[3px] border px-5 pt-5 pb-4 shadow-[0_1px_0_rgba(0,0,0,0.04),0_10px_18px_-14px_rgba(60,40,0,0.45)]",
        blocking ? "border-[#e8d9b4] bg-[#fdf6e3]" : "border-rule bg-sheet",
        className,
      )}
    >
      <Pin className="absolute -top-2.5 left-1/2 -translate-x-1/2" colour={blocking ? "#b5302a" : "#7d7769"} />
      <div className="flex items-center justify-between gap-3">
        <span className={cn("caps inline-flex items-center gap-1.5", blocking ? "!text-tape" : "!text-late-ink")}>
          <Icon weight="bold" className="h-3.5 w-3.5" />
          {blocking ? "Blocked" : "Warning"} · {RULE_LABEL[blocker.ruleCode]}
        </span>
        <span className="font-mono text-[11px] text-ink-3">since {fmtShort(blocker.raisedAt)}</span>
      </div>
      <p className="display mt-2 text-[1.08rem] leading-snug text-ink">{blocker.explanation.replace(/\.$/, "")}.</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
        <dt className="text-ink-3">Responsible</dt>
        <dd className="text-ink">
          <span className="font-medium">{ROLE_LABEL[blocker.responsibleRole]}</span>
          {blocker.responsibleName && <span className="text-ink-2"> · {blocker.responsibleName}</span>}
        </dd>
        <dt className="text-ink-3">Next action</dt>
        <dd className="font-medium text-ink">{blocker.nextAction}</dd>
      </dl>
      {blocker.evidence.length > 0 && (
        <div className="mt-3 border-t border-dashed border-rule-2 pt-2.5">
          <div className="caps mb-1">Based on</div>
          <ul className="space-y-1 text-[12.5px]">
            {blocker.evidence.map((e) => (
              <li key={`${e.label}:${e.detail}`} className="flex flex-wrap items-center gap-x-2">
                <span className="text-ink-3">{e.label}:</span>
                <span className="min-w-0 text-ink-2">{e.detail}</span>
                {e.documentId && <OpenFile id={e.documentId} label="Open" />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {actions && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-[#e3d2a8] pt-3">{actions}</div>}
    </div>
  );
}

/** A one-line version for lists. */
export function BlockerLine({ blocker }: { blocker: Blocker }) {
  const Icon = RULE_ICON[blocker.ruleCode];
  return (
    <span className={cn("inline-flex max-w-full items-center gap-1.5 text-[12px]", blocker.severity === "BLOCKING" ? "text-tape" : "text-late-ink")}>
      <Icon weight="bold" className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{blocker.explanation}</span>
    </span>
  );
}
