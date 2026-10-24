"use client";

import { ArrowSquareOutIcon, CheckIcon, FilePdfIcon, SparkleIcon, WarningIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { DOC_TYPE_LABEL, DocumentLink, EXPIRING_DOC_TYPES, handbookDocumentFor, OCR_ENGINE_LABEL, verificationChecksFor, type DocumentRecord } from "@flowpilot/shared";
import { useState } from "react";
import { toast } from "sonner";
import { LevelTag } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { useNow } from "@/lib/auth";
import { fmtDate, fmtShort, type Level } from "@/lib/format";
import { useRejectDocument, useVerifyDocument } from "@/lib/hooks/actions";
import { cn } from "@/lib/utils";
import { UploadDocument } from "./UploadDocument";

export function ExpiryBadge({ doc }: { doc: DocumentRecord }) {
  const v = doc.validity;
  if (!v?.validUntil) return null;
  if (v.status === "RENEWED") return <LevelTag level="ok">Renewed</LevelTag>;
  const left = v.daysLeft ?? 0;
  const level: Level = left < 0 ? "crit" : left <= 30 ? "late" : left <= 90 ? "watch" : "ok";
  const text = left < 0 ? `Expired ${-left}d ago` : left <= 90 ? `Expires in ${left}d` : `Valid till ${fmtShort(v.validUntil)} ${v.validUntil.slice(0, 4)}`;
  return <LevelTag level={level}>{text}</LevelTag>;
}

/** What the document is, in the handbook's words when it was uploaded against a handbook requirement. */
const labelOf = (d: DocumentRecord) => handbookDocumentFor(d.fileName)?.label ?? DOC_TYPE_LABEL[d.docType];

/** A rejected document the institution has since uploaded a newer copy of. */
const isReplaced = (d: DocumentRecord, docs: DocumentRecord[]) =>
  !!d.rejection && docs.some((o) => o.id !== d.id && labelOf(o) === labelOf(d) && o.uploadedAt > d.rejection!.at);

/**
 * The officer reads the file against the handbook: open it, tick every check, confirm the details.
 * Anything that does not hold is a rejection with a reason, never a verification.
 */
function ReviewPanel({ doc }: { doc: DocumentRecord }) {
  const verify = useVerifyDocument(doc.id);
  const reject = useRejectDocument(doc.id);
  const today = useNow().slice(0, 10);
  const checks = verificationChecksFor(doc);
  const expiring = EXPIRING_DOC_TYPES.includes(doc.docType);
  const ocrFields = doc.ocr?.fields ?? [];
  const [opened, setOpened] = useState(false);
  const [ticked, setTicked] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(ocrFields.map((f) => [f.key, f.value])));
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const validUntil = values.validUntil ?? "";
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(validUntil);
  const expired = dateOk && validUntil < today;
  const unticked = checks.filter((c) => !ticked.includes(c));
  const todo = [
    !opened && "open the file",
    unticked.length > 0 && `tick ${unticked.length} more check${unticked.length > 1 ? "s" : ""}`,
    expiring && !dateOk && "enter the validity date",
  ].filter((x): x is string => !!x);
  const canVerify = !todo.length && !expired;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("grid size-5 place-items-center rounded-full text-[11px] font-semibold", opened ? "bg-ok-wash text-ok-ink" : "bg-ink text-sheet")}>
          {opened ? <CheckIcon weight="bold" className="size-3" /> : 1}
        </span>
        <span className="text-[13px] text-ink">{opened ? "File opened. Read it carefully, then check each item below." : "Open the file and read it before anything else."}</span>
        <OpenFile doc={doc} variant={opened ? "ghost" : "default"} onOpened={() => setOpened(true)} />
      </div>

      <fieldset disabled={!opened} className={cn("space-y-2 transition-opacity", !opened && "opacity-50")}>
        <legend className="caps mb-2">2 · Does the document show all of this?</legend>
        {checks.map((c) => (
          <label key={c} className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-ink-2">
            <Checkbox className="mt-0.5" disabled={!opened} checked={ticked.includes(c)} onCheckedChange={(on) => setTicked((t) => (on ? [...t, c] : t.filter((x) => x !== c)))} />
            <span>{c}</span>
          </label>
        ))}
      </fieldset>

      {(ocrFields.length > 0 || expiring) && (
        <fieldset disabled={!opened} className={cn("space-y-2", !opened && "opacity-50")}>
          <legend className="caps mb-2">3 · Details as printed on the document</legend>
          {doc.ocr && ocrFields.length > 0 && (
            <p className="flex items-center gap-1.5 text-[12px] text-ink-3">
              <SparkleIcon className="size-3.5" /> {OCR_ENGINE_LABEL[doc.ocr.engine]} read these. Correct anything that differs from the file.
            </p>
          )}
          {ocrFields.map((f) => (
            <label key={f.key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-[13px]">
              <span className="text-ink-3">{f.label}</span>
              <Input value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} type={f.key === "validUntil" ? "date" : "text"} className="h-8 font-mono text-[13px]" />
              <span className={cn("text-right font-mono text-[11px]", f.confidence < 0.9 ? "text-watch-ink" : "text-ink-3")}>{Math.round(f.confidence * 100)}%</span>
            </label>
          ))}
          {expiring && !ocrFields.some((f) => f.key === "validUntil") && (
            <label className="grid grid-cols-[7rem_1fr_3rem] items-center gap-2 text-[13px]">
              <span className="text-ink-3">Valid until</span>
              <Input value={validUntil} onChange={(e) => setValues((v) => ({ ...v, validUntil: e.target.value }))} type="date" className="h-8 font-mono text-[13px]" />
              <span />
            </label>
          )}
          {expired && (
            <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-late-ink">
              <WarningIcon className="size-4" /> This expired on {fmtDate(validUntil)}. It cannot be verified; reject it and ask for a current one.
            </p>
          )}
        </fieldset>
      )}

      {rejecting ? (
        <div className="space-y-2 rounded-[4px] border border-late/30 bg-late-wash/50 p-3">
          <label htmlFor={`reason-${doc.id}`} className="text-[13px] font-medium text-ink">
            What is wrong, and what should the institution upload instead?
          </label>
          <Textarea
            id={`reason-${doc.id}`}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. The affidavit is not notarised, and the intake it states (120) does not match the application (180)."
          />
          {unticked.length > 0 && (
            <div className="text-[12px] text-ink-3">
              The {unticked.length} unticked check{unticked.length > 1 ? "s are" : " is"} sent too, as not met.
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" disabled={reason.trim().length < 10 || reject.isPending} onClick={() => reject.mutate({ reason: reason.trim(), failedChecks: unticked })}>
              <XIcon weight="bold" /> Reject and ask for a corrected copy
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3">
          <Button
            size="sm"
            disabled={!canVerify || verify.isPending}
            onClick={() =>
              verify.mutate({
                fields: Object.entries(values)
                  .filter(([, v]) => v.trim())
                  .map(([key, value]) => ({ key, value: value.trim() })),
                validUntil: dateOk ? validUntil : undefined,
                checks: ticked,
              })
            }
          >
            <CheckIcon weight="bold" /> Everything checks out, verify
          </Button>
          <Button size="sm" variant="outline" disabled={!opened} onClick={() => setRejecting(true)}>
            <XIcon /> Something is wrong, reject…
          </Button>
          {todo.length > 0 && <span className="text-[12px] text-ink-3">To verify: {todo.join(", ")}.</span>}
        </div>
      )}
    </div>
  );
}

