import "./load-env";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { config } from "./config";
import { SeedService } from "./modules/seed/seed.service";
import { RedisIoAdapter } from "./realtime/realtime.gateway";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const log = new Logger("FlowPilot");
  app.set("trust proxy", 1);
  // the API serves JSON and files only; Swagger UI needs its inline scripts
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: "same-site" } }));
  app.use(cookieParser());
  app.enableCors({ origin: config.webOrigin, credentials: true });
  app.setGlobalPrefix("api/v1");
  app.enableShutdownHooks();

  const io = new RedisIoAdapter(app);
  await io.connect();
  app.useWebSocketAdapter(io);

  const doc = new DocumentBuilder()
    .setTitle("FlowPilot API")
    .setDescription("AICTE approval workflow: routes as data, blockers, SLA escalation, compliance and a hash-chained audit trail.")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("api/docs", app, () => SwaggerModule.createDocument(app, doc));

  await app.init();
  if (config.seedIfEmpty) {
    const seed = app.get(SeedService);
    if (await seed.isEmpty()) {
      log.log("Empty database: building the demo world (about a minute)…");
      await seed.reset();
    }
  }
  await app.listen(config.port);
  log.log(`API on http://localhost:${config.port}/api/v1 · docs at /api/docs · demo tools ${config.demoTools ? "on" : "off"}`);
}

void bootstrap();
