import { Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiQuery, ApiTags } from "@nestjs/swagger";
import { Can, CurrentUser, Roles, type Actor } from "../../common/auth";
import { forbidden, notFound } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { inScope, loadWorld } from "../../common/world";
import { config } from "../../config";
import { toAudit } from "../applications/mapper";
import { ClockService } from "../clock/clock.service";
import { SeedService } from "../seed/seed.service";
import { AuditService } from "./audit.service";

@ApiTags("audit")
@ApiBearerAuth()
@Controller()
export class AuditController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
    private readonly audit: AuditService,
    private readonly seed: SeedService,
  ) {}

  /** The whole chain (Bureau Head, Admin) or one record's entries (anyone who can see that record). */
  @Get("audit")
  @Can("VIEW_AUDIT")
  @ApiQuery({ name: "entityId", required: false })
  @ApiQuery({ name: "limit", required: false })
  async list(@CurrentUser() user: Actor, @Query("entityId") entityId?: string, @Query("limit") limitRaw?: string) {
    const limit = Math.min(Math.max(Number(limitRaw ?? 200) || 200, 1), 1000);
    if (!entityId && !["BUREAU_HEAD", "ADMIN"].includes(user.role)) throw forbidden("Only the Bureau Head and Admin see the full audit trail");
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    if (entityId) {
      const app = w.applications.find((a) => a.id === entityId);
      if (app && !inScope(w, user, app)) throw notFound("Record");
    }
    const rows = await this.prisma.auditLog.findMany({ where: entityId ? { entityId } : {}, orderBy: { seq: "desc" }, take: limit });
    return rows.map((r) => toAudit(w, r));
  }

  /** Recompute every hash and link from the first entry. */
  @Get("audit/verify")
  @Roles("BUREAU_HEAD", "ADMIN")
  async verify() {
    return { ...(await this.audit.verify(this.prisma)), verifiedAt: this.clock.nowIso() };
  }

  /**
   * DEMO_TOOLS only. Demo step 9: "someone edits a decision directly in the
   * database". A raw SQL UPDATE that bypasses the API, exactly like a DBA would.
   */
  @Post("audit/dev/tamper")
  @HttpCode(200)
  @Roles("ADMIN")
  async tamper() {
    if (!config.demoTools) throw notFound("Endpoint");
    return tamperOneRow(this.prisma);
  }

  /** DEMO_TOOLS only: wipe and rebuild the demo world so a rehearsal starts clean. */
  @Post("admin/clock/reset-demo")
  @HttpCode(200)
  @Roles("ADMIN")
  async resetDemo() {
    if (!config.demoTools) throw notFound("Endpoint");
    const out = await this.seed.reset();
    await this.clock.refresh(true);
    return { ok: true, ...out };
  }
}

export async function tamperOneRow(prisma: PrismaService) {
  const row = await prisma.auditLog.findFirst({ where: { action: { in: ["DECISION_RECORDED", "APPLICATION_RETURNED"] } }, orderBy: { seq: "desc" } });
  if (!row) throw notFound("Row to tamper with");
  await prisma.$executeRaw`UPDATE audit_logs SET "after" = jsonb_set("after", '{reason}', '"Edited quietly after the fact"'::jsonb) WHERE seq = ${row.seq}`;
  return { tamperedSeq: row.seq };
}
