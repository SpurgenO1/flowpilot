"use client";

import type { ScoreSetting } from "@flowpilot/shared";
import { useState } from "react";
import { Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUpdateScoreSettings } from "@/lib/hooks/actions";
import { useScoreSettings } from "@/lib/hooks/queries";

function Group({ title, formula, rows, values, onChange }: { title: string; formula: string; rows: ScoreSetting[]; values: Record<string, number>; onChange: (k: string, v: number) => void }) {
  return (
    <section className="sheet p-5">
      <h2 className="display text-[1.25rem] text-ink">{title}</h2>
      <p className="mt-1 font-mono text-[12px] text-ink-2">{formula}</p>
      <ul className="mt-4 divide-y divide-rule">
        {rows.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-4 py-2.5">
            <div>
              <div className="text-[14px] text-ink">{s.label}</div>
              <div className="font-mono text-[11px] text-ink-3">{s.key}</div>
            </div>
            <Input type="number" min={0} className="w-24 text-right font-mono" value={values[s.key]} onChange={(e) => onChange(s.key, Number(e.target.value))} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** score_settings: the weights behind delay risk and the compliance score. No model, just these numbers. */
export default function Scores() {
  const { data, isLoading } = useScoreSettings();
  const update = useUpdateScoreSettings();
  const [edits, setEdits] = useState<Record<string, number>>({});
  if (isLoading || !data) return <Loading rows={4} />;
  const values = Object.fromEntries(data.map((s) => [s.key, edits[s.key] ?? s.value]));
  const changed = Object.entries(edits).filter(([k, v]) => data.find((s) => s.key === k)?.value !== v);
  const riskSum = ["ageing", "workload", "blocker", "region"].reduce((s, k) => s + (values[`risk.weight.${k}`] ?? 0), 0);
  const set = (k: string, v: number) => setEdits((e) => ({ ...e, [k]: v }));

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="score_settings"
        title="Score weights"
        lede="Both scores are plain arithmetic, so every number on every screen can be explained. Change a weight and the next page load uses it."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Group
          title="Delay risk (0–100)"
          formula="ageing·min(1, days/SLA) + workload·min(1, open/avg) + blocker·[any open] + region·min(1, region ratio)"
          rows={data.filter((s) => s.group === "RISK")}
          values={values}
          onChange={set}
        />
        <Group
          title="Institution compliance"
          formula="start − overdue undertakings·d₁ − expired documents·d₂ − late submissions·d₃ (min 0)"
          rows={data.filter((s) => s.group === "COMPLIANCE")}
          values={values}
          onChange={set}
        />
        <Group
          title="Records retention"
          formula="files leave storage after these periods; the record, its SHA-256 and the audit log are kept for good"
          rows={data.filter((s) => s.group === "RETENTION")}
          values={values}
          onChange={set}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {riskSum !== 100 && <span className="text-[13px] text-watch-ink">Risk weights add up to {riskSum}, so the score can reach {riskSum}, not 100.</span>}
        <Button className="ml-auto" disabled={!changed.length || update.isPending} onClick={() => update.mutate(changed.map(([key, value]) => ({ key, value })), { onSuccess: () => setEdits({}) })}>
          Save {changed.length || ""} change{changed.length === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}
