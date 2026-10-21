import { Controller, Get, Param, Query, Res, StreamableFile } from "@nestjs/common";
import { ApiBearerAuth, ApiQuery, ApiTags } from "@nestjs/swagger";
import { ReportType } from "@flowpilot/shared";
import type { Response } from "express";
import { Can, CurrentUser, Roles, type Actor } from "../../common/auth";
import { notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { loadWorld, visibleInstitution } from "../../common/world";
import { toInstitution } from "../applications/mapper";
import { ClockService } from "../clock/clock.service";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboard")
@ApiBearerAuth()
@Controller()
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  @Get("dashboard/summary")
  summary(@CurrentUser() user: Actor) {
    return this.dashboard.summary(user);
  }

  @Get("dashboard/pendency")
  @Roles("SCRUTINY_OFFICER", "REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN")
  pendency(@CurrentUser() user: Actor) {
    return this.dashboard.pendency(user);
  }

  @Get("dashboard/workload")
  @Roles("REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN")
  workload(@CurrentUser() user: Actor) {
    return this.dashboard.workload(user);
  }

  /** Consolidated reports as CSV or PDF, limited to the caller's scope. */
  @Get("reports/:type")
  @Can("VIEW_REPORTS")
  @ApiQuery({ name: "format", enum: ["csv", "pdf"], required: false })
  async report(@CurrentUser() user: Actor, @Param("type") type: string, @Query("format") format: string | undefined, @Res({ passthrough: true }) res: Response) {
    const t = ReportType.safeParse(type);
    if (!t.success) throw notFound("Report");
    const out = await this.dashboard.report(user, t.data, format === "pdf" ? "pdf" : "csv");
    res.setHeader("Content-Type", out.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${out.fileName}"`);
    return new StreamableFile(out.body);
  }

  @Get("institutions")
  async institutions(@CurrentUser() user: Actor) {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return w.institutions.filter((i) => visibleInstitution(w, user, i.id)).map((i) => toInstitution(w, i));
  }
}
