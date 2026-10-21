import type { Risk, RiskBand } from "@flowpilot/shared";
import { LevelTag } from "@/components/paper/marks";
import { cn } from "@/lib/utils";

const BAND = {
  HIGH: { level: "crit", fill: "#952039", track: "#f2dce0", label: "High" },
  MEDIUM: { level: "watch", fill: "#cca914", track: "#f4ebc6", label: "Medium" },
  LOW: { level: "ok", fill: "#3b8654", track: "#e2eee3", label: "Low" },
} as const;

export function RiskBar({ score, band, className }: { score: number; band: RiskBand; className?: string }) {
  const b = BAND[band];
  return (
    <span className={cn("inline-flex items-center gap-2", className)} title={`${b.label} delay risk: ${score} of 100`}>
      <span className="relative h-1.5 w-14 overflow-hidden rounded-full" style={{ background: b.track }}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${score}%`, background: b.fill }} />
      </span>
      <span className="num font-mono text-[12px] text-ink-2">{score}</span>
    </span>
  );
}

/** Delay risk with every rule that added points, so nobody has to trust a black box. */
export function RiskMeter({ risk }: { risk: Risk }) {
  const b = BAND[risk.band];
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="caps">Delay risk</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-[2.4rem] leading-none font-semibold tracking-tight text-ink">{risk.score}</span>
            <span className="text-[13px] text-ink-3">/ 100</span>
          </div>
        </div>
        <LevelTag level={b.level}>{b.label} risk</LevelTag>
      </div>
      <div className="relative mt-3 h-2 rounded-full" style={{ background: b.track }}>
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${risk.score}%`, background: b.fill }} />
        {[40, 70].map((t) => (
          <span key={t} className="absolute -top-1 h-4 w-px bg-ink-3/50" style={{ left: `${t}%` }} aria-hidden />
        ))}
      </div>
      {risk.factors.length > 0 ? (
        <table className="mt-4 w-full text-[13px]">
          <tbody>
            {risk.factors.map((f) => (
              <tr key={f.key} className="align-top">
                <td className="py-1 pr-3 text-ink-2">{f.label}</td>
                <td className="num py-1 text-right font-mono whitespace-nowrap text-ink-3">
                  {f.weight} × {f.ratio.toFixed(2)}
                </td>
                <td className="num w-10 py-1 text-right font-mono font-medium text-ink">+{f.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-4 text-[13px] text-ink-3">Closed case. Nothing to predict.</p>
      )}
      <p className="mt-4 border-t border-rule pt-3 text-[12px] leading-relaxed text-ink-3">
        Weight × ratio for ageing, officer workload, open blockers and regional delay. Weights are set by the admin; no model, no guesswork.
      </p>
    </div>
  );
}
