# The web image for Render (render.yaml), built from the repository root. The /api proxy target is
# fixed when Next.js builds, so the API's private host name is passed in as a build argument
# (Render passes a service's environment variables to the Docker build as arguments).
# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS base
RUN npm install -g pnpm@10.28.0
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo

FROM base
ARG API_INTERNAL_HOST
ARG API_INTERNAL_PORT=4000
ARG API_INTERNAL_URL
ENV API_INTERNAL_HOST=$API_INTERNAL_HOST API_INTERNAL_PORT=$API_INTERNAL_PORT API_INTERNAL_URL=$API_INTERNAL_URL
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @omniop/web... build
ENV NODE_ENV=production
WORKDIR /repo/apps/web
USER node
EXPOSE 3000
# Render tells a web service which port to use in PORT.
CMD ["sh", "-c", "exec node_modules/.bin/next start --port ${PORT:-3000}"]
