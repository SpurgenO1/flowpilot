import { Injectable } from "@nestjs/common";
import { renderMessage, type MessageTemplate, type NotificationChannel } from "@flowpilot/shared";
import type { Prisma } from "@prisma/client";
import type { Uow } from "../../common/prisma.service";
import type { WUser } from "../../common/world";
import { ClockService } from "../clock/clock.service";
import { QueueService } from "./queue.service";
import { RealtimeService } from "./realtime.service";

/**
 * Creates notification rows inside the caller's transaction; delivery (email,
 * SMS mock, websocket push) happens only after the transaction commits.
 * Officials get level 0–1 items in-app (and in their daily digest email);
 * level 2–3 escalations go out at once on every channel.
 */
@Injectable()
export class NotificationsService {
  /** The seed replays history: rows are written as already delivered and nothing is sent. */
  suppressDelivery = false;

  constructor(
    private readonly clock: ClockService,
    private readonly queues: QueueService,
    private readonly realtime: RealtimeService,
  ) {}

  async notify(
    uow: Uow,
    users: (WUser | null | undefined)[],
    template: MessageTemplate,
    vars: Record<string, string | number>,
    opts: { channels?: NotificationChannel[]; level?: number; applicationId?: string | null; dedupeKey?: string } = {},
  ) {
    const level = opts.level ?? 0;
    const { subject, body } = renderMessage(template, vars);
    const sentAt = this.clock.now();
    const seen = new Set<string>();
    const rows: Prisma.NotificationCreateManyInput[] = [];
    for (const u of users) {
      if (!u || seen.has(u.id) || !u.isActive) continue;
      seen.add(u.id);
      let channels = opts.channels ?? ["IN_APP", "EMAIL"];
      if (u.role !== "INSTITUTION" && level < 2) channels = channels.filter((c) => c === "IN_APP");
      for (const channel of channels) {
        rows.push({
          userId: u.id,
          channel,
          template,
          subject,
          body,
          payload: vars,
          status: channel === "IN_APP" ? "SENT" : this.suppressDelivery ? "DELIVERED" : "QUEUED",
          level,
          applicationId: opts.applicationId ?? null,
          dedupeKey: opts.dedupeKey ?? null,
          sentAt,
        });
      }
    }
    if (!rows.length) return 0;
    const created = await uow.tx.notification.createManyAndReturn({ data: rows, select: { id: true, userId: true, channel: true } });
    if (!this.suppressDelivery) {
      uow.afterCommit.push(async () => {
        await this.queues.enqueueDeliveries(created.filter((n) => n.channel !== "IN_APP").map((n) => n.id));
        for (const userId of new Set(created.filter((n) => n.channel === "IN_APP").map((n) => n.userId))) {
          this.realtime.emit(`user:${userId}`, "notification", { subject });
        }
      });
    }
    return created.length;
  }
}
