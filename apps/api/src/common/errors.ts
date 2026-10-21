import { HttpException } from "@nestjs/common";

/** HttpException carrying the shared ApiErrorBody fields (code + details). */
export class ApiException extends HttpException {
  constructor(status: number, message: string, public readonly code?: string, public readonly details?: unknown) {
    super({ message, code, details }, status);
  }
}

export const notFound = (what: string) => new ApiException(404, `${what} not found`, "NOT_FOUND");
export const forbidden = (message = "Your role cannot do this") => new ApiException(403, message, "FORBIDDEN");
export const conflict = (message: string, code = "CONFLICT", details?: unknown) => new ApiException(409, message, code, details);
export const badRequest = (message: string, code = "BAD_REQUEST", details?: unknown) => new ApiException(400, message, code, details);
export const unauthorized = (message = "Sign in to continue", code = "UNAUTHENTICATED") => new ApiException(401, message, code);
