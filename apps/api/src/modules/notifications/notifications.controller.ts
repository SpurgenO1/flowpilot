import { Controller, Get, HttpCode, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type Actor } from "../../common/auth";
import { notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { inScope, loadWorld } from "../../common/world";
import { toEscalation, toNotification } from "../applications/mapper";
import { ClockService } from "../clock/clock.service";

@ApiTags("notifications")
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  /** The bell: the latest 60 items and the unread in-app count. */
  @Get("notifications")
  async list(@CurrentUser() user: Actor) {
    const [rows, unread, w] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId: user.id }, orderBy: [{ sentAt: "desc" }, { createdAt: "desc" }], take: 60 }),
      this.prisma.notification.count({ where: { userId: user.id, channel: "IN_APP", readAt: null } }),
      loadWorld(this.prisma, this.clock.nowIso()),
    ]);
    return { items: rows.map((n) => toNotification(w, n)), unread };
  }

  @Patch("notifications/:id/read")
  async read(@CurrentUser() user: Actor, @Param("id") id: string) {
    const n = await this.prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!n) throw notFound("Notification");
    const updated = n.readAt ? n : await this.prisma.notification.update({ where: { id }, data: { readAt: this.clock.now(), status: "READ" } });
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return toNotification(w, updated);
  }

  @Post("notifications/read-all")
  @HttpCode(200)
  async readAll(@CurrentUser() user: Actor) {
    await this.prisma.notification.updateMany({ where: { userId: user.id, channel: "IN_APP", readAt: null }, data: { readAt: this.clock.now(), status: "READ" } });
    return { ok: true };
  }

  /** Open escalations: the Bureau Head sees all, regional officers their region, everyone else what was raised to them. */
  @Get("escalations")
  async escalations(@CurrentUser() user: Actor) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return w.escalations
      .filter((e) => {
        if (user.role === "BUREAU_HEAD" || user.role === "ADMIN") return true;
        const a = w.applications.find((x) => x.id === e.applicationId);
        return e.escalatedTo === user.id || (!!a && inScope(w, user, a) && user.role === "REGIONAL_OFFICER");
      })
      .map((e) => toEscalation(w, e))
      .sort((a, b) => b.level - a.level || b.createdAt.localeCompare(a.createdAt));
  }
}
