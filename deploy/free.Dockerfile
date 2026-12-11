# syntax=docker/dockerfile:1
# Free hosting: the web app and the API in one container (Render's free plan has no private
# services or background workers). Started by scripts/start-free.sh. Built from the repository root.
FROM node:24-bookworm-slim
RUN npm install -g pnpm@10.28.0
ENV CI=1 NEXT_TELEMETRY_DISABLED=1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["bash", "scripts/start-free.sh"]
