import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import type { DeadlineJobReport } from "@flowpilot/shared";
import { Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { config } from "../../config";

export const QUEUE_DEADLINES = "deadlines";
export const QUEUE_NOTIFICATIONS = "notifications";

/** BullMQ producers. The worker process (src/worker.ts) consumes these queues. */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly log = new Logger("Queues");
  // fail fast when Redis is down instead of hanging a request
  private readonly connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null, enableOfflineQueue: false, lazyConnect: false });
  readonly deadlines = new Queue(QUEUE_DEADLINES, { connection: this.connection });
  readonly notifications = new Queue(QUEUE_NOTIFICATIONS, { connection: this.connection });
  private events: QueueEvents | null = null;

  constructor() {
    this.connection.on("error", (e) => this.log.warn(`Redis: ${e.message}`));
  }

  /** BullMQ waits for a ready connection before every call, so with Redis down a queue call would hang forever. */
  private get redisUp() {
    return this.connection.status === "ready";
  }

  async enqueueDeliveries(ids: string[]) {
    if (!ids.length) return;
    if (!this.redisUp) {
      this.log.warn(`Redis is down: ${ids.length} deliveries not queued`);
      return;
    }
    try {
      await this.notifications.addBulk(
        ids.map((id) => ({
          name: "deliver",
          data: { id },
          opts: { jobId: `deliver-${id}`, attempts: 3, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: 2000, removeOnFail: 2000 },
        })),
      );
    } catch (e) {
      this.log.warn(`Could not queue ${ids.length} deliveries: ${(e as Error).message}`);
    }
  }

  /** Ask the worker to run the deadline job now and wait for its report. Returns null if no worker is listening. */
  async runDeadlineScanOnWorker(timeoutMs = 60_000): Promise<DeadlineJobReport | null> {
    if (!this.redisUp) return null;
    try {
      if ((await this.deadlines.getWorkersCount()) === 0) return null;
      this.events ??= new QueueEvents(QUEUE_DEADLINES, { connection: new IORedis(config.redisUrl, { maxRetriesPerRequest: null }) });
      const job = await this.deadlines.add("deadline-scan", { reason: "clock-advance" }, { removeOnComplete: 100, removeOnFail: 100 });
      return (await job.waitUntilFinished(this.events, timeoutMs)) as DeadlineJobReport;
    } catch (e) {
      this.log.warn(`Worker did not run the deadline job: ${(e as Error).message}`);
      return null;
    }
  }

  /** The last deadline-job report, shared by the API and the worker (shown on the admin clock page). */
  async saveLastJob(report: DeadlineJobReport) {
    try {
      await this.connection.set("flowpilot:deadline:last", JSON.stringify(report));
    } catch (e) {
      this.log.warn(`Could not store the job report: ${(e as Error).message}`);
    }
  }

  async lastJob(): Promise<DeadlineJobReport | null> {
    try {
      const raw = await this.connection.get("flowpilot:deadline:last");
      return raw ? (JSON.parse(raw) as DeadlineJobReport) : null;
    } catch {
      return null;
    }
  }

  /** While the seed replays history, the worker's scheduled scan stands aside (it would run on today's clock). */
  async setSeeding(on: boolean) {
    try {
      if (on) await this.connection.set("flowpilot:seeding", "1", "EX", 900);
      else await this.connection.del("flowpilot:seeding");
    } catch {
      /* Redis down: nothing else is running either */
    }
  }

  async isSeeding() {
    try {
      return (await this.connection.exists("flowpilot:seeding")) === 1;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    if (this.redisUp) await Promise.allSettled([this.deadlines.close(), this.notifications.close(), this.events?.close()]);
    this.connection.disconnect();
  }
}
