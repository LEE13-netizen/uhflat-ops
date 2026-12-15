-- 0064 내일 청소표 자동 생성 — 서버 함수(gsheet-sync) 만들기 단계가 읽을 자료를 함수 하나로(DB 규칙, 2026-12-12 대표 결정 질문 225 = 가 — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림)
--   배경(사실): 12/13 01:00 자동 생성이 held · norooms로 멈춤. 서버 함수 makeStep이 ops_docs 표를 직접 읽는데
--   service_role에는 ops_docs SELECT 권한이 없다(설계상 RPC로만) → 403 → 방 0 → norooms.
--   고침: security definer 함수 하나(service_role만 실행)가 필요한 칸만 골라 돌려준다. ops_docs 표 권한은 넓히지 않는다.
--   돌려주는 것(손님 정보 없음 — 예약자명 · 예약번호 · 연락처 · 메모 글은 담지 않음):
--     rooms = 대상 날 roomDays.rooms의 stay · clean · day
--     y · y2 = 전날 · 이틀 전 roomDays의 cleanSheet(방 → 청소 종류) · cleanType(방 → 객실구분 글자)
--     svc = 최근 14일(대상 날 제외) roomSvc 중 done.kind가 있는 것 { "날짜__방": 종류 }
--     prop = 객실 정보 buildings(id · name) · rooms(b · no · dong · type · hid)
--   되돌리기: drop function public.gsheet_make_input(date);

create or replace function public.gsheet_make_input(p_date date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare
  d1 text := (p_date - 1)::text; d2 text := (p_date - 2)::text;
  v_rooms jsonb; v_y jsonb; v_y2 jsonb; v_svc jsonb; v_prop jsonb;
begin
  if p_date is null then raise exception '날짜가 없습니다' using errcode = '22023'; end if;
  select coalesce(jsonb_object_agg(r.key, jsonb_strip_nulls(jsonb_build_object(
           'stay', r.value -> 'stay', 'clean', r.value -> 'clean', 'day', r.value -> 'day'))), '{}'::jsonb)
    into v_rooms
    from public.ops_docs d, jsonb_each(case when jsonb_typeof(d.data -> 'rooms') = 'object' then d.data -> 'rooms' else '{}'::jsonb end) r
   where d.col = 'roomDays' and d.id = p_date::text and jsonb_typeof(r.value) = 'object';
  select jsonb_build_object('cleanSheet', coalesce(d.data -> 'cleanSheet', '{}'::jsonb), 'cleanType', coalesce(d.data -> 'cleanType', '{}'::jsonb))
    into v_y from public.ops_docs d where d.col = 'roomDays' and d.id = d1;
  select jsonb_build_object('cleanSheet', coalesce(d.data -> 'cleanSheet', '{}'::jsonb), 'cleanType', coalesce(d.data -> 'cleanType', '{}'::jsonb))
    into v_y2 from public.ops_docs d where d.col = 'roomDays' and d.id = d2;
  select coalesce(jsonb_object_agg(d.id, d.data -> 'done' ->> 'kind'), '{}'::jsonb)
    into v_svc
    from public.ops_docs d
   where d.col = 'roomSvc' and d.id >= (p_date - 14)::text and d.id < p_date::text
     and jsonb_typeof(d.data -> 'done') = 'object' and coalesce(d.data -> 'done' ->> 'kind', '') <> '';
  select jsonb_build_object(
           'buildings', coalesce((select jsonb_agg(jsonb_build_object('id', b -> 'id', 'name', b -> 'name'))
                                    from jsonb_array_elements(case when jsonb_typeof(d.data -> 'buildings') = 'array' then d.data -> 'buildings' else '[]'::jsonb end) b), '[]'::jsonb),
           'rooms', coalesce((select jsonb_object_agg(r.key, jsonb_strip_nulls(jsonb_build_object(
                                     'b', r.value -> 'b', 'no', r.value -> 'no', 'dong', r.value -> 'dong', 'type', r.value -> 'type', 'hid', r.value -> 'hid')))
                                from jsonb_each(case when jsonb_typeof(d.data -> 'rooms') = 'object' then d.data -> 'rooms' else '{}'::jsonb end) r
                               where jsonb_typeof(r.value) = 'object'), '{}'::jsonb))
    into v_prop from public.ops_docs d where d.col = 'property' and d.id = 'main';
  return jsonb_build_object('date', p_date, 'rooms', coalesce(v_rooms, '{}'::jsonb),
    'y', coalesce(v_y, jsonb_build_object('cleanSheet', '{}'::jsonb, 'cleanType', '{}'::jsonb)),
    'y2', coalesce(v_y2, jsonb_build_object('cleanSheet', '{}'::jsonb, 'cleanType', '{}'::jsonb)),
    'svc', coalesce(v_svc, '{}'::jsonb),
    'prop', coalesce(v_prop, jsonb_build_object('buildings', '[]'::jsonb, 'rooms', '{}'::jsonb)));
end $f$;
revoke execute on function public.gsheet_make_input(date) from public, anon, authenticated;
grant execute on function public.gsheet_make_input(date) to service_role;
