#!/bin/bash
# 0045 규칙을 빈 로컬 PostgreSQL(16)에서 돌려 본다 — 흉내 위에 0028 · 0041 · 0045(두 번) → 시험 → 0045 되돌리기.
# 운영 · 시험 DB에는 연결하지 않는다. 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0045.sh
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0045_$$"; T="/tmp/0045-$$"; mkdir -p "$T"
createdb "$DB"
trap 'dropdb --if-exists "$DB"; rm -rf "$T"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
$P -f "$ROOT/tools/qa/sql/local/0045-stub-extra.sql"
for m in 0028 0041; do grep -v -E '^create extension|cron\.(schedule|unschedule)' "$ROOT"/supabase/migrations/${m}_*.sql > "$T/$m.sql"; $P -f "$T/$m.sql"; done
$P -f "$ROOT/supabase/migrations/0045_gsheet_resv_sync.sql"
$P -f "$ROOT/supabase/migrations/0045_gsheet_resv_sync.sql"   # 두 번째 적용(여러 번 돌려도 같아야 함)
$P -f "$ROOT/tools/qa/sql/local/0045-resv-local-test.sql" 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  //'
$P -f "$ROOT/supabase/rollback/0045_gsheet_resv_sync.down.sql"
n=$($P -tAc "select count(*) from pg_proc where proname in ('gsheet_apply_resv','gsheet_resv_confirm','guest_put_sync','gsheet_resv_mark','gsheet_resv_try_start','resv_write')")
c=$($P -tAc "select count(*) from information_schema.columns where table_name = 'sync_state' and column_name in ('pending','hold_at','hold_diff')")
[ "$n" = "0" ] && [ "$c" = "0" ] && echo "[PASS] 되돌리기: 함수 · 칸 지워짐" || { echo "[FAIL] 되돌리기 뒤 함수 $n개 · 칸 $c개 남음"; exit 1; }
echo "0045 로컬 시험: 통과"
