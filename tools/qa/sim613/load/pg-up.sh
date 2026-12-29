#!/usr/bin/env bash
# 결정 613 ③ 화면 무작위 누르기: 이 컴퓨터의 PostgreSQL에 supabase/migrations 전부를 올려 본보기 DB(ops)를 만든다. 시험 · 운영 DB 연결 없음.
set -u
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"; D=${SIM_PG:-/tmp/pglocal-sim613}; PORT=${SIM_PGPORT:-55613}
HERE="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$D.x"; cc -shared -fPIC -O2 -o "$D.x/clock.so" "$HERE/clock.c" -ldl || exit 1
[ -f "$D.x/clock" ] || head -c 8 /dev/zero > "$D.x/clock"; chmod -R a+rX "$D.x"
PGB=$(ls -d /usr/lib/postgresql/*/bin | tail -1); E=$(ls -d /usr/share/postgresql/*/extension | tail -1)
printf "default_version = '1.0'\nrelocatable = false\nschema = pg_catalog\n" > "$E/pg_cron.control"
cat > "$E/pg_cron--1.0.sql" <<'SQL'
create schema cron; create table cron.job (jobid bigserial, jobname text, schedule text, command text, active boolean default true);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ delete from cron.job where jobname = a; insert into cron.job (jobname, schedule, command) values (a, b, c) returning jobid $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a; select true $$;
create function cron.unschedule(a bigint) returns boolean language sql as $$ delete from cron.job where jobid = a; select true $$;
SQL
printf "default_version = '1.0'\nrelocatable = true\n" > "$E/pg_net.control"; echo "select 1;" > "$E/pg_net--1.0.sql"
RUN() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
[ -f "$D/data/postmaster.pid" ] && RUN "$PGB/pg_ctl -D $D/data stop -m immediate" >/dev/null 2>&1
rm -rf "$D"; mkdir -p "$D"; chown postgres "$D"
RUN "$PGB/initdb -D $D/data -U postgres -A trust --locale=C.UTF-8" >/dev/null || exit 1
RUN "SIM_CLOCK=$D.x/clock LD_PRELOAD=$D.x/clock.so $PGB/pg_ctl -D $D/data -o '-p $PORT -k $D -c max_connections=200 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c shared_buffers=256MB -c timezone=UTC' -l $D/log start" >/dev/null || exit 1
sleep 2; P="psql -h $D -p $PORT -U postgres -q"
$P -c "create database ops" && $P -d ops -v ON_ERROR_STOP=1 -f "$ROOT/tools/qa/sql/local-supabase-stub.sql" || exit 1
$P -d ops -v ON_ERROR_STOP=1 -f "$HERE/prep.sql" || exit 1
for f in "$ROOT"/supabase/migrations/0*.sql; do e=$($P -d ops -v ON_ERROR_STOP=1 -f <(sed 's/, maintain on/ on/; s/, vault;/;/' "$f") 2>&1 | grep ERROR | head -1); [ -n "$e" ] && echo "알림: $(basename "$f") — $e"; done
$P -d ops -v ON_ERROR_STOP=1 -f "$HERE/post.sql"
