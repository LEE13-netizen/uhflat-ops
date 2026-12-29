#!/usr/bin/env bash
# 로컬 PostgreSQL에 supabase/migrations 전부(시험 · 운영 DB 아님). 켜 둔 채로 끝난다. 끄기: up.sh stop
set -u; ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"; PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1); D=/tmp/pg613f; PORT=55713
RUN() { su postgres -c "$*"; }
[ -d $D/data ] && RUN "$PGB/pg_ctl -D $D/data -m fast stop" >/dev/null 2>&1; [ "${1:-}" = stop ] && exit 0
rm -rf $D; mkdir -p $D; chown postgres $D
E=$(ls -d /usr/share/postgresql/*/extension | tail -1)
printf "default_version = '1.0'\nrelocatable = false\nschema = pg_catalog\n" > "$E/pg_cron.control"
sed -n "/^create schema cron/,/^SQL/p" "$ROOT/tools/qa/sql/0118-sheet-memo-local.sh" | grep -v '^SQL' > "$E/pg_cron--1.0.sql"
printf "default_version = '1.0'\nrelocatable = true\n" > "$E/pg_net.control"; echo "select 1;" > "$E/pg_net--1.0.sql"
RUN "$PGB/initdb -D $D/data -U postgres -A trust" >/dev/null
RUN "$PGB/pg_ctl -D $D/data -o '-p $PORT -k $D -c fsync=off -c synchronous_commit=off -c max_connections=200 -c shared_buffers=256MB' -l $D/log -w start" >/dev/null
P="psql -h $D -p $PORT -U postgres -q"; $P -c "create database ops"; $P -d ops -v ON_ERROR_STOP=1 -f "$ROOT/tools/qa/sql/local-supabase-stub.sql" >/dev/null
$P -d ops -f "$ROOT/tools/qa/sim613/fuzz/prep.sql" >/dev/null 2>&1
for f in "$ROOT"/supabase/migrations/0*.sql; do e=$($P -d ops -v ON_ERROR_STOP=1 -f <(sed -E "s/, maintain on/ on/; s/,'MAINTAIN'//" "$f") 2>&1 | grep ERROR | head -1); [ -n "$e" ] && echo "알림: $(basename "$f") — $e"; done; $P -d ops -Atc "select count(*) from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname in ('public','private')"
