import { Injectable, Logger } from "@nestjs/common";
import { DOC_TYPE_LABEL, EXPIRING_DOC_TYPES, OcrResult, type AiSummary, type DocType } from "@flowpilot/shared";
import { createHash } from "node:crypto";
import { z } from "zod";
import { addDaysDate } from "../../common/dates";
import { config } from "../../config";
import type { caseFacts } from "../applications/mapper";

const SummaryResponse = z.object({ paragraphs: z.array(z.string()).min(1), source: z.enum(["LLM", "CACHED"]) });

/**
 * Client for apps/ai-service (FastAPI). Only the API calls it, never the
 * browser. If the service is down (no venue Wi-Fi, no container), FlowPilot
 * keeps working with a local date reader and a cached summary — and says so.
 */
@Injectable()
export class AiClient {
  private readonly log = new Logger("AI");
  private readonly summaries = new Map<string, { at: number; value: AiSummary }>();
  private readonly inflight = new Map<string, Promise<AiSummary>>();

  async ocr(file: { name: string; bytes: Uint8Array; mime?: string }, docType: DocType, institutionName: string, today: string, opts: { localOnly?: boolean } = {}): Promise<OcrResult> {
    if (!opts.localOnly) {
      try {
        const form = new FormData();
        form.set("file", new Blob([file.bytes], { type: file.mime ?? "application/octet-stream" }), file.name);
        form.set("doc_type", docType);
        form.set("institution", institutionName);
        form.set("today", today);
        const res = await fetch(`${config.aiServiceUrl}/ai/ocr`, { method: "POST", body: form, signal: AbortSignal.timeout(45_000) });
        if (res.ok) return OcrResult.parse(await res.json());
        this.log.warn(`OCR returned ${res.status}; using the local reader`);
      } catch (e) {
        this.log.warn(`AI service unreachable (${(e as Error).message}); using the local reader`);
      }
    }
    return localOcr(file, docType, institutionName, today);
  }

  /**
   * Case summary for officials. Waits a few seconds for the LLM; if it is slow
   * the cached summary is shown now and the LLM answer is kept for the next view.
   */
  async summarize(appId: string, facts: ReturnType<typeof caseFacts>, now: string): Promise<AiSummary> {
    const key = `${appId}:${createHash("sha1").update(JSON.stringify(facts)).digest("hex")}`;
    const hit = this.summaries.get(key);
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.value;
    const fallback: AiSummary = { paragraphs: cachedSummary(facts), source: "CACHED", generatedAt: now };
    let pending = this.inflight.get(key);
    if (!pending) {
      pending = this.fetchSummary(facts, now)
        .then((value) => {
          this.summaries.set(key, { at: Date.now(), value });
          return value;
        })
        .catch(() => {
          // remember the failure briefly so a dead service is not retried on every page view
          this.summaries.set(key, { at: Date.now() - 29 * 60_000, value: fallback });
          return fallback;
        })
        .finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }
    const quick = await Promise.race([pending, new Promise<null>((r) => setTimeout(() => r(null), 6000))]);
    return quick ?? fallback;
  }

