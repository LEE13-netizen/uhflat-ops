-- 0103 되돌리기: 긴급 알림을 끈다. chat_sos 표(기록) · private.chat_sos_err(오류 기록)는 남긴다(지우지 않음 — 감사 기록과 맞춤). 여러 번 돌려도 같다.
--   chat_after_insert = 0092 판 · chat_send = 0075 판(공용 PIN은 다시 읽기만) · chat_parse_ok = 0088 판(sos 칸 버림)
do $d$ begin
  perform cron.unschedule('chat_sos_tick') where exists (select 1 from cron.job where jobname = 'chat_sos_tick');
end $d$;
drop trigger if exists chat_sos_ai on public.chat_msgs;
drop function if exists private.chat_after_parse();
drop function if exists private.chat_sos_tick();
drop function if exists public.chat_sos_ack(bigint);
drop function if exists public.chat_sos_end(bigint, text);
drop function if exists public.chat_sos_reopen(bigint);
drop function if exists public.chat_sos_list();
drop function if exists public.chat_sos_send(text, text, text);
drop function if exists public.push_coverage();
drop function if exists private.chat_sos_actor();
drop function if exists private.chat_sos_raise(public.chat_msgs, text, text, text);
drop function if exists private.chat_sos_push(public.chat_sos, text);
drop function if exists private.chat_sos_place(text);
drop function if exists private.chat_sos_targets(text, uuid, uuid[]);
delete from private.chat_cfg where k in ('sos_user_min', 'sos_user_max', 'sos_day_warn', 'sos_group_room', 'sos_group_user');

-- 앞 판(0092) chat_after_insert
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
     or (new.parse is null and (cardinality(new.rooms) > 0 or new.body ~* '(부탁|주세요|필요|해 ?주|please|need|재고|수량|몇 ?장|몇 ?개|남은|실사|stock|inventory|how many)'))) then
    perform private.chat_out_put('chat-ai', new.id, jsonb_build_object('act', 'parse', 'branch', new.branch_id, 'msgId', new.id, 'text', new.body,
      'lang', case when new.body ~ '[가-힣]' then 'ko' end, 'bld', new.bld));
  end if;
  return null;
end $f$;
revoke execute on function private.chat_after_insert() from public, anon, authenticated, service_role;

-- 앞 판(0075) chat_send
create or replace function public.chat_send(p_body text, p_client_id text, p_mentions uuid[] default '{}', p_reply bigint default null, p_parse jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; b text; rr text[]; mu uuid[]; r record; pz jsonb;
begin
  if a is null or me is null then raise exception '로그인한 직원만 보낼 수 있습니다' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정은 업무 채팅을 읽기만 합니다. 개인 계정으로 보내 주세요' using errcode = '42501';
  end if;
  if not private.pledge_ok(private.pledge_cur()) then
    raise exception '서약 동의 뒤에 보낼 수 있습니다' using errcode = '42501';
  end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  if br is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  b := btrim(coalesce(p_body, ''));
  if b = '' then raise exception '빈 글은 보낼 수 없습니다' using errcode = '23514'; end if;
  if length(b) > 2000 then raise exception '글은 2,000자까지입니다' using errcode = '23514'; end if;
  if p_client_id is null or p_client_id !~ '^[A-Za-z0-9_-]{8,40}$' then
    raise exception '보내기 번호가 맞지 않습니다' using errcode = '23514';
  end if;
  select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
  if found then return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld); end if;
  if p_reply is not null and not exists (select 1 from public.chat_msgs x where x.id = p_reply and x.branch_id = br) then
    raise exception '답장할 글이 없습니다' using errcode = '23514';
  end if;
  pz := private.chat_parse_ok(p_parse);

  rr := private.chat_rooms(br, b);
  select coalesce(array_agg(distinct pr.user_id), '{}') into mu from public.profiles pr
   where pr.branch_id = br and pr.active and pr.user_id <> me
     and (pr.user_id = any(coalesce(p_mentions, '{}'))
          or position('@' || pr.name in b) > 0);
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body, rooms, bld, mention_uids, mention_depts, client_id, reply_to, parse, parse_src)
  values (br, me, a ->> 'name', a ->> 'dept', 'user', b, rr, private.chat_bld(rr, me), mu, private.chat_depts(b), p_client_id, p_reply,
          pz, case when pz is not null then 'rule' end)
  on conflict (branch_id, uid, client_id) where client_id is not null do nothing
  returning id, at, rooms, bld into r;
  if r.id is null then
    select m.id, m.at, m.rooms, m.bld into r from public.chat_msgs m where m.branch_id = br and m.uid = me and m.client_id = p_client_id;
    return jsonb_build_object('id', r.id, 'at', r.at, 'dup', true, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
  end if;
  return jsonb_build_object('id', r.id, 'at', r.at, 'dup', false, 'rooms', to_jsonb(r.rooms), 'bld', r.bld);
end $f$;
revoke execute on function public.chat_send(text, text, uuid[], bigint, jsonb) from public, anon;
grant execute on function public.chat_send(text, text, uuid[], bigint, jsonb) to authenticated;

-- 앞 판(0088) chat_parse_ok
create or replace function private.chat_parse_ok(p jsonb)
returns jsonb language sql immutable set search_path = '' as $f$
  select case
    when p is null or jsonb_typeof(p) <> 'object' then null
    when p ->> 'kind' = 'multi' then (
      select case when count(*) = 0 then null
                  else jsonb_strip_nulls(jsonb_build_object('kind', 'multi', 'list', jsonb_agg(x.v order by x.i),
                         'urgent', case when (p ->> 'urgent') = 'true' then true end)) end
        from (select private.chat_parse_one(e) v, i
                from jsonb_array_elements(case when jsonb_typeof(p -> 'list') = 'array' then p -> 'list' else '[]'::jsonb end) with ordinality t(e, i)
               where i <= 10) x
       where x.v is not null and x.v ->> 'kind' in ('deliv', 'defect', 'lost', 'clean', 'hand', 'none'))
    else private.chat_parse_one(p)
  end
$f$;

drop function if exists private.chat_sos_kind(text);
