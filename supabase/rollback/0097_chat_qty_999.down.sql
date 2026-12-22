-- 0097 되돌리기: 0092의 chat_parse_one 정의로 돌아감(불출 수 상한 99). 이미 저장된 글의 해석 · 불출 기록(100 이상)은 그대로 남는다.
-- 주의: 되돌리면 100 이상이 다시 99로 잘린다 — 화면은 서버가 준 수가 다르면 기록하지 않고 알린다.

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
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end,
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
