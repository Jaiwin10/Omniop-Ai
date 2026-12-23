#!/usr/bin/env bash
# Puts Omniop online on Google Cloud Run's free tier, with the database on Neon's free plan.
# Run it in Google Cloud Shell (the terminal button at the top of console.cloud.google.com), from
# a copy of this repository. Step-by-step guide: docs/operations/cloud-run-guide.md
#
#   bash deploy/cloud-run.sh            first time: asks for the settings, builds and goes live
#                                       afterwards: builds the latest code and goes live
#   bash deploy/cloud-run.sh settings   change settings (sign-in apps, keys); blank keeps the old one
#   bash deploy/cloud-run.sh check      is the live site working? If not, says what to do next
#
# Secrets are typed in (hidden), never put in this file, the repository or the chat.
set -euo pipefail
cd "$(dirname "$0")/.."

REGION="${REGION:-asia-southeast1}" # Singapore, next to Neon's Singapore region
SERVICE="${SERVICE:-omniop}"
REPOSITORY=omniop
JOB="${SERVICE}-catalog-refresh"
MODE="${1:-deploy}"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ask() { local answer; read -r -p "$1: " answer; printf '%s' "$answer"; }
ask_secret() { local answer; read -r -s -p "$1 (hidden): " answer; echo >&2; printf '%s' "$answer"; }
random_secret() { openssl rand -base64 32 | tr -d '\n'; }

PROJECT="$(gcloud config get-value project 2>/dev/null)"
if [ -z "$PROJECT" ]; then
  echo "No Google Cloud project is selected. Run: gcloud config set project YOUR_PROJECT_ID" >&2
  exit 1
fi
NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
URL="https://${SERVICE}-${NUMBER}.${REGION}.run.app"
IMAGE="${REGION}-docker.pkg.dev/${PROJECT}/${REPOSITORY}/omniop:$(date +%Y%m%d-%H%M%S)"
exists() { gcloud run services describe "$SERVICE" --region "$REGION" --format='value(metadata.name)' >/dev/null 2>&1; }

# Asks the live site itself, so "live" is never printed for a site that is down (KI-115). The first
# visit starts a sleeping copy, which can take about a minute, so it waits before giving up.
answers() { curl -s -o /dev/null -m 60 -w '%{http_code}' "$URL$1" || true; }
check_site() {
  local home api ready
  for _ in 1 2 3 4 5 6; do
    home="$(answers /)"
    [ "$home" = 200 ] && break
    sleep 10
  done
  if [ "$home" != 200 ]; then
    say "The site is DOWN: $URL answered $home."
    echo "What Google Cloud says about it:"
    gcloud run services describe "$SERVICE" --region "$REGION" \
      --format='value(status.conditions[].message)' 2>/dev/null || true
    recent_problems
    echo "If the lines above do not explain it, check that billing is on for this project:"
    echo "https://console.cloud.google.com/billing/linkedaccount?project=${PROJECT}"
    return 1
  fi
  for _ in 1 2 3 4 5 6; do
    ready="$(answers /api/v1/health/ready)"
    [ "$ready" = 200 ] && break
    sleep 10
  done
  if [ "$ready" != 200 ]; then
    api="$(answers /api/v1/health)"
    say "The website is up, but signing in, planning and chat are NOT working."
    if [ "$api" = 200 ]; then
      echo "The database stopped answering. Check the project at https://console.neon.tech"
    else
      echo "Most likely the database cannot be reached: look for that line below, then check the"
      echo "project at https://console.neon.tech (paused, out of its free compute hours, or a new password)."
      echo "A new connection string goes in with: bash deploy/cloud-run.sh settings"
    fi
    recent_problems
    return 1
  fi
  say "Omniop is live and its database answers: $URL"
}
recent_problems() {
  echo
  echo "Recent messages from Omniop (newest first):"
  gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=${SERVICE} AND textPayload!=\"\"" \
    --freshness 1d --limit 200 --format='value(textPayload)' 2>/dev/null |
    grep -iE 'database|migration|stopped|invalid|required|must |memory|error' | awk '!seen[$0]++' | head -12 || true
  echo
}

