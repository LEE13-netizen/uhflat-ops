-- 0045 구글 예약표 자동 연동(대표 결정 90~95 · 91 = 나, 2026-12-09) — 설계: docs/구글연동-예약표-설계.md 10 · 11장
--   회사 계정 Apps Script(tools/gsheet-push/Code.gs syncResv)가 예약표를 읽고 메모는 스크립트 안에서 해석해 결과만 보낸다(메모 원문 없음).
--   서버 함수 gsheet-resv가 파일 올리기와 같은 계산(dayFrom · spansFrom · masterFrom · guestRows)을 하고 여기 함수로 한 번에 저장한다.
--   1) sync_state · sync_runs에 source 'resv' + 큰 변화 대기(92 = 가: 오늘 재실 · 퇴실이 크게 줄면 멈추고 프론트가 [확인하고 반영])
--   2) gsheet_apply_resv(service_role만) · gsheet_resv_confirm(프론트 · 관리 · OWNER 개인 계정)
--   3) guest_put_sync(service_role만): 0028 예약자 정보를 동작자 "구글 연동"으로 넣는다(같은 검사 · 같은 삭제 기한 · 조회 기록)
--   지키는 것: 직접 추가 예약(manualStays)은 건드리지 않는다(94 = 가) · 객실 목록을 줄이는 저장은 하지 않는다(ERR-001) ·
--             월 매출은 다루지 않는다(93 = 가) · 손님 이름 · 예약번호 · 연락처는 guest_info에만(0028 조건 1 · 3).
--   승인: 질문 95 = 가(시험 DB 진행 · PR 합치기). 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.

-- 1) 상태 표 ------------------------------------------------------------------------
alter table public.sync_runs drop constraint if exists sync_runs_source;
alter table public.sync_runs add constraint sync_runs_source check (source in ('clean', 'resv'));
alter table public.sync_state drop constraint if exists sync_state_source;
alter table public.sync_state add constraint sync_state_source check (source in ('clean', 'resv'));
alter table public.sync_state add column if not exists pending jsonb;        -- 큰 변화로 멈춘 반영 내용(객실 상태 · 기간 · 객실 목록, 손님 정보 없음). 직원에게 안 보임
alter table public.sync_state add column if not exists hold_at timestamptz;   -- 멈춘 시각(화면: "예약표가 크게 바뀜")
alter table public.sync_state add column if not exists hold_diff jsonb;       -- 숫자만 {before:{stay,out,inn}, after:{…}, lost:n}
insert into public.sync_state (source) values ('resv') on conflict (source) do nothing;
grant select (hold_at, hold_diff) on table public.sync_state to authenticated;

-- 실행 겹침 막기(예약표): 50초 안에 다시 시작하지 않음
create or replace function public.gsheet_resv_try_start()
returns boolean language plpgsql security definer set search_path = '' as $f$
begin
  update public.sync_state set last_try_at = now()
   where source = 'resv' and (last_try_at is null or last_try_at < now() - interval '50 seconds');
  return found;
end $f$;

