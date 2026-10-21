import { CheckCircleIcon, ClockIcon, WarningIcon, WarningOctagonIcon } from "@phosphor-icons/react/dist/ssr";
import type { Rag } from "@flowpilot/shared";
import type { CSSProperties, ReactNode } from "react";
import { initials, LEVEL_LABEL, type Level } from "@/lib/format";
import { cn } from "@/lib/utils";

/* The FlowPilot "paper" design language: stamps, status tags, pencil marks. */

/* ── Rubber stamp ─────────────────────────────────────────── */

const STAMP_INK = {
  tape: "#b5302a",
  ok: "#22603a",
  blue: "#1c3e6b",
  ink: "#1d1b17",
  late: "#983812",
};

export function Stamp({
  children,
  tone = "tape",
  tilt = -4,
  animate = false,
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof STAMP_INK;
  tilt?: number;
  animate?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn("stamp", animate && "animate-stamp", className)}
      style={{ "--stamp": STAMP_INK[tone], "--tilt": `${tilt}deg` } as CSSProperties}
    >
      {children}
    </span>
  );
}

/* ── Status tag: colour never travels alone, always icon + words ── */

const LEVEL_STYLE: Record<Level, { cls: string; Icon: typeof CheckCircleIcon }> = {
  ok: { cls: "bg-ok-wash text-ok-ink", Icon: CheckCircleIcon },
  watch: { cls: "bg-watch-wash text-watch-ink", Icon: ClockIcon },
  late: { cls: "bg-late-wash text-late-ink", Icon: WarningIcon },
  crit: { cls: "bg-crit-wash text-crit-ink", Icon: WarningOctagonIcon },
};

export const LEVEL_SWATCH: Record<Level, string> = {
  ok: "#3b8654",
  watch: "#cca914",
  late: "#d35b2b",
  crit: "#952039",
};

export function LevelTag({ level, children, className }: { level: Level; children?: ReactNode; className?: string }) {
  const { cls, Icon } = LEVEL_STYLE[level];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[12px] leading-4 font-medium whitespace-nowrap", cls, className)}>
      <Icon weight="bold" className="h-3.5 w-3.5 shrink-0" />
      {children ?? LEVEL_LABEL[level]}
    </span>
  );
}

const RAG_LEVEL: Record<Rag, Level> = { GREEN: "ok", AMBER: "watch", RED: "crit" };
const RAG_LABEL: Record<Rag, string> = { GREEN: "Green", AMBER: "Amber", RED: "Red" };

export function RagTag({ rag, score }: { rag: Rag; score?: number }) {
  return (
    <LevelTag level={RAG_LEVEL[rag]}>
      {RAG_LABEL[rag]}
      {score !== undefined && <span className="num font-semibold">· {score}</span>}
    </LevelTag>
  );
}

/* ── People ─────────────────────────────────────────── */

const AVATAR_TINTS = ["#e6edf6", "#efe3cf", "#e2eee3", "#f2e2dc", "#ebe5f0", "#e9e6dc"];

export function Avatar({ name, size = 28, className }: { name: string; size?: number; className?: string }) {
  const tint = AVATAR_TINTS[name.length % AVATAR_TINTS.length];
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full border border-rule-2 font-mono font-semibold text-ink-2", className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: tint }}
    >
      {initials(name)}
    </span>
  );
}

/* ── Hand-drawn marks ─────────────────────────────────────────── */

/** A pen underline, slightly uneven on purpose. */
export function Underline({ className, colour = "#b5302a" }: { className?: string; colour?: string }) {
  return (
    <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden className={cn("pointer-events-none absolute", className)}>
      <path
        d="M2 9.5C38 5.2 74 4 108 5.6c30 1.4 58 3.4 90-.6"
        fill="none"
        stroke={colour}
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={1}
        style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: "draw 900ms 350ms var(--ease-soft) forwards" }}
      />
    </svg>
  );
}

/** Curved pencil arrow, used next to handwritten margin notes. */
export function PencilArrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 40" aria-hidden className={cn("pointer-events-none", className)}>
      <path d="M4 6c14 0 30 6 40 24" fill="none" stroke="#59606b" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M36 27l8.5 4 .5-9.5" fill="none" stroke="#59606b" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A drawing pin for slips pinned to the board. */
export function Pin({ className, colour = "#b5302a" }: { className?: string; colour?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("h-6 w-6 drop-shadow-[0_2px_1px_rgba(0,0,0,0.25)]", className)}>
      <circle cx="12" cy="10" r="7" fill={colour} />
      <circle cx="9.6" cy="7.6" r="2.2" fill="#fff" opacity="0.35" />
    </svg>
  );
}

/* ── Layout helpers ─────────────────────────────────────────── */

export function SectionHead({ kicker, title, action, className }: { kicker?: string; title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {kicker && <div className="caps mb-1.5">{kicker}</div>}
        <h2 className="display text-[1.3rem] leading-tight font-medium text-ink">{title}</h2>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ kicker, title, lede, actions }: { kicker: string; title: ReactNode; lede?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 border-b border-rule pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <div className="caps mb-2">{kicker}</div>
        <h1 className="display text-[2rem] leading-[1.1] font-medium text-ink md:text-[2.35rem]">{title}</h1>
        {lede && <div className="mt-2.5 text-[15px] leading-relaxed text-ink-2">{lede}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** A quiet, handwritten empty state. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="hand text-[24px]">{title}</p>
      {children && <div className="mt-1 text-[13px] text-ink-3">{children}</div>}
    </div>
  );
}

/** Loading placeholder that keeps the page's shape. */
export function Loading({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div aria-busy className={cn("space-y-3", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-[6px] bg-sheet/80" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  );
}
