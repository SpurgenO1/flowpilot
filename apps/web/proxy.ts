import { PORTAL, PORTAL_ACCESS, Role } from "@flowpilot/shared";
import { NextResponse, type NextRequest } from "next/server";

/*
  Route protection by role (blueprint: middleware.ts — renamed proxy.ts in
  Next.js 16). Sends people without a session to /login and people in the
  wrong portal to their own. This is routing only; the API enforces access.
*/

export function proxy(req: NextRequest) {
  const role = Role.safeParse(req.cookies.get("fp_role")?.value);
  const portal = `/${req.nextUrl.pathname.split("/")[1]}`;

  if (!role.success) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  if (!PORTAL_ACCESS[role.data].includes(portal)) {
    return NextResponse.redirect(new URL(PORTAL[role.data], req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/institution/:path*",
    "/officer/:path*",
    "/regional/:path*",
    "/evc/:path*",
    "/committee/:path*",
    "/bureau/:path*",
    "/admin/:path*",
  ],
};
