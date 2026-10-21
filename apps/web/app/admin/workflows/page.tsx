"use client";

import { STAGE_LABEL } from "@flowpilot/shared";
import { useState } from "react";
import { RouteChip } from "@/components/applications/StageTimeline";
import { DashboardSection } from "@/components/dashboard/panels";
import { Loading, PageHeader } from "@/components/paper/marks";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RouteBuilder } from "@/components/workflow-builder/RouteBuilder";
import { useSetTypeRoute } from "@/lib/hooks/actions";
import { useAdminApplicationTypes, useRoutes } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

/** Module A: no-code workflow builder. APH routes and which application type takes which route. */
export default function Workflows() {
  const routes = useRoutes();
  const types = useAdminApplicationTypes();
  const setRoute = useSetTypeRoute();
  const [pick, setPick] = useState<string | null>(null);
  const selected = routes.data?.find((r) => r.code === pick) ?? routes.data?.[0];

  return (
    <div className="space-y-10">
      <PageHeader
        kicker="Module A · no-code workflow builder"
        title="Routes and stages"
        lede="The APH changes every year. When it does, change routes, stage order and SLA days here: no developer, no deployment. Saving publishes a new version; cases already in progress keep the version they started with."
      />
      {routes.isLoading || !selected ? (
        <Loading rows={3} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
          <ul className="space-y-2">
            {routes.data!.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setPick(r.code)}
                  className={cn("w-full rounded-[5px] border p-3 text-left transition-colors", r.id === selected.id ? "border-ink bg-sheet shadow-paper" : "border-rule hover:bg-sheet/60")}
                >
                  <div className="flex items-center justify-between">
                    <RouteChip code={r.code} name={r.name} />
                    <span className="font-mono text-[11px] text-ink-3">v{r.version}</span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-ink-3">{r.stages.map((s) => STAGE_LABEL[s.code]).join(" → ")}</div>
                  <div className="mt-1 text-[11px] text-ink-3">
                    {r.inUse} in progress · {r.applicationTypes.length} application type{r.applicationTypes.length === 1 ? "" : "s"}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <div className="sheet p-5">
            <RouteBuilder key={`${selected.id}`} route={selected} />
          </div>
        </div>
      )}

      <DashboardSection kicker="application_types" title="Which application type takes which route">
        <div className="sheet divide-y divide-rule">
          {types.data?.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <span className="text-[14px] text-ink">{t.name}</span>
              <Select value={t.routeTemplateId} onValueChange={(v) => setRoute.mutate({ id: t.id, routeTemplateId: v })}>
                <SelectTrigger className="w-60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {routes.data?.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-ink-3">New submissions follow this table immediately. Applications already submitted keep their route.</p>
      </DashboardSection>
    </div>
  );
}
