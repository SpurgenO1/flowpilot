import { Injectable } from "@nestjs/common";
import { istDate } from "@flowpilot/shared";
import { DAY_MS } from "../../common/dates";
import { PrismaService } from "../../common/prisma.service";

/**
 * ClockService.now() = real time + clock_offset_days (score_settings).
 * All business time comes from here, never from new Date(), so the demo's
 * "advance 7 days" moves the whole system — API, worker and web — together.
 */
@Injectable()
export class ClockService {
  private offsetDays = 0;
  private loadedAt = 0;
  /** Set only by the seed while it replays history day by day. */
  override: number | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Re-read the offset (cheap; at most once a second unless forced). */
  async refresh(force = false) {
    if (!force && Date.now() - this.loadedAt < 1000) return;
    const row = await this.prisma.scoreSetting.findUnique({ where: { key: "clock_offset_days" } });
    this.offsetDays = row?.value ?? 0;
    this.loadedAt = Date.now();
  }

  setOffset(days: number) {
    this.offsetDays = days;
    this.loadedAt = Date.now();
  }

  get offset() {
    return this.offsetDays;
  }

  now(): Date {
    if (this.override !== null) return new Date(this.override);
    return new Date(Date.now() + this.offsetDays * DAY_MS);
  }

  nowIso() {
    return this.now().toISOString();
  }

  today() {
    return istDate(this.nowIso());
  }
}
