-- 0041 구글 청소표 자동 연동(서버 연동 · 읽기만) — 반영 기록 · 상태 · 저장 함수 · 5분 예약 작업
--   근거: CLAUDE.md 2026-12-08 "추가 승인 ②" 질문 39 · 46 = 가(시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림)
--         설계 docs/구글연동-0041-설계.md 11-0 결정: Q1 = 가(메모 판정만 · 원문 저장 0) · Q2 = 가(담당이 바뀐 방만 되돌림) · Q3 = 가(pg_cron · pg_net) · Q6 = 가
--   순서: 0034 → 0028 → 0039 → 0041 → 0042 → 0040(결정 59). 0039(감사 기록)가 이미 있다는 전제.
--
-- 만드는 것
--   public.sync_runs   반영 기록(추가만, 1년). 바뀐 방 · 칸 이름만 — 값(담당 이름 · 시간대)은 0039 감사 기록이 남긴다(값을 두 곳에 두지 않음).
--   public.sync_state  출처별 상태 1줄(마지막 성공 · 실패 이유 · 바뀐 방 수). 화면이 읽어 "청소표 반영 n분 전" · 15분 빨간 띠. 파일 id는 직원에게 보이지 않는 칸.
--   private.gsheet_seen 날짜별 "직전에 읽은 청소표"의 방별 지문(비교 기준, 7일 보관). 서버만.
--   public.gsheet_apply_clean(p)  서버 함수(gsheet-sync)만 부름: roomDays[날짜]의 cleanSheet · assign · requests · src.clean만 고침
--                                 + 결정 33 되돌림(시작 안 한 방의 roomSvc.asg) + 반영 기록 + 상태. 한 트랜잭션.
--   public.gsheet_sync_mark(p) · gsheet_try_start · gsheet_seen_get · gsheet_may_trigger  서버 함수 보조(service_role만)
--   private.clean_sheet_keys_ok(p)  허용 칸 검사 — 0040(키핑 부서장 청소표 올리기)이 같은 함수를 부른다(규칙 한 곳).
--   예약 작업: gsheet-clean(5분마다 서버 함수 호출) · gsheet-purge(매일 04:40 KST)
-- 0039 감사 기록과의 관계(설계 7-1)
--   roomDays · roomSvc 저장은 ops_docs라 0039 zz_biz_audit가 자동으로 남긴다. 저장 전에 set_config('ops.system_actor', 'gsheet')를 해 두어
--   0039가 동작자 "구글 연동"으로 남긴다(Q7 = 가, 0039 biz_audit_row 쪽 한 줄). sync_runs · sync_state · gsheet_seen은 기록 표 자체라 감사 대상에서 뺀다.
--   0039가 있든 없든 그대로 돈다: 이 규칙은 0039의 함수 · 표를 부르지 않는다(설정 값 하나만 둠). 0039가 있으면 zz_biz_audit가 저장을 기록하고,
--   없으면 기록 없이 저장만 된다. (2026-12-08 시험 DB 확인: 0039 biz_audit_row는 아직 ops.system_actor를 읽지 않아 동작자 이름 없이 actor_kind = system으로 남음 → 0039 쪽 한 줄 필요)
-- 비밀(저장소에 넣지 않음): Vault 'gsheet_sync_url'(서버 함수 주소) · 'gsheet_sync_secret'(= 서버 함수 비밀 SYNC_CALL_SECRET). 없으면 예약 작업이 실패하고 멈춤 경고가 뜬다.
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0041_gsheet_clean_sync.down.sql

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) 표 -------------------------------------------------------------------------
create table if not exists public.sync_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null default 'clean',
  status text not null,
  why text not null default '',
  sheet_date date,
  file_name text,
  rooms_changed integer not null default 0,
  reverted integer not null default 0,
  changes jsonb not null default '[]'::jsonb,
  code text,
  msg text,
  ms integer,
  constraint sync_runs_source check (source in ('clean')),
  constraint sync_runs_status check (status in ('ok', 'fail')),
  constraint sync_runs_why check (why in ('cron', 'button', ''))
);
create index if not exists sync_runs_at_idx on public.sync_runs (source, at desc);
comment on table public.sync_runs is '구글 연동 반영 기록(0041). 추가만 됨. 바뀐 방 · 칸 이름만(값은 0039 감사 기록). 1년 보관';
alter table public.sync_runs enable row level security;

