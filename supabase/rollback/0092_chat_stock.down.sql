-- 0092 되돌리기: 재고 장부 · 채팅 양쪽 확정 표 · 함수를 지우고 0088(해석 · 확인 필요) · 0078(AI 넘김) 판으로 되돌린다.
-- 주의: 재고 사건 · 품목 · 확정 표시가 사라진다 — 지우기 전 백업 표에 옮겨 둔다. 채팅 글의 재고 해석(parse)은 글에 그대로 남는다.
create table if not exists private.backup_stock_items_0092 as select * from public.stock_items;
create table if not exists private.backup_stock_moves_0092 as select * from public.stock_moves;
create table if not exists private.backup_stock_chat_ok_0092 as select * from public.stock_chat_ok;
drop function if exists public.stock_put(text, text, jsonb);
drop function if exists public.stock_fix(bigint, int, text);
drop function if exists public.stock_item_put(text, text, text, boolean);
drop function if exists public.stock_moves_list(date, date);
drop function if exists public.stock_chat_confirm(bigint);
drop function if exists public.stock_chat_undo(bigint);
drop function if exists public.stock_chat_status(bigint[]);
drop function if exists private.stock_chat_ctx(public.chat_msgs);
drop function if exists private.stock_mgr(jsonb, text);
drop function if exists private.stock_me();
drop function if exists private.stock_note(text);
do $$ begin alter publication supabase_realtime drop table public.stock_moves; exception when undefined_object or undefined_table then null; end $$;
do $$ begin alter publication supabase_realtime drop table public.stock_chat_ok; exception when undefined_object or undefined_table then null; end $$;
drop table if exists public.stock_chat_ok;
drop table if exists public.stock_moves;
drop table if exists public.stock_items;
delete from private.audit_tables where tbl in ('public.stock_items', 'public.stock_moves', 'public.stock_chat_ok');

-- 0088 판
create or replace function private.chat_parse_one(p jsonb)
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

create or replace function public.chat_need()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
  m1 int := private.chat_cfg_n('need_min', 3); m2 int := private.chat_cfg_n('need_head_min', 10); h int := private.chat_cfg_n('need_hours', 12);
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'at') from (
    -- 한 건 글(0076 그대로)
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', to_jsonb(c.rooms), 'kind', c.parse ->> 'kind',
             'why', case c.parse ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check'
                         else case when c.parse ->> 'kind' in ('deliv', 'defect', 'lost') then 'unlinked' else 'unknown' end end,
             'dept', case c.parse ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.ref_id is null and coalesce(c.parse ->> 'kind', '') <> 'multi'
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and (   (c.parse ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1))
            or  c.parse ->> 'need' in ('room', 'bld', 'check')
            or (c.parse_src = 'ai' and c.parse ->> 'kind' = 'none' and cardinality(c.rooms) > 0))
    union all
    -- 여러 건 글(0088): 건마다 — 연결 안 된 건(3분 지남) · 호수 없음 · 동 고르기 · 확인 필요. idx = 몇 번째 건
    select jsonb_build_object('id', c.id, 'idx', e.i - 1, 'at', c.at, 'uid', c.uid, 'name', c.name,
             'rooms', case when e.v ? 'rid' then jsonb_build_array(e.v ->> 'rid') else '[]'::jsonb end, 'kind', e.v ->> 'kind',
             'why', case e.v ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check' else 'unlinked' end,
             'dept', case e.v ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c cross join lateral jsonb_array_elements(c.parse -> 'list') with ordinality e(v, i)
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.parse ->> 'kind' = 'multi'
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and not exists (select 1 from public.chat_links l where l.msg_id = c.id and l.idx = e.i - 1)
       and (   e.v ->> 'need' in ('room', 'bld', 'check')
            or (e.v ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1)))
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;

-- 0078 판
create or replace function private.chat_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare u uuid[]; urg boolean; plain boolean;
begin
  if new.kind <> 'user' then return null; end if;
  u := private.chat_targets(new);
  urg := new.body ~* '(긴급|급해요|급합니다|urgent|asap)';
  if cardinality(u) > 0 then
    perform private.chat_out_put('push-send', new.id, jsonb_build_object('act', 'send', 'branch', new.branch_id, 'uids', to_jsonb(u), 'kind', 'chat',
      'ref', new.id::text, 'title', coalesce(new.name, '') || case when cardinality(new.rooms) > 0 then ' · ' || array_to_string(array(select split_part(r, '-', 2) from unnest(new.rooms) r), ' ') else '' end,
      'body', left(new.body, 80), 'url', '?chat=' || new.id, 'tag', 'chat-' || new.id, 'urgent', urg));
  end if;
  plain := coalesce(new.parse ->> 'kind', '') = 'chat' or (length(regexp_replace(new.body, '\s', '', 'g')) <= 5 and new.body !~ '[0-9]');
  if not plain and (new.body !~ '[가-힣]' and new.body ~ '[A-Za-z]{2,}'
     or (new.parse is null and (cardinality(new.rooms) > 0 or new.body ~* '(부탁|주세요|필요|해 ?주|please|need)'))) then
    perform private.chat_out_put('chat-ai', new.id, jsonb_build_object('act', 'parse', 'branch', new.branch_id, 'msgId', new.id, 'text', new.body,
      'lang', case when new.body ~ '[가-힣]' then 'ko' end, 'bld', new.bld));
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_insert() from public, anon, authenticated, service_role;

