import {
  DOC_TYPE_LABEL,
  EXPIRING_DOC_TYPES,
  type DocType,
  type OcrResult,
  type UploadDocumentFields,
  type VerifyDocumentBody,
  type VerifyUndertakingBody,
} from "@flowpilot/shared";
import { syncAllBlockers } from "./blockers";
import { addDaysDate, conflict, forbidden, HttpError, notFound, nowIso, sha256, today, writeAudit } from "./core";
import { nextId, type Db, type DocumentRow, type UserRow } from "./db";
import { institutionOf, validityOf, validityStatus } from "./helpers";
import { notify, officerFor } from "./notifications";

/* ── AI service stand-in (apps/ai-service: PaddleOCR + date extraction) ── */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Finds a date in text like "2031-03-31", "31-03-2031", "31_03_2031" or "31mar2031". */
function findDate(text: string): string | null {
  const s = text.toLowerCase();
  let m = s.match(/(20\d{2})[-_.](\d{2})[-_.](\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(\d{2})[-_.](\d{2})[-_.](20\d{2})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/(\d{1,2})[-_ ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-_ ]?(20\d{2})/);
  if (m) return `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** Mock OCR: deterministic per file, reads a date from the file name or text when it can. */
export function ocr(db: Db, fileName: string, docType: DocType, bytes: Uint8Array, institutionName: string): OcrResult {
  const digest = sha256(bytes);
  const conf = (salt: number) => 0.82 + (parseInt(digest.slice(salt, salt + 2), 16) / 255) * 0.16;
  const text = `${fileName} ${new TextDecoder().decode(bytes.slice(0, 4000))}`;
  const found = findDate(text);
  const defaultYears = docType === "LEASE_DEED" ? 30 : docType === "BUILDING_COMPLETION" ? 5 : 1;
  const validUntil = found ?? addDaysDate(today(db), Math.round(365.25 * defaultYears) - 1);
  const fields: OcrResult["fields"] = [{ key: "documentTitle", label: "Document", value: DOC_TYPE_LABEL[docType], confidence: conf(0) }];
  if (docType === "LEASE_DEED") {
    fields.push({ key: "lessor", label: "Lessor", value: "Registered Educational Trust", confidence: conf(2) });
    fields.push({ key: "surveyNo", label: "Survey no.", value: `${100 + (parseInt(digest.slice(4, 7), 16) % 800)}/${1 + (parseInt(digest.slice(7, 8), 16) % 9)}B`, confidence: conf(4) });
  }
  if (docType === "FIRE_NOC" || docType === "BUILDING_COMPLETION") {
    fields.push({ key: "issuedBy", label: "Issued by", value: docType === "FIRE_NOC" ? "State Fire & Rescue Services" : "Municipal Corporation", confidence: conf(2) });
    fields.push({ key: "premises", label: "Premises", value: institutionName, confidence: conf(4) });
  }
  if (EXPIRING_DOC_TYPES.includes(docType)) {
    fields.push({ key: "validUntil", label: "Valid till", value: validUntil, confidence: found ? conf(6) : Math.min(conf(6), 0.86) });
  } else {
    fields.push({ key: "documentDate", label: "Dated", value: found ?? today(db), confidence: conf(6) });
  }
  return { engine: "MOCK", docTypeGuess: docType, confidence: Math.min(...fields.map((f) => f.confidence)), fields };
}

/* ── Documents (modules/documents) ─────────────────────────────── */

export function uploadDocument(db: Db, actor: UserRow, fields: UploadDocumentFields, file: { name: string; bytes: Uint8Array }) {
  if (actor.role !== "INSTITUTION" || !actor.institutionId) throw forbidden("Only institutions upload documents");
  if (file.bytes.byteLength > 10 * 1024 * 1024) throw new HttpError(413, "Files must be 10 MB or smaller", "TOO_LARGE");
  if (!/\.(pdf|png|jpe?g|txt)$/i.test(file.name)) throw new HttpError(415, "Upload a PDF, PNG or JPG", "BAD_TYPE");
  const inst = institutionOf(db, actor.institutionId);
  if (fields.renewsDocumentId) {
    const old = db.documents.find((d) => d.id === fields.renewsDocumentId);
    if (!old || old.institutionId !== inst.id) throw notFound("Document being renewed");
  }
  const digest = sha256(file.bytes);
  const doc: DocumentRow = {
    id: nextId(db, "doc"),
    institutionId: inst.id,
    applicationId: fields.applicationId ?? null,
    undertakingId: fields.undertakingId ?? null,
    docType: fields.docType,
    fileName: file.name,
    fileKey: `institutions/${inst.id}/${digest.slice(0, 12)}-${file.name}`,
    sha256: digest,
    ocrData: fields.docType === "EVC_REPORT" ? null : ocr(db, file.name, fields.docType, file.bytes, inst.name),
    uploadedAt: nowIso(db),
    uploadedBy: actor.id,
    verifiedBy: null,
    verifiedAt: null,
  };
  db.documents.push(doc);
  if (EXPIRING_DOC_TYPES.includes(doc.docType)) {
    const validUntil = doc.ocrData?.fields.find((f) => f.key === "validUntil")?.value ?? null;
    const row = { id: nextId(db, "val"), documentId: doc.id, validFrom: today(db), validUntil, status: "VALID" as const, renewsDocumentId: fields.renewsDocumentId ?? null };
    db.documentValidity.push({ ...row, status: validityStatus(db, row) });
  }
  writeAudit(db, { actor, action: "DOCUMENT_UPLOADED", entityType: "DOCUMENT", entityId: doc.id, after: { fileName: doc.fileName, docType: doc.docType, sha256: digest, ocr: doc.ocrData?.fields } });
  syncAllBlockers(db, inst.id);
  return doc;
}

export function verifyDocument(db: Db, actor: UserRow, docId: string, body: VerifyDocumentBody) {
  if (!["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(actor.role)) throw forbidden("Only scrutiny or regional officers verify documents");
  const doc = db.documents.find((d) => d.id === docId);
  if (!doc) throw notFound("Document");
  if (actor.regionId !== institutionOf(db, doc.institutionId).regionId) throw forbidden("This document is outside your region");
  if (doc.verifiedAt) throw conflict("This document is already verified", "ALREADY_VERIFIED");
  const before = doc.ocrData?.fields.map((f) => ({ key: f.key, value: f.value }));
  if (doc.ocrData) {
    for (const f of body.fields) {
      const field = doc.ocrData.fields.find((x) => x.key === f.key);
      if (field && field.value !== f.value) {
        field.value = f.value;
        field.confidence = 1;
      }
    }
  }
  doc.verifiedBy = actor.id;
  doc.verifiedAt = nowIso(db);
  const v = validityOf(db, doc.id);
  if (v) {
    v.validUntil = body.validUntil ?? doc.ocrData?.fields.find((f) => f.key === "validUntil")?.value ?? v.validUntil;
    v.status = validityStatus(db, { ...v, status: "VALID" });
    if (v.renewsDocumentId) {
      const old = validityOf(db, v.renewsDocumentId);
      if (old) old.status = "RENEWED";
      for (const e of db.escalations.filter((e) => e.entityId === v.renewsDocumentId && !e.resolvedAt)) e.resolvedAt = nowIso(db);
    }
  }
  writeAudit(db, {
    actor,
    action: "DOCUMENT_VERIFIED",
    entityType: "DOCUMENT",
    entityId: doc.id,
    before,
    after: { fields: doc.ocrData?.fields.map((f) => ({ key: f.key, value: f.value })), validUntil: v?.validUntil ?? null },
  });
  syncAllBlockers(db, doc.institutionId);
  return doc;
}

/* ── Undertakings (modules/undertakings) ─────────────────────────── */

export function submitEvidence(db: Db, actor: UserRow, undertakingId: string, documentId: string) {
  const u = db.undertakings.find((x) => x.id === undertakingId);
  if (!u) throw notFound("Undertaking");
  if (actor.role !== "INSTITUTION" || actor.institutionId !== u.institutionId) throw forbidden("Only the institution uploads its evidence");
  if (!["PENDING", "OVERDUE", "REJECTED"].includes(u.status)) throw conflict("Evidence is already with AICTE", "BAD_STATE");
  const doc = db.documents.find((d) => d.id === documentId && d.institutionId === u.institutionId);
  if (!doc) throw notFound("Evidence document");
  doc.undertakingId = u.id;
  const before = { status: u.status };
  u.status = "EVIDENCE_SUBMITTED";
  u.evidenceDocumentId = doc.id;
  u.rejectionReason = null;
  writeAudit(db, { actor, action: "EVIDENCE_SUBMITTED", entityType: "UNDERTAKING", entityId: u.id, before, after: { status: u.status, documentId: doc.id, sha256: doc.sha256 } });
  const inst = institutionOf(db, u.institutionId);
  notify(db, [officerFor(db, inst.id)], "EVIDENCE_SUBMITTED", { institution: inst.name, condition: u.conditionText }, { applicationId: u.applicationId });
  syncAllBlockers(db, u.institutionId);
  return u;
}

export function verifyUndertaking(db: Db, actor: UserRow, undertakingId: string, body: VerifyUndertakingBody) {
  if (!["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(actor.role)) throw forbidden("Only scrutiny or regional officers verify evidence");
  const u = db.undertakings.find((x) => x.id === undertakingId);
  if (!u) throw notFound("Undertaking");
  if (u.status !== "EVIDENCE_SUBMITTED") throw conflict("There is no evidence waiting to be verified", "BAD_STATE");
  const before = { status: u.status };
  if (body.decision === "VERIFIED") {
    u.status = "VERIFIED";
    u.verifiedBy = actor.id;
    u.verifiedAt = nowIso(db);
    for (const e of db.escalations.filter((e) => e.entityId === u.id && !e.resolvedAt)) e.resolvedAt = nowIso(db);
  } else {
    u.status = u.dueDate < today(db) ? "OVERDUE" : "REJECTED";
    u.rejectionReason = body.remarks ?? null;
  }
  writeAudit(db, { actor, action: body.decision === "VERIFIED" ? "UNDERTAKING_VERIFIED" : "EVIDENCE_REJECTED", entityType: "UNDERTAKING", entityId: u.id, before, after: { status: u.status, remarks: body.remarks ?? null } });
  syncAllBlockers(db, u.institutionId);
  return u;
}

