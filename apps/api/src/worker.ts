import "./load-env";
import "reflect-metadata";
import { Logger, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Worker, type Job } from "bullmq";
import IORedis from "ioredis";
import { config } from "./config";
import { CoreModule } from "./core.module";
import { DeadlineService } from "./modules/deadlines/deadline.service";
import { DeliveryService } from "./modules/notifications/delivery.service";
import { QUEUE_DEADLINES, QUEUE_NOTIFICATIONS, QueueService } from "./modules/notifications/queue.service";

/*
  worker/ (blueprint): BullMQ consumers in their own process.
  · deadlines     — hourly deadline scan (also on demand after a clock advance),
                    daily digest email for officials
  · notifications — email and SMS delivery with retries
*/

@Module({ imports: [CoreModule] })
class WorkerModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  await app.init();
  app.enableShutdownHooks();
  const log = new Logger("Worker");
  const deadlines = app.get(DeadlineService);
  const delivery = app.get(DeliveryService);
  const queues = app.get(QueueService);
  const connection = () => new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

  const deadlineWorker = new Worker(
    QUEUE_DEADLINES,
    async (job: Job) => {
      if (await queues.isSeeding()) return null;
      if (job.name === "daily-digest") return delivery.dailyDigest();
      return deadlines.run();
    },
    { connection: connection(), concurrency: 1 },
  );

  const deliveryWorker = new Worker(
    QUEUE_NOTIFICATIONS,
    (job: Job<{ id: string }>) => delivery.deliver(job.data.id, job.attemptsMade + 1 >= (job.opts.attempts ?? 1)),
    { connection: connection(), concurrency: 5 },
  );

  for (const w of [deadlineWorker, deliveryWorker]) {
    w.on("failed", (job, err) => log.warn(`${job?.name} ${job?.id} failed: ${err.message}`));
    w.on("error", (err) => log.warn(err.message));
  }

  await queues.deadlines.upsertJobScheduler("hourly-deadline-scan", { every: 3_600_000 }, { name: "deadline-scan", data: { reason: "hourly" }, opts: { removeOnComplete: 100, removeOnFail: 100 } });
  await queues.deadlines.upsertJobScheduler("daily-digest", { pattern: "0 30 9 * * *", tz: "Asia/Kolkata" }, { name: "daily-digest", opts: { removeOnComplete: 30, removeOnFail: 30 } });
  log.log("Worker ready: deadline scan every hour, digest at 09:30 IST, deliveries as they come");

  const stop = async () => {
    await Promise.allSettled([deadlineWorker.close(), deliveryWorker.close()]);
    await app.close();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

void main();
