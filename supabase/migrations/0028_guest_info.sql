-- 0028 예약자 정보(예약자명 · 예약번호 · 연락처) 분리 저장 — 2026-12-08 대표 결정(질문 27 = 가: 구현 시작, 시험 DB · PR 합치기 승인)
-- 설계: docs/예약자정보-0028-설계.md · 필수 요건: docs/예약자정보-0028-필수요건.md 6가지
--
-- 바꾸는 것
-- 1) 새 표 4개: guest_info(예약 한 건 = 한 줄) · guest_view_log(조회 기록, 값 없음) · guest_purge_log(자동 삭제 건수) · guest_sync_fail(퇴실 시각 옮기기 실패 시각)
--    - 모든 권한을 빼고(revoke all) 직접 읽는 정책을 만들지 않는다 → 표를 직접 select하면 누구든 거절
--    - 실시간 반영(realtime)에 넣지 않는다
-- 2) 서버 함수로만 읽고 쓴다(public, 이 지점만, search_path 고정)
--    guest_get(객실, 날짜) · guest_list(날짜: 그날 재실 객실만) · guest_put(한 건) · guest_put_many(예약표 · 청소표 올리기)
--    guest_log_list(조회 기록 보기: OWNER · 관리 부서장)
--    확인: 로그인 + 개인 계정(공용 PIN 계정 거절, 결정 25) + 프론트(관리 포함) 또는 OWNER + 서약 판 2 동의(0034 private.pledge_ok)
-- 3) 자동 삭제: 연락처 = 실제 퇴실 + 14일 · 퇴실 예정일 + 14일(안전) · 노쇼 + 14일 중 먼저 / 줄 전체 = 퇴실 예정일 + 30일 · 노쇼 + 30일
--    매일 04:10(한국) pg_cron + 읽을 때 지우기. 마지막 삭제가 36시간보다 오래되면 읽기 결과에 stale = true
-- 4) 실제 퇴실 시각 옮겨 적기: roomSvc(날짜__객실)의 co가 생기거나 지워지면 같은 객실 · 퇴실 예정일 = 그 날짜인 줄의 co_at만 맞춘다
-- 그대로 둔 것: ops_docs와 그 규칙 전부(이 표로 돌아 들어오는 길 없음), 업무 · 인수인계 · 로그 · 내보내기
-- 기다리는 것: private.pledge_ok(int) · private.pledge_cur() — 0034(서약 기록)가 만든다. 0034가 운영에 들어간 뒤에 이 규칙을 적용한다
-- 5) 서약 판을 2로 올린다(pledge_cur 교체): 모든 직원이 다음 로그인 때 판 2(연락처 14일 삭제 문장 포함)에 다시 동의해야 예약자 정보를 본다
-- 되돌리기: supabase/rollback/0028_guest_info.down.sql

-- 1) 표 ------------------------------------------------------------------------
create table if not exists public.guest_info (
  id          uuid primary key default gen_random_uuid(),
  branch_id   text not null,
  room_id     text not null check (length(room_id) between 1 and 40),
  ci_date     date not null,
  plan_out    date not null check (plan_out > ci_date),
  co_at       timestamptz,
  noshow_at   timestamptz,
  name        text check (name is null or length(name) between 1 and 60),
  res_no      text check (res_no is null or length(res_no) between 1 and 40),
  phone1      text check (phone1 is null or phone1 ~ '^\+?[0-9]{8,16}$'),
  phone1_src  text check (phone1_src is null or phone1_src in ('resv','clean','manual')),
  phone2      text check (phone2 is null or phone2 ~ '^\+?[0-9]{8,16}$'),
  phone2_src  text check (phone2_src is null or phone2_src in ('resv','clean','manual')),
  src         text not null check (src in ('upload','sheet','manual')),
  updated_at  timestamptz not null default now(),
  updated_by  uuid,
  version     int not null default 1,
  unique (branch_id, room_id, ci_date),
  check (phone2 is null or phone1 is not null)
);
create index if not exists guest_info_out on public.guest_info (branch_id, plan_out);
comment on table public.guest_info is '예약자 정보(0028). 표 직접 읽기 없음 — guest_* 함수로만. 자동 삭제: 연락처 14일, 줄 30일';

create table if not exists public.guest_view_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  branch_id text not null,
  uid       uuid not null,
  dept      text,
  act       text not null check (act in ('view','list','edit','import')),
  room_id   text,
  ref_date  date,
  n         int,
  fields    text[]          -- 고친 칸 이름만(name · res_no · phone). 값은 넣지 않는다
);
create index if not exists guest_view_log_at on public.guest_view_log (branch_id, at desc);
comment on table public.guest_view_log is '예약자 정보 조회 기록(0028). 값 없음 · 추가만 · 1년 보관';

