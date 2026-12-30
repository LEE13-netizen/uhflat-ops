#!/usr/bin/env bash
# 손님이 바뀐 줄(0120 · 대표 결정 619) 로컬 시험. 로컬 PostgreSQL에 pg_cron · pg_net 자리만 만드는 가짜 확장을 넣어 0045 · 0100 등이 끝까지 올라가게 한 뒤 시험 SQL을 돌린다(시험 · 운영 DB 연결 없음)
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
R=$PWD; T=$(mktemp /tmp/grXXXX.sql); O=$(mktemp /tmp/grXXXX.sql); chmod 644 "$T" "$O"
sed -n '/^create or replace function private.guest_upsert(/,/^end \$f\$;/p' supabase/migrations/0107_first_checkin.sql > "$O"   # 고치기 전 함수
# 0120이 올라간 상태로 시작 → 시험 → 되돌림(옛 함수와 글자까지 같은지) → 옛 규칙에서는 실패하는지 → 다시 적용해도 같은지
cat > "$T" <<SQL
\\echo == 0120
select md5(pg_get_functiondef('private.guest_upsert(jsonb,jsonb,int)'::regprocedure)) n0 \\gset
\\i $R/tools/qa/sql/0120-guest-replace-test.sql
\\echo == 되돌림
\\i $R/supabase/rollback/0120_guest_replace.down.sql
select md5(pg_get_functiondef('private.guest_upsert(jsonb,jsonb,int)'::regprocedure)) d0 \\gset
\\i $O
select case when md5(pg_get_functiondef('private.guest_upsert(jsonb,jsonb,int)'::regprocedure)) = :'d0' and to_regprocedure('private.guest_other(public.guest_info,jsonb)') is null then '[PASS] 되돌리면 0107 함수와 글자까지 같음' else '[FAIL] 되돌림' end;
\\echo == 옛 규칙(고침을 확인하는 줄은 실패해야 정상)
create function private.guest_other(public.guest_info, jsonb) returns boolean language sql as 'select false'; create function private.guest_nmkey(text) returns text[] language sql as 'select null::text[]';
\\i $R/tools/qa/sql/0120-guest-replace-test.sql
drop function private.guest_other(public.guest_info, jsonb); drop function private.guest_nmkey(text);
\\echo == 다시 적용 두 번
\\i $R/supabase/migrations/0120_guest_replace.sql
\\i $R/supabase/migrations/0120_guest_replace.sql
select case when md5(pg_get_functiondef('private.guest_upsert(jsonb,jsonb,int)'::regprocedure)) = :'n0' then '[PASS] 다시 적용해도 같음' else '[FAIL] 다시 적용' end;
SQL
bash tools/qa/sql/local-pg.sh "$T" 2>&1 | grep -v -i "wal_level" | grep -E "==|PASS|FAIL|ERROR|알림"; rm -f "$T" "$O"
