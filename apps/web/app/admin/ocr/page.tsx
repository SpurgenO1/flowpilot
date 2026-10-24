"use client";

import { CALIBRATE_AFTER, DOC_TYPE_LABEL, LEARN_AFTER, LEARN_AGREEMENT, observedAccuracy } from "@flowpilot/shared";
import { Empty, LevelTag, Loading, PageHeader } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";
import { type Level } from "@/lib/format";
import { useToggleOcrCorrection } from "@/lib/hooks/actions";
import { useOcrLearning } from "@/lib/hooks/queries";

const levelFor = (rightShare: number): Level => (rightShare >= 0.9 ? "ok" : rightShare >= 0.7 ? "watch" : "crit");

/** How the OCR is doing, as officers found it, and what it has learned from their corrections. */
export default function OcrLearning() {
  const { data, isLoading } = useOcrLearning();
  const toggle = useToggleOcrCorrection();
  if (isLoading || !data) return <Loading rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="ocr_feedback"
        title="OCR learning"
        lede={`Every time an officer verifies a document, the OCR is told which of its readings were right. A misreading that officers correct the same way ${LEARN_AFTER} or more times (and ${Math.round(LEARN_AGREEMENT * 100)}% of the time) is corrected on new uploads, and a field's confidence is capped at its real record once ${CALIBRATE_AFTER} readings have been checked. Officers still check every value.`}
      />

      {data.verifiedReadings === 0 ? (
        <div className="sheet">
          <Empty title="Nothing learned yet.">The OCR starts learning as soon as officers verify documents and correct what it read.</Empty>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="sheet p-5">
            <h2 className="display text-[1.25rem] text-ink">How often each reading was right</h2>
            <p className="mt-1 text-[12.5px] text-ink-3">{data.verifiedReadings} readings checked by officers so far.</p>
            <ul className="mt-4 divide-y divide-rule">
              {data.fields.map((f) => {
                const right = (f.checked - f.corrected) / f.checked;
                const calibrated = f.checked >= CALIBRATE_AFTER;
                return (
                  <li key={`${f.docType}:${f.fieldKey}`} className="flex items-center justify-between gap-4 py-2.5">
                    <div>
                      <div className="text-[14px] text-ink">
                        {DOC_TYPE_LABEL[f.docType]} · {f.label}
                      </div>
                      <div className="text-[12px] text-ink-3">
                        corrected {f.corrected} of {f.checked}
                        {calibrated ? ` · confidence now capped at ${Math.round(observedAccuracy(f.checked, f.corrected) * 100)}%` : ` · ${CALIBRATE_AFTER - f.checked} more to calibrate`}
                      </div>
                    </div>
                    <LevelTag level={levelFor(right)}>{Math.round(right * 100)}% right</LevelTag>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="sheet p-5">
            <h2 className="display text-[1.25rem] text-ink">Corrections learned from officers</h2>
            <p className="mt-1 text-[12.5px] text-ink-3">Applied to new uploads when active. Switch one off if it is wrong; the officers&apos; records stay.</p>
            {data.corrections.length === 0 ? (
              <p className="mt-4 text-[13px] text-ink-3">None yet: no misreading has been corrected the same way twice.</p>
            ) : (
              <ul className="mt-4 divide-y divide-rule">
                {data.corrections.map((c) => (
                  <li key={`${c.docType}:${c.fieldKey}:${c.from}`} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] text-ink-3">
                        {DOC_TYPE_LABEL[c.docType]} · {c.label} · corrected {c.times}×
                      </span>
                      {c.active ? <LevelTag level="ok">Active</LevelTag> : <LevelTag level="watch">{c.ignored ? "Switched off" : "Not consistent enough yet"}</LevelTag>}
                    </div>
                    <div className="mt-1 text-[13.5px]">
                      <span className="font-mono text-late-ink line-through decoration-1">{c.from}</span> <span className="text-ink-3">→</span>{" "}
                      <span className="font-mono text-ink">{c.to}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-1 -ml-2"
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ docType: c.docType, fieldKey: c.fieldKey, from: c.from, ignored: !c.ignored })}
                    >
                      {c.ignored ? "Switch back on" : "Switch off"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
