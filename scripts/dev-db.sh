#!/usr/bin/env bash
# Sets up a local PostgreSQL 16 + pgvector for Omniop development (Debian/Ubuntu).
# Idempotent: safe to run repeatedly. Creates role `omniop` and databases
# `omniop_dev` (development) and `omniop_test` (integration tests).
# The password below is a local-only development credential, never used elsewhere.
set -euo pipefail

PG_VERSION=16
ROLE=omniop
PASSWORD=omniop
DATABASES=(omniop_dev omniop_test)

if ! command -v apt-get >/dev/null 2>&1; then
  echo "This script supports Debian/Ubuntu. Elsewhere, install PostgreSQL 16+ with pgvector," >&2
  echo "then create role '$ROLE' and databases: ${DATABASES[*]} (see DEPLOYMENT_GUIDE.md)." >&2
  exit 1
fi

run_root() { if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi; }
as_postgres() { if [ "$(id -u)" -eq 0 ]; then runuser -u postgres -- "$@"; else sudo -u postgres "$@"; fi; }

if ! dpkg -s "postgresql-$PG_VERSION" >/dev/null 2>&1 ||
  ! dpkg -s "postgresql-$PG_VERSION-pgvector" >/dev/null 2>&1; then
  echo "Installing PostgreSQL $PG_VERSION and pgvector…"
  run_root apt-get update -qq
  run_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    "postgresql-$PG_VERSION" "postgresql-$PG_VERSION-pgvector" >/dev/null
fi

if ! run_root pg_ctlcluster "$PG_VERSION" main status >/dev/null 2>&1; then
  echo "Starting PostgreSQL $PG_VERSION…"
  run_root pg_ctlcluster "$PG_VERSION" main start
fi

as_postgres psql -v ON_ERROR_STOP=1 -qtA -c "DO \$\$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '$ROLE') THEN
    CREATE ROLE $ROLE LOGIN PASSWORD '$PASSWORD';
  END IF;
END \$\$;"

for db in "${DATABASES[@]}"; do
  if [ "$(as_postgres psql -qtA -c "SELECT 1 FROM pg_database WHERE datname = '$db'")" != "1" ]; then
    as_postgres createdb -O "$ROLE" "$db"
  fi
  # pgvector requires superuser to create; the app's migration then finds it present.
  as_postgres psql -v ON_ERROR_STOP=1 -qtA -d "$db" -c "CREATE EXTENSION IF NOT EXISTS vector;"
done

echo "Local PostgreSQL is ready."
echo "DATABASE_URL=postgres://$ROLE:$PASSWORD@127.0.0.1:5432/omniop_dev"
echo "TEST_DATABASE_URL=postgres://$ROLE:$PASSWORD@127.0.0.1:5432/omniop_test"
