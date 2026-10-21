import { Controller, Get, HttpCode, Post, Query, Req, Res } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { LoginBody, type LoginResponse, type Me } from "@flowpilot/shared";
import bcrypt from "bcryptjs";
import type { CookieOptions, Request, Response } from "express";
import { CurrentUser, Public, signAccessToken, signRefreshToken, verifyRefreshToken, type Actor } from "../../common/auth";
import { notFound, unauthorized } from "../../common/errors";
import { PrismaService } from "../../common/prisma.service";
import { ApiZodBody, ZBody } from "../../common/zod";
import { loadWorld, regionOf, scopeLabel } from "../../common/world";
import { config } from "../../config";
import { toUser } from "../applications/mapper";
import { ClockService } from "../clock/clock.service";

export const REFRESH_COOKIE = "fp_refresh";
const WEEK_MS = 7 * 24 * 3600 * 1000;
/** compared against when the email is unknown, so both paths take the same time */
const DUMMY_HASH = bcrypt.hashSync("no-such-user", 10);

const refreshCookie = (req: Request): CookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  secure: req.secure,
  path: "/api/v1/auth",
  maxAge: WEEK_MS,
});

/**
 * Sign-in (modules/auth). Short-lived access token in the response body
 * (kept in memory by the web app), refresh token in an httpOnly cookie.
 */
@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("login")
  @HttpCode(200)
  @ApiZodBody(LoginBody)
  async login(@ZBody(LoginBody) body: LoginBody, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<LoginResponse> {
    const user = await this.prisma.user.findFirst({ where: { email: { equals: body.email, mode: "insensitive" } } });
    const ok = user ? await bcrypt.compare(body.password, user.passwordHash) : await bcrypt.compare(body.password, DUMMY_HASH);
    if (!user || !ok) throw unauthorized("That email and password don't match", "BAD_CREDENTIALS");
    if (!user.isActive) throw unauthorized("This account has been deactivated", "INACTIVE");
    res.cookie(REFRESH_COOKIE, signRefreshToken(user.id), refreshCookie(req));
    return { accessToken: signAccessToken(user), user: toUser(user) };
  }

  @Public()
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request) {
    const userId = verifyRefreshToken(req.cookies?.[REFRESH_COOKIE]);
    const user = userId ? await this.prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user?.isActive) throw unauthorized("Your session has ended. Please sign in again.", "NO_SESSION");
    return { accessToken: signAccessToken(user) };
  }

  @Public()
  @Post("logout")
  @HttpCode(200)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.clearCookie(REFRESH_COOKIE, { ...refreshCookie(req), maxAge: undefined });
    return { ok: true };
  }

  @ApiBearerAuth()
  @Get("me")
  async me(@CurrentUser() user: Actor): Promise<Me> {
    const w = await loadWorld(this.prisma, this.clock.nowIso());
    return {
      user: toUser({ ...user, isDemo: false }),
      scope: {
        label: scopeLabel(w, user),
        regionId: user.regionId,
        regionName: user.regionId ? regionOf(w, user.regionId).name : null,
        institutionId: user.institutionId,
        institutionName: w.institutions.find((i) => i.id === user.institutionId)?.name ?? null,
      },
      now: this.clock.nowIso(),
      clockOffsetDays: Math.round(this.clock.offset),
    };
  }

  /** DEMO_TOOLS only: one-click sign-in link for a seeded demo account (sets both cookies, then redirects). */
  @Public()
  @Get("demo")
  async demo(@Query("email") email: string, @Query("next") next: string | undefined, @Req() req: Request, @Res() res: Response) {
    if (!config.demoTools) throw notFound("Endpoint");
    const user = await this.prisma.user.findFirst({ where: { email: email ?? "", isDemo: true, isActive: true } });
    if (!user) throw notFound("Demo account");
    res.cookie(REFRESH_COOKIE, signRefreshToken(user.id), refreshCookie(req));
    res.cookie("fp_role", user.role, { sameSite: "lax", path: "/", maxAge: WEEK_MS });
    res.redirect(302, next?.startsWith("/") && !next.startsWith("//") ? next : "/");
  }
}
