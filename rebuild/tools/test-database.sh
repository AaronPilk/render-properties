#!/bin/sh
# Synthetic-only PostgreSQL checks. A disposable, socket-only cluster is used;
# no remote Supabase project or real data is touched.
set -eu
cd "$(dirname "$0")/.."
for program in initdb pg_ctl psql; do
  command -v "$program" >/dev/null 2>&1 || { printf 'Missing required PostgreSQL tool: %s\n' "$program" >&2; exit 1; }
done
work_dir=$(mktemp -d "${TMPDIR:-/tmp}/render-db-test.XXXXXX")
started=0
cleanup() {
  if [ "$started" = 1 ]; then pg_ctl -D "$work_dir/data" -m immediate stop >/dev/null 2>&1 || true; fi
  rm -rf "$work_dir"
}
trap cleanup EXIT HUP INT TERM
initdb -D "$work_dir/data" --no-locale --encoding=UTF8 --auth=trust > /dev/null
pg_ctl -D "$work_dir/data" -l "$work_dir/server.log" -o "-k $work_dir -p 55499 -h ''" start > /dev/null
started=1
run_sql() { psql -X -q -v ON_ERROR_STOP=1 -h "$work_dir" -p 55499 -d postgres -f "$1" > /dev/null; }
run_sql supabase/tests/postgres_auth_stub.sql
run_sql supabase/tests/admin_auth_stub.sql
for migration in supabase/migrations/*.sql; do run_sql "$migration"; done
for test_file in supabase/tests/*.sql; do
  case "$test_file" in
    *_stub.sql) continue ;;
  esac
  run_sql "$test_file"
done
printf 'Synthetic database authorization checks passed.\n'
