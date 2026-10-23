import type { NextConfig } from "next";
import path from "node:path";

/*
  The browser only ever talks to /api/v1 (and /socket.io) on its own origin.
  - Behind nginx (Docker), nginx sends both to the NestJS API.
  - Otherwise Next forwards them to API_PROXY_TARGET, which defaults to the
    local API in development. Rewrites are fixed at build time.
*/
const apiTarget = process.env.API_PROXY_TARGET ?? (process.env.NODE_ENV === "production" ? undefined : "http://localhost:4000");

const nextConfig: NextConfig = {
  // the Docker image ships the standalone server (apps/web/Dockerfile sets NEXT_OUTPUT)
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  cacheComponents: true,
  partialPrefetching: true,
  // Portal pages are client components that render once the browser restores the session, so there is no
  // server shell to validate (their layouts set `instant = false`). Only validate segments that opt in.
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  transpilePackages: ["@flowpilot/shared", "@flowpilot/workflow-config"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    if (!apiTarget) return [];
    return {
      beforeFiles: [
        { source: "/api/v1/:path*", destination: `${apiTarget}/api/v1/:path*` },
        { source: "/socket.io/:path*", destination: `${apiTarget}/socket.io/:path*` },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
