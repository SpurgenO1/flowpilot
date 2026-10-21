import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import nodemailer from "nodemailer";
import { PrismaService } from "../../common/prisma.service";
import { config } from "../../config";
import { ClockService } from "../clock/clock.service";

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function letter(subject: string, paragraphs: string[]) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 12px">${escapeHtml(p)}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f0e8;font-family:Georgia,serif;color:#1f1d1a">
<div style="max-width:560px;margin:24px auto;background:#fffdf8;border:1px solid #cfc8bc;padding:28px 32px">
<div style="font:600 11px/1.4 Arial,sans-serif;letter-spacing:.12em;color:#7a2e1d;text-transform:uppercase">FlowPilot · AICTE approval process</div>
<h1 style="font-size:20px;line-height:1.3;margin:10px 0 18px">${escapeHtml(subject)}</h1>
${body}
<p style="margin:24px 0 0;font:12px/1.5 Arial,sans-serif;color:#55504a">Sign in to FlowPilot to act on this. This message was sent automatically; replies are not read.</p>
</div></body></html>`;
}

/**
 * Sends queued email and SMS notifications (worker side). Email goes over
 * SMTP — Mailpit in development and in the demo. SMS has no gateway in the
 * prototype: the text is delivered to Mailpit too, marked as an SMS, so
 * judges can see exactly what would have gone out.
 */
@Injectable()
export class DeliveryService implements OnModuleDestroy {
  private readonly log = new Logger("Delivery");
  private readonly mail = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: false, ignoreTLS: true });

  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  async deliver(id: string, finalAttempt: boolean) {
    const n = await this.prisma.notification.findUnique({ where: { id }, include: { user: true } });
    if (!n || n.status !== "QUEUED") return "skipped";
    try {
      if (n.channel === "EMAIL") {
        await this.mail.sendMail({ from: config.smtp.from, to: `${n.user.name} <${n.user.email}>`, subject: n.subject, text: `${n.body}\n\n— FlowPilot`, html: letter(n.subject, n.body.split(/\n+/)) });
      } else if (n.channel === "SMS") {
        const text = `AICTE FlowPilot: ${n.subject}`.slice(0, 160);
        await this.mail.sendMail({ from: config.smtp.from, to: `${n.user.name} <${n.user.email}>`, subject: `[SMS] ${text.slice(0, 60)}`, text: `SMS to ${n.user.name} (mobile on file)\n\n${text}`, headers: { "X-FlowPilot-Channel": "SMS" } });
      }
      await this.prisma.notification.update({ where: { id }, data: { status: "DELIVERED" } });
      return "delivered";
    } catch (e) {
      this.log.warn(`${n.channel} to ${n.user.email} failed: ${(e as Error).message}`);
      if (finalAttempt) await this.prisma.notification.update({ where: { id }, data: { status: "FAILED" } });
      throw e;
    }
  }

  /** Officials get level 0–1 items in-app as they happen and once a day as one email. */
  async dailyDigest() {
    const since = new Date(this.clock.now().getTime() - 24 * 3600 * 1000);
    const rows = await this.prisma.notification.findMany({
      where: { channel: "IN_APP", readAt: null, level: { lt: 2 }, sentAt: { gte: since }, user: { role: { not: "INSTITUTION" }, isActive: true } },
      include: { user: true },
      orderBy: { sentAt: "asc" },
    });
    const byUser = new Map<string, typeof rows>();
    for (const r of rows) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);
    for (const items of byUser.values()) {
      const user = items[0].user;
      const subject = `Your FlowPilot digest: ${items.length} item${items.length > 1 ? "s" : ""} from the last day`;
      const lines = items.slice(0, 40).map((i) => `• ${i.subject}`);
      if (items.length > 40) lines.push(`…and ${items.length - 40} more in FlowPilot.`);
      await this.mail.sendMail({ from: config.smtp.from, to: `${user.name} <${user.email}>`, subject, text: lines.join("\n"), html: letter(subject, lines) });
    }
    return { digests: byUser.size };
  }

  onModuleDestroy() {
    this.mail.close();
  }
}
