import { connection, type NextRequest } from "next/server";
import { handle } from "@/mock-api/router";

/*
  TEMPORARY: answers /api/v1/* until apps/api exists. When API_PROXY_TARGET is
  set (or nginx routes /api to the NestJS API), requests never reach this file.
*/

async function dispatch(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  await connection();
  const { path } = await ctx.params;
  return handle(req, path);
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
