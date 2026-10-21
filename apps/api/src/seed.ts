import "./load-env";
import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { CoreModule } from "./core.module";
import { SeedService } from "./modules/seed/seed.service";

/* pnpm --filter @flowpilot/api db:seed — wipe the database and build the demo world. */

@Module({ imports: [CoreModule] })
class SeedModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(SeedModule, { logger: ["log", "warn", "error"] });
  await app.init();
  await app.get(SeedService).reset();
  await app.close();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
