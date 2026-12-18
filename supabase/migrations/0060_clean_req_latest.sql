-- 0060 청소표 요청 시간 "더 최근 쪽" · 「오늘 청소표 메모 있음」(0041 · 0051 보강) — 대표 결정 194 = 가 · 197 = 가(2026-12-12), 282 = 가(2026-12-18 지금 진행)
--   197 = 가: 요청 시간은 OPS 값과 청소표 값 중 더 최근에 바뀐 쪽을 보인다 → 방마다 청소표 요청 시간이 바뀐(또는 지워진) 서버 시각을
--             그날 문서(roomDays)의 requestsAt {방: ms}에 찍는다. 화면(js/app.js autoReq)이 roomSvc reply.at(OPS 저장 시각)과 비교한다.
--             requestsAt이 없는 방(이 규칙 전 자료 · 파일 올리기)은 청소표 쪽을 더 오래된 것으로 본다 → 지금처럼 OPS 값이 먼저(Ops 10기 확인).
--             한계: 청소표 쪽 시각 = 연동이 바뀐 것을 처음 본 시각(09~11시 최대 5분, 그 밖 최대 1시간 늦음).
--   194 = 가: 청소표 메모 칸에 글이 있는 방 = memoFlag {방: 1}. 메모 글은 저장하지 않는다(결정 69 그대로).
--   바꾸는 것: private.clean_sheet_keys_ok(허용 칸에 memoFlag, 값 1만) · public.gsheet_apply_clean(memoFlag 합치기 · 지우기, requestsAt 찍기). 나머지는 0051 그대로.
--   순서: 이 규칙을 먼저 적용한 뒤 서버 함수 gsheet-sync를 새 판(memoFlag를 보냄)으로 배포한다(반대 순서면 연동이 "모양이 올바르지 않음"으로 멈춤 — 0051과 같음).
--   승인: 197 = 가(시험 DB 진행 · PR 합치기), 282 = 가(지금 진행). 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--   되돌리기: supabase/rollback/0060_clean_req_latest.down.sql(0051 판 두 함수). 여러 번 돌려도 같다.
create or replace function private.clean_sheet_keys_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $f$
declare k text; v jsonb; c text;
begin
  if jsonb_typeof(p) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'set', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag')) then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'del', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag')) then return false; end if;
  foreach c in array array['cleanSheet', 'assign', 'requests', 'cleanType', 'memoFlag'] loop
    if p -> 'set' ? c then
      if jsonb_typeof(p -> 'set' -> c) <> 'object' then return false; end if;
      for k, v in select * from jsonb_each(p -> 'set' -> c) loop
        if k !~ '^[A-Za-z0-9_]{1,30}-[0-9]{3,4}$' then return false; end if;
        if c = 'cleanSheet' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 12) then return false; end if;
        if c = 'cleanType' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 40) then return false; end if;   -- 0051 객실구분(시트 글자, 40자까지)
        if c = 'memoFlag' and not (jsonb_typeof(v) = 'number' and v::text = '1') then return false; end if;   -- 0060 메모 있음(1만, 글 없음)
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