  private async fetchSummary(facts: ReturnType<typeof caseFacts>, now: string): Promise<AiSummary> {
    const res = await fetch(`${config.aiServiceUrl}/ai/summarize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(facts),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    return { ...SummaryResponse.parse(await res.json()), generatedAt: now };
  }
}

/* ── Local fallbacks (same output shape as the AI service) ─────────── */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Finds a date in text like "2031-03-31", "31-03-2031", "31_03_2031" or "31 March 2031". */
export function findDate(text: string): string | null {
  const s = text.toLowerCase();
  let m = s.match(/(20\d{2})[-_./](\d{2})[-_./](\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(\d{2})[-_./](\d{2})[-_./](20\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/(\d{1,2})(?:st|nd|rd|th)?[-_ ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-_ ,]*(20\d{2})/);
  if (m) return `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export function localOcr(file: { name: string; bytes: Uint8Array }, docType: DocType, institutionName: string, today: string): OcrResult {
  const digest = createHash("sha256").update(file.bytes).digest("hex");
  const conf = (salt: number) => Math.round((0.82 + (parseInt(digest.slice(salt, salt + 2), 16) / 255) * 0.16) * 100) / 100;
  const text = `${file.name} ${new TextDecoder().decode(file.bytes.slice(0, 4000))}`;
  const found = findDate(text);
  const years = docType === "LEASE_DEED" ? 30 : docType === "BUILDING_COMPLETION" ? 5 : 1;
  const validUntil = found ?? addDaysDate(today, Math.round(365.25 * years) - 1);
  const fields: OcrResult["fields"] = [{ key: "documentTitle", label: "Document", value: DOC_TYPE_LABEL[docType], confidence: conf(0) }];
  if (docType === "LEASE_DEED") {
    fields.push({ key: "lessor", label: "Lessor", value: "Registered Educational Trust", confidence: conf(2) });
    fields.push({ key: "surveyNo", label: "Survey no.", value: `${100 + (parseInt(digest.slice(4, 7), 16) % 800)}/${1 + (parseInt(digest.slice(7, 8), 16) % 9)}B`, confidence: conf(4) });
  }
  if (docType === "FIRE_NOC" || docType === "BUILDING_COMPLETION") {
    fields.push({ key: "issuedBy", label: "Issued by", value: docType === "FIRE_NOC" ? "State Fire & Rescue Services" : "Municipal Corporation", confidence: conf(2) });
    fields.push({ key: "premises", label: "Premises", value: institutionName, confidence: conf(4) });
  }
  if (EXPIRING_DOC_TYPES.includes(docType)) fields.push({ key: "validUntil", label: "Valid till", value: validUntil, confidence: found ? conf(6) : Math.min(conf(6), 0.86) });
  else fields.push({ key: "documentDate", label: "Dated", value: found ?? today, confidence: conf(6) });
  return { engine: "MOCK", docTypeGuess: docType, confidence: Math.min(...fields.map((f) => f.confidence)), fields };
}

/**
 * A PDF digital signature, if the file carries one. A signed PDF always keeps its signature dictionary
 * (with /ByteRange) uncompressed, so a byte scan finds it. Whether the signature is valid is checked
 * by the officer in a PDF reader; this only says one is there and whose it claims to be.
 */
export function pdfSignature(bytes: Uint8Array): OcrResult["signature"] {
  const head = new TextDecoder().decode(bytes.subarray(0, 5));
  if (head !== "%PDF-") return null;
  const text = Buffer.from(bytes).toString("latin1");
  const at = text.indexOf("/ByteRange");
  if (at < 0) return null;
  const dict = text.slice(Math.max(0, at - 3000), at + 3000);
  const signer = dict.match(/\/Name\s*\(([^)]{1,120})\)/)?.[1] ?? null;
  const m = dict.match(/\/M\s*\(D:(\d{4})(\d{2})(\d{2})/);
  return { signer, signedAt: m ? `${m[1]}-${m[2]}-${m[3]}` : null };
}

/** Cached case summary: the same facts the LLM would get, written as plain sentences. */
export function cachedSummary(f: ReturnType<typeof caseFacts>) {
  const p = [`${f.institution} applied for ${f.applicationType.toLowerCase()}${f.intake ? ` (intake ${f.intake})` : ""} on ${f.submittedOn}. The type maps to the “${f.route}” route.`];
  if (f.decision) p.push(`Outcome: ${f.decision}`);
  else if (f.status === "RETURNED") p.push(`It is with the institution for corrections after a return at ${f.stage}.`);
  else if (f.stage) p.push(`It has been at ${f.stage} for ${f.daysInStage} days against a ${f.slaDays}-day SLA.`);
  if (f.openIssues.length) p.push(`Open issues: ${f.openIssues.map((x) => x.replace(/\.$/, "")).join("; ")}.`);
  else if (!f.decision) p.push("No open blockers.");
  const { total, verified } = f.documents;
  if (total === 1) p.push(`The one document on file is ${verified ? "verified" : "not yet verified"} by an officer.`);
  else if (total) p.push(`${verified} of ${total} documents on file are verified by an officer.`);
  return p;
}
