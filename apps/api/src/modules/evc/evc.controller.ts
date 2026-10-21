import { Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CompleteVisitBody, ScheduleEvcBody } from "@flowpilot/shared";
import type { z } from "zod";
import { Can, CurrentUser, Roles, type Actor } from "../../common/auth";
import { ApiZodBody, ZBody } from "../../common/zod";
import { ApplicationsService } from "../applications/applications.service";
import { EvcService } from "./evc.service";

@ApiTags("evc")
@ApiBearerAuth()
@Controller("evc")
export class EvcController {
  constructor(
    private readonly evc: EvcService,
    private readonly applications: ApplicationsService,
  ) {}

  @Get("queue")
  queue(@CurrentUser() user: Actor) {
    return this.evc.queue(user);
  }

  @Get("members")
  @Roles("REGIONAL_OFFICER", "BUREAU_HEAD", "ADMIN")
  members() {
    return this.evc.members();
  }

  @Post(":applicationId/schedule")
  @HttpCode(200)
  @Can("SCHEDULE_EVC")
  @ApiZodBody(ScheduleEvcBody)
  async schedule(@CurrentUser() user: Actor, @Param("applicationId") applicationId: string, @ZBody(ScheduleEvcBody) body: z.infer<typeof ScheduleEvcBody>) {
    const visitId = await this.evc.schedule(user, await this.applications.resolveId(user, applicationId), body);
    return this.evc.get(user, visitId);
  }

  @Post("visits/:id/complete")
  @HttpCode(200)
  @Can("SUBMIT_EVC_REPORT")
  @ApiZodBody(CompleteVisitBody)
  async complete(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(CompleteVisitBody) body: z.infer<typeof CompleteVisitBody>) {
    await this.evc.complete(user, id, body);
    return this.evc.get(user, id);
  }
}
