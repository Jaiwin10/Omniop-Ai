#!/usr/bin/env bash
# Starts Omniop in one container for free hosting (Render free or Google Cloud Run):
# database migrations, then the API on 127.0.0.1:4000 and, once it answers, the web app on $PORT.
# The web app forwards /api to the API. A minute later, and every six hours after that, the model
# catalog is refreshed if it is old.
# If the API or the web app stops, the container exits so the host restarts it.
#
# If the database cannot be reached (paused, out of its free hours, a changed password), the web app
# starts without the API: people see Omniop and a plain notice instead of the host's error page, and
# the API joins as soon as the database answers (KI-115). A broken migration still stops the start,
# so a bad deploy is refused and the version before it keeps running.
set -euo pipefail
cd "$(dirname "$0")/.."
export API_HOST=127.0.0.1 API_PORT=4000
export MIGRATIONS_FOLDER="$PWD/packages/db/migrations"
DATABASE_AWAY=75 # the exit code of apps/api/src/migrate.ts for "could not be reached"
RETRY_SECONDS="${DATABASE_RETRY_SECONDS:-10}"
# The refresh itself does nothing while the catalog is under 20 hours old, so prices are fetched
# about once a day, also on a site that never sleeps and so starts only once (KI-131).
REFRESH_JOB="${REFRESH_JOB:-apps/worker/dist/refresh.js}"
REFRESH_FIRST_SECONDS="${REFRESH_FIRST_SECONDS:-60}"
REFRESH_EVERY_SECONDS="${REFRESH_EVERY_SECONDS:-21600}"

start_web() {
  (cd apps/web && exec node --max-old-space-size=200 node_modules/next/dist/bin/next start --port "${PORT:-3000}") &
  web=$!
}

# Runs the migrations; 0 when applied, 1 when the database is away. Anything else ends the script.
migrate() {
  local code=0
  node apps/api/dist/migrate.js || code=$?
  [ "$code" = 0 ] && return 0
  [ "$code" = "$DATABASE_AWAY" ] && return 1
  exit "$code"
}

web=""
if ! migrate; then
  echo "Starting the website without the database; trying again every ${RETRY_SECONDS} s." >&2
  start_web
  while sleep "$RETRY_SECONDS" && ! migrate; do
    if ! kill -0 "$web" 2>/dev/null; then
      echo "The web app stopped; exiting so the host restarts the service." >&2
      exit 1
    fi
  done
  echo "The database is back; starting the API."
fi

node --max-old-space-size=200 apps/api/dist/server.js &
api=$!
# The web app starts only once the API answers. Cloud Run treats the container as started as soon
# as $PORT answers and then gives it CPU only while serving requests, so an API still booting
# behind a ready web app crawled for minutes and refused requests (KI-94). Waiting also means a
# crashed API stops the container here instead of leaving the web app up without it.
for _ in $(seq 1 360); do
  if (exec 3<>/dev/tcp/127.0.0.1/4000) 2>/dev/null; then break; fi
  if ! kill -0 "$api" 2>/dev/null; then
    echo "The API stopped while starting; exiting so the host restarts the service." >&2
    exit 1
  fi
  sleep 0.5
done
[ -n "$web" ] || start_web
# On Cloud Run (K_SERVICE is set) the CPU is off between requests, so a daily Cloud Scheduler
# call to /api/v1/internal/catalog-refresh does this instead (docs/operations/cloud-run-guide.md).
if [ -z "${K_SERVICE:-}" ]; then
  (
    sleep "$REFRESH_FIRST_SECONDS"
    while true; do
      node --max-old-space-size=160 "$REFRESH_JOB" || true
      sleep "$REFRESH_EVERY_SECONDS"
    done
  ) &
fi

wait -n "$api" "$web"
echo "The API or the web app stopped; exiting so the host restarts the service." >&2
exit 1
