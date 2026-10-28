# FlowPilot API and worker (same image; compose picks the command).
# Build from the repo root:  docker build -f apps/api/Dockerfile .
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
# the postinstall hook runs this script (it skips generation until the schema is copied in)
COPY apps/api/scripts apps/api/scripts
COPY packages/shared/package.json packages/shared/
COPY packages/workflow-config/package.json packages/workflow-config/
RUN pnpm install --frozen-lockfile --filter "@flowpilot/api..."
COPY packages packages
COPY apps/api apps/api
RUN pnpm --filter @flowpilot/shared build \
 && pnpm --filter @flowpilot/workflow-config build \
 && pnpm --filter @flowpilot/api build

FROM base AS run
ENV NODE_ENV=production
COPY --from=build --chown=node:node /repo /repo
WORKDIR /repo/apps/api
USER node
EXPOSE 4000
# compose runs "prisma migrate deploy" first for the API
CMD ["node", "dist/main.js"]
