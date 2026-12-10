# syntax=docker/dockerfile:1
# Omniop images for staging and production. One file, four targets:
#   docker build --target api .      # Fastify API          (port 4000)
#   docker build --target worker .   # pg-boss worker       (no port)
#   docker build --target web .      # Next.js web app      (port 3000)
#   docker build --target migrate .  # applies database migrations, then exits
# Secrets are never baked in: every image reads its configuration from the environment.

FROM node:24-bookworm-slim AS base
RUN npm install -g pnpm@10.28.0
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

# Production dependencies only, for the bundled API and worker (workspace code is bundled in).
FROM build AS api-deps
RUN pnpm --filter @omniop/api deploy --prod --legacy /out
FROM build AS worker-deps
RUN pnpm --filter @omniop/worker deploy --prod --legacy /out

FROM node:24-bookworm-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-deps /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/package.json ./package.json
COPY --from=build /repo/apps/api/dist ./dist
# For `node dist/migrate.js` (the pre-deploy step), which reads ../migrations.
COPY --from=build /repo/packages/db/migrations ./migrations
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]

FROM node:24-bookworm-slim AS worker
ENV NODE_ENV=production
WORKDIR /app
COPY --from=worker-deps /out/node_modules ./node_modules
COPY --from=build /repo/apps/worker/package.json ./package.json
COPY --from=build /repo/apps/worker/dist ./dist
COPY --from=build /repo/packages/db/migrations ./migrations
USER node
CMD ["node", "dist/index.js"]

FROM build AS web
ENV NODE_ENV=production
WORKDIR /repo/apps/web
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--port", "3000"]

FROM build AS migrate
USER node
CMD ["pnpm", "db:migrate"]
