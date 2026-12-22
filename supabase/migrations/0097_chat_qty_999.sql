-- 0097 업무 채팅 불출 수량 — 한 품목 999까지(0092 chat_parse_one의 99를 넓힘)
-- 근거(CLAUDE.md 2026-12-22 대표 결정 465 = 가, Ops 11기 전달, 대표 원문 "465 가"):
--   질문 465 가 = "'생수 100병 맞나요?'를 한 번 누르면 100병 그대로 기록합니다. 서버 상한을 999로 올리는 DB 규칙이 1개 필요합니다.
--   '가'라고 하시면 시험 DB 진행과 PR 합치기까지 승인으로 기록하고, 운영 DB는 백업한 뒤 적용 직전에 알려 드립니다."
-- 바꾸는 것: private.chat_parse_one(p) 하나 — 0092 정의 그대로에서
--   ① 불출 품목 수 상한 99 → 999(예전에는 100을 보내면 조용히 99로 저장됨)
--   ② 수가 4자리 이상이면 줄이지 않고 need = check(「확인 필요」 — 그 품목은 예전처럼 비움, 예전에는 표시 없이 빠졌음)
-- 그대로인 것: 재고(stock) 줄 · 청소 · 다른 칸 · 여러 건(0088 chat_parse_ok가 이 함수를 부름) · 권한 · 표. 0092 전 해석도 그대로 읽힘.
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0097_chat_qty_999.down.sql. 시험: tools/qa/sql/0097-chat-qty-999-test.sql

create or replace function private.chat_parse_one(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'clean', 'stock', 'none') then null
    when p ->> 'kind' = 'stock' then jsonb_strip_nulls(jsonb_build_object(
      'kind', 'stock',
      'ask', case when (p ->> 'ask') = 'true' then true end,
      'b', case when (p ->> 'b') in ('main', 'annex') then p ->> 'b' end,
      'lines', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e ->> 'id',
                   'qty', case when coalesce(e ->> 'qty', '') ~ '^[0-9]{1,5}$' then (e ->> 'qty')::int end,
                   'unit', case when (e ->> 'unit') in ('장', '개', '병', '롤', '박스', '통', '세트', 'ea', 'pcs') then e ->> 'unit' end)) order by i), '[]'::jsonb)
                  from (select e, i from jsonb_array_elements(case when jsonb_typeof(p -> 'lines') = 'array' then p -> 'lines' else '[]'::jsonb end) with ordinality t(e, i)
                         where jsonb_typeof(e) = 'object' and coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' limit 12) s),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('bld', 'check') then p ->> 'need' end))
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 999))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when p ->> 'kind' = 'deliv' and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                                where coalesce(e ->> 'qty', '') ~ '^[0-9]{4,}$') then 'check'   -- 999 초과: 줄이지 않음 — 그 품목을 비우고 「확인 필요」(0097)
                   when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end,
      'from', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'from', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'from' end,
      'to', case when p ->> 'kind' = 'clean' and coalesce(p ->> 'to', '') ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' then p ->> 'to' end,
      'kinds', case when p ->> 'kind' = 'clean' then (select coalesce(jsonb_agg(x.k order by x.i), '[]'::jsonb) from (
                  select distinct on (k) k, i from jsonb_array_elements_text(case when jsonb_typeof(p -> 'kinds') = 'array' then p -> 'kinds' else '[]'::jsonb end) with ordinality t(k, i)
                  where k in ('정비', '전체 정비', '쓰레기 수거', '수건 교체', '침구 교체') order by k, i) x) end,
      'only', case when p ->> 'kind' = 'clean' and (p ->> 'only') in ('towel', 'none') then p ->> 'only' end,
      'pm', case when p ->> 'kind' = 'clean' and (p ->> 'pm') = 'true' then true end))
  end
$f$;
revoke execute on function private.chat_parse_one(jsonb) from public, anon, authenticated;
