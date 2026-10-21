import { Global, Module } from "@nestjs/common";
import { PrismaService } from "./common/prisma.service";
import { AdminService } from "./modules/admin/admin.service";
import { ApplicationsService } from "./modules/applications/applications.service";
import { AuditService } from "./modules/audit/audit.service";
import { BlockersService } from "./modules/blockers/blockers.service";
import { ClockService } from "./modules/clock/clock.service";
import { DashboardService } from "./modules/dashboard/dashboard.service";
import { DeadlineService } from "./modules/deadlines/deadline.service";
import { AiClient } from "./modules/documents/ai.client";
import { DocumentsService } from "./modules/documents/documents.service";
import { StorageService } from "./modules/documents/storage.service";
import { EvcService } from "./modules/evc/evc.service";
import { DeliveryService } from "./modules/notifications/delivery.service";
import { NotificationsService } from "./modules/notifications/notifications.service";
import { QueueService } from "./modules/notifications/queue.service";
import { RealtimeService } from "./modules/notifications/realtime.service";
import { SeedService } from "./modules/seed/seed.service";
import { UndertakingsService } from "./modules/undertakings/undertakings.service";
import { WorkflowService } from "./modules/workflow/workflow.service";

const services = [
  PrismaService,
  ClockService,
  AuditService,
  QueueService,
  RealtimeService,
  NotificationsService,
  DeliveryService,
  BlockersService,
  WorkflowService,
  DeadlineService,
  StorageService,
  AiClient,
  DocumentsService,
  UndertakingsService,
  EvcService,
  ApplicationsService,
  DashboardService,
  AdminService,
  SeedService,
];

/** The modular monolith's services, shared by the HTTP app and the worker. */
@Global()
@Module({ providers: services, exports: services })
export class CoreModule {}
