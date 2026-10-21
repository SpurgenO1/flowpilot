# FlowPilot web (Next.js standalone server).
# Build from the repo root:  docker build -f apps/web/Dockerfile .
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/workflow-config/package.json packages/workflow-config/
RUN pnpm install --frozen-lockfile --filter "@flowpilot/web..."
COPY packages packages
COPY apps/web apps/web
# NEXT_PUBLIC_* values are baked into the browser bundle; rewrites are fixed at build time too
ARG NEXT_PUBLIC_DEMO_PASSWORD=""
ARG NEXT_PUBLIC_REALTIME=on
ARG API_PROXY_TARGET=http://api:4000
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_DEMO_PASSWORD=$NEXT_PUBLIC_DEMO_PASSWORD NEXT_PUBLIC_REALTIME=$NEXT_PUBLIC_REALTIME API_PROXY_TARGET=$API_PROXY_TARGET
RUN pnpm --filter @flowpilot/shared build \
 && pnpm --filter @flowpilot/workflow-config build \
 && pnpm --filter @flowpilot/web build

FROM node:22-alpine AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
