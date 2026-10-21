import { applyDecorators, Body, Injectable, PipeTransform, Query } from "@nestjs/common";
import { ApiBody, ApiQuery } from "@nestjs/swagger";
import { z } from "zod";
import { badRequest } from "./errors";

/** Validates against a schema from packages/shared, so web and API apply the same rules. */
@Injectable()
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const parsed = this.schema.safeParse(value ?? {});
    if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Invalid request", "VALIDATION", parsed.error.issues);
    return parsed.data;
  }
}

export const ZBody = <S extends z.ZodType>(schema: S) => Body(new ZodValidationPipe(schema));
export const ZQuery = <S extends z.ZodType>(schema: S) => Query(new ZodValidationPipe(schema));

function jsonSchema(schema: z.ZodType) {
  try {
    return z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
  } catch {
    return { type: "object" };
  }
}

/** Swagger documentation for a Zod request body. */
export const ApiZodBody = (schema: z.ZodType) => applyDecorators(ApiBody({ schema: jsonSchema(schema) as never }));

/** Swagger documentation for Zod query parameters. */
export const ApiZodQuery = (schema: z.ZodObject) =>
  applyDecorators(...Object.keys(schema.shape).map((name) => ApiQuery({ name, required: false })));
