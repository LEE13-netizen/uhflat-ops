#!/bin/bash
# 0093(운영 제외 객실 — 프론트 부서장도) 로컬 PostgreSQL 시험 — 흉내 위에 0093(두 번) → 시험 → 되돌리기. 운영 · 시험 DB에는 연결하지 않는다.
# 사용: PGHOST=<소켓 폴더> PGPORT=<포트> PGUSER=postgres bash tools/qa/sql/local/run-0093.sh
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
DB="t0093_$$"
createdb "$DB"; trap 'dropdb --if-exists "$DB"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f "$ROOT/tools/qa/sql/local/supabase-stub.sql"
# 흉내 ops_actor에 계정 종류(test.kind = personal | dept)를 더한다 — 공용 PIN(부서) 계정 시험용
$P <<'SQL'
create or replace function private.ops_actor() returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare u uuid := auth.uid(); p record; own boolean; d text;
begin
  if u is null then return null; end if;
  select pr.name, pr.role, pr.lead, dp.code into p from public.profiles pr left join public.departments dp on dp.id = pr.dept_id where pr.user_id = u and pr.active;
  if not found then return null; end if;
  own := p.role = 'super_admin';
  d := case when p.code in ('FO','HK','FM') then p.code when p.code = 'MG' and own then 'MG' else 'FO' end;
  return jsonb_build_object('uid', u::text, 'kind', coalesce(nullif(current_setting('test.kind', true), ''), 'personal'), 'name', p.name, 'dept', d, 'owner', own,
    'head', (not own and p.role = 'dept_admin'), 'lead', (p.role = 'staff' and coalesce(p.lead, false)), 'dept_id', (select dept_id from public.profiles where user_id = u)::text);
end $f$;
insert into public.departments (id, code) values ('00000000-0000-0000-0000-0000000000f0', 'FO'), ('00000000-0000-0000-0000-0000000000a0', 'HK');
insert into public.profiles (user_id, name, role, dept_id, lead) values
  ('00000000-0000-0000-0000-000000000001', '시험오너', 'super_admin', '00000000-0000-0000-0000-0000000000f0', false),
  ('00000000-0000-0000-0000-000000000002', '시험프론트장', 'dept_admin', '00000000-0000-0000-0000-0000000000f0', false),
  ('00000000-0000-0000-0000-000000000003', '시험키핑장', 'dept_admin', '00000000-0000-0000-0000-0000000000a0', false),
  ('00000000-0000-0000-0000-000000000004', '시험프론트책임', 'staff', '00000000-0000-0000-0000-0000000000f0', true),
  ('00000000-0000-0000-0000-000000000005', '시험프론트직원', 'staff', '00000000-0000-0000-0000-0000000000f0', false);
SQL
$P -f "$ROOT/supabase/migrations/0032_fo_handle_tasks.sql"
$P -c "create trigger ops_docs_guard before insert or update on public.ops_docs for each row execute function private.ops_guard()"
$P -c "insert into public.ops_docs (col, id, data) values ('settings', 'main', '{\"propertyName\":\"시험\",\"excl\":{}}')"   # 서버 함수(uid 없음)
$P -f "$ROOT/supabase/migrations/0093_excl_fohead.sql"; $P -f "$ROOT/supabase/migrations/0093_excl_fohead.sql"
ok(){ [ "$1" = "t" ] && echo "[PASS] $2" || { echo "[FAIL] $2"; exit 1; }; }
as(){ local u="$1" k="$2" q="$3"; $P -c "select set_config('test.uid', '00000000-0000-0000-0000-00000000000$u', false), set_config('test.kind', '$k', false);" -c "$q" >/dev/null 2>"$ERRF"; }
ERRF="$(mktemp)"; trap 'dropdb --if-exists "$DB"; rm -f "$ERRF"' EXIT
why(){ grep -q "$1" "$ERRF" || { echo "[FAIL] 거절 이유가 다름: $(cat "$ERRF")"; exit 1; }; }   # 거절이 맞는 이유로 났는지
EX='{"main-1611":{"b":"main","no":"1611","why":"위탁 종료","by":"시험","uid":"x","at":1}}'
up(){ echo "update public.ops_docs set data = data || '$1'::jsonb where col = 'settings' and id = 'main'"; }
if as 2 personal "$(up "{\"excl\":$EX}")"; then ok t "프론트 부서장(개인) 운영 제외 등록"; else ok f "프론트 부서장(개인) 운영 제외 등록"; fi
if as 2 personal "$(up '{"excl":{}}')"; then ok t "프론트 부서장(개인) 운영 제외 해제"; else ok f "프론트 부서장(개인) 운영 제외 해제"; fi
if as 2 dept "$(up "{\"excl\":$EX}")"; then ok f "공용 PIN(프론트 부서) 거절"; else why "설정 \"excl\" 칸은"; ok t "공용 PIN(프론트 부서) 거절"; fi
if as 3 personal "$(up "{\"excl\":$EX}")"; then ok f "키핑 부서장 거절"; else why "설정 \"excl\" 칸은"; ok t "키핑 부서장 거절"; fi
if as 4 personal "$(up "{\"excl\":$EX}")"; then ok f "프론트 책임 매니저(부서장 아님) 거절"; else why "설정 \"excl\" 칸은"; ok t "프론트 책임 매니저(부서장 아님) 거절"; fi
if as 5 personal "$(up "{\"excl\":$EX}")"; then ok f "프론트 일반 직원 거절"; else why "부서장 · 책임 매니저 · SYSTEM OWNER만"; ok t "프론트 일반 직원 거절"; fi
if as 2 personal "$(up '{"excl":"x"}')"; then ok f "모양 검사(글자) 거절"; else why "형식이 올바르지 않습니다"; ok t "모양 검사(글자) 거절"; fi
if as 2 personal "$(up '{"propertyName":"바꿈"}')"; then ok f "다른 칸(지점 이름)은 계속 OWNER만"; else why "설정 \"propertyName\" 칸은"; ok t "다른 칸(지점 이름)은 계속 OWNER만"; fi
if as 2 personal "$(up '{"tpl":[{"t":"a","x":"b"}]}')"; then ok t "템플릿 칸(0025)은 그대로 프론트 부서장"; else ok f "템플릿 칸(0025)은 그대로 프론트 부서장"; fi
if as 1 personal "$(up "{\"excl\":$EX,\"propertyName\":\"오너\"}")"; then ok t "OWNER는 그대로 모두"; else ok f "OWNER는 그대로 모두"; fi
$P -f "$ROOT/supabase/rollback/0093_excl_fohead.down.sql"
if as 2 personal "$(up '{"excl":{}}')"; then ok f "되돌리기 뒤: 프론트 부서장 거절(0032 그대로)"; else why "설정 \"excl\" 칸은"; ok t "되돌리기 뒤: 프론트 부서장 거절(0032 그대로)"; fi
ok "$($P -tAc "select data->'excl' ? 'main-1611' from public.ops_docs where col='settings' and id='main'")" "되돌리기 뒤에도 등록 값은 남음"
echo "0093 로컬 시험: 통과"
