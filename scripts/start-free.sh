#!/usr/bin/env bash
# Starts Omniop in one container for free hosting (Render free or Google Cloud Run):
# database migrations, then the API on 127.0.0.1:4000 and the web app on $PORT. The web app
# forwards /api to the API. A minute later the model catalog is refreshed if it is old. If the
# API or the web app stops, the container exits so Render restarts it.
set -euo pipefail
cd "$(dirname "$0")/.."
export API_HOST=127.0.0.1 API_PORT=4000
export MIGRATIONS_FOLDER="$PWD/packages/db/migrations"

node apps/api/dist/migrate.js

node --max-old-space-size=200 apps/api/dist/server.js &
api=$!
(cd apps/web && exec node --max-old-space-size=200 node_modules/next/dist/bin/next start --port "${PORT:-3000}") &
web=$!
# On Cloud Run (K_SERVICE is set) the CPU is off between requests, so a daily Cloud Scheduler
# call to /api/v1/internal/catalog-refresh does this instead (docs/operations/cloud-run-guide.md).
if [ -z "${K_SERVICE:-}" ]; then
  (sleep 60 && node --max-old-space-size=160 apps/worker/dist/refresh.js || true) &
fi

wait -n "$api" "$web"
echo "The API or the web app stopped; exiting so the host restarts the service." >&2
exit 1
