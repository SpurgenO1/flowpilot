"use client";

import {
  BookOpenTextIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  FilePdfIcon,
  ImageIcon,
  PaperclipIcon,
  PaperPlaneTiltIcon,
  WarningIcon,
  XIcon,
} from "@phosphor-icons/react/dist/ssr";
import {
  APH_LEVEL_LABEL,
  APH_PROGRAMMES,
  aphDocumentsFor,
  aphFileName,
  aphProgramme,
  aphQuestionsFor,
  aphRequirementFor,
  CreateApplicationBody,
  type AphContext,
  type AphDocument,
  type AphLevel,
  type AphQuestion,
} from "@flowpilot/shared";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "@/lib/auth";
import { useSubmitApplication, useUploadDocument } from "@/lib/hooks/actions";
import { useApplicationTypes } from "@/lib/hooks/queries";
import { cn } from "@/lib/utils";

const MAX_BYTES = 10 * 1024 * 1024;

function Step({ n, title, hint, children }: { n: number; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="sheet p-5 md:p-6">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-[12px] text-ink-3">{String(n).padStart(2, "0")}</span>
        <h2 className="display text-[1.25rem] text-ink">{title}</h2>
      </div>
      {hint && <div className="mt-1 pl-8 text-[13px] text-ink-3">{hint}</div>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Ref({ children }: { children: ReactNode }) {
  return <span className="shrink-0 rounded-[3px] bg-sheet-2 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-3">{children}</span>;
}

function Warn({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 flex items-start gap-1.5 rounded-[4px] bg-late-wash/70 px-3 py-2 text-[12.5px] text-late-ink">
      <WarningIcon weight="bold" className="mt-0.5 size-3.5 shrink-0" /> {children}
    </p>
  );
}

function QuestionField({ q, value, onChange, ctx }: { q: AphQuestion; value: string; onChange: (v: string) => void; ctx: AphContext }) {
  const warning = value && q.warn ? q.warn(value, ctx) : null;
  const id = `q-${q.key}`;
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <Label htmlFor={id} className="text-[13px] leading-snug">
          {q.label}
          {!q.required && <span className="ml-1 font-normal text-ink-3">(optional)</span>}
        </Label>
        {q.ref && <Ref>{q.ref}</Ref>}
      </div>
      {q.kind === "yesno" ? (
        <div className="mt-2 flex gap-2" role="radiogroup" aria-labelledby={id}>
          {["Yes", "No"].map((o) => (
            <button
              type="button"
              key={o}
              role="radio"
              aria-checked={value === o}
              onClick={() => onChange(o)}
              className={cn(
                "h-9 min-w-20 rounded-[5px] border px-4 text-[13px] transition-colors",
                value === o ? "border-ink bg-ink text-paper" : "border-rule-2 bg-sheet text-ink-2 hover:border-ink",
              )}
            >
              {o}
            </button>
          ))}
        </div>
      ) : q.kind === "select" ? (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="mt-1.5 w-full">
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {q.options?.map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : q.kind === "textarea" ? (
        <Textarea id={id} className="mt-1.5" rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={q.placeholder} />
      ) : (
        <Input
          id={id}
          className="mt-1.5"
          type={q.kind === "number" ? "number" : q.kind === "date" ? "date" : "text"}
          min={q.kind === "number" ? 0 : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={q.placeholder}
        />
      )}
      {q.help && <p className="mt-1.5 text-[12px] text-ink-3">{q.help}</p>}
      {warning && <Warn>{warning}</Warn>}
    </div>
  );
}

function DocumentRow({ doc, file, onPick }: { doc: AphDocument; file: File | undefined; onPick: (f: File | undefined) => void }) {
  const photo = doc.formats.includes("PHOTO");
  const tooBig = file && file.size > MAX_BYTES;
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-medium text-ink">{doc.label}</span>
          {doc.required ? (
            <span className="rounded-[3px] bg-tape-wash px-1.5 py-0.5 text-[10.5px] font-medium text-tape">Required</span>
          ) : (
            <span className="rounded-[3px] bg-sheet-2 px-1.5 py-0.5 text-[10.5px] text-ink-3">If applicable</span>
          )}
          <Ref>{doc.ref}</Ref>
        </div>
        {doc.note && <p className="mt-1 text-[12.5px] leading-snug text-ink-2">{doc.note}</p>}
        <div className="mt-1.5 flex items-center gap-3 text-[11.5px] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <FilePdfIcon className="size-3.5" /> PDF
          </span>
          {photo ? (
            <span className="inline-flex items-center gap-1">
              <ImageIcon className="size-3.5" /> or a clear photo (JPG/PNG)
            </span>
          ) : (
            <span>only</span>
          )}
        </div>
      </div>
      <div className="shrink-0 sm:w-56">
        {file ? (
          <div className={cn("flex items-center gap-2 rounded-[5px] border px-2.5 py-2", tooBig ? "border-late/40 bg-late-wash/60" : "border-ok/40 bg-ok-wash/60")}>
            {tooBig ? <WarningIcon className="size-4 shrink-0 text-late-ink" /> : <CheckCircleIcon weight="fill" className="size-4 shrink-0 text-ok-ink" />}
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink" title={file.name}>
              {tooBig ? "Over 10 MB" : file.name}
            </span>
            <button type="button" onClick={() => onPick(undefined)} className="text-ink-3 hover:text-ink" aria-label={`Remove ${doc.label}`}>
              <XIcon className="size-4" />
            </button>
          </div>
        ) : (
          <label className="flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[5px] border border-dashed border-rule-2 text-[13px] text-ink-2 hover:border-ink hover:text-ink">
            <PaperclipIcon className="size-4" /> Attach file
            <input type="file" className="sr-only" accept={photo ? ".pdf,.png,.jpg,.jpeg" : ".pdf"} onChange={(e) => onPick(e.target.files?.[0])} />
          </label>
        )}
      </div>
    </li>
  );
}

/** Demo step 1: the institution submits; the API picks the route from application_types. The form follows the Approval Process Handbook. */
export default function NewApplication() {
  const router = useRouter();
  const now = useNow();
  const types = useApplicationTypes();
  const submit = useSubmitApplication();
  const upload = useUploadDocument();
  const [typeId, setTypeId] = useState("");
  const [programmeKey, setProgrammeKey] = useState("");
  const [level, setLevel] = useState<AphLevel | "">("");
  const [course, setCourse] = useState("");
  const [current, setCurrent] = useState("");
  const [proposed, setProposed] = useState("");
  const [remarks, setRemarks] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<Record<string, File>>({});
  const [progress, setProgress] = useState<string | null>(null);

  const type = types.data?.find((t) => t.id === typeId);
  const req = aphRequirementFor(type?.name);
  const programme = aphProgramme(programmeKey);
  const norms = programme && level ? programme.levels[level] : undefined;
  const ctx: AphContext = { programme, level: level || undefined, answers, today: now.slice(0, 10) };
  const questions = type ? aphQuestionsFor(req, ctx) : [];
  const documents = type ? aphDocumentsFor(req, ctx) : [];
  const intake = type?.name.toLowerCase().includes("intake");

  const required = documents.filter((d) => d.required);
  const attachedRequired = required.filter((d) => files[d.key]).length;
  const unanswered = questions.filter((q) => q.required && !answers[q.key]?.trim());
  const oversize = documents.some((d) => (files[d.key]?.size ?? 0) > MAX_BYTES);

  const body = {
    applicationTypeId: typeId,
    programme: course && programme && level ? `${course.trim()} (${APH_LEVEL_LABEL[level]}, ${programme.name})` : "",
    currentIntake: intake && current ? Number(current) : undefined,
    proposedIntake: intake && proposed ? Number(proposed) : undefined,
    remarks: remarks || undefined,
    answers: {
      aphProgramme: programmeKey,
      aphLevel: level,
      course: course.trim(),
      ...Object.fromEntries(
        questions.filter((q) => answers[q.key]?.trim()).map((q) => [q.key, q.kind === "number" ? Number(answers[q.key]) : answers[q.key].trim()]),
      ),
    },
  };
  const check = CreateApplicationBody.safeParse(body);
  const ready = check.success && !!level && unanswered.length === 0 && !oversize;
  const busy = submit.isPending || progress !== null;

  const onSubmit = async () => {
    if (!check.success || !ready) return;
    const created = await submit.mutateAsync(check.data).catch(() => null);
    if (!created) return;
    const toUpload = documents.filter((d) => files[d.key]);
    for (const [i, d] of toUpload.entries()) {
      setProgress(`Uploading ${i + 1} of ${toUpload.length}: ${d.label}`);
      const f = files[d.key];
      await upload
        .mutateAsync({ file: new File([f], aphFileName(d, f.name), { type: f.type }), fields: { docType: d.docType, applicationId: created.id } })
        .catch(() => null);
    }
    router.push(`/institution/applications/${created.id}`);
  };

  const setAnswer = (key: string, v: string) => setAnswers((a) => ({ ...a, [key]: v }));

  return (
    <div className="max-w-3xl">
      <PageHeader
        kicker="New application · Approval Process Handbook 2024-27"
        title="Apply to AICTE"
        lede="Pick what you are applying for and the programme. The form then asks only what the handbook asks for that case, and lists every document with the format it accepts."
      />
      <form
        className="mt-8 space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <Step n={1} title="What are you applying for?">
          <div>
            <Label className="text-[13px]">Application type</Label>
            <Select value={typeId} onValueChange={setTypeId}>
              <SelectTrigger className="mt-1.5 w-full">
                <SelectValue placeholder="Choose what you are applying for" />
              </SelectTrigger>
              <SelectContent>
                {types.data?.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {type && (
            <div className="rounded-[5px] bg-blue-wash/60 p-4 text-[13px] text-blue-deep">
              <div className="flex items-start gap-2">
                <BookOpenTextIcon className="mt-0.5 size-4 shrink-0" />
                <div className="space-y-1.5">
                  <p>
                    <b>{req.ref}.</b> {req.summary}
                  </p>
                  <p>
                    Route: <b>{type.routeName}</b>. You&apos;ll see each stage, and who holds your file, as it moves.
                  </p>
                  <p>TER charges: {req.fee}. Pay through the AICTE portal before the last date (Clause 2.3.2).</p>
                </div>
              </div>
            </div>
          )}
        </Step>

        <Step n={2} title="Programme and course" hint="Programme, level and course name as in Annexure-11 of the handbook.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-[13px]">Programme</Label>
              <Select
                value={programmeKey}
                onValueChange={(v) => {
                  setProgrammeKey(v);
                  const levels = Object.keys(aphProgramme(v)?.levels ?? {}) as AphLevel[];
                  if (level && !levels.includes(level)) setLevel("");
                }}
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue placeholder="Choose a programme" />
                </SelectTrigger>
                <SelectContent>
                  {APH_PROGRAMMES.map((p) => (
                    <SelectItem key={p.key} value={p.key}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[13px]">Level</Label>
              <div className="mt-1.5 flex gap-2" role="radiogroup" aria-label="Level">
                {(["DIPLOMA", "UG", "PG"] as AphLevel[]).map((l) => {
                  const allowed = !!programme?.levels[l];
                  return (
                    <button
                      type="button"
                      key={l}
                      role="radio"
                      aria-checked={level === l}
                      disabled={!allowed}
                      onClick={() => setLevel(l)}
                      title={allowed ? APH_LEVEL_LABEL[l] : programme ? `${programme.name} is not offered at this level` : "Choose a programme first"}
                      className={cn(
                        "h-9 flex-1 rounded-[5px] border text-[13px] transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                        level === l ? "border-ink bg-ink text-paper" : "border-rule-2 bg-sheet text-ink-2 enabled:hover:border-ink",
                      )}
                    >
                      {l === "DIPLOMA" ? "Diploma" : l}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <div>
            <Label htmlFor="course" className="text-[13px]">Course</Label>
            <Input id="course" className="mt-1.5" list="aph-courses" value={course} onChange={(e) => setCourse(e.target.value)} placeholder="e.g. Computer Science and Engineering" />
            <datalist id="aph-courses">
              {programme?.courses.map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
          {norms && programme && level && (
            <div className="rounded-[5px] border border-rule bg-paper/60 p-4">
              <div className="caps mb-2">
                Handbook norms · {programme.name}, {APH_LEVEL_LABEL[level]}
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                {[
                  ["Duration", norms.duration, "Annexure-8"],
                  ["Faculty : student", norms.facultyRatio, "Annexure-5"],
                  ["Seats per division", norms.divisionSize, "Table 1.3"],
                  ["New institution: max courses / intake", `${norms.maxCourses} / ${norms.maxIntake}`, "Table 1.3"],
                  ["Security deposit", `₹${norms.securityDepositLakh} lakh (double on leased land)`, "Table 1.4"],
                  ["New institution: minimum funds", `₹${programme.newInstitutionFundsLakh} lakh`, "Table 1.2"],
                ].map(([k, v, r]) => (
                  <div key={k}>
                    <dt className="text-ink-3">
                      {k} <span className="font-mono text-[10.5px]">· {r}</span>
                    </dt>
                    <dd className="text-ink">{v}</dd>
                  </div>
                ))}
                <div className="sm:col-span-2">
                  <dt className="text-ink-3">
                    Student entry qualification <span className="font-mono text-[10.5px]">· Annexure-8</span>
                  </dt>
                  <dd className="text-ink">{norms.entry}</dd>
                </div>
              </dl>
            </div>
          )}
          {intake && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="cur" className="text-[13px]">Current approved intake</Label>
                <Input id="cur" className="mt-1.5" type="number" min={0} value={current} onChange={(e) => setCurrent(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="pro" className="text-[13px]">Proposed intake</Label>
                <Input id="pro" className="mt-1.5" type="number" min={0} value={proposed} onChange={(e) => setProposed(e.target.value)} />
              </div>
            </div>
          )}
        </Step>

        {type && questions.length > 0 && (
          <Step n={3} title="Questions from the handbook" hint="Each one is tied to the clause it comes from. A red note means the handbook would not allow that answer.">
            {questions.map((q) => (
              <QuestionField key={q.key} q={q} value={answers[q.key] ?? ""} onChange={(v) => setAnswer(q.key, v)} ctx={ctx} />
            ))}
          </Step>
        )}

        {type && (
          <Step
            n={4}
            title="Documents to attach"
            hint={
              <>
                <b className="text-ink-2">
                  {attachedRequired} of {required.length}
                </b>{" "}
                required documents attached. Up to 10 MB each. Anything missing can be uploaded from the application page later; the scrutiny officer will list it as a deficiency until then.
              </>
            }
          >
            <ul className="-my-4 divide-y divide-rule">
              {documents.map((d) => (
                <DocumentRow
                  key={d.key}
                  doc={d}
                  file={files[d.key]}
                  onPick={(f) =>
                    setFiles((cur) => {
                      const next = { ...cur };
                      if (f) next[d.key] = f;
                      else delete next[d.key];
                      return next;
                    })
                  }
                />
              ))}
            </ul>
            {req.atVisit && (
              <div className="rounded-[5px] border border-dashed border-rule-2 p-4">
                <div className="caps mb-2">Keep ready for the Expert Visit Committee · Annexure-1 §1.2</div>
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">
                  {req.atVisit.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </Step>
        )}

        <Step n={type ? 5 : 3} title="Anything else AICTE should know">
          <Textarea aria-label="Remarks" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional" />
        </Step>

        <div className="space-y-3">
          {!ready && (typeId || course) && (
            <p className="text-[12.5px] text-late-ink">
              {!typeId
                ? "Choose an application type."
                : !programmeKey || !level
                  ? "Choose the programme and level."
                  : !course.trim()
                    ? "Name the course."
                    : unanswered.length
                      ? `Answer ${unanswered.length} more question${unanswered.length > 1 ? "s" : ""}: ${unanswered[0].label}`
                      : oversize
                        ? "A file is over 10 MB. Replace it with a smaller one."
                        : !check.success
                          ? check.error.issues[0]?.message
                          : null}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" disabled={!ready || busy}>
              {busy ? (
                <>
                  <CircleNotchIcon weight="bold" className="animate-spin" /> {progress ?? "Submitting…"}
                </>
              ) : (
                <>
                  <PaperPlaneTiltIcon /> Submit application
                </>
              )}
            </Button>
            {ready && !busy && required.length > attachedRequired && (
              <span className="text-[12.5px] text-watch-ink">
                {required.length - attachedRequired} required document{required.length - attachedRequired > 1 ? "s" : ""} not attached yet
              </span>
            )}
          </div>
          <p className="text-[12px] text-ink-3">Dates on leases and certificates are read automatically. An AICTE officer verifies every value before it counts.</p>
        </div>
      </form>
    </div>
  );
}
