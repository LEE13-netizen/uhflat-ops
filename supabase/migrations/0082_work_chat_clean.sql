-- 0082 업무 채팅 → 청소 요청(대표 결정 326 = 가, 2026-12-18 Ops 10기 전달 원문 "반영해주고")
-- 근거: 채팅 글 "1203 재실 11~15" · "1203 수건만" 같은 청소 요청을 화면 규칙(js/chatparse.js kind "clean")이 읽고, 보낸 사람(프론트 · 관리 · OWNER)
--   화면이 지금 쓰는 저장 함수(OPS.Svc.request · replyRefuse → roomSvc reply, 0021 프론트 전용 칸)로 오늘 그 방 재실 요청에 넣는다.
--   서버 chat_parse_ok(0078)가 kind를 deliv · defect · lost · hand · chat · none만 받아, clean 해석이 지워져 다른 사람 화면에 결과 줄이 안 보이고
--   AI · 「확인 필요」로 가던 것을 고친다.
-- 승인: 대표 결정 327 = 가(2026-12-18, 원문 "327가") — 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림.
-- 바꾸는 것: private.chat_parse_ok 한 함수만 — kind "clean" + 칸 from · to(HH:MM) · kinds(정해 둔 5종 안) · only(towel | none) · pm(오후로 봄 표시).
--   손님 정보 칸 없음. 표 · 권한 · 다른 함수 그대로. 청소 요청 저장은 roomSvc 쪽 지금 규칙(0021 · 0020 · 0039 감사 기록 · 되돌리기)이 그대로 막고 남긴다.
-- AI · 「확인 필요」: 해석이 실린 한국어 글은 0078 chat_after_insert가 AI에 보내지 않고, chat_need(0076)는 deliv · defect · lost만 "기록 못 만듦"으로 세므로 clean은 들어가지 않는다(바꿀 것 없음).
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0082_work_chat_clean.down.sql(0078 판으로). 시험: tools/qa/sql/0082-work-chat-clean-local-test.sql

create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'clean', 'none') then null
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end,
      -- 청소 요청 칸(kind clean일 때만)
      'from', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'from', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'from' end,
      'to', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'to', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'to' end,
      'kinds', case when p ->> 'kind' = 'clean' then (select coalesce(jsonb_agg(x.k order by x.i), '[]'::jsonb) from (
                  select distinct on (k) k, i from jsonb_array_elements_text(case when jsonb_typeof(p -> 'kinds') = 'array' then p -> 'kinds' else '[]'::jsonb end) with ordinality t(k, i)
                  where k in ('정비', '전체 정비', '쓰레기 수거', '수건 교체', '침구 교체') order by k, i) x) end,   -- 보낸 순서 그대로 · 겹침 하나로
      'only', case when p ->> 'kind' = 'clean' and (p ->> 'only') in ('towel', 'none') then p ->> 'only' end,
      'pm', case when p ->> 'kind' = 'clean' and (p ->> 'pm') = 'true' then true end))
  end
$f$;
