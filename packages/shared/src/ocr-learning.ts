import type { DocType } from "./enums";
import type { OcrResult } from "./schemas/compliance";

/*
  The OCR learns from officers. Every verification records, for each field, what the OCR read
  and what the officer confirmed. From those records:
  - a misreading that officers keep correcting the same way is corrected on new uploads;
  - a field's confidence is capped at how often that field turned out right.
  Officers still check everything; learning only puts the likely answer in front of them and
  makes the doubt flags honest. An admin can switch any learned correction off.
*/

/** Fields whose correct value repeats across documents (issuers, trusts, institutions). Dates and numbers never do. */
export const LEARNABLE_FIELDS = ["issuedBy", "lessor", "premises"];
/** A correction is applied once officers made it this many times... */
export const LEARN_AFTER = 2;
/** ...and it is what officers did at least this often when the OCR gave that reading. */
export const LEARN_AGREEMENT = 0.8;
/** A field's confidence is adjusted once this many of its readings have been checked. */
export const CALIBRATE_AFTER = 5;

export interface OcrFeedbackRow {
  docType: DocType;
  engine: string;
  fieldKey: string;
  /** what the OCR itself read */
  rawValue: string;
  /** what the officer was shown (after any learned correction) */
  shownValue: string;
  /** what the officer confirmed */
  finalValue: string;
  ignored: boolean;
}

export interface LearnedCorrection {
  docType: DocType;
  fieldKey: string;
  from: string;
  to: string;
  times: number;
  /** how many times the OCR gave this reading and an officer checked it */
  seen: number;
  agreement: number;
  ignored: boolean;
  active: boolean;
}

const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();

/** Every correction officers have made more than once, with whether it is used on new uploads. */
export function learnedCorrections(rows: OcrFeedbackRow[]): LearnedCorrection[] {
  const groups = new Map<string, OcrFeedbackRow[]>();
  for (const r of rows) {
    if (r.engine === "MOCK" || !LEARNABLE_FIELDS.includes(r.fieldKey)) continue; // the offline reader guesses; nothing to learn
    const k = [r.docType, r.fieldKey, norm(r.rawValue)].join("\u0000");
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out: LearnedCorrection[] = [];
  for (const g of groups.values()) {
    const tally = new Map<string, { to: string; n: number; ignored: boolean }>();
    for (const r of g) {
      const t = tally.get(norm(r.finalValue)) ?? { to: r.finalValue, n: 0, ignored: false };
      t.n++;
      t.ignored ||= r.ignored;
      tally.set(norm(r.finalValue), t);
    }
    const [best] = [...tally.entries()].sort((a, b) => b[1].n - a[1].n);
    if (!best || best[0] === norm(g[0].rawValue) || best[1].n < LEARN_AFTER) continue;
    const agreement = best[1].n / g.length;
    out.push({
      docType: g[0].docType,
      fieldKey: g[0].fieldKey,
      from: g[0].rawValue,
      to: best[1].to,
      times: best[1].n,
      seen: g.length,
      agreement,
      ignored: best[1].ignored,
      active: agreement >= LEARN_AGREEMENT && !best[1].ignored,
    });
  }
  return out.sort((a, b) => b.times - a.times);
}

/** How often each field was right as shown to the officer, per document type and engine. */
export function fieldTrackRecord(rows: OcrFeedbackRow[]) {
  const t = new Map<string, { checked: number; corrected: number }>();
  for (const r of rows) {
    const k = [r.docType, r.engine, r.fieldKey].join("\u0000");
    const c = t.get(k) ?? { checked: 0, corrected: 0 };
    c.checked++;
    if (norm(r.shownValue) !== norm(r.finalValue)) c.corrected++;
    t.set(k, c);
  }
  return (docType: DocType, engine: string, fieldKey: string) => t.get([docType, engine, fieldKey].join("\u0000"));
}

/** Smoothed share of readings that were right (one imagined right and one wrong, so 3 of 3 is not 100%). */
export const observedAccuracy = (checked: number, corrected: number) => (checked - corrected + 1) / (checked + 2);

/** New OCR output, improved by what officers taught it. */
export function applyOcrLearning(ocr: OcrResult, docType: DocType, rows: OcrFeedbackRow[]): OcrResult {
  const corrections = learnedCorrections(rows.filter((r) => r.docType === docType)).filter((c) => c.active);
  const track = fieldTrackRecord(rows);
  const fields = ocr.fields.map((f) => {
    const field = { ...f };
    const fix = corrections.find((c) => c.fieldKey === f.key && norm(c.from) === norm(f.value));
    if (fix) {
      field.learned = { from: f.value, times: fix.times };
      field.value = fix.to;
      field.rawConfidence = f.confidence;
      // as sure as officers have been consistent, so it stays flagged until the correction has a real record
      field.confidence = Math.round(observedAccuracy(fix.seen, fix.seen - fix.times) * 100) / 100;
      return field;
    }
    const record = track(docType, ocr.engine, f.key);
    if (record) field.track = record;
    if (record && record.checked >= CALIBRATE_AFTER) {
      const cap = Math.round(observedAccuracy(record.checked, record.corrected) * 100) / 100;
      if (cap < f.confidence) {
        field.rawConfidence = f.confidence;
        field.confidence = cap;
      }
    }
    return field;
  });
  return { ...ocr, fields, confidence: Math.min(...fields.map((x) => x.confidence)) };
}
