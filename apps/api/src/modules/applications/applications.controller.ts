import { Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AdvanceBody, ApplicationsQuery, CreateApplicationBody, DecisionBody, ReassignBody, ResubmitBody, ReturnBody } from "@flowpilot/shared";
import type { z } from "zod";
import { Can, CurrentUser, type Actor } from "../../common/auth";
import { ApiZodBody, ApiZodQuery, ZBody, ZQuery } from "../../common/zod";
import { WorkflowService } from "../workflow/workflow.service";
import { ApplicationsService } from "./applications.service";

/** Applications and the workflow engine's transitions. Every transition returns the updated case file. */
@ApiTags("applications")
@ApiBearerAuth()
@Controller()
export class ApplicationsController {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly workflow: WorkflowService,
  ) {}

  @Get("applications")
  @ApiZodQuery(ApplicationsQuery)
  list(@CurrentUser() user: Actor, @ZQuery(ApplicationsQuery) query: z.infer<typeof ApplicationsQuery>, @Query("mine") mine?: string) {
    return this.applications.list(user, query, mine === "true");
  }

  @Post("applications")
  @Can("SUBMIT_APPLICATION")
  @ApiZodBody(CreateApplicationBody)
  async create(@CurrentUser() user: Actor, @ZBody(CreateApplicationBody) body: CreateApplicationBody) {
    const id = await this.workflow.submit(user, body);
    return this.applications.detail(user, id);
  }

  @Get("applications/:id")
  detail(@CurrentUser() user: Actor, @Param("id") id: string) {
    return this.applications.detail(user, id);
  }

  @Get("applications/:id/timeline")
  timeline(@CurrentUser() user: Actor, @Param("id") id: string) {
    return this.applications.timeline(user, id);
  }

  @Get("applications/:id/blockers")
  blockers(@CurrentUser() user: Actor, @Param("id") id: string) {
    return this.applications.blockersOf(user, id);
  }

  @Post("applications/:id/advance")
  @HttpCode(200)
  @ApiZodBody(AdvanceBody)
  async advance(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(AdvanceBody) body: AdvanceBody) {
    await this.workflow.advance(user, await this.applications.resolveId(user, id), body.remarks);
    return this.applications.detail(user, id);
  }

  @Post("applications/:id/return")
  @HttpCode(200)
  @ApiZodBody(ReturnBody)
  async return(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(ReturnBody) body: ReturnBody) {
    await this.workflow.returnForDeficiency(user, await this.applications.resolveId(user, id), body.reason);
    return this.applications.detail(user, id);
  }

  @Post("applications/:id/resubmit")
  @HttpCode(200)
  @Can("SUBMIT_APPLICATION")
  @ApiZodBody(ResubmitBody)
  async resubmit(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(ResubmitBody) body: ResubmitBody) {
    await this.workflow.resubmit(user, await this.applications.resolveId(user, id), body.remarks);
    return this.applications.detail(user, id);
  }

  @Post("applications/:id/decision")
  @HttpCode(200)
  @Can("FINAL_DECISION")
  @ApiZodBody(DecisionBody)
  async decide(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(DecisionBody) body: z.output<typeof DecisionBody>) {
    await this.workflow.decide(user, await this.applications.resolveId(user, id), body);
    return this.applications.detail(user, id);
  }

  @Post("applications/:id/reassign")
  @HttpCode(200)
  @Can("REASSIGN_CASES")
  @ApiZodBody(ReassignBody)
  async reassign(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(ReassignBody) body: ReassignBody) {
    await this.workflow.reassign(user, await this.applications.resolveId(user, id), body.userId);
    return this.applications.detail(user, id);
  }

  @Get("application-types")
  types() {
    return this.applications.types();
  }
}
