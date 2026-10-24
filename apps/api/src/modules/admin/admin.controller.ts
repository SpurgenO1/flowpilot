import { Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ApplicationTypeBody, ClockAdvanceBody, OcrCorrectionToggle, RouteTemplateBody, ScoreSettingsBody, SlaRuleBody, UserBody, UserPatch } from "@flowpilot/shared";
import type { z } from "zod";
import { Can, CurrentUser, Roles, type Actor } from "../../common/auth";
import { ApiZodBody, ZBody } from "../../common/zod";
import { AdminService } from "./admin.service";

/** Admin console. Configuration only — no endpoint here touches an application's state. */
@ApiTags("admin")
@ApiBearerAuth()
@Controller("admin")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("routes")
  @Roles("ADMIN")
  routes() {
    return this.admin.routes();
  }

  @Post("routes")
  @Roles("ADMIN")
  @ApiZodBody(RouteTemplateBody)
  createRoute(@CurrentUser() user: Actor, @ZBody(RouteTemplateBody) body: RouteTemplateBody) {
    return this.admin.saveRoute(user, body);
  }

  @Put("routes/:id")
  @Roles("ADMIN")
  @ApiZodBody(RouteTemplateBody)
  saveRoute(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(RouteTemplateBody) body: RouteTemplateBody) {
    return this.admin.saveRoute(user, body, id);
  }

  /** How the OCR is doing and what it has learned from officers' corrections. */
  @Get("ocr-learning")
  @Roles("ADMIN")
  ocrLearning() {
    return this.admin.ocrLearning();
  }

  @Post("ocr-learning/toggle")
  @HttpCode(200)
  @Roles("ADMIN")
  @ApiZodBody(OcrCorrectionToggle)
  toggleOcrCorrection(@CurrentUser() user: Actor, @ZBody(OcrCorrectionToggle) body: OcrCorrectionToggle) {
    return this.admin.toggleOcrCorrection(user, body);
  }

  @Get("application-types")
  @Roles("ADMIN")
  types() {
    return this.admin.applicationTypes();
  }

  @Put("application-types/:id")
  @Roles("ADMIN")
  @ApiZodBody(ApplicationTypeBody)
  setType(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(ApplicationTypeBody) body: z.infer<typeof ApplicationTypeBody>) {
    return this.admin.setApplicationTypeRoute(user, id, body.routeTemplateId);
  }

  @Get("sla-rules")
  @Roles("ADMIN")
  slaRules() {
    return this.admin.slaRules();
  }

  @Put("sla-rules/:id")
  @Roles("ADMIN")
  @ApiZodBody(SlaRuleBody)
  updateSla(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(SlaRuleBody) body: SlaRuleBody) {
    return this.admin.updateSlaRule(user, id, body);
  }

  @Get("score-settings")
  @Roles("ADMIN")
  scoreSettings() {
    return this.admin.scoreSettings();
  }

  @Put("score-settings")
  @Roles("ADMIN")
  @ApiZodBody(ScoreSettingsBody)
  updateScores(@CurrentUser() user: Actor, @ZBody(ScoreSettingsBody) body: ScoreSettingsBody) {
    return this.admin.updateScoreSettings(user, body);
  }

  @Get("users")
  @Roles("ADMIN")
  users() {
    return this.admin.users();
  }

  @Post("users")
  @Roles("ADMIN")
  @ApiZodBody(UserBody)
  createUser(@CurrentUser() user: Actor, @ZBody(UserBody) body: UserBody) {
    return this.admin.createUser(user, body);
  }

  @Put("users/:id")
  @Roles("ADMIN")
  @ApiZodBody(UserPatch)
  updateUser(@CurrentUser() user: Actor, @Param("id") id: string, @ZBody(UserPatch) body: z.infer<typeof UserPatch>) {
    return this.admin.updateUser(user, id, body);
  }

  @Get("clock")
  @Roles("ADMIN")
  clock() {
    return this.admin.clockState();
  }

  /** Demo: move the simulated clock forward and run the deadline job at once. */
  @Post("clock/advance")
  @HttpCode(200)
  @Can("ADVANCE_CLOCK")
  @ApiZodBody(ClockAdvanceBody)
  advance(@CurrentUser() user: Actor, @ZBody(ClockAdvanceBody) body: ClockAdvanceBody) {
    return this.admin.advanceClock(user, body);
  }
}
