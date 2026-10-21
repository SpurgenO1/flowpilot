"use client";

import { DownloadSimpleIcon, FilePdfIcon } from "@phosphor-icons/react/dist/ssr";
import { istDate, type ReportType } from "@flowpilot/shared";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { download, ApiError } from "@/lib/api";
import { useMe } from "@/lib/auth";

const REPORTS: { type: ReportType; title: string; body: string }[] = [
  { type: "pendency", title: "Pendency", body: "Pending files by region and stage, as on the dashboard heatmap." },
  { type: "overdue", title: "Overdue cases", body: "Every file past its stage SLA, with who holds it and what is blocking it." },
  { type: "evc", title: "EVC visits", body: "Queue, schedule, panels and report dates for every visit." },
  { type: "undertakings", title: "Undertakings", body: "Conditions, due dates, status and escalation level." },
  { type: "documents", title: "Document validity", body: "Leases and certificates with expiry dates and verification state." },
  { type: "region-performance", title: "Region performance", body: "Active files, files past SLA and decisions per region." },
];

/** Consolidated reports (GET /reports/:type?format=csv|pdf). */
export function ReportsList() {
  const me = useMe();
  const [busy, setBusy] = useState<string | null>(null);
  const get = async (type: ReportType, format: "csv" | "pdf") => {
    setBusy(`${type}:${format}`);
    try {
      await download(`/reports/${type}?format=${format}`, `flowpilot-${type}-${istDate(me.now)}.${format}`);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {REPORTS.map((r) => (
        <li key={r.type} className="sheet flex flex-col p-5">
          <div className="caps">{me.scope.label}</div>
          <h3 className="display mt-1 text-[1.25rem] text-ink">{r.title}</h3>
          <p className="mt-1 flex-1 text-[14px] text-ink-2">{r.body}</p>
          <div className="mt-4 flex gap-2">
            <Button size="sm" onClick={() => get(r.type, "csv")} disabled={!!busy}>
              <DownloadSimpleIcon /> CSV
            </Button>
            <Button size="sm" variant="outline" onClick={() => get(r.type, "pdf")} disabled={!!busy}>
              <FilePdfIcon /> PDF
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
