#!/usr/bin/env sh
# Use a disposable PostgreSQL 15+ database; DATABASE_URL must authenticate as postgres.
set -eu
: "${DATABASE_URL:?Set DATABASE_URL to an EMPTY disposable PostgreSQL test database}"
cd "$(dirname "$0")/../.."
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f tests/harin-db/bootstrap.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/202612300001_harin_board.sql
# Replay the migration to verify idempotence before behavior tests.
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/202612300001_harin_board.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f tests/harin-db/integration.sql
