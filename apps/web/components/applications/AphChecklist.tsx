"use client";

import { CheckCircleIcon, CircleDashedIcon, UploadSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import {
  APH_LEVEL_LABEL,
  aphDocumentsFor,
  aphFileMatches,
  aphProgramme,
  aphQuestionsFor,
  aphRequirementFor,
  type AphContext,
  type AphDocument,
  type AphLevel,
  type ApplicationDetail,
} from "@flowpilot/shared";
import { useState } from "react";
import { UploadDocument } from "@/components/documents/UploadDocument";
import { SectionHead } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";

function ChecklistRow({ doc, onFile, appId, canUpload }: { doc: AphDocument; onFile: boolean; appId: string; canUpload: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <div className="flex items-start gap-3">
        {onFile ? (
          <CheckCircleIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-ok-ink" />
        ) : (
          <CircleDashedIcon className={doc.required ? "mt-0.5 size-4 shrink-0 text-tape" : "mt-0.5 size-4 shrink-0 text-ink-3"} />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] text-ink">
            {doc.label}
            {!doc.required && <span className="ml-1 text-ink-3">(if applicable)</span>}
          </div>
          <div className="font-mono text-[11px] text-ink-3">
            {doc.ref} · {doc.formats.includes("PHOTO") ? "PDF or photo" : "PDF only"}
          </div>
        </div>
        {!onFile && canUpload && !open && (
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            <UploadSimpleIcon /> Upload
          </Button>
        )}
      </div>
      {open && !onFile && (
        <div className="mt-3 pl-7">
          <UploadDocument compact docType={doc.docType} applicationId={appId} fileLabel={doc.label} pdfOnly={!doc.formats.includes("PHOTO")} prompt={`Drop the ${doc.label.toLowerCase()} here`} />
        </div>
      )}
    </li>
  );
}

/** For applications made through the handbook form: the answers given, and which handbook documents are on file. */
export function AphChecklist({ app }: { app: ApplicationDetail }) {
  const level = app.details.aphLevel as AphLevel | undefined;
  if (!level) return null; // made before the handbook form existed
  const programme = aphProgramme(String(app.details.aphProgramme ?? ""));
  const req = aphRequirementFor(app.applicationType.name);
  const ctx: AphContext = {
    programme,
    level,
    answers: Object.fromEntries(Object.entries(app.details).map(([k, v]) => [k, String(v)])),
    today: app.submittedAt.slice(0, 10),
  };
  const answered = aphQuestionsFor(req, ctx).filter((q) => app.details[q.key] !== undefined);
  const docs = aphDocumentsFor(req, ctx);
  // a rejected file does not count: the institution still owes a corrected copy
  const onFile = (d: AphDocument) => app.documents.some((f) => !f.rejection && aphFileMatches(d, f.fileName));
  const missing = docs.filter((d) => d.required && !onFile(d)).length;
  const canUpload = app.allowedActions.includes("UPLOAD");

  return (
    <section>
      <SectionHead kicker={`Approval Process Handbook · ${req.ref}`} title="What the handbook asks for" />
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="sheet p-5">
          <div className="caps mb-3">Answers given at submission</div>
          <dl className="space-y-3 text-[13px]">
            <div>
              <dt className="text-ink-3">Programme</dt>
              <dd className="text-ink">
                {programme?.name ?? "—"}, {APH_LEVEL_LABEL[level]} · {String(app.details.course ?? "")}
              </dd>
            </div>
            {answered.map((q) => {
              const v = String(app.details[q.key]);
              const warning = q.warn?.(v, ctx);
              return (
                <div key={q.key}>
                  <dt className="text-ink-3">{q.label}</dt>
                  <dd className={warning ? "text-late-ink" : "text-ink"}>
                    {v}
                    {warning && <span className="mt-0.5 block text-[12px]">{warning}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
        <div className="sheet px-5 pt-5 pb-2">
          <div className="caps">
            Documents · {missing ? <span className="text-tape">{missing} required missing</span> : <span className="text-ok-ink">all required on file</span>}
          </div>
          <ul className="mt-1 divide-y divide-rule">
            {docs.map((d) => (
              <ChecklistRow key={d.key} doc={d} onFile={onFile(d)} appId={app.id} canUpload={canUpload} />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
