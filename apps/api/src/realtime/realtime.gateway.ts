import { INestApplicationContext, Logger } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { OnGatewayConnection, WebSocketGateway } from "@nestjs/websockets";
import { createAdapter } from "@socket.io/redis-adapter";
import IORedis from "ioredis";
import type { ServerOptions, Socket } from "socket.io";
import { verifyAccessToken } from "../common/auth";
import { PrismaService } from "../common/prisma.service";
import { config } from "../config";

/**
 * Socket.IO with the Redis adapter, so events published by the worker (or a
 * second API instance) reach every connected browser.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly log = new Logger("Socket.IO");
  private adapter: ReturnType<typeof createAdapter> | null = null;

  constructor(app: INestApplicationContext) {
    super(app);
  }

  async connect() {
    const pub = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
    const sub = pub.duplicate();
    pub.on("error", (e) => this.log.warn(`Redis: ${e.message}`));
    sub.on("error", (e) => this.log.warn(`Redis: ${e.message}`));
    this.adapter = createAdapter(pub, sub);
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, { ...options, path: "/socket.io", cors: { origin: config.webOrigin, credentials: true } });
    if (this.adapter) server.adapter(this.adapter);
    return server;
  }
}

/** Puts each signed-in browser into the rooms its role may hear about. */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayConnection {
  constructor(private readonly prisma: PrismaService) {}

  async handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: string } | undefined)?.token;
    const userId = verifyAccessToken(token ?? undefined);
    const user = userId ? await this.prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user?.isActive) {
      client.disconnect(true);
      return;
    }
    const rooms = [`user:${user.id}`];
    if (user.role === "INSTITUTION") rooms.push(`institution:${user.institutionId}`);
    else if (user.role === "SCRUTINY_OFFICER" || user.role === "REGIONAL_OFFICER") rooms.push(`dashboard:region:${user.regionId}`);
    else rooms.push("dashboard:all");
    await client.join(rooms);
  }
}
