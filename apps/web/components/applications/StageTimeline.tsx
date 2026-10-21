import { ArrowUUpLeftIcon, CheckIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, type ApplicationStatus, type StageCode } from "@flowpilot/shared";
import { cn } from "@/lib/utils";

/* Metro-map style route: the case is a train, each stage a station. */

const ROUTE_COLOUR: Record<string, string> = {
  ONLY_SCRUTINY: "#2b5c9e",
  SCRUTINY_EVC: "#b9822a",
  ONLY_EVC: "#3b8654",
  EVC_SAC_SHC: "#7a4b8c",
};
export const routeColour = (code: string) => ROUTE_COLOUR[code] ?? "#5d6470";

export function StageTimeline({
  routeCode,
  stages,
  current,
  status,
  blocked = false,
  note,
  size = "md",
  className,
}: {
  routeCode: string;
  stages: StageCode[];
  current: StageCode | null;
  status: ApplicationStatus;
  blocked?: boolean;
  note?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const colour = routeColour(routeCode);
  const stations: ("ORIGIN" | StageCode)[] = ["ORIGIN", ...stages];
  const closed = ["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED", "WITHDRAWN"].includes(status);
  const rejected = status === "REJECTED" || status === "WITHDRAWN";
  const currentIdx = closed ? stations.length - 1 : current ? stations.indexOf(current) : 0;
  const sm = size === "sm";
  const dot = sm ? 14 : 22;

  return (
    <ol
      className={cn("grid", className)}
      style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}
      aria-label={`Route: ${stages.map((s) => STAGE_LABEL[s]).join(", ")}. ${closed ? "Closed" : `Now at ${current ? STAGE_LABEL[current] : "submission"}`}`}
    >
      {stations.map((s, i) => {
        const passed = i < currentIdx || (closed && !rejected);
        const here = i === currentIdx && !(closed && !rejected);
        const last = i === stations.length - 1;
        const returned = here && status === "RETURNED";
        const stop = here && !returned && (blocked || rejected);
        const ring = stop ? "#b5302a" : returned ? "#d35b2b" : "#1d1b17";
        return (
          <li key={s} className="relative flex flex-col items-center text-center">
            {!last && (
              <span
                aria-hidden
                className="absolute left-1/2 w-full"
                style={{
                  top: dot / 2 - (sm ? 1.5 : 2),
                  height: sm ? 3 : 4,
                  borderRadius: 2,
                  background:
                    i < currentIdx || (closed && !rejected)
                      ? colour
                      : `radial-gradient(circle, #b9ae95 ${sm ? 1 : 1.3}px, transparent ${sm ? 1.2 : 1.5}px) 0 50% / ${sm ? 6 : 8}px 100% repeat-x`,
                }}
              />
            )}
            <span
              className={cn("relative z-10 flex items-center justify-center rounded-full", here && (stop ? "ring-4 ring-tape/15" : "ring-4 ring-blue/15"))}
              style={{
                width: dot,
                height: dot,
                background: passed ? colour : "#fbf8f1",
                border: `${sm ? 2.5 : 3}px solid ${passed ? colour : here ? ring : "#cec4ae"}`,
              }}
            >
              {passed && !sm && <CheckIcon weight="bold" className="h-3 w-3 text-sheet" />}
              {stop && <XIcon weight="bold" className={cn("text-tape", sm ? "h-2 w-2" : "h-3 w-3")} />}
              {returned && !sm && <ArrowUUpLeftIcon weight="bold" className="h-3 w-3 text-late" />}
              {here && !stop && !returned && <span className={cn("rounded-full bg-ink", sm ? "h-1 w-1" : "h-1.5 w-1.5")} />}
            </span>
            {!sm && (
              <span className="mt-2 flex flex-col items-center px-1">
                <span className={cn("text-[13px] leading-tight", here ? "font-semibold text-ink" : passed ? "text-ink-2" : "text-ink-3")}>
                  {s === "ORIGIN" ? "Submitted" : STAGE_LABEL[s]}
                </span>
                {here && note && <span className={cn("mt-0.5 font-mono text-[11px]", stop ? "text-tape" : returned ? "text-late-ink" : "text-ink-3")}>{note}</span>}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function RouteChip({ code, name }: { code: string; name: string }) {
  const c = routeColour(code);
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap text-ink-2">
      <svg width="18" height="8" aria-hidden>
        <line x1="3" y1="4" x2="15" y2="4" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="3.5" cy="4" r="2.6" fill="#fbf8f1" stroke={c} strokeWidth="1.6" />
        <circle cx="14.5" cy="4" r="2.6" fill={c} />
      </svg>
      {name}
    </span>
  );
}
