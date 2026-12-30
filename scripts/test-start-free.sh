#!/usr/bin/env bash
# Proves the one-container start (scripts/start-free.sh) survives a database outage (KI-115):
# with the database away the home page still answers; when it comes back the API joins by itself;
# prices are checked again while it runs (KI-131); a broken migration still stops the start.
# Needs `pnpm build` and a migrated DATABASE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DATABASE_URL:?set DATABASE_URL to a reachable PostgreSQL}"
WEB=3199 PROXY=5999
log="$(mktemp)"
site="" proxy=""
cleanup() {
  [ -z "$site" ] || kill -- "-$site" 2>/dev/null || true
  [ -z "$proxy" ] || kill "$proxy" 2>/dev/null || true
}
trap cleanup EXIT
fail() { echo "FAILED: $1" >&2; grep -vE "^ |^}|proxy|ECONNREFUSED|errno" "$log" | tail -30 >&2; exit 1; }
status() { curl -s -o /dev/null -m 5 -w '%{http_code}' "http://127.0.0.1:$WEB$1" || true; }
wait_for() { # path, wanted status, seconds
  for _ in $(seq 1 "$3"); do [ "$(status "$1")" = "$2" ] && return 0; sleep 1; done
  return 1
}
upstream="$(node -p 'const u=new URL(process.env.DATABASE_URL); u.hostname+":"+(u.port||5432)')"
through_proxy="$(node -p "const u=new URL(process.env.DATABASE_URL); u.hostname='127.0.0.1'; u.port='$PROXY'; u.href")"
settings=(NODE_ENV=production PORT=$WEB DATABASE_RETRY_SECONDS=1 K_SERVICE=test LOG_LEVEL=warn
  WEB_ORIGIN="http://127.0.0.1:$WEB" BETTER_AUTH_SECRET="$(openssl rand -base64 32)"
  KEY_ENCRYPTION_KEY="$(openssl rand -base64 32)" MAIL_TRANSPORT=disabled AI_PROVIDER=gemini)

# In its own process group, so everything it started can be stopped together.
setsid env "${settings[@]}" DATABASE_URL="$through_proxy" bash scripts/start-free.sh >"$log" 2>&1 &
site=$!
wait_for / 200 40 || fail "the home page did not answer without a database"
[ "$(status /api/v1/health)" != 200 ] || fail "the API answered before its database did"
echo "ok      database away: the home page answers"

node -e '
  const net = require("node:net"); const [host, port] = process.argv[1].split(":");
  net.createServer((c) => { const u = net.connect(+port, host); c.pipe(u).pipe(c);
    for (const s of [c, u]) s.on("error", () => { c.destroy(); u.destroy(); }); }).listen(+process.argv[2], "127.0.0.1");
' "$upstream" "$PROXY" &
proxy=$!
wait_for /api/v1/health/ready 200 60 || fail "the API did not start once the database was back"
kill -0 "$site" 2>/dev/null || fail "the container stopped"
echo "ok      database back: the API joined without a restart"
cleanup; site="" proxy=""

# A site that never sleeps starts once, so the price refresh must repeat, also after a failure.
for _ in $(seq 1 20); do [ "$(status /)" = 200 ] || break; sleep 0.5; done # the first site is gone
log="$(mktemp)"
job="$(mktemp --suffix=.cjs)"; echo 'console.log("price check"); process.exit(1)' >"$job"
setsid env "${settings[@]}" K_SERVICE= REFRESH_JOB="$job" REFRESH_FIRST_SECONDS=1 REFRESH_EVERY_SECONDS=1 \
  bash scripts/start-free.sh >"$log" 2>&1 &
site=$!
for _ in $(seq 1 40); do [ "$(grep -c 'price check' "$log")" -ge 3 ] && break; sleep 1; done
[ "$(grep -c 'price check' "$log")" -ge 3 ] || fail "prices were not checked again while the site ran"
[ "$(status /)" = 200 ] || fail "the home page did not answer beside the price checks"
echo "ok      prices are checked again while the site runs"
cleanup; site=""; rm -f "$job"

# A migration that cannot run must stop the start, so the host refuses the deploy.
broken="$(mktemp -d)"; mkdir "$broken/meta"
echo '{"version":"7","dialect":"postgresql","entries":[{"idx":0,"version":"7","when":99999999999999,"tag":"0000_broken","breakpoints":true}]}' >"$broken/meta/_journal.json"
echo 'select this_does_not_exist();' >"$broken/0000_broken.sql"
code=0
MIGRATIONS_FOLDER="$broken" node apps/api/dist/migrate.js >"$log" 2>&1 || code=$?
[ "$code" = 1 ] && grep -q this_does_not_exist "$log" || fail "a broken migration should exit 1 and say why (exit $code)"
echo "ok      broken migration: the start stops and says why"
