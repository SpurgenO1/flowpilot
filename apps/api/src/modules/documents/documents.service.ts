import { Injectable } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  applyOcrLearning,
  DOC_TYPE_LABEL,
  EXPIRING_DOC_TYPES,
  handbookDocumentFor,
  verificationChecksFor,
  type OcrResult,
  type ReferDocumentBody,
  type RejectDocumentBody,
  type UploadDocumentFields,
  type VerifyDocumentBody,
} from "@flowpilot/shared";
import { Prisma } from "@prisma/client";
import type { Actor } from "../../common/auth";
import { asDate, daysBetween, fmtDate } from "../../common/dates";
import { ApiException, badRequest, conflict, forbidden, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { config } from "../../config";
import { currentDocuments, institutionOf, loadWorld, today, userById, validityStatus, visibleInstitution, type WDocument, type World } from "../../common/world";
import { toDocument } from "../applications/mapper";
import { AuditService, sha256 } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { ClockService } from "../clock/clock.service";
import { NotificationsService } from "../notifications/notifications.service";
import { institutionUsers, regionalOfficer } from "../notifications/people";
import { RealtimeService } from "../notifications/realtime.service";
import { AiClient, pdfSignature } from "./ai.client";
import { contentTypeFor, StorageService } from "./storage.service";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const LINK_SECONDS = 300;
/** Signs a file link so a new browser tab can open it without the bearer token, for five minutes only. */
const fileSignature = (id: string, expires: number) => createHmac("sha256", config.jwtSecret).update(`document-file:${id}:${expires}`).digest("base64url");

/**
 * Documents (modules/documents): upload to MinIO, OCR through the AI
 * service, validity tracking, officer verification. OCR output is only a
 * suggestion until an officer verifies it.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly blockers: BlockersService,
    private readonly storage: StorageService,
    private readonly ai: AiClient,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  private world() {
    return loadWorld(this.prisma, this.clock.nowIso());
  }

  async list(actor: Actor) {
    const w = await this.world();
    return w.documents
      .filter((d) => visibleInstitution(w, actor, d.institutionId))
      .map((d) => toDocument(w, d))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  async expiring(actor: Actor, days: number) {
    const w = await this.world();
    return w.institutions
      .filter((i) => visibleInstitution(w, actor, i.id))
      .flatMap((i) => currentDocuments(w, i.id))
      .filter(({ validity }) => validity.validUntil && daysBetween(today(w), validity.validUntil) <= days)
      .map(({ doc }) => toDocument(w, doc))
      .sort((a, b) => (a.validity?.validUntil ?? "").localeCompare(b.validity?.validUntil ?? ""));
  }

  async get(actor: Actor, id: string) {
    const w = await this.world();
    const doc = w.documents.find((d) => d.id === id);
    if (!doc || !visibleInstitution(w, actor, doc.institutionId)) throw notFound("Document");
    return toDocument(w, doc);
  }

  /** A five-minute signed link to the file itself. */
  async link(actor: Actor, id: string) {
    const doc = await this.prisma.document.findUnique({ where: { id } });
    const w = await this.world();
    if (!doc || !visibleInstitution(w, actor, doc.institutionId)) throw notFound("Document");
    if (doc.purgedAt) throw new ApiException(410, `The file was removed under the retention rule on ${fmtDate(doc.purgedAt.toISOString())}; its record and fingerprint are kept`, "PURGED");
    const expires = Math.floor(Date.now() / 1000) + LINK_SECONDS;
    const url = `/api/v1/documents/${doc.id}/file?expires=${expires}&signature=${fileSignature(doc.id, expires)}`;
    // an officer may only verify a file they have actually opened (see verify)
    if (actor.role === "SCRUTINY_OFFICER" || actor.role === "REGIONAL_OFFICER") {
      await this.prisma.work((uow) => this.audit.write(uow.tx, { actorId: actor.id, action: "DOCUMENT_OPENED", entityType: "DOCUMENT", entityId: doc.id }));
    }
    return { url, expiresAt: new Date(expires * 1000).toISOString() };
  }

  /** The decrypted file behind a signed link from link(). */
  async file(id: string, expires: number, signature: string) {
    const expected = Buffer.from(fileSignature(id, expires));
    const given = Buffer.from(signature);
    if (!Number.isFinite(expires) || expires < Date.now() / 1000 || given.length !== expected.length || !timingSafeEqual(given, expected))
      throw new ApiException(403, "This link has expired. Go back and open the file again.", "LINK_EXPIRED");
    const doc = await this.prisma.document.findUnique({ where: { id } });
    if (!doc) throw notFound("Document");
    if (doc.purgedAt) throw new ApiException(410, "The file was removed under the retention rule", "PURGED");
    return { bytes: await this.storage.get(doc.fileKey), fileName: doc.fileName, contentType: contentTypeFor(doc.fileName) };
  }

  async upload(actor: Actor, fields: UploadDocumentFields, file: { name: string; bytes: Uint8Array; mime?: string }, opts: { localOcr?: boolean } = {}) {
    if (actor.role !== "INSTITUTION" || !actor.institutionId) throw forbidden("Only institutions upload documents");
    if (file.bytes.byteLength > MAX_UPLOAD_BYTES) throw new ApiException(413, "Files must be 10 MB or smaller", "TOO_LARGE");
    if (!/\.(pdf|png|jpe?g|txt)$/i.test(file.name)) throw new ApiException(415, "Upload a PDF, PNG or JPG", "BAD_TYPE");
    if (fields.docType === "EVC_REPORT") throw forbidden("EVC reports are filed by the visit panel");
    const w = await this.world();
    const inst = institutionOf(w, actor.institutionId);
    if (fields.renewsDocumentId && !w.documents.some((d) => d.id === fields.renewsDocumentId && d.institutionId === inst.id)) throw notFound("Document being renewed");
    if (fields.applicationId && !w.applications.some((a) => a.id === fields.applicationId && a.institutionId === inst.id)) throw notFound("Application");
    if (fields.undertakingId && !w.undertakings.some((u) => u.id === fields.undertakingId && u.institutionId === inst.id)) throw notFound("Undertaking");

    // File and OCR first, outside the transaction: neither should hold database locks.
    const digest = sha256(file.bytes);
    const safeName = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120);
    const fileKey = `institutions/${inst.id}/${digest.slice(0, 16)}-${safeName}`;
    try {
      await this.storage.put(fileKey, file.bytes, file.mime && file.mime !== "application/octet-stream" ? file.mime : contentTypeFor(file.name));
    } catch (e) {
      throw new ApiException(503, `File storage is not reachable right now (${(e as Error).message}). Try again in a minute.`, "STORAGE_DOWN");
    }
    const read = await this.ai.ocr(file, fields.docType, inst.name, today(w), { localOnly: opts.localOcr });
    // what officers corrected on earlier documents of this kind improves this reading
    const feedback = await this.prisma.ocrFeedback.findMany({ where: { docType: fields.docType } });
    const ocr: OcrResult = { ...applyOcrLearning(read, fields.docType, feedback), signature: pdfSignature(file.bytes) };

    return this.prisma.work(async (uow) => {
      const uploadedAt = this.clock.now();
      const doc = await uow.tx.document.create({
        data: {
          institutionId: inst.id,
          applicationId: fields.applicationId ?? null,
          undertakingId: fields.undertakingId ?? null,
          docType: fields.docType,
          fileName: file.name,
          fileKey,
          sha256: digest,
          ocrData: ocr as unknown as Prisma.InputJsonValue,
          uploadedBy: actor.id,
          uploadedAt,
        },
      });
      if (EXPIRING_DOC_TYPES.includes(fields.docType)) {
        const validUntil = ocr.fields.find((f) => f.key === "validUntil")?.value ?? null;
        const status = validityStatus(w, { status: "VALID", validUntil });
        await uow.tx.documentValidity.create({
          data: { documentId: doc.id, validFrom: asDate(today(w)), validUntil: validUntil ? asDate(validUntil) : null, status, renewsDocumentId: fields.renewsDocumentId ?? null },
        });
      }
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "DOCUMENT_UPLOADED",
        entityType: "DOCUMENT",
        entityId: doc.id,
        after: { fileName: doc.fileName, docType: doc.docType, sha256: digest, ocrEngine: ocr.engine, ocr: ocr.fields.map((f) => ({ key: f.key, value: f.value })) },
      });
      await this.blockers.sync(uow, { institutionId: inst.id });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(inst.regionId));
      return doc.id;
    });
  }

  /** The officer in this region who may review this document, and the document itself, still open for review. */
  private reviewable(w: World, actor: Actor, id: string): WDocument {
    if (!["SCRUTINY_OFFICER", "REGIONAL_OFFICER"].includes(actor.role)) throw forbidden("Only scrutiny or regional officers review documents");
    const doc = w.documents.find((d) => d.id === id);
    if (!doc) throw notFound("Document");
    if (actor.regionId !== institutionOf(w, doc.institutionId).regionId) throw forbidden("This document is outside your region");
    if (doc.verifiedAt) throw conflict("This document is already verified", "ALREADY_VERIFIED");
    if (doc.rejectedAt) throw conflict("This document was rejected; review the corrected copy the institution uploads", "ALREADY_REJECTED");
    return doc;
  }

  /**
   * An officer confirms the document after reading it: they must have opened the file, tick every item
   * of the handbook checklist and confirm the validity date. `trusted` is for the demo seed only.
   */
  async verify(actor: Actor, id: string, body: VerifyDocumentBody, opts: { trusted?: boolean } = {}) {
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const doc = this.reviewable(w, actor, id);
      const required = verificationChecksFor({ ...doc, ocr: doc.ocrData, referred: !!doc.referredAt });
      if (!opts.trusted) {
        const opened = await uow.tx.auditLog.findFirst({ where: { entityId: doc.id, action: "DOCUMENT_OPENED", actorId: actor.id }, select: { id: true } });
        if (!opened) throw conflict("Open the document and read it before verifying it", "NOT_OPENED");
        const missing = required.filter((c) => !body.checks.includes(c));
        if (missing.length) throw badRequest(`Confirm every check before verifying. Not confirmed: “${missing[0]}”${missing.length > 1 ? ` and ${missing.length - 1} more` : ""}`, "CHECKS_INCOMPLETE");
      }
      const before = doc.ocrData?.fields.map((f) => ({ key: f.key, value: f.value }));
      const ocr = doc.ocrData ? { ...doc.ocrData, fields: doc.ocrData.fields.map((f) => ({ ...f })) } : null;
      if (ocr) {
        for (const f of body.fields) {
          const field = ocr.fields.find((x) => x.key === f.key);
          if (field && field.value !== f.value) Object.assign(field, { value: f.value, confidence: 1 });
        }
      }
      const now = this.clock.now();
      await uow.tx.document.update({
        where: { id: doc.id },
        data: {
          verifiedBy: actor.id,
          verifiedAt: now,
          review: { confirmed: opts.trusted ? required : required.filter((c) => body.checks.includes(c)), failed: [] },
          ...(ocr ? { ocrData: ocr as unknown as Prisma.InputJsonValue } : {}),
        },
      });
      const v = w.documentValidity.find((x) => x.documentId === doc.id);
      let validUntil: string | null = null;
      if (v) {
        validUntil = body.validUntil ?? ocr?.fields.find((f) => f.key === "validUntil")?.value ?? v.validUntil;
        if (!opts.trusted) {
          if (!validUntil) throw badRequest("Enter the validity date printed on the document", "NO_VALIDITY");
          if (validUntil < today(w)) throw conflict(`This document expired on ${validUntil}. Reject it and ask for a current one.`, "EXPIRED");
        }
        const status = validityStatus(w, { status: "VALID", validUntil });
        await uow.tx.documentValidity.update({ where: { id: v.id }, data: { validUntil: validUntil ? asDate(validUntil) : null, status } });
        if (v.renewsDocumentId) {
          await uow.tx.documentValidity.updateMany({ where: { documentId: v.renewsDocumentId }, data: { status: "RENEWED" } });
          await uow.tx.escalation.updateMany({ where: { entityId: v.renewsDocumentId, resolvedAt: null }, data: { resolvedAt: now } });
        }
      }
      // every field the officer confirmed or corrected teaches the OCR (not the demo seed's)
      if (!opts.trusted && doc.ocrData && ocr) {
        await uow.tx.ocrFeedback.createMany({
          data: doc.ocrData.fields.map((shown) => {
            const final = shown.key === "validUntil" && validUntil ? validUntil : (ocr.fields.find((x) => x.key === shown.key)?.value ?? shown.value);
            return {
              documentId: doc.id,
              docType: doc.docType,
              engine: doc.ocrData!.engine,
              fieldKey: shown.key,
              rawValue: shown.learned?.from ?? shown.value,
              shownValue: shown.value,
              finalValue: final,
              confidence: shown.rawConfidence ?? shown.confidence,
              verifiedBy: actor.id,
            };
          }),
        });
      }
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "DOCUMENT_VERIFIED",
        entityType: "DOCUMENT",
        entityId: doc.id,
        before,
        after: { fields: ocr?.fields.map((f) => ({ key: f.key, value: f.value })), validUntil, checksConfirmed: opts.trusted ? required.length : body.checks.length },
      });
      await this.blockers.sync(uow, { institutionId: doc.institutionId });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(institutionOf(w, doc.institutionId).regionId));
      return doc.id;
    });
  }

  /** The file is wrong or incomplete: the institution is told why and uploads a corrected copy. */
  async reject(actor: Actor, id: string, body: RejectDocumentBody) {
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const doc = this.reviewable(w, actor, id);
      const label = handbookDocumentFor(doc.fileName)?.label ?? DOC_TYPE_LABEL[doc.docType];
      await uow.tx.document.update({
        where: { id: doc.id },
        data: { rejectedBy: actor.id, rejectedAt: this.clock.now(), rejectReason: body.reason, review: { confirmed: [], failed: body.failedChecks } },
      });
      await this.audit.write(uow.tx, {
        actorId: actor.id,
        action: "DOCUMENT_REJECTED",
        entityType: "DOCUMENT",
        entityId: doc.id,
        after: { reason: body.reason, failedChecks: body.failedChecks },
      });
      const inst = institutionOf(w, doc.institutionId);
      const reason = /[.!?]$/.test(body.reason) ? body.reason : `${body.reason}.`;
      await this.notifications.notify(
        uow,
        institutionUsers(w, inst.id),
        "DOCUMENT_REJECTED",
        { document: label, officer: userById(w, actor.id)?.name ?? "The officer", institution: inst.name, reason },
        { applicationId: doc.applicationId },
      );
      await this.blockers.sync(uow, { institutionId: doc.institutionId });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(inst.regionId));
      return doc.id;
    });
  }

  /**
   * The file alone cannot settle it (land, buildings, labs, anything physical): the document goes for
   * inspection on site. It stays unverified until someone who inspected it verifies or rejects it.
   */
  async refer(actor: Actor, id: string, body: ReferDocumentBody) {
    return this.prisma.work(async (uow) => {
      const w = await loadWorld(uow.tx, this.clock.nowIso());
      const doc = this.reviewable(w, actor, id);
      if (doc.referredAt) throw conflict("This document is already waiting for an inspection", "ALREADY_REFERRED");
      await uow.tx.document.update({ where: { id: doc.id }, data: { referredBy: actor.id, referredAt: this.clock.now(), referReason: body.reason } });
      await this.audit.write(uow.tx, { actorId: actor.id, action: "DOCUMENT_REFERRED", entityType: "DOCUMENT", entityId: doc.id, after: { reason: body.reason } });
      const inst = institutionOf(w, doc.institutionId);
      const reason = /[.!?]$/.test(body.reason) ? body.reason : `${body.reason}.`;
      await this.notifications.notify(
        uow,
        [regionalOfficer(w, inst.regionId), ...institutionUsers(w, inst.id)],
        "DOCUMENT_REFERRED",
        { document: handbookDocumentFor(doc.fileName)?.label ?? DOC_TYPE_LABEL[doc.docType], officer: userById(w, actor.id)?.name ?? "The officer", institution: inst.name, reason },
        { applicationId: doc.applicationId },
      );
      await this.blockers.sync(uow, { institutionId: doc.institutionId });
      uow.afterCommit.push(() => this.realtime.dashboardsChanged(inst.regionId));
      return doc.id;
    });
  }
}