-- 상태 표시(청소표 gsheet_sync_mark와 같은 규칙, source만 'resv'). nochange = 성공(멈춤 경고 기준) · fail = 같은 이유는 1시간에 1줄
create or replace function public.gsheet_resv_mark(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; st text := p ->> 'status'; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'resv' for update;
  if st = 'nochange' then
    update public.sync_state set last_ok_at = now(), fail_streak = 0, last_code = null, last_msg = null where source = 'resv';
  elsif st = 'fail' then
    update public.sync_state set last_code = code, last_msg = msg, fail_streak = fail_streak + 1 where source = 'resv';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (source, status, why, code, msg) values ('resv', 'fail', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'resv';
    end if;
  else
    raise exception '알 수 없는 상태입니다' using errcode = '22023';
  end if;
end $f$;

-- 2) 저장 ---------------------------------------------------------------------------
-- p = { days: {날짜: rooms}, stayIndex: {...}, property: {...}|null, file: {id, name, modified}, n, changes: [{room, fields}], ms, why }
--   days는 오늘 · 내일만. 객실 목록은 줄이지 않는다(줄면 객실 목록만 건너뜀).
create or replace function private.resv_write(p jsonb, why text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
  ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  k text; v jsonb; n0 int; n1 int; prop_skip boolean := false;
  src jsonb := jsonb_build_object('reservation', jsonb_build_object('file', '구글 연동', 'at', ms));
begin
  if jsonb_typeof(p -> 'days') <> 'object' or jsonb_typeof(p -> 'stayIndex') <> 'object' or jsonb_typeof(p -> 'stayIndex' -> 'rooms') <> 'object' then
    raise exception '예약표 반영 값의 모양이 올바르지 않습니다' using errcode = '22023';
  end if;
  for k, v in select * from jsonb_each(p -> 'days') loop
    if k !~ '^\d{4}-\d{2}-\d{2}$' or k::date not in (today, today + 1) or jsonb_typeof(v) <> 'object' then
      raise exception '예약표 반영은 오늘 · 내일만 받습니다' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_object_keys(v) r where r !~ '^[A-Za-z0-9_]{1,20}-[0-9]{3,4}$') then
      raise exception '객실 번호 모양이 올바르지 않습니다' using errcode = '22023';
    end if;
    insert into public.ops_docs (col, id, data) values ('roomDays', k, jsonb_build_object('date', k)) on conflict (col, id) do nothing;
    update public.ops_docs o set data = o.data || jsonb_build_object('date', k, 'rooms', v, 'src', coalesce(o.data -> 'src', '{}'::jsonb) || src)
     where o.col = 'roomDays' and o.id = k;
  end loop;
  insert into public.ops_docs (col, id, data) values ('stayIndex', 'main', '{}'::jsonb) on conflict (col, id) do nothing;
  update public.ops_docs o set data = (p -> 'stayIndex') || jsonb_build_object('at', ms, 'file', '구글 연동')
   where o.col = 'stayIndex' and o.id = 'main';
  if jsonb_typeof(p -> 'property') = 'object' and jsonb_typeof(p -> 'property' -> 'rooms') = 'object' then
    select case when jsonb_typeof(o.data -> 'rooms') = 'object' then (select count(*) from jsonb_object_keys(o.data -> 'rooms')) else 0 end
      into n0 from public.ops_docs o where o.col = 'property' and o.id = 'main';
    n1 := (select count(*) from jsonb_object_keys(p -> 'property' -> 'rooms'));
    if n1 = 0 or n1 < coalesce(n0, 0) then
      prop_skip := true;   -- ERR-001: 줄이는 저장은 OWNER만 — 자동 연동은 하지 않음(sync_runs에 표시)
    else
      insert into public.ops_docs (col, id, data) values ('property', 'main', p -> 'property')
        on conflict (col, id) do update set data = excluded.data;
    end if;
  end if;
  insert into public.sync_runs (source, status, why, sheet_date, file_name, rooms_changed, changes, ms, code)
  values ('resv', 'ok', why, today, left(p -> 'file' ->> 'name', 60), coalesce((p ->> 'n')::int, 0),
          (select coalesce(jsonb_agg(jsonb_build_object('room', c ->> 'room', 'fields', c -> 'fields')), '[]'::jsonb)
             from jsonb_array_elements(coalesce(p -> 'changes', '[]'::jsonb)) c),
          (p ->> 'ms')::integer, case when prop_skip then 'roomsless' end);
  return jsonb_build_object('n', coalesce((p ->> 'n')::int, 0), 'propSkip', prop_skip);
end $f$;
revoke execute on function private.resv_write(jsonb, text) from public, anon, authenticated;

-- 스크립트 반영(서버 함수만). p.hold = true면 저장하지 않고 대기(92 = 가)
create or replace function public.gsheet_apply_resv(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare r jsonb;
begin
  perform set_config('ops.system_actor', 'gsheet', true);   -- 0039 감사 기록: 동작자 "구글 연동"
  if coalesce((p ->> 'hold')::boolean, false) then
    update public.sync_state set pending = p - 'hold' - 'diff', hold_at = coalesce(hold_at, now()), hold_diff = p -> 'diff',
           last_ok_at = now(), fail_streak = 0, last_code = 'hold', last_msg = '예약표가 크게 바뀌어 반영을 멈췄습니다 — 프론트가 확인하면 반영',
           file_id = left(p -> 'file' ->> 'id', 100), file_modified = left(p -> 'file' ->> 'modified', 40), file_name = left(p -> 'file' ->> 'name', 60)
     where source = 'resv';
    return jsonb_build_object('hold', true);
  end if;
  r := private.resv_write(p, coalesce(nullif(p ->> 'why', ''), 'push'));
  update public.sync_state set pending = null, hold_at = null, hold_diff = null,
         last_ok_at = now(), last_change_at = case when coalesce((p ->> 'n')::int, 0) > 0 then now() else last_change_at end,
         fail_streak = 0, last_code = case when (r ->> 'propSkip')::boolean then 'roomsless' end,
         last_msg = case when (r ->> 'propSkip')::boolean then '예약표 객실 수가 줄어 객실 목록은 반영하지 않았습니다(SYSTEM OWNER가 파일 올리기로 확인)' end,
         file_id = left(p -> 'file' ->> 'id', 100), file_modified = left(p -> 'file' ->> 'modified', 40), file_name = left(p -> 'file' ->> 'name', 60),
         sheet_date = (now() at time zone 'Asia/Seoul')::date, rooms_changed = coalesce((p ->> 'n')::int, 0)
   where source = 'resv';
  return r;
end $f$;

-- 프론트 [확인하고 반영]: 멈춘 반영 내용을 그대로 저장(30분 안의 것만 — 그 뒤 것은 다음 읽기를 기다림)
create or replace function public.gsheet_resv_confirm()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); s public.sync_state; r jsonb;
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO', 'MG')) then
    raise exception '예약표 반영 확인은 프론트 · 관리 개인 계정만 할 수 있습니다' using errcode = '42501';
  end if;
  select * into s from public.sync_state where source = 'resv' for update;
  if s.pending is null then raise exception '확인을 기다리는 예약표 반영이 없습니다' using errcode = '22023'; end if;
  if s.hold_at < now() - interval '30 minutes' or (s.pending ? 'at' and (s.pending ->> 'at')::bigint < (extract(epoch from now() - interval '30 minutes') * 1000)::bigint) then
    raise exception '확인을 기다린 지 30분이 지났습니다. 다음 자동 읽기(10분 안) 뒤 다시 확인해 주십시오' using errcode = '22023';
  end if;
  r := private.resv_write(s.pending, 'button');
  update public.sync_state set pending = null, hold_at = null, hold_diff = null, last_code = null, last_msg = null,
         last_change_at = now(), rooms_changed = coalesce((s.pending ->> 'n')::int, 0)
   where source = 'resv';
  return r;
end $f$;

-- 3) 예약자 정보(0028) — 서버 전용 넣기 ---------------------------------------------
-- 지점: 서버 함수(로그인 없음)는 ops.sync_branch로 알린다. 로그인한 사람은 지금처럼 자기 지점(fb_branch)만
create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end); g public.guest_info; ph jsonb; manual boolean; cur jsonb;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}';
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci for update;
  if found then
    if manual and p_version is distinct from g.version then
      raise exception '다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.' using errcode = '40001';
    end if;
    -- 기한 확인은 바뀐 퇴실일 기준
    g.plan_out := greatest(g.plan_out, v_out);
    if manual then g.plan_out := v_out; end if;
  else
    g.branch_id := b; g.room_id := v_room; g.ci_date := v_ci; g.plan_out := v_out; g.src := v_src; g.version := 0;
  end if;
  if private.guest_row_due(g) <= now() then
    raise exception '퇴실 30일이 지난 예약은 저장하지 않습니다.' using errcode = '22023';
  end if;
  if p ? 'name' and (manual or (nullif(btrim(p ->> 'name'), '') is not null and p ->> 'from' is distinct from 'clean')) then
    if g.name is distinct from nullif(btrim(p ->> 'name'), '') then f := f || 'name'::text; end if;
    g.name := nullif(btrim(p ->> 'name'), '');
  end if;
  if p ? 'resNo' and (manual or (nullif(btrim(p ->> 'resNo'), '') is not null and p ->> 'from' is distinct from 'clean')) then
    if g.res_no is distinct from nullif(btrim(p ->> 'resNo'), '') then f := f || 'res_no'::text; end if;
    g.res_no := nullif(btrim(p ->> 'resNo'), '');
  end if;
  if p ? 'phones' then
    if private.guest_phone_due(g) <= now() then
      if jsonb_array_length(coalesce(p -> 'phones', '[]'::jsonb)) > 0 and manual then
        raise exception '퇴실 14일이 지나 연락처는 저장하지 않습니다.' using errcode = '22023';
      end if;
    else
      cur := '[]'::jsonb;
      if g.phone1 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone1, 's', g.phone1_src)); end if;
      if g.phone2 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone2, 's', g.phone2_src)); end if;
      ph := private.guest_phones(cur, p -> 'phones', manual);
      if ph is distinct from cur then f := f || 'phone'::text; end if;
      g.phone1 := ph -> 0 ->> 'n'; g.phone1_src := ph -> 0 ->> 's';
      g.phone2 := ph -> 1 ->> 'n'; g.phone2_src := ph -> 1 ->> 's';
    end if;
  end if;
  if g.id is null then
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src, updated_by, version)
    values (b, v_room, v_ci, g.plan_out, g.name, g.res_no, g.phone1, g.phone1_src, g.phone2, g.phone2_src, v_src, (a ->> 'uid')::uuid, 1)
    returning * into g;
  elsif cardinality(f) > 0 or g.plan_out is distinct from (select x.plan_out from public.guest_info x where x.id = g.id) then
    update public.guest_info x set plan_out = g.plan_out, name = g.name, res_no = g.res_no,
           phone1 = g.phone1, phone1_src = g.phone1_src, phone2 = g.phone2, phone2_src = g.phone2_src,
           updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
     where x.id = g.id returning * into g;
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f));
end $f$;
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

alter table public.guest_view_log alter column uid drop not null;   -- 서버 연동 줄(uid 없음, dept = 'SYS')
create or replace function public.guest_put_sync(p_rows jsonb, p_branch text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' || jsonb_build_object('src', 'upload', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;
  if changed > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields) values (p_branch, null, 'SYS', 'import', changed, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip);
end $f$;

revoke execute on function public.gsheet_resv_try_start(), public.gsheet_resv_mark(jsonb), public.gsheet_apply_resv(jsonb), public.guest_put_sync(jsonb, text)
  from public, anon, authenticated;
grant execute on function public.gsheet_resv_try_start(), public.gsheet_resv_mark(jsonb), public.gsheet_apply_resv(jsonb), public.guest_put_sync(jsonb, text)
  to service_role;
revoke execute on function public.gsheet_resv_confirm() from public, anon;
grant execute on function public.gsheet_resv_confirm() to authenticated;
