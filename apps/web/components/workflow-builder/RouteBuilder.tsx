"use client";

import "@xyflow/react/dist/style.css";
import { FloppyDiskIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import {
  ROLE_LABEL,
  RouteTemplateBody,
  STAGE_LABEL,
  STAGE_LONG,
  type Role,
  type RouteStage,
  type RouteTemplate,
  type StageCode,
} from "@flowpilot/shared";
import { Background, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { useMemo, useState } from "react";
import { routeColour } from "@/components/applications/StageTimeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useSaveRoute } from "@/lib/hooks/actions";
import { cn } from "@/lib/utils";

type StationData = { code: StageCode | "START"; sla?: number; role?: Role; canReturn?: boolean; colour: string; selected: boolean };

/* A station on the route map. */
function Station({ data }: NodeProps<Node<StationData>>) {
  if (data.code === "START") {
    return (
      <div className="flex items-center gap-2 rounded-full border-2 border-dashed border-rule-2 bg-sheet px-3 py-1.5 text-[12px] text-ink-3">
        Submitted
        <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-ink-3" />
      </div>
    );
  }
  return (
    <div
      className={cn("w-[170px] rounded-[6px] border bg-sheet px-3 py-2.5 shadow-paper transition-shadow", data.selected ? "border-ink shadow-lift" : "border-rule")}
      style={{ borderTop: `4px solid ${data.colour}` }}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0" style={{ background: data.colour }} />
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] font-semibold text-ink">{STAGE_LABEL[data.code]}</span>
        <span className="font-mono text-[12px] text-ink-2">{data.sla}d</span>
      </div>
      <div className="mt-0.5 truncate text-[11px] text-ink-3">{data.role ? ROLE_LABEL[data.role] : ""}</div>
      <div className="mt-1 text-[10px] text-ink-3">{data.code === "DECISION" ? "human decision" : data.canReturn ? "can return for deficiency" : "no returns"}</div>
      {data.code !== "DECISION" && <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0" style={{ background: data.colour }} />}
    </div>
  );
}

const nodeTypes = { station: Station };
const ROLES: Role[] = ["SCRUTINY_OFFICER", "REGIONAL_OFFICER", "COMMITTEE_MEMBER", "BUREAU_HEAD"];
const ALL_STAGES: StageCode[] = ["SCRUTINY", "EVC", "SAC_SHC"];
const GAP = 220;

/** React Flow editor for one route template. Saving publishes a new version; cases in progress keep theirs. */
export function RouteBuilder({ route }: { route: RouteTemplate }) {
  const save = useSaveRoute();
  const [name, setName] = useState(route.name);
  const [stages, setStages] = useState<RouteStage[]>(route.stages);
  const [selected, setSelected] = useState<StageCode | null>(stages[0]?.code ?? null);
  const colour = routeColour(route.code);

  const nodes: Node<StationData>[] = useMemo(
    () => [
      { id: "START", type: "station", position: { x: 0, y: 32 }, data: { code: "START", colour, selected: false }, draggable: false, selectable: false },
      ...stages.map((s, i) => ({
        id: s.code,
        type: "station",
        position: { x: 120 + i * GAP, y: 0 },
        data: { code: s.code, sla: s.slaDays, role: s.assigneeRole, canReturn: s.canReturn, colour, selected: selected === s.code },
        draggable: s.code !== "DECISION",
      })),
    ],
    [stages, selected, colour],
  );

  const edges: Edge[] = useMemo(
    () =>
      ["START", ...stages.map((s) => s.code)].slice(0, -1).map((from, i) => ({
        id: `${from}-${stages[i].code}`,
        source: from,
        target: stages[i].code,
        type: "default",
        style: { stroke: colour, strokeWidth: 3 },
      })),
    [stages, colour],
  );

  const body = { code: route.code, name, stages: stages.map((s, i) => ({ ...s, sequence: i + 1 })) };
  const check = RouteTemplateBody.safeParse(body);
  const dirty = JSON.stringify(body.stages) !== JSON.stringify(route.stages) || name !== route.name;
  const sel = stages.find((s) => s.code === selected);
  const missing = ALL_STAGES.filter((c) => !stages.some((s) => s.code === c));
  const edit = (code: StageCode, patch: Partial<RouteStage>) => setStages((list) => list.map((s) => (s.code === code ? { ...s, ...patch } : s)));
  const total = stages.reduce((s, x) => s + x.slaDays, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Label htmlFor="rname" className="text-[13px]">Route name</Label>
          <Input id="rname" className="mt-1" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="text-right text-[13px]">
          <div className="text-ink-3">End-to-end SLA</div>
          <div className="text-[1.4rem] font-semibold text-ink">{total} days</div>
        </div>
      </div>

      <div className="h-[200px] overflow-hidden rounded-[6px] border border-rule bg-[#fdfbf5]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
          nodesConnectable={false}
          zoomOnScroll={false}
          panOnScroll={false}
          onNodeClick={(_, n) => n.id !== "START" && setSelected(n.id as StageCode)}
          onNodeDragStop={(_, dragged) => {
            // reorder by where the station was dropped; Decision always stays last
            setStages((list) => {
              const xs = new Map(list.map((s, i) => [s.code, 120 + i * GAP]));
              xs.set(dragged.id as StageCode, dragged.position.x);
              const review = list.filter((s) => s.code !== "DECISION").sort((a, b) => xs.get(a.code)! - xs.get(b.code)!);
              return [...review, ...list.filter((s) => s.code === "DECISION")];
            });
          }}
        >
          <Background color="#cec4ae" gap={20} size={1} />
        </ReactFlow>
      </div>
      <p className="text-[12px] text-ink-3">Drag a station left or right to reorder it. Click one to edit it. Decision always comes last and is always a human decision.</p>

      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        {sel ? (
          <div className="sheet grid gap-4 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="text-[15px] font-semibold text-ink">{STAGE_LABEL[sel.code]}</div>
              <div className="text-[12px] text-ink-3">{STAGE_LONG[sel.code]}</div>
            </div>
            <label className="text-[13px]">
              <span className="text-ink-2">SLA days</span>
              <Input type="number" min={1} max={365} className="mt-1" value={sel.slaDays} onChange={(e) => edit(sel.code, { slaDays: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
            <label className="text-[13px]">
              <span className="text-ink-2">Worked by</span>
              <Select value={sel.assigneeRole} onValueChange={(v) => edit(sel.code, { assigneeRole: v as Role })} disabled={sel.code === "DECISION"}>
                <SelectTrigger className="mt-1 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-ink-2">
              <Switch checked={sel.canReturn} disabled={sel.code === "DECISION"} onCheckedChange={(v) => edit(sel.code, { canReturn: v })} />
              Can return for deficiency
            </label>
            {sel.code !== "DECISION" && (
              <Button
                variant="ghost"
                className="self-end justify-self-start text-tape hover:bg-tape-wash"
                onClick={() => {
                  setStages((l) => l.filter((s) => s.code !== sel.code));
                  setSelected(null);
                }}
              >
                <TrashIcon /> Remove stage
              </Button>
            )}
          </div>
        ) : (
          <div className="sheet p-4 text-[13px] text-ink-3">Click a station to edit it.</div>
        )}
        <div className="flex flex-col gap-2">
          {missing.map((m) => (
            <Button
              key={m}
              variant="outline"
              onClick={() => {
                const role: Role = m === "SCRUTINY" ? "SCRUTINY_OFFICER" : m === "EVC" ? "REGIONAL_OFFICER" : "COMMITTEE_MEMBER";
                setStages((l) => [...l.filter((s) => s.code !== "DECISION"), { code: m, sequence: 0, slaDays: 15, assigneeRole: role, canReturn: true, humanOnly: false }, ...l.filter((s) => s.code === "DECISION")]);
                setSelected(m);
              }}
            >
              <PlusIcon /> Add {STAGE_LABEL[m]}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-4">
        {!check.success && <span className="text-[13px] text-tape">{check.error.issues[0]?.message}</span>}
        {check.success && dirty && <span className="text-[13px] text-watch-ink">Unsaved changes. {route.inUse} case{route.inUse === 1 ? "" : "s"} in progress keep version {route.version}.</span>}
        <Button className="ml-auto" disabled={!check.success || !dirty || save.isPending} onClick={() => check.success && save.mutate({ id: route.id, body: check.data })}>
          <FloppyDiskIcon /> Publish version {route.version + 1}
        </Button>
      </div>
    </div>
  );
}
