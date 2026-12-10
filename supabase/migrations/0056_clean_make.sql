-- 0056 내일 청소표 자동 생성(대표 지시 · 답 2026-12-10, 질문 162 = 가 · 165~168 · 170 = 가). 설계: docs/내일청소표-자동생성-설계.md
--   승인 범위(설계 11-0, Ops 해석): 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--   1) public.clean_make — 날짜마다 한 줄: 요청(버튼) · 자동(03시) · 결과(만듦 / 보류 / 다시 시도). 손님 정보 없음.
--   2) public.clean_room_ref — 방마다 청소표 청소기준 · UH기준 숫자(청소표 연동이 매일 읽어 저장) · 고정 메모(결정 167 = 가, 키핑 부서장 관리)
--   3) public.clean_make_request(p_date) — [내일 청소표 만들기] 버튼. 서버가 다시 판정: OWNER · 프론트 부서장 언제나, 프론트 개인 계정은 야간(설정 nightStart ~ dayStart)만.
--      공용 PIN 계정은 막음(누가 만들었는지 남아야 함). 대상 날짜 = (한국 시각 − 주간 시작)의 날짜 + 1일만.
--   4) public.clean_memo_set(p_room, p_text) — 고정 메모(키핑 부서장 · OWNER). 전화번호 꼴 숫자는 가림.
--   5) public.gsheet_make_mark(p) · public.gsheet_ref_put(p) — 서버 함수(gsheet-sync) 전용(service_role만)
--   감사 기록(0039): 두 표 모두 등록. 되돌리기: 만든 파일은 구글 파일이라 OPS가 지우지 않는다(결정 35 · 61 "OPS 밖으로 나간 것").

create table if not exists public.clean_make (
  branch_id  text not null default 'SEOCHO' references public.branches(id),
  date       date not null,
  status     text not null check (status in ('wait', 'retry', 'made', 'held')),
  auto       boolean not null default false,                                  -- true = 03시 자동(요청한 사람 없음)
  req_by     uuid,
  req_name   text check (length(req_name) <= 40),
  req_at     timestamptz not null default now(),
  tries      int not null default 0 check (tries between 0 and 1000),
  code       text check (length(code) <= 20),                                  -- 보류 · 다시 시도 이유 종류(stale · hold · exists · norooms · gperm · gapi …)
  msg        text check (length(msg) <= 300),
  file_name  text check (length(file_name) <= 100),
  rows_main  int check (rows_main between 0 and 2000),
  rows_annex int check (rows_annex between 0 and 2000),
  resv_at    timestamptz,                                                      -- 만들 때 기준으로 쓴 예약표 반영 시각(파일 맨 위 안내와 같은 값)
  done_at    timestamptz,
  seen_by    uuid,                                                             -- 아침 확인(키핑 · 프론트 부서장 [확인했습니다])
  seen_at    timestamptz,
  primary key (branch_id, date)
);
alter table public.clean_make enable row level security;

create table if not exists public.clean_room_ref (
  branch_id  text not null default 'SEOCHO' references public.branches(id),
  room_id    text not null check (length(room_id) <= 40),
  c          int check (c between -100000 and 100000),                         -- 청소표 C열 청소기준(본관)
  u          int check (u between -100000 and 100000),                         -- 청소표 UH기준
  ref_at     timestamptz,                                                      -- 청소표 연동이 마지막으로 읽은 시각
  full_ok    date,                                                             -- 청소표에서 전체재실 + 완료 칸이 찍힌 마지막 날짜(결정 177 = 다: 전날 전체재실인데 이 날짜가 전날이 아니면 넘김)
  fixed_memo text check (length(fixed_memo) <= 300),                           -- 고정 메모(새 청소표 메모 칸에 이어 씀)
  memo_by    uuid,
  memo_at    timestamptz,
  primary key (branch_id, room_id)
);
alter table public.clean_room_ref enable row level security;

-- 읽기: 같은 지점의 프론트 · 관리 · 키핑(손님 정보 없음). 쓰기는 아래 함수로만
create or replace function private.clean_make_reader() returns boolean
language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  return a is not null and (coalesce((a ->> 'owner')::boolean, false) or (a ->> 'dept') in ('FO', 'HK'));
end $f$;
revoke execute on function private.clean_make_reader() from public, anon;
grant execute on function private.clean_make_reader() to authenticated;

drop policy if exists "clean make read" on public.clean_make;
create policy "clean make read" on public.clean_make for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.clean_make_reader()));
drop policy if exists "clean ref read" on public.clean_room_ref;
create policy "clean ref read" on public.clean_room_ref for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.clean_make_reader()));
revoke all on table public.clean_make, public.clean_room_ref from public, anon, authenticated;
grant select on table public.clean_make, public.clean_room_ref to authenticated;
grant select, insert, update on table public.clean_make, public.clean_room_ref to service_role;