if [ "$MODE" = "check" ]; then
  exists || { echo "Omniop is not deployed in this project: $PROJECT ($REGION)." >&2; exit 1; }
  check_site
  exit
fi

# Writes KEY: 'value' lines to a private temporary file, so secrets never appear on a command line.
ENV_FILE="$(mktemp)"
chmod 600 "$ENV_FILE"
trap 'rm -f "$ENV_FILE"' EXIT
Q="'"
put() { [ -n "$2" ] && printf "%s: '%s'\n" "$1" "${2//$Q/$Q$Q}" >>"$ENV_FILE"; return 0; }

ask_sign_in_apps() {
  echo "Sign-in apps are optional now; you can add them later with: bash deploy/cloud-run.sh settings"
  echo "GitHub callback URL:  ${URL}/api/v1/auth/callback/github"
  echo "Google redirect URI:  ${URL}/api/v1/auth/callback/google"
  put GITHUB_CLIENT_ID "$(ask 'GitHub client ID (Enter to skip)')"
  put GITHUB_CLIENT_SECRET "$(ask_secret 'GitHub client secret (Enter to skip)')"
  put GOOGLE_CLIENT_ID "$(ask 'Google client ID (Enter to skip)')"
  put GOOGLE_CLIENT_SECRET "$(ask_secret 'Google client secret (Enter to skip)')"
}

if [ "$MODE" = "settings" ]; then
  exists || { echo "Omniop is not deployed yet: run bash deploy/cloud-run.sh first." >&2; exit 1; }
  say "Change settings (press Enter to keep a value as it is)"
  put DATABASE_URL "$(ask_secret 'Neon connection string')"
  put GEMINI_API_KEY "$(ask_secret 'Google AI Studio key')"
  put ADMIN_EMAILS "$(ask 'Admin email addresses, comma-separated')"
  put CONTACT_EMAIL "$(ask 'Public contact email')"
  ask_sign_in_apps
  if [ ! -s "$ENV_FILE" ]; then echo "Nothing to change."; exit 0; fi
  # --env-vars-file replaces every setting, so start from the last version that worked and change
  # only what was typed (KI-95: a settings change once dropped the generated secrets).
  REVISION="$(gcloud run services describe "$SERVICE" --region "$REGION" \
    --format='value(status.latestReadyRevisionName)')"
  CURRENT="$(mktemp)" MERGED="$(mktemp)"
  chmod 600 "$CURRENT" "$MERGED"
  trap 'rm -f "$ENV_FILE" "$CURRENT" "$MERGED"' EXIT
  gcloud run revisions describe "$REVISION" --region "$REGION" --format=json >"$CURRENT"
  python3 - "$CURRENT" "$ENV_FILE" >"$MERGED" <<'PY'
import json, sys
revision = json.load(open(sys.argv[1]))
container = revision["spec"]["containers"][0]
settings = {e["name"]: e["value"] for e in container.get("env", []) if "value" in e}
for line in open(sys.argv[2]):
    name, quoted = line.rstrip("\n").split(": ", 1)
    settings[name] = quoted[1:-1].replace("''", "'")
for name, value in settings.items():
    print("%s: '%s'" % (name, value.replace("'", "''")))
PY
  gcloud run services update "$SERVICE" --region "$REGION" --env-vars-file "$MERGED" --quiet
  say "Settings saved. Checking the site with them…"
  check_site
  exit
fi

say "1/5 Turning on the Google Cloud services Omniop uses (free tiers)"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com cloudscheduler.googleapis.com --quiet
# New projects no longer let the build account read the uploaded code or push the image (KI-93):
# give it the build role once. Without this the build fails with "storage.objects.get denied".
gcloud projects add-iam-policy-binding "$PROJECT" \
  --member "serviceAccount:${NUMBER}-compute@developer.gserviceaccount.com" \
  --role roles/cloudbuild.builds.builder --condition None --quiet >/dev/null

if ! gcloud artifacts repositories describe "$REPOSITORY" --location "$REGION" >/dev/null 2>&1; then
  gcloud artifacts repositories create "$REPOSITORY" --repository-format docker \
    --location "$REGION" --description "Omniop images" --quiet