create table if not exists public.guest_purge_log (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  phones   int not null default 0,
  rows_del int not null default 0,
  logs_del int not null default 0
);
comment on table public.guest_purge_log is '예약자 정보 자동 삭제 건수(0028). 값 없음';

-- 퇴실 시각 옮겨 적기(7번) 실패 시각만(값 · 객실 없음). 관리 화면에 최근 7일 건수로 보인다. 1년 보관
create table if not exists public.guest_sync_fail (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  branch_id text
);
comment on table public.guest_sync_fail is '예약자 정보 퇴실 시각 옮겨 적기 실패(0028). 시각 · 지점만';
alter table public.guest_sync_fail enable row level security;
revoke all on table public.guest_sync_fail from public, anon, authenticated;

alter table public.guest_info      enable row level security;
alter table public.guest_view_log  enable row level security;
alter table public.guest_purge_log enable row level security;
revoke all on table public.guest_info      from public, anon, authenticated;
revoke all on table public.guest_view_log  from public, anon, authenticated;
revoke all on table public.guest_purge_log from public, anon, authenticated;
-- 정책을 만들지 않는다 = 함수 밖에서는 아무도 읽고 쓰지 못한다

-- 2) 기한 ------------------------------------------------------------------------
-- 날짜 + n일의 한국 시간 0시
create or replace function private.guest_kst(d date, n int)
returns timestamptz language sql stable set search_path = '' as $f$
  select ((d + n)::timestamp at time zone 'Asia/Seoul')
$f$;

-- 연락처를 지울 때(가장 먼저 오는 것)
create or replace function private.guest_phone_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst(g.plan_out, 14), g.co_at + interval '14 days', g.noshow_at + interval '14 days')
$f$;

-- 줄 전체를 지울 때
create or replace function private.guest_row_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst(g.plan_out, 30), g.noshow_at + interval '30 days')
$f$;

revoke execute on function private.guest_kst(date, int), private.guest_phone_due(public.guest_info), private.guest_row_due(public.guest_info)
  from public, anon, authenticated;

-- 3) 누가 볼 수 있나 --------------------------------------------------------------
-- 돌려주는 값: ops_actor(), 아니면 42501
create or replace function private.guest_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 예약자 정보를 볼 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO','MG')) then
    raise exception '예약자 정보는 프론트 · 관리만 볼 수 있습니다.' using errcode = '42501';
  end if;
  if not coalesce(private.pledge_ok(private.pledge_cur()), false) then
    raise exception '개인정보 보호 서약(판 2)에 동의한 뒤 볼 수 있습니다.' using errcode = '42501', hint = 'pledge';
  end if;
  if private.fb_branch() is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  return a;
end $f$;
revoke execute on function private.guest_actor() from public, anon;
grant execute on function private.guest_actor() to authenticated;

-- 조회 기록(같은 사람 · 같은 객실 · 같은 동작 · 같은 날짜가 10분 안이면 새 줄 없음)
create or replace function private.guest_log(a jsonb, p_act text, p_room text, p_date date, p_n int, p_fields text[])
returns void language plpgsql security definer set search_path = '' as $f$
declare b text := private.fb_branch(); u uuid := (a ->> 'uid')::uuid;
begin
  if p_act in ('view','list') and exists (
    select 1 from public.guest_view_log l
     where l.branch_id = b and l.uid = u and l.act = p_act
       and l.room_id is not distinct from p_room and l.ref_date is not distinct from p_date
       and l.at > now() - interval '10 minutes') then
    return;
  end if;
  insert into public.guest_view_log (branch_id, uid, dept, act, room_id, ref_date, n, fields)
  values (b, u, a ->> 'dept', p_act, p_room, p_date, p_n, p_fields);
end $f$;
revoke execute on function private.guest_log(jsonb, text, text, date, int, text[]) from public, anon, authenticated;

-- 4) 자동 삭제 --------------------------------------------------------------------
create or replace function private.guest_purge()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare np int; nr int; nl int;
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null
   where (g.phone1 is not null or g.phone2 is not null) and private.guest_phone_due(g) <= now();
  get diagnostics np = row_count;
  delete from public.guest_info g where private.guest_row_due(g) <= now();
  get diagnostics nr = row_count;
  delete from public.guest_view_log l where l.at < now() - interval '1 year';
  get diagnostics nl = row_count;
  insert into public.guest_purge_log (phones, rows_del, logs_del) values (np, nr, nl);
  delete from public.guest_purge_log p where p.at < now() - interval '1 year';
  delete from public.guest_sync_fail f where f.at < now() - interval '1 year';
  return jsonb_build_object('phones', np, 'rows', nr, 'logs', nl);
end $f$;
revoke execute on function private.guest_purge() from public, anon, authenticated;