-- 한국 시각 · 설정(settings 문서의 dayStart · nightStart — 화면 설정과 한 곳, 원칙 4)
create or replace function private.clean_make_clock()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare s jsonb; ds text; ns text; now_k timestamp := now() at time zone 'Asia/Seoul'; dm int; nm int; cur int;
begin
  select data into s from public.ops_docs where col = 'settings' and id = 'main';
  ds := coalesce(nullif(s ->> 'dayStart', ''), '07:00'); ns := coalesce(nullif(s ->> 'nightStart', ''), '22:00');
  if ds !~ '^\d{2}:\d{2}$' then ds := '07:00'; end if;
  if ns !~ '^\d{2}:\d{2}$' then ns := '22:00'; end if;
  dm := split_part(ds, ':', 1)::int * 60 + split_part(ds, ':', 2)::int;
  nm := split_part(ns, ':', 1)::int * 60 + split_part(ns, ':', 2)::int;
  cur := extract(hour from now_k)::int * 60 + extract(minute from now_k)::int;
  return jsonb_build_object(
    'target', ((now_k - make_interval(mins => dm))::date + 1)::text,                              -- clean-make-core targetDate와 같음(주간 시작 07:00이면 −7시간)
    'night', case when nm > dm then (cur >= nm or cur < dm) else (cur >= nm and cur < dm) end);
end $f$;
revoke execute on function private.clean_make_clock() from public, anon, authenticated;

-- [내일 청소표 만들기] 버튼
create or replace function public.clean_make_request(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); clk jsonb := private.clean_make_clock(); br text := private.fb_branch();
        code text; own boolean; head boolean; r public.clean_make;
begin
  if a is null or br is null then raise exception '로그인이 필요합니다' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then raise exception '공용 계정으로는 만들 수 없습니다 — 개인 계정으로 로그인하세요' using errcode = '42501'; end if;
  select dp.code into code from public.profiles pr left join public.departments dp on dp.id = pr.dept_id where pr.user_id = auth.uid() and pr.active;
  own := coalesce((a ->> 'owner')::boolean, false); head := coalesce((a ->> 'head')::boolean, false);
  if not (own or (code = 'FO' and (head or (clk ->> 'night')::boolean))) then
    raise exception '내일 청소표는 야간 프론트(야간 시간) · 프론트 부서장 · OWNER만 만들 수 있습니다' using errcode = '42501';
  end if;
  if p_date is null or p_date::text <> clk ->> 'target' then raise exception '만들 수 있는 날짜는 %입니다', clk ->> 'target' using errcode = '22023'; end if;
  select * into r from public.clean_make where branch_id = br and date = p_date for update;
  if found then
    if r.status = 'made' then raise exception '이미 만들었습니다(%)', coalesce(r.file_name, '') using errcode = '22023'; end if;
    if r.status in ('wait', 'retry') then return jsonb_build_object('status', r.status, 'date', p_date); end if;
    update public.clean_make set status = 'wait', auto = false, req_by = auth.uid(), req_name = left(a ->> 'name', 40), req_at = now(), code = null, msg = null
     where branch_id = br and date = p_date;                                                       -- 보류(held) 뒤 사람이 확인하고 다시 누름
  else
    insert into public.clean_make (branch_id, date, status, auto, req_by, req_name) values (br, p_date, 'wait', false, auth.uid(), left(a ->> 'name', 40));
  end if;
  return jsonb_build_object('status', 'wait', 'date', p_date);
end $f$;
revoke execute on function public.clean_make_request(date) from public, anon;
grant execute on function public.clean_make_request(date) to authenticated;

-- 아침 확인(키핑 · 프론트 부서장 · OWNER): "새벽 3시에 자동으로 만든 청소표입니다 — 확인하세요" [확인했습니다]
create or replace function public.clean_make_seen(p_date date)
returns void language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or (coalesce((a ->> 'head')::boolean, false) and (a ->> 'dept') in ('FO', 'HK'))) then
    raise exception '부서장 · OWNER만 확인할 수 있습니다' using errcode = '42501';
  end if;
  update public.clean_make set seen_by = auth.uid(), seen_at = now() where branch_id = private.fb_branch() and date = p_date and seen_at is null;
end $f$;
revoke execute on function public.clean_make_seen(date) from public, anon;
grant execute on function public.clean_make_seen(date) to authenticated;