create table if not exists public.sync_state (
  source text primary key,
  last_ok_at timestamptz,
  last_try_at timestamptz,
  last_change_at timestamptz,
  last_code text,
  last_msg text,
  fail_streak integer not null default 0,
  fail_logged_at timestamptz,
  file_name text,
  sheet_date date,
  rooms_changed integer,
  reverted integer,
  file_id text,              -- 직원에게 보이지 않음(아래 칸 권한)
  file_modified text,        -- 직원에게 보이지 않음
  layout jsonb,              -- 시트 모양 설정(null = 서버 함수 기본값, clean-adapter LAYOUT). 직원에게 보이지 않음
  constraint sync_state_source check (source in ('clean'))
);
insert into public.sync_state (source) values ('clean') on conflict (source) do nothing;
comment on table public.sync_state is '구글 연동 상태(0041). 화면의 "청소표 반영 n분 전" · 멈춤 경고';
alter table public.sync_state enable row level security;

create table if not exists private.gsheet_seen (
  date date primary key,
  rooms jsonb not null default '{}'::jsonb,
  at timestamptz not null default now()
);
comment on table private.gsheet_seen is '구글 연동(0041): 날짜별 직전 청소표의 방별 지문(값 아님). 비교 기준. 7일 보관';

-- 권한: 표 직접 쓰기는 아무도 못 함(서버 함수는 아래 DB 함수로만). 읽기는 정책으로.
revoke all on table public.sync_runs, public.sync_state from public, anon, authenticated, service_role;
revoke all on table private.gsheet_seen from public, anon, authenticated, service_role;
grant select on table public.sync_runs to authenticated;
grant select (source, last_ok_at, last_try_at, last_change_at, last_code, last_msg, fail_streak, file_name, sheet_date, rooms_changed, reverted)
  on table public.sync_state to authenticated;
grant select on table public.sync_state, public.sync_runs to service_role;

-- 2) 누가 보나 ---------------------------------------------------------------------
--   sync_runs: OWNER · 프론트 · 키핑 부서장 · 키핑 책임 매니저(설계 7장). sync_state: 로그인한 전 직원(멈춤 경고 한 줄)
create or replace function private.gsheet_viewer()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  return coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' = 'FO'
      or (a ->> 'dept' = 'HK' and (coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)));
end $f$;
revoke execute on function private.gsheet_viewer() from public, anon;
grant execute on function private.gsheet_viewer() to authenticated;

drop policy if exists "sync runs read" on public.sync_runs;
create policy "sync runs read" on public.sync_runs for select to authenticated using ((select private.gsheet_viewer()));
drop policy if exists "sync state read" on public.sync_state;
create policy "sync state read" on public.sync_state for select to authenticated using ((select auth.uid()) is not null);

