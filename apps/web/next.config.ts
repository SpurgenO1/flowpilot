import type { NextConfig } from "next";

/*
  The browser only ever talks to /api/v1 on its own origin.
  - In production, nginx sends /api to the NestJS API.
  - In local dev, set API_PROXY_TARGET=http://localhost:4000 to forward to the real API.
  - With neither, the temporary mock in app/api/v1 answers (see mock-api/).
*/
const apiTarget = process.env.API_PROXY_TARGET;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
