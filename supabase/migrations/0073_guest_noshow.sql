-- 0073 [노쇼] — 객실 기록(roomSvc)의 노쇼 칸 → 손님 정보(guest_info.noshow_at) 옮겨 적기
--   근거: CLAUDE.md 6단계 결정 284(2026-12-18, 「오늘 입실」 줄마다 [입실] · [노쇼]) · 질문 288 = 가(2026-12-18 대표 원문 "285가 286가 287 가 288 가.",
--         물은 것: "[노쇼] 단추를 넣을까요? 가(권장): 넣음 — 새 DB 규칙 1개, 객실 기록에 노쇼 칸(누가 · 언제), 프론트 · 관리 · OWNER만 쓰기,
--         그 시각을 손님 정보 노쇼 시각으로 옮겨 적음(실제 퇴실 시각과 같은 방식) … '가'면 시험 DB 진행 · PR 합치기 승인으로 기록, 운영 적용은 합친 뒤 백업 · 적용 직전 알림")
--   설계: docs/금일입실-284-설계메모.md 3장
--
-- 바꾸는 것
-- 1) roomSvc "프론트만 쓰는 칸"(0021 · 0054)에 ns(노쇼)를 더한다 — 키핑 · 시설은 [노쇼]를 누를 수 없다(서버에서도 거절)
-- 2) 옮겨 적기 트리거 private.guest_ns_sync: roomSvc 그날 문서(id = 'YYYY-MM-DD__방')의 ns가 바뀌면
--    guest_info에서 같은 지점 · 그 방 · 입실일 = 그날 · 사라지지 않은(gone_at 없음) 줄의 noshow_at을 ns.at 시각으로(ns가 비면 null = 되돌림).
--    실패해도 객실 기록 저장은 막지 않는다(0028 guest_co_sync와 같음 — 실패 시각만 guest_sync_fail에).
-- 그대로 둔 것: 표 구조(noshow_at 칸은 0028부터 있음) · 기한 계산(0050: 연락처 = 노쇼 + 90일, 줄 = 노쇼 + 1년) · 판 · 손님 목록 · 재실 안내 함수(0068은 이미 노쇼 줄을 뺌)
--   · 0039 감사 기록(roomSvc 칸 변경으로 저절로 남음, 손님 값은 roomSvc에 없음 — ns = {누가, 언제}만)
-- 자동 글(업무 채팅 0075 chat_auto_rules의 '노쇼' 줄)은 0075 쪽에 넣는다(이 파일은 0075보다 먼저 돌므로 그 표가 아직 없다).
-- 되돌리기: supabase/rollback/0073_guest_noshow.down.sql. 여러 번 돌려도 같다.

-- 1) 프론트만 쓰는 칸 + ns ---------------------------------------------------------------
create or replace function private.ops_svc_fo_only()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; k text; bad text[] := '{}';
  names constant jsonb := '{"kindSet":"청소 종류","reply":"재실 요청","sent":"재실 안내 발송","vip":"VIP 지정","late":"레이트","ext":"연장","prio":"우선 준비","pwGiven":"비번 제공","foAck":"프론트 확인","foCoAck":"프론트 확인","ci":"입실","ns":"노쇼"}';
begin
  if auth.uid() is null then return new; end if;                 -- 서버 함수(초기화·되살리기)
  a := private.ops_actor();
  if a is null or (a ->> 'owner')::boolean or a ->> 'dept' = 'FO' then return new; end if;   -- 허용 계정이 아니면 RLS가 막음
  for k in select jsonb_object_keys(names) loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end)
       and not (names ->> k = any(bad)) then
      bad := bad || (names ->> k);
    end if;
  end loop;
  if cardinality(bad) > 0 then
    raise exception '프론트가 정하는 항목입니다(%). 손님 요청은 프론트에 전달해 주십시오', array_to_string(bad, '·') using errcode = '42501';
  end if;
  return new;
end $f$;

-- 2) 노쇼 시각 옮겨 적기 ------------------------------------------------------------------
create or replace function private.guest_ns_sync()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare d date; r text; at_ms text;
begin
  if tg_op = 'UPDATE' and (old.data -> 'ns') is not distinct from (new.data -> 'ns') then return null; end if;
  if tg_op = 'INSERT' and coalesce(new.data -> 'ns', 'null'::jsonb) = 'null'::jsonb then return null; end if;
  d := nullif(new.data ->> 'date', '')::date;
  r := nullif(new.data ->> 'roomId', '');
  if d is null or r is null then return null; end if;
  at_ms := new.data -> 'ns' ->> 'at';
  update public.guest_info g
     set noshow_at = case when at_ms ~ '^[0-9]{10,14}$' then to_timestamp(at_ms::bigint / 1000.0) end
   where g.branch_id = new.branch_id and g.room_id = r and g.ci_date = d and g.gone_at is null;
  return null;
exception when others then
  begin insert into public.guest_sync_fail (branch_id) values (new.branch_id); exception when others then null; end;
  return null;
end $f$;
revoke execute on function private.guest_ns_sync() from public, anon, authenticated;
drop trigger if exists ops_docs_guest_ns on public.ops_docs;
create trigger ops_docs_guest_ns after insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.guest_ns_sync();
