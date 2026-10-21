import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Prisma, PrismaClient } from "@prisma/client";

export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Tx;

/**
 * A unit of work: one database transaction plus side effects (emails,
 * websocket pushes, queue jobs) that must run only after it commits.
 */
export interface Uow {
  tx: Tx;
  afterCommit: (() => unknown | Promise<unknown>)[];
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** Every write goes through here: one transaction, audit entry included, side effects after commit. */
  async work<T>(fn: (uow: Uow) => Promise<T>): Promise<T> {
    const afterCommit: Uow["afterCommit"] = [];
    const result = await this.$transaction((tx) => fn({ tx, afterCommit }), { timeout: 120_000, maxWait: 20_000 });
    for (const run of afterCommit) {
      try {
        await run();
      } catch (err) {
        console.error("[after-commit]", err);
      }
    }
    return result;
  }
}
