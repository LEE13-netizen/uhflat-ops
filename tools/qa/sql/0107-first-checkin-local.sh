#!/usr/bin/env bash
# 0107 로컬 시험. 로컬 PostgreSQL에 pg_cron · pg_net 자리만 만드는 가짜 확장을 넣어 0045 · 0100 등이 끝까지 올라가게 한 뒤 시험 SQL을 돌린다(시험 · 운영 DB 연결 없음)
set -eu; cd "$(dirname "$0")/../../.."
E=$(ls -d /usr/share/postgresql/*/extension | tail -1)
printf "default_version = '1.0'\nrelocatable = false\nschema = pg_catalog\n" > "$E/pg_cron.control"
cat > "$E/pg_cron--1.0.sql" <<'SQL'
create schema cron; create table cron.job (jobid bigserial, jobname text, schedule text, command text, active boolean default true);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ delete from cron.job where jobname = a; insert into cron.job (jobname, schedule, command) values (a, b, c) returning jobid $$;
create function cron.unschedule(a text) returns boolean language sql as $$ delete from cron.job where jobname = a; select true $$;
create function cron.unschedule(a bigint) returns boolean language sql as $$ delete from cron.job where jobid = a; select true $$;
SQL
printf "default_version = '1.0'\nrelocatable = true\n" > "$E/pg_net.control"; echo "select 1;" > "$E/pg_net--1.0.sql"
bash tools/qa/sql/local-pg.sh tools/qa/sql/0107-first-checkin-local-test.sql 2>&1 | grep -v -i "wal_level"
