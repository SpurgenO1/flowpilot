"use client";

import { ArrowSquareOutIcon, CheckIcon, FilePdfIcon, SparkleIcon } from "@phosphor-icons/react/dist/ssr";
import { DOC_TYPE_LABEL, DocumentLink, OCR_ENGINE_LABEL, type DocumentRecord } from "@flowpilot/shared";
import { useState } from "react";
import { toast } from "sonner";
import { LevelTag } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { fmtDate, fmtShort, type Level } from "@/lib/format";
import { useVerifyDocument } from "@/lib/hooks/actions";
import { cn } from "@/lib/utils";

export function ExpiryBadge({ doc }: { doc: DocumentRecord }) {
  const v = doc.validity;
  if (!v?.validUntil) return null;
  if (v.status === "RENEWED") return <LevelTag level="ok">Renewed</LevelTag>;
  const left = v.daysLeft ?? 0;
  const level: Level = left < 0 ? "crit" : left <= 30 ? "late" : left <= 90 ? "watch" : "ok";
  const text = left < 0 ? `Expired ${-left}d ago` : left <= 90 ? `Expires in ${left}d` : `Valid till ${fmtShort(v.validUntil)} ${v.validUntil.slice(0, 4)}`;
  return <LevelTag level={level}>{text}</LevelTag>;
}

function VerifyForm({ doc }: { doc: DocumentRecord }) {
  const verify = useVerifyDocument(doc.id);
  const [values, setValues] = useState(() => Object.fromEntries((doc.ocr?.fields ?? []).map((f) => [f.key, f.value])));
  const valid = values.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(values.validUntil);
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        verify.mutate({
          fields: Object.entries(values).map(([key, value]) => ({ key, value })),
          validUntil: valid ? values.validUntil : undefined,
        });
      }}
    >
      {doc.ocr?.fields.map((f) => (
        <label key={f.key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-[13px]">
          <span className="text-ink-3">{f.label}</span>
          <Input
            value={values[f.key] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            type={f.key === "validUntil" ? "date" : "text"}
            className="h-8 font-mono text-[13px]"
          />
          <span className={cn("text-right font-mono text-[11px]", f.confidence < 0.9 ? "text-watch-ink" : "text-ink-3")}>{Math.round(f.confidence * 100)}%</span>
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button size="sm" type="submit" disabled={verify.isPending}>
          <CheckIcon weight="bold" /> Values match the document, verify
        </Button>
        <span className="text-[12px] text-ink-3">Correct any value first; the correction is written to the audit trail.</span>
      </div>
    </form>
  );
}

/** Files are private in MinIO; this asks the API for a five-minute signed link and opens it. */
function OpenFile({ doc }: { doc: DocumentRecord }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={async () => {
        // open the tab inside the click so popup blockers allow it, then point it at the link
        const tab = window.open("", "_blank");
        setBusy(true);
        try {
          const { url } = await api(`/documents/${doc.id}/link`, { schema: DocumentLink });
          if (tab) tab.location.href = url;
          else window.location.assign(url);
        } catch (e) {
          tab?.close();
          toast.error(e instanceof ApiError ? e.message : "Could not open the file");
        } finally {
          setBusy(false);
        }
      }}
    >
      <ArrowSquareOutIcon /> Open
    </Button>
  );
}

/** Documents on file. Officers confirm what OCR read before it counts. */
export function DocumentList({ docs, canVerify }: { docs: DocumentRecord[]; canVerify: boolean }) {
  const [open, setOpen] = useState<string | null>(() => docs.find((d) => !d.verifiedAt && d.ocr)?.id ?? null);
  if (!docs.length) return <p className="px-1 py-4 text-[13px] text-ink-3">No documents on file yet.</p>;
  return (
    <ul className="divide-y divide-rule">
      {docs.map((d) => {
        const isOpen = open === d.id;
        return (
          <li key={d.id} className="py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <FilePdfIcon className="size-5 shrink-0 text-tape/80" />
              <div className="min-w-0 flex-[1_1_14rem]">
                <div className="text-[14px] font-medium text-ink">{DOC_TYPE_LABEL[d.docType]}</div>
                <div className="truncate font-mono text-[11px] text-ink-3">
                  {d.fileName} · uploaded {fmtShort(d.uploadedAt)}
                </div>
              </div>
              <ExpiryBadge doc={d} />
              {d.verifiedAt ? (
                <span className="inline-flex items-center gap-1 text-[12px] text-ok-ink" title={`Verified ${fmtDate(d.verifiedAt)}`}>
                  <CheckIcon weight="bold" className="size-3.5" /> Verified{d.verifiedBy ? ` · ${d.verifiedBy.name}` : ""}
                </span>
              ) : (
                <span className="text-[12px] font-medium text-late-ink">Needs verification</span>
              )}
              <OpenFile doc={d} />
              {d.ocr && (
                <Button variant="ghost" size="sm" onClick={() => setOpen(isOpen ? null : d.id)} aria-expanded={isOpen}>
                  {isOpen ? "Hide" : "OCR"} {isOpen ? "▴" : "▾"}
                </Button>
              )}
            </div>
            {d.ocr && isOpen && (
              <div className="animate-rise mt-3 ml-8 rounded-[4px] border border-dashed border-rule-2 bg-sheet-2/70 p-3">
                <div className="mb-1 flex items-center gap-1.5 text-[12px] text-ink-3">
                  <SparkleIcon className="size-3.5" /> {OCR_ENGINE_LABEL[d.ocr.engine]}. Extracted, needs verification.
                </div>
                {!d.verifiedAt && canVerify ? (
                  <VerifyForm doc={d} />
                ) : (
                  <table className="w-full text-[13px]">
                    <tbody>
                      {d.ocr.fields.map((f) => (
                        <tr key={f.key} className="border-b border-rule/60 last:border-0">
                          <td className="py-1.5 pr-3 text-ink-3">{f.label}</td>
                          <td className="py-1.5 pr-3 font-mono text-ink">{f.key === "validUntil" ? fmtDate(f.value) : f.value}</td>
                          <td className="py-1.5 text-right font-mono text-[11px] text-ink-3">{Math.round(f.confidence * 100)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
