import { cn } from "@/lib/utils";

/**
 * The mark is a route line that loops through three stations and ends in a
 * snipped piece of red tape — the file got through.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("h-7 w-7", className)}>
      <rect x="1" y="1" width="30" height="30" rx="7" fill="#1d1b17" />
      <path
        d="M7 22.5c3.5 0 4-6 7.5-6s3 4.5 6 4.5 2-9 4.5-11"
        fill="none"
        stroke="#f3eee3"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="7" cy="22.5" r="2.3" fill="#1d1b17" stroke="#f3eee3" strokeWidth="1.6" />
      <circle cx="14.5" cy="16.5" r="2.3" fill="#1d1b17" stroke="#f3eee3" strokeWidth="1.6" />
      <path d="M23.3 7.6l3.6 1.1-1.6 3.3z" fill="#d9493f" />
      <path d="M25.3 10.9l-2.6 3.4" stroke="#d9493f" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className, tone = "ink" }: { className?: string; tone?: "ink" | "paper" }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span
        className={cn(
          "display text-[1.35rem] leading-none font-semibold italic",
          tone === "paper" ? "text-sheet" : "text-ink",
        )}
        style={{ fontVariationSettings: '"SOFT" 100, "WONK" 1, "opsz" 36' }}
      >
        FlowPilot
      </span>
    </span>
  );
}