-- 읽기 전에 이 지점의 지난 값만 지운다(예약 작업이 멈춰도 지난 값이 보이지 않게). 건수 기록은 예약 작업만 남긴다
create or replace function private.guest_purge_branch(b text)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null
   where g.branch_id = b and (g.phone1 is not null or g.phone2 is not null) and private.guest_phone_due(g) <= now();
  delete from public.guest_info g where g.branch_id = b and private.guest_row_due(g) <= now();
end $f$;
revoke execute on function private.guest_purge_branch(text) from public, anon, authenticated;

create or replace function private.guest_stale()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select max(p.at) from public.guest_purge_log p), '-infinity'::timestamptz) < now() - interval '36 hours'
$f$;
revoke execute on function private.guest_stale() from public, anon, authenticated;

-- 최근 7일 퇴실 시각 옮겨 적기 실패 건수(이 지점)
create or replace function private.guest_cofail()
returns integer language sql stable security definer set search_path = '' as $f$
  select count(*)::int from public.guest_sync_fail f where f.branch_id is not distinct from private.fb_branch() and f.at > now() - interval '7 days'
$f$;
revoke execute on function private.guest_cofail() from public, anon, authenticated;

-- 화면에 돌려주는 한 줄(필요한 칸만)
create or replace function private.guest_row(g public.guest_info)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out,
    'name', g.name, 'resNo', g.res_no,
    'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src,
    'checkedOut', g.co_at is not null, 'version', g.version)
$f$;

revoke execute on function private.guest_row(public.guest_info) from public, anon, authenticated;

-- 5) 읽기 --------------------------------------------------------------------------
-- 객실 창 1건: 그 날짜에 그 객실에 묵는(또는 그날 퇴실하는) 예약
create or replace function public.guest_get(p_room text, p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select * into g from public.guest_info x
   where x.branch_id = b and x.room_id = p_room and x.ci_date <= p_date and x.plan_out >= p_date
   order by x.ci_date desc limit 1;
  perform private.guest_log(a, 'view', p_room, p_date, case when found then 1 else 0 end, null);
  return jsonb_build_object('row', case when found then private.guest_row(g) end, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;

-- 재실 안내 목록: 그날 객실 상태(roomDays)에서 "연박"인 객실만 서버가 고른다(화면에서 거르지 않음)
create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src) order by g.room_id), '[]'::jsonb),
         count(*)
    into rows, n
    from public.guest_info g
    join public.ops_docs d on d.col = 'roomDays' and d.id = to_char(p_date, 'YYYY-MM-DD') and d.branch_id = b
   where g.branch_id = b and g.ci_date < p_date and g.plan_out > p_date
     and d.data -> 'rooms' -> g.room_id ->> 'stay' = '연박';
  perform private.guest_log(a, 'list', null, p_date, n, null);
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;

-- 6) 쓰기 --------------------------------------------------------------------------
-- 연락처 모으기(설계 9-2): 숫자만 비교해 같은 번호는 하나 · 예약표 > 직접 > 청소표 순으로 주 · 보조 2칸
create or replace function private.guest_phones(cur jsonb, add jsonb, replace_all boolean)
returns jsonb language plpgsql immutable set search_path = '' as $f$
declare e jsonb; out jsonb := '[]'::jsonb; seen text[] := '{}'; n text; s text; src jsonb;
begin
  src := case when replace_all then coalesce(add, '[]'::jsonb) else coalesce(add, '[]'::jsonb) || coalesce(cur, '[]'::jsonb) end;
  for e in select x from jsonb_array_elements(src) x
            order by case x ->> 's' when 'resv' then 0 when 'manual' then 1 else 2 end loop
    n := regexp_replace(coalesce(e ->> 'n', ''), '[^0-9+]', '', 'g');
    s := e ->> 's';
    if n = '' or s not in ('resv','clean','manual') then continue; end if;
    if n !~ '^\+?[0-9]{8,16}$' then raise exception '연락처 형식이 맞지 않습니다.' using errcode = '22023'; end if;
    if regexp_replace(n, '[^0-9]', '', 'g') = any(seen) then continue; end if;
    seen := seen || regexp_replace(n, '[^0-9]', '', 'g');
    out := out || jsonb_build_array(jsonb_build_object('n', n, 's', s));
    exit when jsonb_array_length(out) = 2;
  end loop;
  return out;
end $f$;

revoke execute on function private.guest_phones(jsonb, jsonb, boolean) from public, anon, authenticated;

-- 한 건 넣기 · 고치기(내부). p: {room, ci, out, name?, resNo?, phones?: [{n, s}], src}
--   manual(프론트 직접): 보낸 칸만 바꾸고, phones를 보냈으면 연락처 2칸을 통째로 바꾼다. version이 다르면 거절
--   upload · sheet(올리기): 빈 값은 그대로 두고 받은 번호를 기존 번호와 합친다. 청소표에서 온 줄은 이름 · 예약번호를 건드리지 않는다
create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := private.fb_branch(); g public.guest_info; ph jsonb; manual boolean; cur jsonb;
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

