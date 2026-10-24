"use client";

import { CloudArrowUpIcon, FilePdfIcon, SparkleIcon } from "@phosphor-icons/react/dist/ssr";
import { aphFileName, DOC_TYPE_LABEL, type DocType, type DocumentRecord } from "@flowpilot/shared";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/format";
import { useUploadDocument } from "@/lib/hooks/actions";
import { cn } from "@/lib/utils";

/**
 * Upload → OCR reads it → the uploader sees what was read. Nothing extracted
 * counts until an official verifies it (blueprint: AI with human verification).
 */
export function UploadDocument({
  docType,
  applicationId,
  undertakingId,
  renewsDocumentId,
  prompt,
  onUploaded,
  compact = false,
  fileLabel,
  pdfOnly = false,
}: {
  docType: DocType;
  applicationId?: string;
  undertakingId?: string;
  renewsDocumentId?: string;
  prompt?: string;
  onUploaded?: (doc: DocumentRecord) => void;
  compact?: boolean;
  /** Names the stored file after a handbook requirement, so the case checklist can match it. */
  fileLabel?: string;
  pdfOnly?: boolean;
}) {
  const upload = useUploadDocument();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [doc, setDoc] = useState<DocumentRecord | null>(null);

  const send = (file: File | undefined) => {
    if (!file) return;
    const named = fileLabel ? new File([file], aphFileName({ label: fileLabel }, file.name), { type: file.type }) : file;
    upload.mutate(
      { file: named, fields: { docType, applicationId, undertakingId, renewsDocumentId } },
      {
        onSuccess: (d) => {
          setDoc(d);
          onUploaded?.(d);
        },
      },
    );
  };

  if (doc) {
    return (
      <div className="animate-rise rounded-[5px] border border-rule bg-sheet p-4">
        <div className="flex items-center gap-3">
          <FilePdfIcon className="size-7 text-tape/80" />
          <div className="min-w-0">
            <div className="truncate text-[14px] font-medium text-ink">{doc.fileName}</div>
            <div className="font-mono text-[11px] text-ink-3">sha256 {doc.sha256.slice(0, 16)}…</div>
          </div>
        </div>
        {doc.ocr && (
          <>
            <table className="mt-3 w-full text-[13px]">
              <tbody>
                {doc.ocr.fields.map((f) => (
                  <tr key={f.key} className="border-b border-rule/70 last:border-0">
                    <td className="py-1.5 pr-3 text-ink-3">{f.label}</td>
                    <td className="py-1.5 pr-3 font-mono text-ink">{f.key === "validUntil" ? fmtDate(f.value) : f.value}</td>
                    <td className="py-1.5 text-right font-mono text-[11px] text-ink-3">{Math.round(f.confidence * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 flex items-start gap-1.5 text-[12px] text-ink-3">
              <SparkleIcon className="mt-0.5 size-3.5 shrink-0" /> Extracted, needs verification. An AICTE officer checks these values before they count.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        send(e.dataTransfer.files[0]);
      }}
      className={cn(
        "flex flex-col items-center rounded-[5px] border-2 border-dashed text-center transition-colors",
        compact ? "px-4 py-5" : "px-6 py-8",
        over ? "border-blue bg-blue-wash/60" : "border-rule-2 bg-sheet/60",
      )}
    >
      <CloudArrowUpIcon className="size-8 text-ink-3" />
      <p className="mt-2 text-[14px] font-medium text-ink">{prompt ?? `Drop the ${DOC_TYPE_LABEL[docType].toLowerCase()} here`}</p>
      <p className="mt-0.5 text-[12px] text-ink-3">{pdfOnly ? "PDF only" : "PDF or a clear photo"}, up to 10 MB. Dates are read for you.</p>
      <Button className="mt-3" onClick={() => input.current?.click()} disabled={upload.isPending}>
        {upload.isPending ? "Reading the document…" : "Choose file"}
      </Button>
      <input ref={input} type="file" accept={pdfOnly ? ".pdf" : ".pdf,.png,.jpg,.jpeg,.txt"} className="sr-only" onChange={(e) => send(e.target.files?.[0])} />
    </div>
  );
}
