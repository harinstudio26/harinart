#!/usr/bin/env sh
# Use a disposable PostgreSQL 15+ database; DATABASE_URL must authenticate as postgres.
set -eu
: "${DATABASE_URL:?Set DATABASE_URL to an EMPTY disposable PostgreSQL test database}"
cd "$(dirname "$0")/../.."
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f tests/harin-db/bootstrap.sql
for migration in supabase/migrations/*.sql; do
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration"
done
# Replay every migration in sorted filename order to verify idempotence.
for migration in supabase/migrations/*.sql; do
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$migration"
done
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f tests/harin-db/integration.sql
