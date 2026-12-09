#!/bin/bash
# 0050 규칙을 빈 로컬 PostgreSQL(16)에서 돌려 본다 — 흉내 위에 0028 · 0041 · 0045 → 0050(두 번) → 시험 → 0050 되돌리기 → 되돌린 뒤 확인.
# 운영 · 시험 DB에는 연결하지 않는다. 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0050.sh
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0050_$$"; T="/tmp/0050-$$"; mkdir -p "$T"
createdb "$DB"
trap 'dropdb --if-exists "$DB"; rm -rf "$T"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
$P -f "$ROOT/tools/qa/sql/local/0045-stub-extra.sql"
$P -c "create or replace function private.settle_result_ok() returns boolean language sql stable as \$\$ select (private.ops_actor() ->> 'dept') in ('FO','MG') or coalesce((private.ops_actor() ->> 'owner')::boolean, false) \$\$;"
for m in 0028 0041; do grep -v -E '^create extension|cron\.(schedule|unschedule)' "$ROOT"/supabase/migrations/${m}_*.sql > "$T/$m.sql"; $P -f "$T/$m.sql"; done
$P -f "$ROOT/supabase/migrations/0045_gsheet_resv_sync.sql"
$P -f "$ROOT/supabase/migrations/0050_guest_book.sql"
$P -f "$ROOT/supabase/migrations/0050_guest_book.sql"   # 두 번째 적용(여러 번 돌려도 같아야 함)
$P -f "$ROOT/tools/qa/sql/local/0050-guest-book-local-test.sql" 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  //'
$P -f "$ROOT/supabase/rollback/0050_guest_book.down.sql"
n=$($P -tAc "select count(*) from pg_proc where proname in ('guest_search','guest_recon','guest_heavy','guest_state','guest_reskey')")
c=$($P -tAc "select private.pledge_cur()")
s=$($P -tAc "select pg_get_function_identity_arguments('public.guest_put_sync'::regproc)")
d=$($P -tAc "select count(*) from public.guest_info")
[ "$n" = "0" ] && [ "$c" = "2" ] && [ "$s" = "p_rows jsonb, p_branch text" ] && [ "$d" != "0" ] \
  && echo "[PASS] 되돌리기: 새 함수 지움 · 서약 판 2 · guest_put_sync 0045 모양 · 자료 남음($d줄)" \
  || { echo "[FAIL] 되돌리기 뒤 새 함수 $n · 판 $c · 모양 $s · 자료 $d"; exit 1; }
echo "0050 로컬 시험: 통과"
