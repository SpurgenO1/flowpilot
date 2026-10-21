import { z } from "zod";
import { Role } from "../enums";
import { Id, IsoDateTime } from "./common";

export const LoginBody = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});
export type LoginBody = z.infer<typeof LoginBody>;

export const User = z.object({
  id: Id,
  name: z.string(),
  email: z.email(),
  role: Role,
  title: z.string().nullable(),
  regionId: Id.nullable(),
  institutionId: Id.nullable(),
  isActive: z.boolean(),
});
export type User = z.infer<typeof User>;

export const LoginResponse = z.object({
  accessToken: z.string(),
  user: User,
});
export type LoginResponse = z.infer<typeof LoginResponse>;

export const RefreshResponse = z.object({ accessToken: z.string() });

/** GET /auth/me — who you are, what you can see, and what time it is on the (simulated) clock. */
export const Me = z.object({
  user: User,
  scope: z.object({
    label: z.string(),
    regionId: Id.nullable(),
    regionName: z.string().nullable(),
    institutionId: Id.nullable(),
    institutionName: z.string().nullable(),
  }),
  now: IsoDateTime,
  clockOffsetDays: z.number().int(),
});
export type Me = z.infer<typeof Me>;
