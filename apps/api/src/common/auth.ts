import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { can, type Permission, type Role } from "@flowpilot/shared";
import type { Request } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { ClockService } from "../modules/clock/clock.service";
import { forbidden, unauthorized } from "./errors";
import { PrismaService } from "./prisma.service";

/** The signed-in official or institution user, attached to every request. */
export interface Actor {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string | null;
  regionId: string | null;
  institutionId: string | null;
  isActive: boolean;
}

const IS_PUBLIC = "isPublic";
const ROLES = "roles";
const PERMISSION = "permission";

export const Public = () => SetMetadata(IS_PUBLIC, true);
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Blueprint role matrix (packages/shared PERMISSIONS). */
export const Can = (permission: Permission) => SetMetadata(PERMISSION, permission);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request & { user: Actor }>().user);

export function signAccessToken(user: { id: string; role: Role }) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: "15m" });
}

export function signRefreshToken(userId: string) {
  return jwt.sign({ sub: userId, typ: "refresh" }, config.jwtRefreshSecret, { expiresIn: "7d" });
}

export function verifyRefreshToken(token: string | undefined) {
  if (!token) return null;
  try {
    const p = jwt.verify(token, config.jwtRefreshSecret) as { sub: string; typ: string };
    return p.typ === "refresh" ? p.sub : null;
  } catch {
    return null;
  }
}

export function verifyAccessToken(token: string | undefined) {
  if (!token) return null;
  try {
    return (jwt.verify(token, config.jwtSecret) as { sub: string }).sub;
  } catch {
    return null;
  }
}

/**
 * Checks the bearer token on every endpoint (except @Public), loads the user
 * fresh from the database (deactivated users are out immediately), and keeps
 * the simulated clock in sync for the request.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly clock: ClockService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    await this.clock.refresh();
    if (ctx.getType() !== "http") return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest<Request & { user?: Actor }>();
    const header = req.headers.authorization;
    const userId = verifyAccessToken(header?.startsWith("Bearer ") ? header.slice(7) : undefined);
    if (!userId) throw unauthorized();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.isActive) throw unauthorized("Your account is not active");
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role, title: user.title, regionId: user.regionId, institutionId: user.institutionId, isActive: user.isActive };
    return true;
  }
}

/** RolesGuard: @Roles(...) and @Can(permission) on top of authentication. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext) {
    if (ctx.getType() !== "http") return true;
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    const permission = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION, [ctx.getHandler(), ctx.getClass()]);
    if (!roles && !permission) return true;
    const user = ctx.switchToHttp().getRequest<Request & { user?: Actor }>().user;
    if (!user) throw unauthorized();
    if (roles && !roles.includes(user.role)) throw forbidden();
    if (permission && !can(user.role, permission)) throw forbidden();
    return true;
  }
}
