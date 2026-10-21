import { z } from "zod";

export const Id = z.string().min(1);
export const IsoDateTime = z.iso.datetime();
export const IsoDate = z.iso.date();

export const Ref = z.object({ id: Id, name: z.string() });
export type Ref = z.infer<typeof Ref>;

export const RegionRef = Ref.extend({ code: z.string() });
export type RegionRef = z.infer<typeof RegionRef>;

/** Query string accepted by every list endpoint: ?page, ?limit, ?sort */
export const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  sort: z.string().optional(),
});
export type ListQuery = z.infer<typeof ListQuery>;

export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
  });

export type Page<T> = { items: T[]; total: number; page: number; limit: number };

/** Error body returned by the API (NestJS exception filter shape). */
export const ApiErrorBody = z.object({
  statusCode: z.number(),
  error: z.string(),
  message: z.string(),
  code: z.string().optional(),
  details: z.unknown().optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;