-- 3) 허용 칸 검사(0040과 같이 씀) ---------------------------------------------------
--   p = { set: { cleanSheet:{id:종류}, assign:{id:담당}, requests:{id:{from,to}} }, del: { 같은 세 칸: [id…] } }
--   다른 칸 · 다른 모양은 거절. 객실 id = 동id-호수, 종류 · 담당은 짧은 글, 시간대는 HH:MM만(메모 원문이 들어올 자리가 없음 — Q1 = 가)
create or replace function private.clean_sheet_keys_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $f$
declare k text; v jsonb; c text;
begin
  if jsonb_typeof(p) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'set', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests')) then return false; end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'del', '{}'::jsonb)) x where x not in ('cleanSheet', 'assign', 'requests')) then return false; end if;
  foreach c in array array['cleanSheet', 'assign', 'requests'] loop
    if p -> 'set' ? c then
      if jsonb_typeof(p -> 'set' -> c) <> 'object' then return false; end if;
      for k, v in select * from jsonb_each(p -> 'set' -> c) loop
        if k !~ '^[A-Za-z0-9_]{1,30}-[0-9]{3,4}$' then return false; end if;
        if c = 'cleanSheet' and not (jsonb_typeof(v) = 'string' and length(v #>> '{}') between 1 and 12) then return false; end if;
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

-- 4) 서버 함수 보조(service_role만) ------------------------------------------------
-- [지금 반영]을 누를 수 있는 계정: OWNER · 프론트(관리 부서 일반 = 프론트로 봄, 0018과 같음) · 키핑 부서장 · 키핑 책임 매니저. 개인 계정만
create or replace function public.gsheet_may_trigger(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((
    select pr.role::text = 'super_admin'
        or coalesce(dp.code, '') in ('FO', 'MG')
        or (dp.code = 'HK' and (pr.role::text = 'dept_admin' or coalesce(pr.lead, false)))
      from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
     where pr.user_id = p_uid and pr.active), false)
$f$;

-- 1분에 1번만 실행(예약 작업 · 단추가 겹쳐도). 실행해도 되면 true
create or replace function public.gsheet_try_start(p_why text)
returns boolean language plpgsql security definer set search_path = '' as $f$
begin
  update public.sync_state set last_try_at = now()
   where source = 'clean' and (last_try_at is null or last_try_at < now() - interval '50 seconds');
  return found;
end $f$;

-- 예약 작업의 호출 비밀 확인: Vault 'gsheet_sync_secret'(예약 작업이 보내는 값)과 같은가. 해시끼리 비교(앞부분 맞추기로 알아내지 못하게). 비밀이 없으면 false
create or replace function public.gsheet_call_ok(p_secret text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'gsheet_sync_secret';
  if s is null or length(s) < 16 or p_secret is null then return false; end if;
  return md5('gsheet:' || p_secret) = md5('gsheet:' || s);
end $f$;

create or replace function public.gsheet_seen_get(p_date date)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select rooms from private.gsheet_seen where date = p_date
$f$;

-- 변경 없음(성공) · 실패 표시. 실패 기록은 같은 이유가 이어지면 1시간에 1줄만(5분마다 쌓이지 않게)
create or replace function public.gsheet_sync_mark(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; st text := p ->> 'status'; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'clean' for update;
  if st = 'nochange' then
    update public.sync_state set last_ok_at = now(), fail_streak = 0, last_code = null, last_msg = null where source = 'clean';
  elsif st = 'fail' then
    update public.sync_state set last_code = code, last_msg = msg, fail_streak = fail_streak + 1 where source = 'clean';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (status, why, code, msg) values ('fail', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'clean';
    end if;
  else
    raise exception '알 수 없는 상태입니다' using errcode = '22023';
  end if;
end $f$;

-- 5) 저장(한 트랜잭션) --------------------------------------------------------------
--   p = { date, set, del, revert:[id…], seen:{id:{k,a,r}}, changes:[{room, fields}], file:{id,name,modified}, ms }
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

revoke execute on function public.gsheet_call_ok(text) from public, anon, authenticated;
grant execute on function public.gsheet_call_ok(text) to service_role;
revoke execute on function public.gsheet_may_trigger(uuid), public.gsheet_try_start(text), public.gsheet_seen_get(date),
                           public.gsheet_sync_mark(jsonb), public.gsheet_apply_clean(jsonb) from public, anon, authenticated;
grant execute on function public.gsheet_may_trigger(uuid), public.gsheet_try_start(text), public.gsheet_seen_get(date),
                          public.gsheet_sync_mark(jsonb), public.gsheet_apply_clean(jsonb) to service_role;

-- 6) 보관 · 예약 작업 -------------------------------------------------------------
create or replace function private.gsheet_purge()
returns void language plpgsql security definer set search_path = '' as $f$
begin
  delete from public.sync_runs where at < now() - interval '1 year';
  delete from private.gsheet_seen where date < (now() at time zone 'Asia/Seoul')::date - 7;
end $f$;
revoke execute on function private.gsheet_purge() from public, anon, authenticated;

do $c$
begin
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname in ('gsheet-clean', 'gsheet-purge');
  perform cron.schedule('gsheet-clean', '*/5 * * * *', $j$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'gsheet_sync_url'),
      headers := jsonb_build_object('Content-Type', 'application/json',
                   'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'gsheet_sync_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000)
  $j$);
  perform cron.schedule('gsheet-purge', '40 19 * * *', $j$ select private.gsheet_purge() $j$);   -- 매일 04:40 KST(0028 guest_purge 04:10 · 0039 biz_audit_purge 04:20 · 0039 staff_purge 04:30과 겹치지 않게)
end $c$;
