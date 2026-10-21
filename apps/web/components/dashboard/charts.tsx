"use client";

import { ChartBarHorizontalIcon, TableIcon } from "@phosphor-icons/react/dist/ssr";
import { STAGE_LABEL, type Pendency, type Workload } from "@flowpilot/shared";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LEVEL_SWATCH } from "@/components/paper/marks";
import { LEVEL_LABEL, type Level } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
  Dashboard charts (blueprint: Recharts for ageing and workload; the heatmap is a
  plain table because Recharts has no heatmap). Colours were
  checked for colour-blind separation; every chart has a table twin and
  every value is reachable without hover.
*/

export interface TableView {
  columns: string[];
  rows: (string | number)[][];
}

export function ChartCard({
  kicker,
  title,
  note,
  legend,
  table,
  children,
  className,
}: {
  kicker?: string;
  title: string;
  note?: ReactNode;
  legend?: ReactNode;
  table: TableView;
  children: ReactNode;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <section className={cn("sheet flex flex-col p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {kicker && <div className="caps mb-1">{kicker}</div>}
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        </div>
        <div className="flex shrink-0 rounded-[5px] border border-rule bg-sheet-2 p-0.5" role="group" aria-label="View as">
          {(["chart", "table"] as const).map((v) => {
            const Icon = v === "chart" ? ChartBarHorizontalIcon : TableIcon;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                aria-pressed={view === v}
                title={v === "chart" ? "Chart" : "Table"}
                className={cn("flex h-6 w-7 items-center justify-center rounded-[3px] text-ink-3", view === v ? "bg-sheet text-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "hover:text-ink")}
              >
                <Icon className="size-3.5" />
                <span className="sr-only">{v}</span>
              </button>
            );
          })}
        </div>
      </div>
      {note && <div className="mt-1 text-[13px] text-ink-2">{note}</div>}
      {legend && view === "chart" && <div className="mt-3">{legend}</div>}
      <div className="mt-4 flex-1">
        {view === "chart" ? (
          children
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-rule text-left">
                {table.columns.map((c, i) => (
                  <th key={c} className={cn("caps py-2 pr-3 font-normal", i > 0 && "text-right")}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, ri) => (
                <tr key={ri} className="border-b border-rule/70 last:border-0">
                  {r.map((cell, ci) => (
                    <td key={ci} className={cn("py-1.5 pr-3", ci > 0 ? "num text-right text-ink" : "text-ink-2")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

export function LegendItem({ colour, label }: { colour: string; label: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-2">
      <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: colour }} aria-hidden />
      {label}
    </span>
  );
}

const ORDER: Level[] = ["ok", "watch", "late", "crit"];
const INK_ON: Record<Level, string> = { ok: "#fff", watch: "#1d1b17", late: "#fff", crit: "#fff" };

export function AgeingLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1">
      {ORDER.map((l) => (
        <LegendItem key={l} colour={LEVEL_SWATCH[l]} label={LEVEL_LABEL[l]} />
      ))}
    </div>
  );
}

type AgeRow = Pendency["ageing"][number] & { label: string; total: number };

function AgeTip({ active, payload }: { active?: boolean; payload?: { payload: AgeRow }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="viz-tip">
      <div className="mb-1 font-mono text-[11px] opacity-70">
        {STAGE_LABEL[d.stage]} · SLA {d.slaDays} days · {d.total} files
      </div>
      {ORDER.map((lv) => (
        <div key={lv} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: LEVEL_SWATCH[lv] }} /> {LEVEL_LABEL[lv]}
          <span className="num ml-auto pl-4 font-semibold">{d[lv]}</span>
        </div>
      ))}
    </div>
  );
}

/** Stage-wise ageing (Recharts): one stacked bar per stage, split by how much of the SLA has been used. */
export function AgeingBars({ ageing }: { ageing: Pendency["ageing"] }) {
  const data: AgeRow[] = ageing.map((a) => {
    const total = a.ok + a.watch + a.late + a.crit;
    return { ...a, label: `${STAGE_LABEL[a.stage]} · ${total}`, total };
  });
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <div style={{ height: data.length * 52 + 8 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap={14}>
          <XAxis type="number" hide domain={[0, max]} />
          <YAxis type="category" dataKey="label" width={104} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#4b473f" }} />
          <Tooltip content={<AgeTip />} cursor={{ fill: "rgb(29 27 23 / 0.04)" }} />
          {ORDER.map((lv, i) => (
            <Bar
              key={lv}
              dataKey={lv}
              stackId="age"
              fill={LEVEL_SWATCH[lv]}
              stroke="#fbf8f1"
              strokeWidth={2}
              barSize={20}
              radius={i === ORDER.length - 1 ? [0, 4, 4, 0] : 0}
              isAnimationActive={false}
            >
              <LabelList dataKey={lv} content={(p) => <SegmentLabel {...(p as SegmentProps)} level={lv} max={max} />} />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

type SegmentProps = { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: number | string };

function SegmentLabel({ x, y, width, height, value, level, max }: SegmentProps & { level: Level; max: number }) {
  const v = Number(value);
  if (!v || v / max < 0.1 || Number(width) < 22) return null;
  return (
    <text x={Number(x) + Number(width) / 2} y={Number(y) + Number(height) / 2} fill={INK_ON[level]} fontSize={11} fontWeight={600} textAnchor="middle" dominantBaseline="central">
      {v}
    </text>
  );
}


const RAMP = ["#dbe8f8", "#b7d3f6", "#86b6ef", "#5598e7", "#2a78d6", "#1c5cab", "#104281"];

/** Region × stage pendency: one hue, light to dark, with a scale legend. */
export function Heatmap({ pendency, highlight }: { pendency: Pendency; highlight?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...pendency.regions.flatMap((r) => r.counts));
  const step = Math.max(1, Math.ceil(max / RAMP.length));
  const bin = (v: number) => (v === 0 ? -1 : Math.min(RAMP.length - 1, Math.floor((v - 1) / step)));
  const colTotals = pendency.stages.map((_, c) => pendency.regions.reduce((s, r) => s + r.counts[c], 0));
  return (
    <div>
      <table className="w-full table-fixed border-separate" style={{ borderSpacing: 2 }}>
        <colgroup>
          <col className="w-[28%]" />
          {pendency.stages.map((s) => (
            <col key={s} />
          ))}
          <col className="w-[12%]" />
        </colgroup>
        <thead>
          <tr>
            <th />
            {pendency.stages.map((s) => (
              <th key={s} className="caps pb-1 text-center font-normal">
                {STAGE_LABEL[s]}
              </th>
            ))}
            <th className="caps pb-1 pl-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody>
          {pendency.regions.map((r) => (
            <tr key={r.region.id}>
              <th scope="row" className={cn("pr-2 text-left text-[13px] font-normal whitespace-nowrap text-ink", highlight === r.region.id && "font-semibold")}>
                {r.region.name}
              </th>
              {r.counts.map((v, ci) => {
                const b = bin(v);
                const key = `${r.region.id}:${ci}`;
                return (
                  <td
                    key={ci}
                    tabIndex={0}
                    onMouseEnter={() => setHover(key)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(key)}
                    onBlur={() => setHover(null)}
                    aria-label={`${r.region.name}, ${STAGE_LABEL[pendency.stages[ci]]}: ${v} pending`}
                    className={cn("num relative h-9 rounded-[3px] text-center text-[13px] font-medium", hover === key && "shadow-[0_0_0_2px_#1d1b17]")}
                    style={{ background: b < 0 ? "#f3eee3" : RAMP[b], color: b >= 3 ? "#fff" : b < 0 ? "#7d7769" : "#1d1b17" }}
                  >
                    {v}
                    {hover === key && (
                      <span className="viz-tip absolute bottom-[calc(100%+6px)] left-1/2 z-20 -translate-x-1/2 text-left">
                        <span className="block font-mono text-[11px] opacity-70">
                          {r.region.name} · {STAGE_LABEL[pendency.stages[ci]]}
                        </span>
                        <span className="num font-semibold">{v}</span> pending · {colTotals[ci] ? Math.round((v / colTotals[ci]) * 100) : 0}% of the stage
                      </span>
                    )}
                  </td>
                );
              })}
              <td className="num pl-2 text-right text-[13px] text-ink-2">{r.counts.reduce((a, b) => a + b, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-[11px] text-ink-3">
        <span>Fewer</span>
        <span className="flex">
          {RAMP.map((c) => (
            <span key={c} className="h-2.5 w-6" style={{ background: c }} />
          ))}
        </span>
        <span>More pending files</span>
      </div>
    </div>
  );
}

/** Open cases per officer (Recharts), against the scrutiny team's average (the line). */
export function WorkloadBars({ workload }: { workload: Workload }) {
  const data = [...workload.officers]
    .filter((o) => o.role === "SCRUTINY_OFFICER" || o.open > 0)
    .sort((a, b) => b.open - a.open)
    .map((o) => ({ name: o.user.name, open: o.open, overdue: o.overdue, ro: o.role === "REGIONAL_OFFICER", over: o.role === "SCRUTINY_OFFICER" && o.ratio > 1.25 }));
  const max = Math.max(4, ...data.map((d) => d.open)) + 1;
  return (
    <div>
      <div style={{ height: data.length * 30 + 10 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 96, bottom: 0, left: 0 }}>
            <XAxis type="number" hide domain={[0, max]} />
            <YAxis
              type="category"
              dataKey="name"
              width={132}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12, fill: "#1d1b17" }}
              tickFormatter={(n: string) => (data.find((d) => d.name === n)?.ro ? `${n} (RO)` : n)}
            />
            <Tooltip
              cursor={{ fill: "rgb(29 27 23 / 0.04)" }}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="viz-tip">
                    <div className="font-mono text-[11px] opacity-70">{String(payload[0].payload.name)}</div>
                    <span className="num font-semibold">{payload[0].payload.open}</span> open · {payload[0].payload.overdue} past SLA
                  </div>
                ) : null
              }
            />
            <ReferenceLine x={workload.teamAverage} stroke="#1d1b17" strokeWidth={1} />
            <Bar dataKey="open" fill="#2b5c9e" barSize={12} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList
                dataKey="open"
                content={(p) => {
                  const { x, y, width, height, index } = p as SegmentProps & { index?: number };
                  const d = data[index ?? 0];
                  return (
                    <text x={Number(x) + Number(width) + 8} y={Number(y) + Number(height) / 2} fontSize={12} dominantBaseline="central" fill="#4b473f">
                      <tspan fontWeight={600} fill="#1d1b17">
                        {d.open}
                      </tspan>
                      {d.overdue > 0 && <tspan fill="#983812"> · {d.overdue} past SLA</tspan>}
                      {d.over && <tspan fill="#d35b2b"> ▲</tspan>}
                    </text>
                  );
                }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-[11px] text-ink-3">│ team average · {workload.teamAverage} open cases per scrutiny officer · ▲ well above average</p>
    </div>
  );
}
