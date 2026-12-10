# The worker image for Render (render.yaml), built from the repository root. Its pre-deploy step
# (node dist/predeploy.js) applies migrations and refreshes the model catalog.
# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
RUN npm install -g pnpm@10.28.0
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @omniop/worker... build && pnpm --filter @omniop/worker deploy --prod --legacy /out

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/worker/package.json ./package.json
COPY --from=build /repo/apps/worker/dist ./dist
COPY --from=build /repo/packages/db/migrations ./migrations
USER node
CMD ["node", "dist/index.js"]
