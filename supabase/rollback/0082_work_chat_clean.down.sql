-- 0082 되돌리기: chat_parse_ok를 0078 판으로(kind clean을 다시 안 받음). 이미 저장된 clean 해석은 그대로 남는다(읽는 화면은 다시 이 기기 규칙으로 읽음).
create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' or coalesce(p ->> 'kind', '') not in ('deliv', 'defect', 'lost', 'hand', 'chat', 'none') then null
    else jsonb_strip_nulls(jsonb_build_object(
      'kind', p ->> 'kind',
      'room', nullif(left(regexp_replace(coalesce(p ->> 'room', ''), '[^0-9A-Za-z-]', '', 'g'), 8), ''),
      'rid', nullif(left(regexp_replace(coalesce(p ->> 'rid', ''), '[^0-9a-z_-]', '', 'g'), 30), ''),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('id', left(e ->> 'id', 20), 'qty', least(greatest(coalesce((e ->> 'qty')::int, 1), 1), 99))), '[]'::jsonb)
                  from (select e from jsonb_array_elements(case when jsonb_typeof(p -> 'items') = 'array' then p -> 'items' else '[]'::jsonb end) e
                         where coalesce(e ->> 'id', '') ~ '^[a-z0-9_]{1,20}$' and coalesce(e ->> 'qty', '1') ~ '^[0-9]{1,3}$' limit 10) s),
      'how', nullif(left(regexp_replace(coalesce(p ->> 'how', ''), '[^a-z]', '', 'g'), 12), ''),
      'urgent', case when (p ->> 'urgent') = 'true' then true end,
      'need', case when (p ->> 'need') in ('room', 'bld', 'check') then p ->> 'need' end))
  end
$f$;
