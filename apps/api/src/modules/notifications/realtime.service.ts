import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { Emitter } from "@socket.io/redis-emitter";
import IORedis from "ioredis";
import { config } from "../../config";

/**
 * Pushes events to browsers through Redis, so the API and the worker can both
 * publish. Rooms (blueprint channels): user:{id} for notifications,
 * dashboard:all / dashboard:region:{id} for officials, institution:{id} for
 * institution users.
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private readonly log = new Logger("Realtime");
  private readonly redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  // the emitter fires publish() without awaiting it; catch here so Redis being down never crashes the process
  private readonly emitter = new Emitter({
    publish: (channel: string, message: string | Buffer) =>
      this.redis.publish(channel, message).catch((e: Error) => this.log.warn(`publish failed: ${e.message}`)),
  });

  constructor() {
    this.redis.on("error", (e) => this.log.warn(`Redis: ${e.message}`));
  }

  emit(rooms: string | string[], event: string, payload: unknown = {}) {
    try {
      this.emitter.to(rooms).emit(event, payload);
    } catch (e) {
      this.log.warn(`emit ${event} failed: ${(e as Error).message}`);
    }
  }

  /** A case changed: open case pages and lists refetch it, dashboards refresh their counters. */
  applicationChanged(app: { id: string; regionId: string; institutionId: string }) {
    this.emit(["dashboard:all", `dashboard:region:${app.regionId}`, `institution:${app.institutionId}`], "application", app.id);
    this.dashboardsChanged(app.regionId);
  }

  /** Every dashboard that could show this change refreshes its counters. */
  dashboardsChanged(regionId?: string | null) {
    this.emit(["dashboard:all", ...(regionId ? [`dashboard:region:${regionId}`] : [])], "dashboard");
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }
}
