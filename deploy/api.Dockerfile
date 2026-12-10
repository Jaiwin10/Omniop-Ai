# The API image for Render (render.yaml), built from the repository root. Same as the root
# Dockerfile's "api" target; Render cannot choose a target, so each service has its own file.
# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
RUN npm install -g pnpm@10.28.0
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @omniop/api... build && pnpm --filter @omniop/api deploy --prod --legacy /out

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/package.json ./package.json
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/packages/db/migrations ./migrations
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
