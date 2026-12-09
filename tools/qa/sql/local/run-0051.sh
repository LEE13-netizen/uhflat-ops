#!/bin/bash
# 0051(청소표 객실구분 저장) 로컬 PostgreSQL 시험 — 흉내 위에 0041 → 0051(두 번) → 시험 → 되돌리기. 운영 · 시험 DB에는 연결하지 않는다.
# 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0051.sh
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0051_$$"; T="/tmp/0051-$$"; mkdir -p "$T"
createdb "$DB"; trap 'dropdb --if-exists "$DB"; rm -rf "$T"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
grep -v '^create extension' "$ROOT/supabase/migrations/0041_gsheet_clean_sync.sql" > "$T/0041.sql"; $P -f "$T/0041.sql"
$P -f "$ROOT/supabase/migrations/0051_clean_type.sql"; $P -f "$ROOT/supabase/migrations/0051_clean_type.sql"
D=$($P -tAc "select (now() at time zone 'Asia/Seoul')::date")
ok(){ [ "$1" = "t" ] && echo "[PASS] $2" || { echo "[FAIL] $2"; exit 1; }; }
ok "$($P -tAc "select private.clean_sheet_keys_ok('{\"set\":{\"cleanType\":{\"main-201\":\"1C\"}},\"del\":{\"cleanType\":[\"main-202\"]}}')")" "허용 칸: cleanType 넣기 · 지우기"
ok "$($P -tAc "select not private.clean_sheet_keys_ok('{\"set\":{\"cleanType\":{\"main-201\":\"$(printf 'x%.0s' {1..41})\"}}}')")" "cleanType 41자 → 거절(메모 원문 자리 없음)"
ok "$($P -tAc "select not private.clean_sheet_keys_ok('{\"set\":{\"memo\":{\"main-201\":\"x\"}}}')")" "다른 칸(memo)은 여전히 거절"
$P -c "select public.gsheet_apply_clean('{\"date\":\"$D\",\"set\":{\"cleanSheet\":{\"main-201\":\"재실청소\"},\"cleanType\":{\"main-201\":\"1C\",\"annex-1002\":\"Studio Double\"}},\"del\":{},\"revert\":[],\"seen\":{},\"changes\":[{\"room\":\"main-201\",\"fields\":[\"cleanSheet\",\"cleanType\"]}],\"file\":{\"name\":\"가짜\"},\"ms\":1}')" >/dev/null
ok "$($P -tAc "select data->'cleanType'->>'main-201' = '1C' and data->'cleanType'->>'annex-1002' = 'Studio Double' and data->'cleanSheet'->>'main-201' = '재실청소' from public.ops_docs where col='roomDays' and id='$D'")" "반영: 그날 문서 cleanType = 시트 글자 그대로"
$P -c "select public.gsheet_apply_clean('{\"date\":\"$D\",\"set\":{},\"del\":{\"cleanType\":[\"annex-1002\"]},\"revert\":[],\"seen\":{},\"changes\":[{\"room\":\"annex-1002\",\"fields\":[\"cleanType\"]}],\"file\":{\"name\":\"가짜\"},\"ms\":1}')" >/dev/null
ok "$($P -tAc "select (data->'cleanType') ? 'main-201' and not (data->'cleanType') ? 'annex-1002' from public.ops_docs where col='roomDays' and id='$D'")" "지우기: 시트에서 빠진 방만 지움"
$P -f "$ROOT/supabase/rollback/0051_clean_type.down.sql"
ok "$($P -tAc "select not private.clean_sheet_keys_ok('{\"set\":{\"cleanType\":{\"main-201\":\"1C\"}}}') and (select data ? 'cleanType' from public.ops_docs where col='roomDays' and id='$D')")" "되돌리기: 0041 판(cleanType 거절) · 저장된 칸은 남음(기록 보존)"
echo "0051 로컬 시험: 통과"
