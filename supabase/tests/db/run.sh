#!/usr/bin/env bash
# Applies the migrations to a throwaway local Postgres and runs rls.test.sql.
# Needs Postgres binaries (initdb, pg_ctl, psql) on PATH or in /usr/lib/postgresql/*/bin.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$(dirname "$(command -v initdb || ls -d /usr/lib/postgresql/*/bin/initdb | tail -1)")"
data="$(mktemp -d)"
port="${PGTEST_PORT:-55432}"
"$bin/initdb" -D "$data" -U postgres -A trust >/dev/null
"$bin/pg_ctl" -D "$data" -o "-p $port -k $data -c listen_addresses=''" -l "$data/log" -w start >/dev/null
trap '"$bin/pg_ctl" -D "$data" -m immediate stop >/dev/null; rm -rf "$data"' EXIT
psql() { "$bin/psql" -h "$data" -p "$port" -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
psql -c 'create database test'
psql -d test -f "$here/supabase-stub.sql"
for f in "$here"/../../migrations/*.sql; do psql -d test -f "$f"; done
psql -d test -o /dev/null -f "$here/rls.test.sql"
echo "Database tests passed."
