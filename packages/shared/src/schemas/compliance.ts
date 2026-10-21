import { z } from "zod";
import { DocType, DocValidityStatus, OcrEngine, Rag, UndertakingStatus } from "../enums";
import { Id, IsoDate, IsoDateTime, Ref, RegionRef } from "./common";

/* ── Documents and OCR ─────────────────────────────────────────── */

export const OcrField = z.object({
  key: z.string(),
  label: z.string(),
  value: z.string(),
  confidence: z.number().min(0).max(1),
});
export type OcrField = z.infer<typeof OcrField>;

/** Output of the AI service. Shown as "extracted, needs verification" until an official confirms it. */
export const OcrResult = z.object({
  engine: OcrEngine,
  docTypeGuess: DocType,
  confidence: z.number().min(0).max(1),
  fields: z.array(OcrField),
});
export type OcrResult = z.infer<typeof OcrResult>;

export const DocumentValidity = z.object({
  validFrom: IsoDate.nullable(),
  validUntil: IsoDate.nullable(),
  status: DocValidityStatus,
  daysLeft: z.number().int().nullable(),
  renewsDocumentId: Id.nullable(),
});
export type DocumentValidity = z.infer<typeof DocumentValidity>;

export const DocumentRecord = z.object({
  id: Id,
  institutionId: Id,
  institutionName: z.string(),
  applicationId: Id.nullable(),
  appNo: z.string().nullable(),
  undertakingId: Id.nullable(),
  docType: DocType,
  fileName: z.string(),
  sha256: z.string(),
  uploadedAt: IsoDateTime,
  ocr: OcrResult.nullable(),
  verifiedBy: Ref.nullable(),
  verifiedAt: IsoDateTime.nullable(),
  validity: DocumentValidity.nullable(),
});
export type DocumentRecord = z.infer<typeof DocumentRecord>;

/** Text fields sent with the multipart upload to POST /documents (the file itself is `file`). */
export const UploadDocumentFields = z.object({
  docType: DocType,
  applicationId: Id.optional(),
  undertakingId: Id.optional(),
  renewsDocumentId: Id.optional(),
});
export type UploadDocumentFields = z.infer<typeof UploadDocumentFields>;

/** GET /documents/:id/link — a five-minute signed link to the stored file. */
export const DocumentLink = z.object({ url: z.string(), expiresAt: IsoDateTime });
export type DocumentLink = z.infer<typeof DocumentLink>;

/** POST /documents/:id/verify — the official confirms (or corrects) what OCR extracted. */
export const VerifyDocumentBody = z.object({
  fields: z.array(z.object({ key: z.string(), value: z.string().min(1) })),
  validUntil: IsoDate.optional(),
});
export type VerifyDocumentBody = z.infer<typeof VerifyDocumentBody>;

export const ExpiringQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(90) });

/* ── Undertakings ─────────────────────────────────────────── */

export const Undertaking = z.object({
  id: Id,
  applicationId: Id,
  appNo: z.string(),
  institutionId: Id,
  institutionName: z.string(),
  conditionText: z.string(),
  dueDate: IsoDate,
  daysToDue: z.number().int(),
  status: UndertakingStatus,
  evidence: z.object({ documentId: Id, fileName: z.string(), uploadedAt: IsoDateTime }).nullable(),
  verifiedBy: Ref.nullable(),
  verifiedAt: IsoDateTime.nullable(),
  rejectionReason: z.string().nullable(),
  escalationLevel: z.number().int().min(0).max(3),
});
export type Undertaking = z.infer<typeof Undertaking>;

export const UndertakingsQuery = z.object({
  status: UndertakingStatus.optional(),
  due: z.enum(["overdue", "soon"]).optional(),
  institutionId: Id.optional(),
});

export const EvidenceBody = z.object({ documentId: Id });
export type EvidenceBody = z.infer<typeof EvidenceBody>;

export const VerifyUndertakingBody = z
  .object({
    decision: z.enum(["VERIFIED", "REJECTED"]),
    remarks: z.string().trim().optional(),
  })
  .refine((b) => b.decision === "VERIFIED" || (b.remarks?.length ?? 0) >= 10, {
    message: "Say why the evidence is rejected (at least 10 characters)",
    path: ["remarks"],
  });
export type VerifyUndertakingBody = z.infer<typeof VerifyUndertakingBody>;

/* ── Institutions and the compliance score ─────────────────────────── */

export const ComplianceDeduction = z.object({
  label: z.string(),
  count: z.number().int(),
  each: z.number(),
  points: z.number(),
});

export const InstitutionSummary = z.object({
  id: Id,
  aicteId: z.string(),
  name: z.string(),
  city: z.string(),
  state: z.string(),
  region: RegionRef,
  complianceScore: z.number().int().min(0).max(100),
  rag: Rag,
  deductions: z.array(ComplianceDeduction),
});
export type InstitutionSummary = z.infer<typeof InstitutionSummary>;
