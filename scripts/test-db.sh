#!/usr/bin/env bash
# Runs every migration and the pgTAP suite against a throwaway local
# Postgres 16 + PostGIS cluster, using a shim for Supabase's auth/realtime
# schemas. Requires: postgresql-16, postgresql-16-postgis-3,
# postgresql-16-pgtap and pg_prove.
#
# This is a fast local check. Run `npx supabase test db` against a real
# Supabase project (local or branch) for the authoritative result.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
TMP="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$TMP"
  RUN_AS=(runuser -u postgres --)
fi

cleanup() { "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null

PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)

echo "• applying Supabase shim"
"${PSQL[@]}" -f "$ROOT/scripts/local-db/supabase-shim.sql"

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "• applying $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

"${PSQL[@]}" -c 'create extension if not exists pgtap with schema extensions;'

echo "• running pgTAP tests"
PGOPTIONS='-c search_path=public,extensions' pg_prove -h "$TMP" -p "$PORT" -U postgres -d postgres "$ROOT"/supabase/tests/*.sql

echo "• running invitation race test (two concurrent sessions)"
bash "$ROOT/scripts/local-db/race-test.sh" -h "$TMP" -p "$PORT" -U postgres -d postgres
