-- 0070 시험 DB 권한을 운영과 같게(대표 결정 228 = 가)
--   근거: CLAUDE.md "(2026-12-15 대표 답 묶음 — 214 · 222 · 223 · 224 · 228 · 237)" 228 = 가 — 시험 DB 권한을 운영과 계속 같게.
--   배경: 12/13 01:00 자동 생성 실패 = 운영 service_role에는 ops_docs 표 직접 읽기가 없는데 시험 DB에는 있어 시험에서 잡히지 않음.
--   대상: 시험 DB(vgdavojjtfchdlfzngtk)에서만 실제로 바뀐다. 운영에는 이 권한들이 이미 없어 돌려도 아무것도 바뀌지 않는다(revoke는 없는 권한이면 그냥 지나감).
--   차이 목록(2026-12-15 읽기만 대조, 운영 417줄 / 시험 407줄): 시험에만 있는 권한 52줄(표 30 · 함수 22) = 아래. Ops 8기에 먼저 보냄(처음 보낸 "59줄"은 세기 착오 — 바로잡아 다시 알림).
--   대조에서 권한이 아닌 차이(거두지 않음): guest_search 인자 모양(0058 운영 미적용) · private.guest_sweep_once(0068 시험에만) · 운영 백업 표.
--   저장소 시험 도구 영향: 없음(서버 함수 연습은 가짜 키 · 가짜 서버, 0064 · 0065 SQL 시험은 묶음 안에서 같은 권한을 빼고 되돌림).
-- 되돌리기: supabase/rollback/0070_staging_grants_like_prod.down.sql(시험 DB에서만 의미 있음). 여러 번 돌려도 같다.
-- 앞으로: 새 DB 규칙이 service_role에 표 권한을 주면 운영 · 시험 모두에 같이 들어가므로 이 차이는 다시 생기지 않는다.
--   시험 DB에서만 손으로 준 권한이 생기면 같은 대조(tools/qa/sql/grants-diff.sql 예정)로 찾는다.

-- 1) service_role 표 직접 읽기 · 쓰기(7표 × 4 = 28줄)
revoke select, insert, update, delete on table
  public.ops_docs, public.guest_info, public.guest_purge_log, public.guest_sync_fail, public.guest_view_log,
  public.linen_laundry, public.linen_log
from service_role;

-- 2) service_role 지우기(2줄) — 운영은 select · insert · update만
revoke delete on table public.clean_make, public.clean_room_ref from service_role;

-- 3) service_role 화면용 함수 실행(22줄) — 운영은 authenticated만(service_role은 서버 연동 함수만)
do $$
declare f text;
begin
  foreach f in array array[
    'public.audit_list(jsonb)', 'public.audit_mine(jsonb)', 'public.audit_note(text, jsonb)', 'public.audit_undo(bigint, boolean)',
    'public.clean_make_request(date)', 'public.clean_make_seen(date)', 'public.clean_memo_set(text, text)', 'public.gsheet_resv_confirm()',
    'public.guest_board(date)', 'public.guest_get(text, date)', 'public.guest_heavy()', 'public.guest_list(date)', 'public.guest_log_list(date, date)',
    'public.guest_move(text, date, text)', 'public.guest_put(jsonb, integer)', 'public.guest_put_many(jsonb, text)', 'public.guest_recon(date, date)',
    'public.ops_login_cfg()', 'public.ops_merge(text, text, jsonb, integer)', 'public.ops_merge_if(text, text, jsonb, jsonb, integer)', 'public.ops_patch(text, text, jsonb)'
  ] loop
    if to_regprocedure(f) is not null then execute format('revoke execute on function %s from service_role', f); end if;
  end loop;
  -- guest_search는 판(인자 모양)이 운영 · 시험이 다를 수 있어 있는 것 모두
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'guest_search' loop
    execute format('revoke execute on function %s from service_role', f);
  end loop;
end $$;