-- 고정 메모(결정 167 = 가): 키핑 부서장 · OWNER. 전화번호 꼴 숫자는 가린다. 빈 글 = 지움
create or replace function public.clean_memo_set(p_room text, p_text text)
returns void language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); t text := left(btrim(coalesce(p_text, '')), 300); br text := private.fb_branch();
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or (coalesce((a ->> 'head')::boolean, false) and a ->> 'dept' = 'HK')) then
    raise exception '고정 메모는 키핑 부서장 · OWNER만 고칠 수 있습니다' using errcode = '42501';
  end if;
  if p_room is null or length(p_room) > 40 or p_room !~ '^[A-Za-z0-9_]+-[A-Za-z0-9]+$' then raise exception '객실 번호 모양' using errcode = '22023'; end if;
  t := regexp_replace(t, '\d{2,4}[-. ]?\d{3,4}[-. ]?\d{4}', '[번호]', 'g');
  insert into public.clean_room_ref (branch_id, room_id, fixed_memo, memo_by, memo_at) values (br, p_room, nullif(t, ''), auth.uid(), now())
  on conflict (branch_id, room_id) do update set fixed_memo = excluded.fixed_memo, memo_by = excluded.memo_by, memo_at = excluded.memo_at;
end $f$;
revoke execute on function public.clean_memo_set(text, text) from public, anon;
grant execute on function public.clean_memo_set(text, text) to authenticated;

-- 서버 함수(gsheet-sync) 전용: 만들기 상태 기록. p = { date, status, auto?, code?, msg?, file?, main?, annex?, resv_at? }
create or replace function public.gsheet_make_mark(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare d date := (p ->> 'date')::date; st text := p ->> 'status';
begin
  if d is null or st not in ('retry', 'made', 'held') then raise exception '상태 모양' using errcode = '22023'; end if;
  insert into public.clean_make (branch_id, date, status, auto, tries, code, msg, file_name, rows_main, rows_annex, resv_at, done_at)
  values ('SEOCHO', d, st, coalesce((p ->> 'auto')::boolean, true), 1, left(p ->> 'code', 20), left(p ->> 'msg', 300), left(p ->> 'file', 100),
          (p ->> 'main')::int, (p ->> 'annex')::int, (p ->> 'resv_at')::timestamptz, case when st = 'made' then now() end)
  on conflict (branch_id, date) do update set
    status = excluded.status, tries = public.clean_make.tries + 1, code = excluded.code, msg = excluded.msg,
    file_name = coalesce(excluded.file_name, public.clean_make.file_name), rows_main = coalesce(excluded.rows_main, public.clean_make.rows_main),
    rows_annex = coalesce(excluded.rows_annex, public.clean_make.rows_annex), resv_at = coalesce(excluded.resv_at, public.clean_make.resv_at),
    done_at = coalesce(excluded.done_at, public.clean_make.done_at)
  where public.clean_make.status <> 'made';                                                         -- 만든 뒤에는 바꾸지 않음(한 날짜 한 번)
end $f$;

-- 서버 함수(gsheet-sync) 전용: 청소표 연동이 읽은 방별 청소기준 · UH기준 · 전체재실 완료 날짜. p = { date, rooms: { 객실 id: { c, u, ok } } } — ok = 그 날짜 청소표에서 전체재실 + 완료
create or replace function public.gsheet_ref_put(p jsonb)
returns int language plpgsql security definer set search_path = '' as $f$
declare k text; v jsonb; n int := 0; d date := case when p ->> 'date' ~ '^\d{4}-\d{2}-\d{2}$' then (p ->> 'date')::date end;
begin
  if jsonb_typeof(p -> 'rooms') <> 'object' then return 0; end if;
  for k, v in select * from jsonb_each(p -> 'rooms') loop
    if length(k) > 40 or k !~ '^[A-Za-z0-9_]+-[A-Za-z0-9]+$' then continue; end if;
    insert into public.clean_room_ref (branch_id, room_id, c, u, ref_at, full_ok)
    values ('SEOCHO', k, case when v ->> 'c' ~ '^-?\d{1,6}$' then (v ->> 'c')::int end, case when v ->> 'u' ~ '^-?\d{1,6}$' then (v ->> 'u')::int end, now(),
            case when (v ->> 'ok') = 'true' then d end)
    on conflict (branch_id, room_id) do update set c = excluded.c, u = excluded.u, ref_at = excluded.ref_at,
      full_ok = greatest(public.clean_room_ref.full_ok, excluded.full_ok)
    where public.clean_room_ref.c is distinct from excluded.c or public.clean_room_ref.u is distinct from excluded.u
       or (excluded.full_ok is not null and public.clean_room_ref.full_ok is distinct from greatest(public.clean_room_ref.full_ok, excluded.full_ok));   -- 같은 값이면 쓰지 않음(감사 기록이 쌓이지 않게)   -- 같은 값이면 쓰지 않음(감사 기록이 5분마다 쌓이지 않게)
    n := n + 1;
  end loop;
  return n;
end $f$;
revoke execute on function public.gsheet_make_mark(jsonb), public.gsheet_ref_put(jsonb) from public, anon, authenticated;
grant execute on function public.gsheet_make_mark(jsonb), public.gsheet_ref_put(jsonb) to service_role;

select private.audit_attach('public.clean_make', '내일 청소표', array['FO', 'HK']);
select private.audit_attach('public.clean_room_ref', '청소표 기준(방)', array['HK'], 'room_id');

