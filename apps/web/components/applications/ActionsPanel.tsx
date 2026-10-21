"use client";

import { ArrowRightIcon, ArrowUUpLeftIcon, PaperPlaneTiltIcon, PlusIcon, TrashIcon, UserSwitchIcon } from "@phosphor-icons/react/dist/ssr";
import { DecisionBody, OUTCOME_LABEL, ROLE_LABEL, STAGE_LABEL, type ApplicationDetail, type DecisionOutcome } from "@flowpilot/shared";
import { useState } from "react";
import { Stamp } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "@/lib/auth";
import { addDays } from "@/lib/format";
import { useAdvance, useDecision, useReassign, useResubmit, useReturn } from "@/lib/hooks/actions";
import { useWorkload } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

function ForwardOrReturn({ app }: { app: ApplicationDetail }) {
  const advance = useAdvance(app.id);
  const ret = useReturn(app.id);
  const [remarks, setRemarks] = useState("");
  const [reason, setReason] = useState("");
  const idx = app.routeStages.findIndex((s) => s.code === app.currentStage);
  const next = app.routeStages[idx + 1];
  const blocking = app.blockers.filter((b) => b.severity === "BLOCKING");
  const evcPending = app.currentStage === "EVC" && app.evcVisit?.status !== "COMPLETED";
  const canReturn = app.allowedActions.includes("RETURN");

  return (
    <Tabs defaultValue="forward">
      <TabsList className="w-full">
        <TabsTrigger value="forward" className="flex-1">Forward</TabsTrigger>
        {canReturn && <TabsTrigger value="return" className="flex-1">Return</TabsTrigger>}
      </TabsList>
      <TabsContent value="forward" className="mt-3">
        <p className="text-[13px] text-ink-2">
          Move to <b className="text-ink">{next ? STAGE_LABEL[next.code] : "the next stage"}</b>
          {next && <> · {ROLE_LABEL[next.assigneeRole]} · {next.slaDays}-day SLA</>}
        </p>
        {(blocking.length > 0 || evcPending) && (
          <ul className="mt-2 space-y-1 rounded-[4px] bg-tape-wash/60 px-3 py-2 text-[12px] text-tape">
            {blocking.map((b) => (
              <li key={b.id}>Held: {b.explanation}</li>
            ))}
            {evcPending && <li>Held: the EVC visit report is not in yet</li>}
          </ul>
        )}
        <Textarea className="mt-3" rows={2} placeholder="Remarks for the file (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        <Button className="mt-2 w-full" disabled={advance.isPending || blocking.length > 0 || evcPending} onClick={() => advance.mutate(remarks || undefined)}>
          <ArrowRightIcon weight="bold" /> Forward to {next ? STAGE_LABEL[next.code] : "next stage"}
        </Button>
      </TabsContent>
      {canReturn && (
        <TabsContent value="return" className="mt-3">
          <Label htmlFor="reason" className="text-[13px]">Deficiency (the institution reads this word for word)</Label>
          <Textarea id="reason" className="mt-1.5" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is missing, and what exactly should they upload?" />
          <Button variant="destructive" className="mt-2 w-full" disabled={reason.trim().length < 10 || ret.isPending} onClick={() => ret.mutate(reason.trim())}>
            <ArrowUUpLeftIcon weight="bold" /> Return for deficiency
          </Button>
          <p className="mt-2 text-[12px] text-ink-3">When they resubmit, the case comes back to this stage with a fresh deadline.</p>
        </TabsContent>
      )}
    </Tabs>
  );
}

