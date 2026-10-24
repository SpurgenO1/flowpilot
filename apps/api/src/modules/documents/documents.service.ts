import { Injectable } from "@nestjs/common";
import {
  DOC_TYPE_LABEL,
  EXPIRING_DOC_TYPES,
  handbookDocumentFor,
  verificationChecksFor,
  type OcrResult,
  type RejectDocumentBody,
  type UploadDocumentFields,
  type VerifyDocumentBody,
} from "@flowpilot/shared";
import { Prisma } from "@prisma/client";
import type { Actor } from "../../common/auth";
import { asDate, daysBetween } from "../../common/dates";
import { ApiException, badRequest, conflict, forbidden, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { currentDocuments, institutionOf, loadWorld, today, userById, validityStatus, visibleInstitution, type WDocument, type World } from "../../common/world";
import { toDocument } from "../applications/mapper";
import { AuditService, sha256 } from "../audit/audit.service";
import { BlockersService } from "../blockers/blockers.service";
import { ClockService } from "../clock/clock.service";
import { NotificationsService } from "../notifications/notifications.service";
import { institutionUsers } from "../notifications/people";
import { RealtimeService } from "../notifications/realtime.service";
import { AiClient } from "./ai.client";
import { contentTypeFor, StorageService } from "./storage.service";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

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
    const url = await this.storage.signedUrl(doc.fileKey, doc.fileName);
    // an officer may only verify a file they have actually opened (see verify)
    if (actor.role === "SCRUTINY_OFFICER" || actor.role === "REGIONAL_OFFICER") {
      await this.prisma.work((uow) => this.audit.write(uow.tx, { actorId: actor.id, action: "DOCUMENT_OPENED", entityType: "DOCUMENT", entityId: doc.id }));
    }
    return { url, expiresAt: new Date(Date.now() + 300_000).toISOString() };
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
    const ocr: OcrResult = await this.ai.ocr(file, fields.docType, inst.name, today(w), { localOnly: opts.localOcr });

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
      const required = verificationChecksFor(doc);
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
}
