-- 0127 되돌리기: 0118 · 0064 판의 함수로. 서버 함수 gsheet-sync를 먼저 예전 판으로 되돌린 뒤 적용한다. roomDays.noshow 값은 지우지 않는다(화면도 예전 판이면 읽지 않음)
create or replace function private.clean_sheet_keys_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $f$
declare k text; v jsonb; c text;
begin
  if jsonb_typeof(p) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'set', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag', 'memoTxt')) then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'del', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag', 'memoTxt')) then return false; end if;
  foreach c in array array['cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag', 'memoTxt'] loop
    if p -> 'set' ? c then
      if jsonb_typeof(p -> 'set' -> c) <> 'object' then return false; end if;
      for k, v in select * from jsonb_each(p -> 'set' -> c) loop
        if k !~ '^[A-Za-z0-9_]{1,30}-[0-9]{3,4}$' then return false; end if;
        if c = 'cleanSheet' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 12) then return false; end if;
        if c = 'cleanType' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 40) then return false; end if;   -- 0051 객실구분(시트 글자, 40자까지)
        if c = 'memoFlag' and not (jsonb_typeof(v) = 'number' and v::text = '1') then return false; end if;   -- 0060 메모 있음(1만, 글 없음)
        if c = 'memoTxt' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 1000) then return false; end if;   -- 0118 메모 글(가린 뒤 · 1,000자까지)
        if c = 'assign' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 60) then return false; end if;
        if c = 'requests' and not (jsonb_typeof(v) = 'object'
             and (select array_agg(x order by x) from jsonb_object_keys(v) x) = array['from', 'to']
             and v ->> 'from' ~ '^[0-2][0-9]:[0-5][0-9]$' and v ->> 'to' ~ '^[0-2][0-9]:[0-5][0-9]$') then return false; end if;
      end loop;
    end if;
    if p -> 'del' ? c then
      if jsonb_typeof(p -> 'del' -> c) <> 'array' then return false; end if;
      if exists (select 1 from jsonb_array_elements(p -> 'del' -> c) e where jsonb_typeof(e) <> 'string' or e #>> '{}' !~ '^[A-Za-z0-9_]{1,30}-[0-9]{3,4}$') then return false; end if;
    end if;
  end loop;
  return true;
end $f$;
revoke execute on function private.clean_sheet_keys_ok(jsonb) from public, anon;
grant execute on function private.clean_sheet_keys_ok(jsonb) to authenticated, service_role;

create or replace function public.gsheet_apply_clean(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  d date := (p ->> 'date')::date;
  today date := (now() at time zone 'Asia/Seoul')::date;
  ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  n integer := coalesce(jsonb_array_length(p -> 'changes'), 0);
  nrev integer := 0;
  rid text;
  entry jsonb;
  dels jsonb := coalesce(p -> 'del', '{}'::jsonb);
begin
  if d is null or d not in (today, today - 1) then
    raise exception '청소표 날짜는 오늘 · 어제만 받습니다' using errcode = '22023';
  end if;
  if not private.clean_sheet_keys_ok(p) then
    raise exception '청소표 반영 값의 모양이 올바르지 않습니다' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p -> 'revert', '[]'::jsonb)) <> 'array' or jsonb_typeof(coalesce(p -> 'seen', '{}'::jsonb)) <> 'object' then
    raise exception '청소표 반영 값의 모양이 올바르지 않습니다' using errcode = '22023';
  end if;
  perform set_config('ops.system_actor', 'gsheet', true);   -- 0039 감사 기록: 동작자 "구글 연동"

  if n > 0 then
    insert into public.ops_docs (col, id, data) values ('roomDays', d::text, jsonb_build_object('date', d::text))
      on conflict (col, id) do nothing;
    update public.ops_docs o set data = o.data
      || jsonb_build_object(
           'cleanSheet', (coalesce(o.data -> 'cleanSheet', '{}'::jsonb) || coalesce(p -> 'set' -> 'cleanSheet', '{}'::jsonb))
                         - coalesce(array(select jsonb_array_elements_text(dels -> 'cleanSheet')), '{}'::text[]),
           'assign',     (coalesce(o.data -> 'assign', '{}'::jsonb) || coalesce(p -> 'set' -> 'assign', '{}'::jsonb))
                         - coalesce(array(select jsonb_array_elements_text(dels -> 'assign')), '{}'::text[]),
           'requests',   (coalesce(o.data -> 'requests', '{}'::jsonb) || coalesce(p -> 'set' -> 'requests', '{}'::jsonb))
                         - coalesce(array(select jsonb_array_elements_text(dels -> 'requests')), '{}'::text[]),
           'cleanType',  (coalesce(o.data -> 'cleanType', '{}'::jsonb) || coalesce(p -> 'set' -> 'cleanType', '{}'::jsonb))
                         - coalesce(array(select jsonb_array_elements_text(dels -> 'cleanType')), '{}'::text[]),   -- 0051 객실구분
           'memoFlag',   (coalesce(o.data -> 'memoFlag', '{}'::jsonb) || coalesce(p -> 'set' -> 'memoFlag', '{}'::jsonb))
                         - coalesce(array(select jsonb_array_elements_text(dels -> 'memoFlag')), '{}'::text[]),   -- 0060 메모 있음(결정 194)
           -- 0060 결정 197: 그 방 청소표 요청 시간이 바뀌거나 지워진 서버 시각(ms). 연동이 보내는 값이 아니라 여기서 찍는다
           'requestsAt', coalesce(o.data -> 'requestsAt', '{}'::jsonb)
                         || coalesce((select jsonb_object_agg(x, to_jsonb(ms))
                                        from (select jsonb_object_keys(coalesce(p -> 'set' -> 'requests', '{}'::jsonb)) x
                                              union select jsonb_array_elements_text(coalesce(dels -> 'requests', '[]'::jsonb))) q), '{}'::jsonb),
           'src', coalesce(o.data -> 'src', '{}'::jsonb) || jsonb_build_object('clean', jsonb_build_object('file', '구글 연동', 'at', ms)))
     where o.col = 'roomDays' and o.id = d::text;

    -- 0118 결정 596: 메모 글은 그날 문서가 아니라 따로 둔 표에(그날 문서는 고칠 때마다 전 직원 화면에 통째로 간다). 바뀐 방만 쓰고, 청소표에서 지우면 여기서도 지운다
    insert into public.clean_sheet_memo (branch_id, date, room_id, txt, at)
      select 'SEOCHO', d, m.key, m.value, now() from jsonb_each_text(coalesce(p -> 'set' -> 'memoTxt', '{}'::jsonb)) m
      on conflict (branch_id, date, room_id) do update set txt = excluded.txt, at = excluded.at where public.clean_sheet_memo.txt is distinct from excluded.txt;
    delete from public.clean_sheet_memo x where x.branch_id = 'SEOCHO' and x.date = d
       and x.room_id in (select jsonb_array_elements_text(coalesce(dels -> 'memoTxt', '[]'::jsonb)));
    delete from public.clean_sheet_memo x where x.date < today - 365;   -- 1년 뒤 자동 삭제

    -- 결정 33 · Q2 = 가: 청소표 담당이 바뀐 방의 OPS 급한 수정(roomSvc.asg)을 지운다. 이미 시작 · 끝 · 완료한 방은 그대로
    entry := jsonb_build_object('at', ms, 'by', '구글 연동', 'uid', 'system:gsheet', 'role', 'SYS', 'act', '담당 → 청소표대로(구글 연동)');
    for rid in select jsonb_array_elements_text(coalesce(p -> 'revert', '[]'::jsonb)) loop
      update public.ops_docs s set data = s.data || jsonb_build_object('asg', null, 'updatedAt', ms,
               'log', (select coalesce(jsonb_agg(t.e order by t.o), '[]'::jsonb)
                         from jsonb_array_elements(jsonb_build_array(entry) || coalesce(s.data -> 'log', '[]'::jsonb)) with ordinality as t(e, o)
                        where t.o <= 20))
       where s.col = 'roomSvc' and s.id = d::text || '__' || rid
         and coalesce(s.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb
         and coalesce(s.data -> 'start', 'null'::jsonb) = 'null'::jsonb
         and coalesce(s.data -> 'cleaned', 'null'::jsonb) = 'null'::jsonb
         and coalesce(s.data -> 'done', 'null'::jsonb) = 'null'::jsonb;
      if found then nrev := nrev + 1; end if;
    end loop;

    insert into public.sync_runs (status, why, sheet_date, file_name, rooms_changed, reverted, changes, ms)
    values ('ok', coalesce(nullif(p ->> 'why', ''), ''), d, left(p -> 'file' ->> 'name', 60), n, nrev,
            (select coalesce(jsonb_agg(jsonb_build_object('room', c ->> 'room', 'fields', c -> 'fields')), '[]'::jsonb) from jsonb_array_elements(p -> 'changes') c),
            (p ->> 'ms')::integer);
  end if;

  insert into private.gsheet_seen (date, rooms, at) values (d, coalesce(p -> 'seen', '{}'::jsonb), now())
    on conflict (date) do update set rooms = excluded.rooms, at = excluded.at;
  update public.sync_state set last_ok_at = now(), last_change_at = case when n > 0 then now() else last_change_at end,
         fail_streak = 0, last_code = null, last_msg = null,
         file_id = left(p -> 'file' ->> 'id', 100), file_modified = left(p -> 'file' ->> 'modified', 40), file_name = left(p -> 'file' ->> 'name', 60),
         sheet_date = d, rooms_changed = n, reverted = nrev
   where source = 'clean';
  return jsonb_build_object('changed', n, 'reverted', nrev);
end $f$;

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

drop function if exists public.noshow_resold(date);
drop function if exists private.noshow_rooms(date);
drop function if exists private.noshow_live(text, date);