-- 프론트 직접 고치기(객실 창)
create or replace function public.guest_put(p jsonb, p_version int default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; r jsonb;
begin
  a := private.guest_actor();
  r := private.guest_upsert(a, (p - 'src' - 'from') || jsonb_build_object('src', 'manual'), p_version);
  perform private.guest_log(a, 'edit', p ->> 'room', (p ->> 'ci')::date, 1,
          array(select jsonb_array_elements_text(r -> 'fields')));
  return r -> 'row';
end $f$;

-- 예약표 · 청소표 올리기: 여러 건을 한 번에. p_from = 'resv' | 'clean'. 기한 지난 건은 건너뛰고 건수만 돌려준다
create or replace function public.guest_put_many(p_rows jsonb, p_from text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb;
begin
  a := private.guest_actor();
  if p_from not in ('resv','clean') then raise exception 'p_from = resv | clean' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 올릴 수 있습니다.' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' || jsonb_build_object('src', 'upload', 'from', p_from,
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', p_from)), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;   -- 기한 지남 · 형식 틀림은 건너뜀
    end;
  end loop;
  perform private.guest_log(a, 'import', null, null, changed, array[p_from]);
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip);
end $f$;

-- 조회 기록 보기: OWNER · 관리 부서장. 값이 없는 기록이라 이름은 계정 이름만 붙인다
create or replace function public.guest_log_list(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); b text := private.fb_branch();
begin
  if a is null or not (coalesce((a ->> 'owner')::boolean, false)
                       or (a ->> 'kind' = 'personal' and coalesce((a ->> 'head')::boolean, false) and exists (
                             select 1 from public.departments d where d.id::text = a ->> 'dept_id' and d.code = 'MG'))) then
    raise exception '조회 기록은 SYSTEM OWNER · 관리 부서장만 봅니다.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'uid', l.uid, 'who', pr.name, 'dept', l.dept, 'act', l.act,
                   'room', l.room_id, 'date', l.ref_date, 'n', l.n, 'fields', l.fields) order by l.at desc)
                     from (select * from public.guest_view_log x
                            where x.branch_id = b and x.at >= private.guest_kst(p_from, 0) and x.at < private.guest_kst(p_to, 1)
                            order by x.at desc limit 2000) l
                     left join public.profiles pr on pr.user_id = l.uid), '[]'::jsonb);
end $f$;

revoke execute on function public.guest_get(text, date), public.guest_list(date), public.guest_put(jsonb, int),
  public.guest_put_many(jsonb, text), public.guest_log_list(date, date) from public, anon;
grant execute on function public.guest_get(text, date), public.guest_list(date), public.guest_put(jsonb, int),
  public.guest_put_many(jsonb, text), public.guest_log_list(date, date) to authenticated;

-- 7) 실제 퇴실 시각 옮겨 적기(roomSvc → guest_info.co_at, 시각 하나만) ------------------------
create or replace function private.guest_co_sync()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare d date; r text; at_ms text;
begin
  d := nullif(new.data ->> 'date', '')::date;
  r := nullif(new.data ->> 'roomId', '');
  if d is null or r is null then return null; end if;
  at_ms := new.data -> 'co' ->> 'at';
  if tg_op = 'UPDATE' and (old.data -> 'co') is not distinct from (new.data -> 'co') then return null; end if;
  update public.guest_info g
     set co_at = case when at_ms ~ '^[0-9]{10,14}$' then to_timestamp(at_ms::bigint / 1000.0) end
   where g.branch_id = new.branch_id and g.room_id = r and g.plan_out = d;
  return null;
exception when others then
  -- 객실 기록 저장은 이 옮겨 적기 때문에 실패하면 안 된다(기한은 예정일 + 14일 안전 삭제가 지킨다). 실패 시각만 남겨 관리 화면에 건수로 보인다
  begin insert into public.guest_sync_fail (branch_id) values (new.branch_id); exception when others then null; end;
  return null;
end $f$;
revoke execute on function private.guest_co_sync() from public, anon, authenticated;
drop trigger if exists ops_docs_guest_co on public.ops_docs;
create trigger ops_docs_guest_co after insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.guest_co_sync();

-- 8) 서약 판 2(0034의 pledge_cur를 교체, 화면 web/pledge.js 판 2와 함께 나간다) ------------------------
create or replace function private.pledge_cur()
returns integer language sql stable set search_path = '' as $f$ select 2 $f$;

-- 9) 매일 04:10(한국) = 19:10 UTC 자동 삭제 ----------------------------------------------
create extension if not exists pg_cron;
select cron.schedule('guest_purge', '10 19 * * *', 'select private.guest_purge()');
