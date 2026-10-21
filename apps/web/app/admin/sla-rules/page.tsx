"use client";

import { CHANNEL_LABEL, SlaRuleBody, type EscalationStep, type NotificationChannel, type NotifyTarget, type SlaRule } from "@flowpilot/shared";
import { useState } from "react";
import { Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useUpdateSlaRule } from "@/lib/hooks/actions";
import { useSlaRules } from "@/lib/hooks/queries";

const TARGETS: { key: NotifyTarget; label: string }[] = [
  { key: "ASSIGNEE", label: "Assignee" },
  { key: "SUPERVISOR", label: "Supervisor" },
  { key: "INSTITUTION", label: "Institution" },
  { key: "REGIONAL_OFFICER", label: "Regional Director" },
  { key: "BUREAU_HEAD", label: "Bureau Head" },
];
const CHANNELS: NotificationChannel[] = ["IN_APP", "EMAIL", "SMS"];
const KIND: Record<SlaRule["entityType"], string> = { STAGE: "Application stages", UNDERTAKING: "Undertakings", DOCUMENT: "Leases & documents", EVC_VISIT: "EVC scheduling" };

function RuleEditor({ rule }: { rule: SlaRule }) {
  const update = useUpdateSlaRule();
  const [warn, setWarn] = useState(rule.warnBeforeDays.join(", "));
  const [dueDays, setDueDays] = useState(rule.dueDays);
  const [levels, setLevels] = useState<EscalationStep[]>(rule.escalationLevels);
  const warnBeforeDays = warn
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
  const body = { warnBeforeDays, dueDays, escalationLevels: levels };
  const check = SlaRuleBody.safeParse(body);
  const dirty = JSON.stringify(body) !== JSON.stringify({ warnBeforeDays: rule.warnBeforeDays, dueDays: rule.dueDays, escalationLevels: rule.escalationLevels });
  const setLevel = (i: number, patch: Partial<EscalationStep>) => setLevels((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <section className="sheet p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="display text-[1.25rem] text-ink">{KIND[rule.entityType]}</h2>
        <span className="text-[12px] text-ink-3">{rule.label}</span>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-[13px]">
          <span className="text-ink-2">Remind this many days before the due date</span>
          <Input className="mt-1 font-mono" value={warn} onChange={(e) => setWarn(e.target.value)} placeholder="e.g. 90, 60, 30" />
        </label>
        {rule.dueDays !== null && (
          <label className="text-[13px]">
            <span className="text-ink-2">Due this many days after the item starts</span>
            <Input className="mt-1" type="number" min={1} value={dueDays ?? ""} onChange={(e) => setDueDays(Number(e.target.value) || 1)} />
          </label>
        )}
      </div>
      <table className="mt-5 w-full text-[13px]">
        <thead>
          <tr className="caps border-b border-rule text-left">
            <th className="py-2 pr-3 font-normal">Level</th>
            <th className="py-2 pr-3 font-normal">Days after due</th>
            <th className="py-2 pr-3 font-normal">Notify</th>
            <th className="py-2 font-normal">Channels</th>
          </tr>
        </thead>
        <tbody>
          {levels.map((l, i) => (
            <tr key={l.level} className="border-b border-rule/70 align-top last:border-0">
              <td className="py-2.5 pr-3 font-mono font-semibold text-tape">L{l.level}</td>
              <td className="py-2 pr-3">
                <Input type="number" min={0} className="h-8 w-20" value={l.afterDays} onChange={(e) => setLevel(i, { afterDays: Math.max(0, Number(e.target.value) || 0) })} />
              </td>
              <td className="py-2 pr-3">
                <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                  {TARGETS.map((t) => (
                    <label key={t.key} className="inline-flex items-center gap-1.5 text-ink-2">
                      <Checkbox checked={l.notify.includes(t.key)} onCheckedChange={() => setLevel(i, { notify: toggle(l.notify, t.key) })} />
                      {t.label}
                    </label>
                  ))}
                </div>
              </td>
              <td className="py-2">
                <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                  {CHANNELS.map((c) => (
                    <label key={c} className="inline-flex items-center gap-1.5 text-ink-2">
                      <Checkbox checked={l.channels.includes(c)} onCheckedChange={() => setLevel(i, { channels: toggle(l.channels, c) })} />
                      {CHANNEL_LABEL[c]}
                    </label>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!check.success && <span className="text-[13px] text-tape">{check.error.issues[0]?.message}</span>}
        <Button className="ml-auto" disabled={!check.success || !dirty || update.isPending} onClick={() => check.success && update.mutate({ id: rule.id, body: check.data })}>
          Save timelines
        </Button>
      </div>
    </section>
  );
}

/** sla_rules: reminder and escalation timings per item type. Applied to every open item immediately. */
export default function SlaRules() {
  const { data, isLoading } = useSlaRules();
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="sla_rules · demo defaults"
        title="SLA & escalation"
        lede="When reminders go out and who hears about overdue items at each level. Changes apply to every open item at once: the deadline job reruns as soon as you save."
      />
      {isLoading ? <Loading rows={4} /> : data?.map((r) => <RuleEditor key={r.id} rule={r} />)}
    </div>
  );
}
