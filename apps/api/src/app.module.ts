import { Controller, Get, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { JwtAuthGuard, Public, RolesGuard } from "./common/auth";
import { HttpExceptionFilter } from "./common/http-exception.filter";
import { PrismaService } from "./common/prisma.service";
import { CoreModule } from "./core.module";
import { AdminController } from "./modules/admin/admin.controller";
import { ApplicationsController } from "./modules/applications/applications.controller";
import { AuditController } from "./modules/audit/audit.controller";
import { AuthController } from "./modules/auth/auth.controller";
import { ClockService } from "./modules/clock/clock.service";
import { DashboardController } from "./modules/dashboard/dashboard.controller";
import { DocumentsController, UndertakingsController } from "./modules/documents/documents.controller";
import { EvcController } from "./modules/evc/evc.controller";
import { NotificationsController } from "./modules/notifications/notifications.controller";
import { RealtimeGateway } from "./realtime/realtime.gateway";

@Controller("health")
class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true, now: this.clock.nowIso() };
  }
}

@Module({
  imports: [CoreModule, ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 600 }])],
  controllers: [
    HealthController,
    AuthController,
    ApplicationsController,
    EvcController,
    DocumentsController,
    UndertakingsController,
    DashboardController,
    NotificationsController,
    AdminController,
    AuditController,
  ],
  providers: [
    RealtimeGateway,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