fi
# Keep only the two newest images, so storage stays near the 0.5 GB free allowance.
POLICY="$(mktemp)"
cat >"$POLICY" <<'JSON'
[
  {"name": "keep-two-newest", "action": {"type": "Keep"}, "mostRecentVersions": {"keepCount": 2}},
  {"name": "delete-older", "action": {"type": "Delete"}, "condition": {"tagState": "any"}}
]
JSON
gcloud artifacts repositories set-cleanup-policies "$REPOSITORY" --location "$REGION" \
  --policy "$POLICY" --no-dry-run --quiet >/dev/null
rm -f "$POLICY"

FIRST_TIME=1
exists && FIRST_TIME=0
if [ "$FIRST_TIME" = 1 ]; then
  say "2/5 Settings (first time only)"
  DATABASE_URL="$(ask_secret 'Neon connection string (starts with postgresql://)')"
  GEMINI_API_KEY="$(ask_secret 'Google AI Studio key')"
  ADMIN_EMAILS="$(ask 'Your email address (you become the admin)')"
  [ -n "$DATABASE_URL" ] && [ -n "$GEMINI_API_KEY" ] && [ -n "$ADMIN_EMAILS" ] || {
    echo "The connection string, the AI key and your email are all needed." >&2
    exit 1
  }
  REFRESH_TOKEN="$(random_secret)"
  put DATABASE_URL "$DATABASE_URL"
  put GEMINI_API_KEY "$GEMINI_API_KEY"
  put ADMIN_EMAILS "$ADMIN_EMAILS"
  put CONTACT_EMAIL "$(ask 'Public contact email (Enter to skip)')"
  ask_sign_in_apps
  put WEB_ORIGIN "$URL"
  put BETTER_AUTH_SECRET "$(random_secret)"
  put KEY_ENCRYPTION_KEY "$(random_secret)"
  put CATALOG_REFRESH_TOKEN "$REFRESH_TOKEN"
  # Google's free Gemini plan may use what people send to improve its products; the privacy
  # page and the chat say so while this is "free" (ADR-047).
  put AI_PROVIDER_TIER free
  put SIGNUP_MODE open
  put TRUST_PROXY loopback
  put LOG_LEVEL info
else
  say "2/5 Settings: keeping the ones already saved"
fi

say "3/5 Building Omniop (about 10 minutes; free build minutes)"
gcloud builds submit --config deploy/cloudbuild.yaml --substitutions "_IMAGE=${IMAGE}" --quiet .

say "4/5 Going live"
# Request-based billing: the CPU runs only while answering, and nothing runs (or costs) when
# nobody visits. At most 2 copies at once keeps a traffic spike inside the free allowance.
DEPLOY_FLAGS=(
  --image "$IMAGE" --region "$REGION" --allow-unauthenticated --port 8080
  --cpu 1 --memory 1Gi --min-instances 0 --max-instances 2 --concurrency 80
  --timeout 900 --cpu-throttling --cpu-boost --quiet
)
if [ "$FIRST_TIME" = 1 ]; then
  gcloud run deploy "$SERVICE" "${DEPLOY_FLAGS[@]}" --env-vars-file "$ENV_FILE"
else
  gcloud run deploy "$SERVICE" "${DEPLOY_FLAGS[@]}"
fi

say "5/5 Daily model-price refresh (Cloud Scheduler, free for up to 3 jobs)"
if [ "$FIRST_TIME" = 1 ]; then
  gcloud scheduler jobs delete "$JOB" --location "$REGION" --quiet >/dev/null 2>&1 || true
  gcloud scheduler jobs create http "$JOB" --location "$REGION" \
    --schedule "17 3 * * *" --time-zone "Asia/Kolkata" \
    --uri "${URL}/api/v1/internal/catalog-refresh" --http-method POST \
    --headers "Authorization=Bearer ${REFRESH_TOKEN},Content-Type=application/json" \
    --message-body '{}' --attempt-deadline 30m --quiet >/dev/null
  gcloud scheduler jobs run "$JOB" --location "$REGION" --quiet
  echo "The first price download has started; it takes a few minutes."
else
  echo "Already set up."
fi

say "Checking the live site…"
check_site
echo "Open it, sign in, then open Admin > System to check the database and the model catalogue."