function DecisionForm({ app }: { app: ApplicationDetail }) {
  const decide = useDecision(app.id);
  const now = useNow();
  const [outcome, setOutcome] = useState<DecisionOutcome>("APPROVED");
  const [reason, setReason] = useState("");
  const [conditions, setConditions] = useState([{ conditionText: "", dueDate: addDays(now, 90) }]);
  const body = { outcome, reason, undertakings: outcome === "CONDITIONALLY_APPROVED" ? conditions : [] };
  const check = DecisionBody.safeParse(body);
  const blocking = app.blockers.filter((b) => b.severity === "BLOCKING");
  const approvalHeld = outcome !== "REJECTED" && blocking.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (check.success && !approvalHeld) decide.mutate(body);
      }}
      className="space-y-3"
    >
      <RadioGroup value={outcome} onValueChange={(v) => setOutcome(v as DecisionOutcome)} className="gap-2">
        {(["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED"] as const).map((o) => (
          <label key={o} className={cn("flex cursor-pointer items-center gap-3 rounded-[5px] border p-2.5 text-[14px]", outcome === o ? "border-ink bg-sheet" : "border-rule")}>
            <RadioGroupItem value={o} />
            {OUTCOME_LABEL[o]}
          </label>
        ))}
      </RadioGroup>
      {outcome === "CONDITIONALLY_APPROVED" && (
        <div className="space-y-2 rounded-[4px] border border-dashed border-rule-2 p-3">
          <div className="caps">Undertakings created by this decision</div>
          {conditions.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_9.5rem_auto] gap-2">
              <Input placeholder="Condition, e.g. Renew the Fire NOC" value={c.conditionText} onChange={(e) => setConditions((cs) => cs.map((x, j) => (j === i ? { ...x, conditionText: e.target.value } : x)))} />
              <Input type="date" value={c.dueDate} onChange={(e) => setConditions((cs) => cs.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove condition" disabled={conditions.length === 1} onClick={() => setConditions((cs) => cs.filter((_, j) => j !== i))}>
                <TrashIcon />
              </Button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => setConditions((cs) => [...cs, { conditionText: "", dueDate: addDays(now, 90) }])}>
            <PlusIcon /> Add condition
          </Button>
        </div>
      )}
      <div>
        <Label htmlFor="dreason" className="text-[13px]">Reason (recorded on the file)</Label>
        <Textarea id="dreason" className="mt-1.5" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Write it the way you would on the noting sheet" />
      </div>
      {approvalHeld && <p className="rounded-[4px] bg-tape-wash/60 px-3 py-2 text-[12px] text-tape">Approval is held: {blocking.map((b) => b.explanation).join("; ")}.</p>}
      {!check.success && reason.length > 0 && <p className="text-[12px] text-late-ink">{check.error.issues[0]?.message}</p>}
      <Button type="submit" className="w-full" disabled={!check.success || approvalHeld || decide.isPending}>
        <PaperPlaneTiltIcon /> Record decision
      </Button>
      <p className="text-[12px] text-ink-3">Only the competent authority can decide. The decision is signed with your login and hash-chained.</p>
    </form>
  );
}

function Resubmit({ app }: { app: ApplicationDetail }) {
  const resubmit = useResubmit(app.id);
  const [remarks, setRemarks] = useState("");
  return (
    <div>
      <p className="text-[13px] text-ink-2">Fixed the deficiency? Resubmit and the file goes back to {app.currentStage ? STAGE_LABEL[app.currentStage] : "the officer"} with a fresh deadline.</p>
      <Textarea className="mt-2" rows={2} placeholder="What did you change? (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      <Button className="mt-2 w-full" onClick={() => resubmit.mutate(remarks || undefined)} disabled={resubmit.isPending}>
        <PaperPlaneTiltIcon /> Resubmit application
      </Button>
    </div>
  );
}

function Reassign({ app }: { app: ApplicationDetail }) {
  const workload = useWorkload();
  const reassign = useReassign(app.id);
  const role = app.routeStages.find((s) => s.code === app.currentStage)?.assigneeRole;
  const options = (workload.data?.officers ?? []).filter((o) => o.role === role && o.user.id !== app.assignedTo?.id && (!o.region || o.region.id === app.region.id));
  if (!options.length) return null;
  return (
    <div className="border-t border-rule pt-4">
      <div className="caps mb-2">Reassign</div>
      <Select onValueChange={(v) => reassign.mutate(v)}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={`Give to another ${role ? ROLE_LABEL[role].toLowerCase() : "officer"}`} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.user.id} value={o.user.id}>
              <UserSwitchIcon /> {o.user.name} · {o.open} open
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Everything the current user is allowed to do to this file, and nothing else. */
export function ActionsPanel({ app }: { app: ApplicationDetail }) {
  const a = app.allowedActions;
  const closed = ["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED", "WITHDRAWN"].includes(app.status);

  if (closed && app.decision) {
    return (
      <div className="flex flex-col items-center py-2 text-center">
        <Stamp tone={app.status === "REJECTED" ? "tape" : "ok"} tilt={-6} className="!text-[14px]">
          {app.status === "CONDITIONALLY_APPROVED" ? "Approved with conditions" : app.status === "REJECTED" ? "Rejected" : "Approved"}
        </Stamp>
        <p className="mt-4 text-[13px] text-ink-2">“{app.decision.reason}”</p>
        <p className="mt-1 text-[12px] text-ink-3">{app.decision.decidedBy.name}</p>
      </div>
    );
  }
  if (app.status === "WITHDRAWN") return <p className="text-[13px] text-ink-2">Withdrawn by the institution.</p>;

  const parts = [
    a.includes("ADVANCE") && <ForwardOrReturn key="fr" app={app} />,
    a.includes("DECIDE") && <DecisionForm key="d" app={app} />,
    a.includes("RESUBMIT") && <Resubmit key="r" app={app} />,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      {parts.length ? (
        parts
      ) : (
        <p className="text-[13px] leading-relaxed text-ink-2">
          {app.status === "RETURNED" ? (
            <>With the institution for corrections.</>
          ) : (
            <>
              This file is with <b className="text-ink">{app.assignedTo?.name ?? "the next official"}</b>
              {app.currentStage && <> at {STAGE_LABEL[app.currentStage]}</>}. Nothing here needs your action.
            </>
          )}
        </p>
      )}
      {a.includes("REASSIGN") && <Reassign app={app} />}
    </div>
  );
}
