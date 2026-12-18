#!/bin/bash
# 0080(로그인 같은 곳 시도 막기) 로컬 PostgreSQL 시험 — 흉내 위에 0080(두 번) → 시험 → 되돌리기. 운영 · 시험 DB에는 연결하지 않는다.
# 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0080.sh
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0080_$$"
createdb "$DB"; trap 'dropdb --if-exists "$DB"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
$P -f "$ROOT/supabase/migrations/0080_login_ip_guard.sql"; $P -f "$ROOT/supabase/migrations/0080_login_ip_guard.sql"
ok(){ [ "$1" = "t" ] && echo "[PASS] $2" || { echo "[FAIL] $2"; exit 1; }; }
A=0123456789abcdef; B=fedcba9876543210
ok "$($P -tAc "select public.login_ip_fail_add('$A') = 1 and public.login_ip_fail_add('$A') = 2 and public.login_ip_fail_add('$B') = 1")" "실패 적기: 표식마다 따로 센다"
ok "$($P -tAc "select public.login_ip_count('$A', 15) = 2 and public.login_ip_count('$B') = 1 and public.login_ip_count('0000000000000000') = 0")" "세기: 최근 15분"
$P -c "insert into public.login_ip_fail (ipt, at) values ('$A', now() - interval '20 minutes'), ('$A', now() - interval '2 days')"
ok "$($P -tAc "select public.login_ip_count('$A', 15) = 2 and public.login_ip_count('$A', 60) = 3")" "창 밖(20분 전)은 15분 창에 안 들어감"
ok "$($P -tAc "select public.login_ip_fail_add('$B') = 2")" "실패 적기(두 번째)"
ok "$($P -tAc "select not exists(select 1 from public.login_ip_fail where at < now() - interval '1 day')")" "하루 지난 줄은 적을 때 지움"
ok "$($P -tAc "select count(*) = 0 from public.login_ip_fail where ipt !~ '^[0-9a-f]{16}$'")" "IP 원문 자리 없음(16글자 표식만)"
if $P -c "select public.login_ip_fail_add('1.2.3.4')" 2>/dev/null; then ok f "형식이 다른 값 거절"; else ok t "형식이 다른 값(IP 원문 등) 거절"; fi
for r in anon authenticated; do
  ok "$($P -tAc "select not has_function_privilege('$r','public.login_ip_fail_add(text)','EXECUTE') and not has_function_privilege('$r','public.login_ip_count(text,int)','EXECUTE') and not has_table_privilege('$r','public.login_ip_fail','SELECT')")" "$r: 함수 · 표 못 씀"
done
ok "$($P -tAc "select has_function_privilege('service_role','public.login_ip_fail_add(text)','EXECUTE') and not has_table_privilege('service_role','public.login_ip_fail','SELECT')")" "service_role: 함수만(표 직접 읽기 없음)"
ok "$($P -tAc "select relrowsecurity from pg_class where oid = 'public.login_ip_fail'::regclass")" "RLS 켜짐"
$P -f "$ROOT/supabase/rollback/0080_login_ip_guard.down.sql"
ok "$($P -tAc "select to_regclass('public.login_ip_fail') is null and to_regprocedure('public.login_ip_fail_add(text)') is null")" "되돌리기: 표 · 함수 없음"
echo "0080 로컬 시험: 통과"
