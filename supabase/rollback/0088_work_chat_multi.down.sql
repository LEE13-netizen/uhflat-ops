-- 0088 되돌리기: 여러 건 연결 표 · 함수를 지우고 0076 · 0082 판으로 되돌린다.
-- 주의: chat_links 줄(여러 건 연결)은 사라진다 — 기록(불출 · 시설 업무 · 분실물) 자체는 ops_docs에 그대로 남는다. 지우기 전 백업 표에 옮겨 둔다.
create table if not exists private.backup_chat_links_0088 as select * from public.chat_links;
drop function if exists public.chat_link(bigint, text, text, smallint);
do $$ begin alter publication supabase_realtime drop table public.chat_links; exception when undefined_object or undefined_table then null; end $$;
drop table if exists public.chat_links;
drop function if exists private.chat_ref_st(text, jsonb);

-- 0076 판
create or replace function public.chat_link(p_id bigint, p_col text, p_ref text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me uuid := auth.uid(); br text; m public.chat_msgs;
begin
  if a is null or me is null or a ->> 'kind' <> 'personal' then raise exception '개인 계정만 연결할 수 있습니다' using errcode = '42501'; end if;
  select pr.branch_id into br from public.profiles pr where pr.user_id = me and pr.active;
  select * into m from public.chat_msgs x where x.id = p_id and x.branch_id = br for update;
  if not found or m.kind <> 'user' or m.deleted_at is not null then raise exception '없는 글입니다' using errcode = 'P0002'; end if;
  if p_col not in ('deliveries', 'tasks', 'lostFound') then raise exception '연결할 수 없는 기록입니다' using errcode = '22023'; end if;
  if not (m.uid = me or coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then
    raise exception '글을 쓴 사람이나 부서장만 연결합니다' using errcode = '42501';
  end if;
  if m.ref_id is not null then
    if m.ref_col = p_col and m.ref_id = p_ref then return jsonb_build_object('id', m.id, 'already', true); end if;
    raise exception '이미 다른 기록과 연결된 글입니다' using errcode = '23505';
  end if;
  if not exists (select 1 from public.ops_docs d where d.col = p_col and d.id = p_ref and d.branch_id = br) then
    raise exception '그 기록을 찾을 수 없습니다' using errcode = 'P0002';
  end if;
  update public.chat_msgs set ref_col = p_col, ref_id = p_ref where id = m.id returning * into m;
  perform private.chat_push_ref(m, false, '');
  return jsonb_build_object('id', m.id, 'already', false);
end $f$;
revoke execute on function public.chat_link(bigint, text, text) from public, anon;
grant execute on function public.chat_link(bigint, text, text) to authenticated;

create or replace function public.chat_need()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch()); a jsonb := private.ops_actor();
  m1 int := private.chat_cfg_n('need_min', 3); m2 int := private.chat_cfg_n('need_head_min', 10); h int := private.chat_cfg_n('need_hours', 12);
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(x order by x ->> 'at') from (
    select jsonb_build_object('id', c.id, 'at', c.at, 'uid', c.uid, 'name', c.name, 'rooms', to_jsonb(c.rooms), 'kind', c.parse ->> 'kind',
             'why', case c.parse ->> 'need' when 'room' then 'noroom' when 'bld' then 'bld' when 'check' then 'check'
                         else case when c.parse ->> 'kind' in ('deliv', 'defect', 'lost') then 'unlinked' else 'unknown' end end,
             'dept', case c.parse ->> 'kind' when 'deliv' then 'HK' when 'defect' then 'FM' when 'lost' then 'FO' end,
             'head_after', c.at + make_interval(mins => m2)) x
      from public.chat_msgs c
     where c.branch_id = br and c.kind = 'user' and c.deleted_at is null and c.ref_id is null
       and c.at > now() - make_interval(hours => h) and coalesce(c.parse_src, '') <> 'edit'
       and (   (c.parse ->> 'kind' in ('deliv', 'defect', 'lost') and c.at < now() - make_interval(mins => m1))
            or  c.parse ->> 'need' in ('room', 'bld', 'check')
            or (c.parse_src = 'ai' and c.parse ->> 'kind' = 'none' and cardinality(c.rooms) > 0))
     limit 300) s), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_need() from public, anon;
grant execute on function public.chat_need() to authenticated;

create or replace function public.chat_ref_status(p_ids bigint[])
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare br text := (select private.fb_branch());
begin
  if private.ops_actor() is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then raise exception '한 번에 500개까지' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'col', c.ref_col, 'ref', c.ref_id, 'state',
      case c.ref_col
        when 'deliveries' then case when jsonb_typeof(d.data -> 'cancel') = 'object' then 'cancel' when jsonb_typeof(d.data -> 'fail') = 'object' then 'fail'
                                    when jsonb_typeof(d.data -> 'done') = 'object' then 'done' when jsonb_typeof(d.data -> 'go') = 'object' then 'doing' else 'open' end
        when 'tasks' then case when d.data ->> 'status' in ('완료', '완료 대기') then 'done' when d.data ->> 'status' = '취소' then 'cancel'
                               when d.data ->> 'status' in ('진행 중', '보류') then 'doing' else 'open' end
        when 'lostFound' then case when jsonb_typeof(d.data -> 'seen') = 'object' then 'done' else 'open' end
      end, 'gone', d.id is null))
    from public.chat_msgs c left join public.ops_docs d on d.col = c.ref_col and d.id = c.ref_id and d.branch_id = c.branch_id
   where c.branch_id = br and c.id = any(p_ids) and c.ref_id is not null), '[]'::jsonb);
end $f$;
revoke execute on function public.chat_ref_status(bigint[]) from public, anon;
grant execute on function public.chat_ref_status(bigint[]) to authenticated;

create or replace function private.chat_ring_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare m public.chat_msgs; s jsonb; age int; urg boolean; t1 int; t2 int; n int := 0;
begin
  for m in select * from public.chat_msgs c
            where c.kind = 'user' and c.ref_id is not null and c.ref_col in ('deliveries', 'tasks') and c.ring < 2 and c.deleted_at is null
              and c.at > now() - interval '1 day'
            order by c.id limit 200 loop
    s := private.chat_ref_state(m.branch_id, m.ref_col, m.ref_id);
    if s is null or not coalesce((s ->> 'open')::boolean, false) then
      update public.chat_msgs set ring = 2 where id = m.id;   -- 누가 손댐(또는 기록 없음) → 더 울리지 않음
      continue;
    end if;
    urg := coalesce((s ->> 'urgent')::boolean, false) or coalesce((m.parse ->> 'urgent')::boolean, false);
    t1 := case when urg then private.chat_cfg_n('ring1u', 3) else private.chat_cfg_n('ring1', 10) end;
    t2 := case when urg then private.chat_cfg_n('ring2u', 6) else private.chat_cfg_n('ring2', 20) end;
    age := floor(extract(epoch from (now() - m.at)) / 60);
    if m.ring = 0 and age >= t1 and age < t2 then
      perform private.chat_push_ref(m, false, '다시 알림'); update public.chat_msgs set ring = 1 where id = m.id; n := n + 1;
    elsif age >= t2 then
      perform private.chat_push_ref(m, true, '응답 없음 ' || age || '분'); update public.chat_msgs set ring = 2 where id = m.id; n := n + 1;
    end if;
  end loop;
  return n;
end $f$;
revoke execute on function private.chat_ring_tick() from public, anon, authenticated, service_role;

-- 0082 판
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
drop function if exists private.chat_parse_one(jsonb);
