import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Response } from "express";
import { ApiException } from "./errors";

/** Every error leaves the API in the shared ApiErrorBody shape. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger("HTTP");

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as string | { message?: string | string[]; code?: string; details?: unknown; error?: string };
      const message = typeof body === "string" ? body : Array.isArray(body.message) ? body.message.join("; ") : body.message ?? exception.message;
      const code = exception instanceof ApiException ? exception.code : typeof body === "object" ? body.code : undefined;
      const details = exception instanceof ApiException ? exception.details : undefined;
      res.status(status).json({ statusCode: status, error: code ?? (typeof body === "object" && body.error) ?? "ERROR", message, code, details });
      return;
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // malformed id (P2023) or a row that is gone (P2025) reads as "not found"; a unique clash as a conflict
      if (exception.code === "P2023" || exception.code === "P2025") {
        res.status(404).json({ statusCode: 404, error: "NOT_FOUND", message: "Record not found", code: "NOT_FOUND" });
        return;
      }
      if (exception.code === "P2002") {
        res.status(409).json({ statusCode: 409, error: "DUPLICATE", message: "That record already exists", code: "DUPLICATE" });
        return;
      }
    }
    this.log.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(500).json({ statusCode: 500, error: "INTERNAL", message: "Something went wrong on our side" });
  }
}
