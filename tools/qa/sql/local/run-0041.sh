#!/bin/bash
# 0041 규칙을 빈 로컬 PostgreSQL(16)에서 돌려 본다 — 흉내(supabase-stub.sql) 위에 규칙을 두 번 적용(여러 번 돌려도 같은지) → 시험 → 되돌리기.
# 운영 · 시험 DB에는 연결하지 않는다. 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0041.sh
#   (pg_cron · pg_net 확장 줄은 로컬에 없어서 빼고 돌린다 — 흉내 cron · net 스키마가 대신함)
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0041_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
grep -v '^create extension' "$ROOT/supabase/migrations/0041_gsheet_clean_sync.sql" > "/tmp/0041-$$.sql"
$P -f "/tmp/0041-$$.sql"
$P -f "/tmp/0041-$$.sql"          # 두 번째 적용(여러 번 돌려도 같아야 함)
rm -f "/tmp/0041-$$.sql"
$P -f "$ROOT/tools/qa/sql/local/0041-gsheet-local-test.sql" 2>&1 | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  //'
$P -f "$ROOT/supabase/rollback/0041_gsheet_clean_sync.down.sql"
n=$($P -tAc "select count(*) from pg_class where relname in ('sync_runs','sync_state','gsheet_seen')")
[ "$n" = "0" ] && echo "[PASS] 되돌리기: 표 3개 지워짐" || { echo "[FAIL] 되돌리기 뒤 표 $n개 남음"; exit 1; }
echo "0041 로컬 시험: 통과"
