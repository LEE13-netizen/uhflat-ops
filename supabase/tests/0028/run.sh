#!/bin/bash
# 준비: PostgreSQL 16 임시 서버(소켓 /tmp/pg28test, 포트 55432). 운영 · 시험 DB에는 연결하지 않는다. fns.sql = 0018 · 0025의 실제 함수 사본
# 로컬 임시 Postgres에서 0028 적용 → 시험 → 롤백 확인
cd "$(dirname "$0")"; M=${1:-../../..}
P="psql -h /tmp/pg28test -p 55432 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists g28" -c "create database g28" || exit 1
$P -d g28 -f scaffold.sql && $P -d g28 -f fns.sql || exit 1
sed '/create extension if not exists pg_cron/,$d' $M/supabase/migrations/0028_guest_info.sql > /tmp/pg28test/m.sql
$P -d g28 -f /tmp/pg28test/m.sql 2>&1 | grep -v NOTICE
$P -d g28 -f /tmp/pg28test/m.sql 2>&1 | grep -v NOTICE | sed 's/^/[재적용] /'
(cat tests.sql tests2.sql) | psql -h /tmp/pg28test -p 55432 -U postgres -q -d g28 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/^.*NOTICE:  //' > /tmp/pg28test/out.txt
echo "PASS $(grep -c PASS /tmp/pg28test/out.txt) / FAIL $(grep -c FAIL /tmp/pg28test/out.txt) / ERROR $(grep -c ERROR /tmp/pg28test/out.txt)"; grep -E "FAIL|ERROR" /tmp/pg28test/out.txt
grep -v "^select cron" $M/supabase/rollback/0028_guest_info.down.sql > /tmp/pg28test/rb.sql
$P -d g28 -f /tmp/pg28test/rb.sql && psql -h /tmp/pg28test -p 55432 -U postgres -d g28 -tAc "select 'rollback 남은 것: 함수 '||(select count(*) from pg_proc where proname like 'guest%')||' · 판 '||private.pledge_cur()||' 표 '||(select count(*) from pg_tables where tablename like 'guest%')||' 트리거 '||(select count(*) from pg_trigger where tgname='ops_docs_guest_co')"
