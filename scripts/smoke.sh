#!/usr/bin/env bash
# Smoke check for a deployed Omniop (staging or production): the API is alive and ready, the web
# app answers with its security headers, and the web proxy reaches the API.
# Usage: scripts/smoke.sh <web-url> <api-url>     e.g. scripts/smoke.sh https://staging.example https://api.staging.example
set -uo pipefail

web="${1:?usage: smoke.sh <web-url> <api-url>}"
api="${2:?usage: smoke.sh <web-url> <api-url>}"
failures=0

check() {
  local name="$1" url="$2" expect="$3"
  local body
  if body="$(curl -fsS --max-time 10 "$url" 2>/dev/null)" && [[ "$body" == *"$expect"* ]]; then
    echo "ok      $name"
  else
    echo "FAILED  $name ($url)"
    failures=$((failures + 1))
  fi
}

check "API is alive" "$api/v1/health" '"status"'
check "API is ready (database reachable)" "$api/v1/health/ready" '"status"'
check "Web app answers" "$web/" '<html'
check "Web proxy reaches the API" "$web/api/v1/health" '"status"'

if headers="$(curl -fsSI --max-time 10 "$web/" 2>/dev/null)" && grep -qi '^content-security-policy:' <<<"$headers"; then
  echo "ok      Web app sends its security headers"
else
  echo "FAILED  Web app sends its security headers"
  failures=$((failures + 1))
fi

if [[ $failures -gt 0 ]]; then
  echo "Smoke check FAILED: $failures problem(s)."
  exit 1
fi
echo "Smoke check passed."
