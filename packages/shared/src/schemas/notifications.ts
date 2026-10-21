import { z } from "zod";
import { EntityType, NotificationChannel, NotificationStatus } from "../enums";
import { Id, IsoDateTime, Ref } from "./common";

export const Notification = z.object({
  id: Id,
  channel: NotificationChannel,
  template: z.string(),
  subject: z.string(),
  body: z.string(),
  status: NotificationStatus,
  level: z.number().int().min(0).max(3),
  applicationId: Id.nullable(),
  appNo: z.string().nullable(),
  sentAt: IsoDateTime,
  readAt: IsoDateTime.nullable(),
});
export type Notification = z.infer<typeof Notification>;

export const NotificationsResponse = z.object({
  items: z.array(Notification),
  unread: z.number().int(),
});
export type NotificationsResponse = z.infer<typeof NotificationsResponse>;

export const Escalation = z.object({
  id: Id,
  entityType: EntityType,
  entityId: Id,
  applicationId: Id.nullable(),
  appNo: z.string().nullable(),
  /** What the escalation is about, in words: "Land lease deed · Sabarmati Polytechnic". */
  subject: z.string(),
  level: z.number().int().min(1).max(3),
  escalatedTo: Ref,
  reason: z.string(),
  createdAt: IsoDateTime,
  resolvedAt: IsoDateTime.nullable(),
});
export type Escalation = z.infer<typeof Escalation>;
