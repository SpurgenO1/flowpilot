import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { EvidenceBody, ExpiringQuery, ReferDocumentBody, RejectDocumentBody, UndertakingsQuery, UploadDocumentFields, VerifyDocumentBody, VerifyUndertakingBody } from "@flowpilot/shared";
import type { Response } from "express";
import type { z } from "zod";
import { Can, CurrentUser, Public, type Actor } from "../../common/auth";
import { badRequest } from "../../common/errors";
import { ApiZodBody, ApiZodQuery, ZBody, ZodValidationPipe, ZQuery } from "../../common/zod";
import { UndertakingsService } from "../undertakings/undertakings.service";
import { DocumentsService, MAX_UPLOAD_BYTES } from "./documents.service";

@ApiTags("documents")
@ApiBearerAuth()
@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@CurrentUser() user: Actor) {
    return this.documents.list(user);
  }

  @Get("expiring")
  @ApiZodQuery(ExpiringQuery)
  expiring(@CurrentUser() user: Actor, @ZQuery(ExpiringQuery) q: z.infer<typeof ExpiringQuery>) {
    return this.documents.expiring(user, q.days);
  }

  /** multipart/form-data: file + docType (+ applicationId / undertakingId / renewsDocumentId). Max 10 MB. */
  @Post()
  @Can("UPLOAD_EVIDENCE")
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file", "docType"],
      properties: {
        file: { type: "string", format: "binary" },
        docType: { type: "string" },
        applicationId: { type: "string" },
        undertakingId: { type: "string" },
        renewsDocumentId: { type: "string" },
      },
    },
  })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  async upload(@CurrentUser() user: Actor, @UploadedFile() file: Express.Multer.File | undefined, @Body() raw: Record<string, unknown>) {
    if (!file) throw badRequest("Attach a file", "NO_FILE");
    const fields = new ZodValidationPipe(UploadDocumentFields).transform(Object.fromEntries(Object.entries(raw ?? {}).filter(([, v]) => typeof v === "string" && v)));
    // multer decodes names as latin1; browsers send UTF-8
    const name = Buffer.from(file.originalname, "latin1").toString("utf8");
    const id = await this.documents.upload(user, fields, { name, bytes: new Uint8Array(file.buffer), mime: file.mimetype });
    return this.documents.get(user, id);
  }

  @Get(":id")
  get(@CurrentUser() user: Actor, @Param("id") id: string) {
    return this.documents.get(user, id);
  }

  /** A five-minute signed link to the file (served decrypted by GET :id/file). */
  @Get(":id/link")
  link(@CurrentUser() user: Actor, @Param("id") id: string) {
    return this.documents.link(user, id);
  }

  /** Opened in a new tab, so no bearer token: the signature from :id/link is the permission. */
  @Public()
  @Get(":id/file")
  async file(@Param("id") id: string, @Query("expires") expires: string, @Query("signature") signature: string, @Res() res: Response) {
    const f = await this.documents.file(id, Number(expires), String(signature ?? ""));
    res.setHeader("Content-Type", f.contentType);
    res.setHeader("Content-Disposition", `inline; filename="${f.fileName.replace(/[^\x20-\x7e]|"/g, "_")}"; filename*=UTF-8''${encodeURIComponent(f.fileName)}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.end(Buffer.from(f.bytes));
  }

  @Post(":id/verify")
  @HttpCode(200)
  @Can("VERIFY_EVIDENCE")
  @ApiZodBody(VerifyDocumentBody)
  async verify(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(VerifyDocumentBody) body: VerifyDocumentBody) {
    await this.documents.verify(user, id, body);
    return this.documents.get(user, id);
  }

  /** The file alone cannot settle it: inspect on site before verifying or rejecting. */
  @Post(":id/refer")
  @HttpCode(200)
  @Can("VERIFY_EVIDENCE")
  @ApiZodBody(ReferDocumentBody)
  async refer(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(ReferDocumentBody) body: z.infer<typeof ReferDocumentBody>) {
    await this.documents.refer(user, id, body);
    return this.documents.get(user, id);
  }

  /** The file is wrong or incomplete: the institution is told why and asked for a corrected copy. */
  @Post(":id/reject")
  @HttpCode(200)
  @Can("VERIFY_EVIDENCE")
  @ApiZodBody(RejectDocumentBody)
  async reject(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(RejectDocumentBody) body: z.infer<typeof RejectDocumentBody>) {
    await this.documents.reject(user, id, body);
    return this.documents.get(user, id);
  }
}

@ApiTags("undertakings")
@ApiBearerAuth()
@Controller("undertakings")
export class UndertakingsController {
  constructor(private readonly undertakings: UndertakingsService) {}

  @Get()
  @ApiZodQuery(UndertakingsQuery)
  list(@CurrentUser() user: Actor, @ZQuery(UndertakingsQuery) q: z.infer<typeof UndertakingsQuery>) {
    return this.undertakings.list(user, q);
  }

  @Post(":id/evidence")
  @HttpCode(200)
  @Can("UPLOAD_EVIDENCE")
  @ApiZodBody(EvidenceBody)
  async evidence(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(EvidenceBody) body: z.infer<typeof EvidenceBody>) {
    await this.undertakings.submitEvidence(user, id, body.documentId);
    return this.undertakings.get(user, id);
  }

  @Post(":id/verify")
  @HttpCode(200)
  @Can("VERIFY_EVIDENCE")
  @ApiZodBody(VerifyUndertakingBody)
  async verify(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(VerifyUndertakingBody) body: z.infer<typeof VerifyUndertakingBody>) {
    await this.undertakings.verify(user, id, body);
    return this.undertakings.get(user, id);
  }
}