/** Why an officer turned the file down, and (for the institution) where to upload the corrected copy. */
function Rejection({ doc, canUpload, replaced }: { doc: DocumentRecord; canUpload: boolean; replaced: boolean }) {
  const r = doc.rejection!;
  const aph = handbookDocumentFor(doc.fileName);
  return (
    <div className="mt-3 ml-8 rounded-[4px] border border-late/30 bg-late-wash/50 p-3 text-[13px]">
      <div className="caps !text-late-ink">
        Rejected{r.by ? ` by ${r.by.name}` : ""} · {fmtDate(r.at)}
      </div>
      <p className="mt-1 text-ink">{r.reason}</p>
      {r.failedChecks.length > 0 && (
        <ul className="mt-2 space-y-1 text-ink-2">
          {r.failedChecks.map((c) => (
            <li key={c} className="flex items-start gap-1.5">
              <XIcon className="mt-0.5 size-3.5 shrink-0 text-late-ink" /> {c}
            </li>
          ))}
        </ul>
      )}
      {replaced ? (
        <p className="mt-2 text-[12.5px] text-ink-3">A corrected copy has been uploaded and is listed separately.</p>
      ) : (
        canUpload && (
          <div className="mt-3">
            <UploadDocument
              compact
              docType={doc.docType}
              applicationId={doc.applicationId ?? undefined}
              undertakingId={doc.undertakingId ?? undefined}
              fileLabel={aph?.label}
              pdfOnly={aph ? !aph.formats.includes("PHOTO") : false}
              prompt={`Upload the corrected ${labelOf(doc).toLowerCase()}`}
            />
          </div>
        )
      )}
    </div>
  );
}

/** Files are private in MinIO; this asks the API for a five-minute signed link and opens it. */
function OpenFile({ doc, variant = "ghost", onOpened }: { doc: DocumentRecord; variant?: "ghost" | "default"; onOpened?: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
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
          onOpened?.();
        } catch (e) {
          tab?.close();
          toast.error(e instanceof ApiError ? e.message : "Could not open the file");
        } finally {
          setBusy(false);
        }
      }}
    >
      <ArrowSquareOutIcon /> {onOpened ? "Open the file" : "Open"}
    </Button>
  );
}

/** Documents on file. An officer reads each one against the handbook before it counts. */
export function DocumentList({ docs, canVerify, canUpload = false }: { docs: DocumentRecord[]; canVerify: boolean; canUpload?: boolean }) {
  const reviewable = (d: DocumentRecord) => canVerify && !d.verifiedAt && !d.rejection;
  const [open, setOpen] = useState<string | null>(() => docs.find(reviewable)?.id ?? null);
  if (!docs.length) return <p className="px-1 py-4 text-[13px] text-ink-3">No documents on file yet.</p>;
  return (
    <ul className="divide-y divide-rule">
      {docs.map((d) => {
        const isOpen = open === d.id;
        const review = reviewable(d);
        const replaced = isReplaced(d, docs);
        const hasDetails = review || !!d.ocr || d.confirmedChecks.length > 0;
        return (
          <li key={d.id} className="py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <FilePdfIcon className="size-5 shrink-0 text-tape/80" />
              <div className="min-w-0 flex-[1_1_14rem]">
                <div className="text-[14px] font-medium text-ink">{labelOf(d)}</div>
                <div className="truncate font-mono text-[11px] text-ink-3">
                  {d.fileName} · uploaded {fmtShort(d.uploadedAt)}
                </div>
              </div>
              <ExpiryBadge doc={d} />
              {d.verifiedAt ? (
                <span className="inline-flex items-center gap-1 text-[12px] text-ok-ink" title={`Verified ${fmtDate(d.verifiedAt)}`}>
                  <CheckIcon weight="bold" className="size-3.5" /> Verified{d.verifiedBy ? ` · ${d.verifiedBy.name}` : ""}
                </span>
              ) : d.rejection ? (
                <span className={cn("inline-flex items-center gap-1 text-[12px] font-medium", replaced ? "text-ink-3" : "text-late-ink")}>
                  <XIcon weight="bold" className="size-3.5" /> {replaced ? "Rejected, replaced" : "Rejected, corrected copy needed"}
                </span>
              ) : (
                <span className="text-[12px] font-medium text-watch-ink">Waiting for an officer to check</span>
              )}
              {!review && <OpenFile doc={d} />}
              {hasDetails && (
                <Button variant={review && !isOpen ? "outline" : "ghost"} size="sm" onClick={() => setOpen(isOpen ? null : d.id)} aria-expanded={isOpen}>
                  {review ? "Review" : "Details"} {isOpen ? "▴" : "▾"}
                </Button>
              )}
            </div>
            {d.rejection && <Rejection doc={d} canUpload={canUpload} replaced={replaced} />}
            {isOpen && hasDetails && (
              <div className="animate-rise mt-3 ml-8 rounded-[4px] border border-dashed border-rule-2 bg-sheet-2/70 p-4">
                {review ? (
                  <ReviewPanel doc={d} />
                ) : (
                  <div className="space-y-3 text-[13px]">
                    {d.confirmedChecks.length > 0 && (
                      <div>
                        <div className="caps mb-1.5">Checked by the officer</div>
                        <ul className="space-y-1 text-ink-2">
                          {d.confirmedChecks.map((c) => (
                            <li key={c} className="flex items-start gap-1.5">
                              <CheckIcon weight="bold" className="mt-0.5 size-3.5 shrink-0 text-ok-ink" /> {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {d.ocr && (
                      <div>
                        <div className="mb-1 flex items-center gap-1.5 text-[12px] text-ink-3">
                          <SparkleIcon className="size-3.5" /> {OCR_ENGINE_LABEL[d.ocr.engine]}
                          {d.verifiedAt ? ", confirmed by the officer" : ", not yet confirmed"}
                        </div>
                        <table className="w-full">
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
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
