-- 0033 정산 표(NIGHT AUDIT 통합·재설계) — docs/정산엔진-재설계.md 4-3 확정안 (2026-12-06 대표 승인, 시험 DB 먼저. 합치기 · 운영 적용은 다시 대표 확인 뒤)
--
-- 새 표 7개. 모두 "기본 = 아무도 못 봄"이고 아래 정책이 허락한 사람만. 지점(branch_id) · 작성자 · 시각은 서버가 채운다(화면 값을 믿지 않음).
--   권한 이름(새 인증을 만들지 않고 기존 판정을 쓴다)
--     결과 = private.settle_result_ok() : 프론트 전원(일반 · 책임자 · 부서장, 관리 부서 일반 계정 포함) + OWNER   (0027 tpl_read_ok와 같은 판정)
--     상세 = private.settle_detail_ok() : private.na_err_ok() (OWNER · 관리 부서 · 프론트 부서장 · 책임자, 0024 · 0025)
--     관리 = private.settle_manage_ok() : private.na_ok() (OWNER · 관리 부서 부서장 · 공용 관리 계정(스위치 켜짐), 0016 · 0019)
--   키핑 · 시설 · 익명 = 모두 못 봄
-- 표
--   settle_files       파일 지문(해시 · 이름 · 행 수 · 합계 · 올린 사람 · 시각). 원본 파일은 저장하지 않는다(대표 결정 ①)
--   settle_runs        정산 실행. 멱등 키 unique(지점, 종류, 영업일 · 월, 파일 해시 묶음) — 같은 파일을 다시 올려도 새 실행이 생기지 않는다
--   settle_results     실행 요약(채널별 합계 · 건수). 예약번호 · 이름 칸 없음
--   settle_issues      특이사항. 예약번호는 뒤 4자리만, 글 칸에 긴 숫자 · 전화 모양은 거절. 판(version)이 같을 때만 고침(동시 수정 막기)
--   settle_issue_log   특이사항 이력(서버 트리거만 넣음, 고치기 · 지우기 없음)
--   settle_month_close 월 마감(차수). 마감된 달의 특이사항은 관리만 고침
--   settle_config(_log) 기준값(익스피디아 82% 등) 한 곳 + 바꾼 기록
-- 함께 바꾸는 것(대표 결정 9): OPS 월 매출 salesMonth · 정산 마감 salesClose 읽기를 na_ok → na_err_ok로 넓힌다(프론트 책임자 · 부서장 추가). 쓰기는 그대로 na_ok
-- 되돌리기: supabase/rollback/0033_settle_tables.down.sql

-- 1) 누구인가 --------------------------------------------------------------------
create or replace function private.settle_result_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  return a is not null and (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' = 'FO');
end $f$;
create or replace function private.settle_detail_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.na_err_ok()), false)
$f$;
create or replace function private.settle_manage_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.na_ok()), false)
$f$;
-- 종류별 읽기: 월 정산 = 상세, 그 밖(일일 · 청소 · DB 변환 · 플랫폼 · 예약표) = 결과
create or replace function private.settle_kind_ok(p_kind text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when p_kind = 'month' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end
$f$;
revoke execute on function private.settle_result_ok(), private.settle_detail_ok(), private.settle_manage_ok(), private.settle_kind_ok(text) from public, anon;
grant execute on function private.settle_result_ok(), private.settle_detail_ok(), private.settle_manage_ok(), private.settle_kind_ok(text) to authenticated;

-- 2) 표 --------------------------------------------------------------------------
create table if not exists public.settle_files (
  branch_id text not null references public.branches(id),
  kind text not null check (kind in ('daily', 'clean', 'sdb', 'month', 'platform', 'sheet')),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  name text not null check (length(name) between 1 and 200),
  rows integer not null default 0 check (rows >= 0),
  total bigint,
  uploaded_by uuid,
  uploaded_at timestamptz not null default now(),
  primary key (branch_id, kind, sha256)
);
create table if not exists public.settle_runs (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  kind text not null check (kind in ('daily', 'clean', 'sdb', 'month')),
  period text not null check (period ~ '^\d{4}-\d{2}(-\d{2})?$'),
  files_key text not null check (files_key ~ '^[0-9a-f]{64}$'),
  engine_ver text not null check (length(engine_ver) between 1 and 40),
  status text not null check (status in ('정상 완료', '불일치 있음', '오류', '확인 대기')),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (branch_id, kind, period, files_key)
);
create table if not exists public.settle_results (
  run_id uuid not null references public.settle_runs(id) on delete cascade,
  channel text not null check (length(channel) between 1 and 60),
  sheet_total bigint not null default 0,
  platform_total bigint not null default 0,
  diff bigint not null default 0,
  n_all integer not null default 0, n_ok integer not null default 0, n_mismatch integer not null default 0,
  n_missing integer not null default 0, n_dup integer not null default 0,
  primary key (run_id, channel)
);
create table if not exists public.settle_issues (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  occurred_on date not null,
  kind text not null check (kind in ('daily', 'clean', 'sdb', 'month')),
  res_last4 text check (res_last4 ~ '^[A-Za-z0-9]{1,4}$'),
  room text check (room ~ '^[0-9A-Za-z가-힣 \-]{1,20}$'),
  amount_before bigint,
  amount_after bigint,
  cause text not null check (length(cause) between 1 and 500),
  action text check (length(action) <= 500),
  owner_uid uuid,
  status text not null default '미처리' check (status in ('미처리', '처리')),
  evidence_note text check (length(evidence_note) <= 500),
  evidence_sha256 text check (evidence_sha256 ~ '^[0-9a-f]{64}$'),
  period text not null,
  run_id uuid references public.settle_runs(id) on delete set null,
  version integer not null default 1,
  created_by uuid, created_at timestamptz not null default now(),
  updated_by uuid, updated_at timestamptz not null default now()
);
create index if not exists settle_issues_period on public.settle_issues (branch_id, period, occurred_on);
create table if not exists public.settle_issue_log (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.settle_issues(id) on delete cascade,
  branch_id text not null,
  at timestamptz not null default now(),
  by_uid uuid,
  field text not null,
  before text,
  after text
);
create index if not exists settle_issue_log_issue on public.settle_issue_log (issue_id, at);
create table if not exists public.settle_month_close (
  branch_id text not null references public.branches(id),
  ym text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  round integer not null check (round >= 0),
  totals jsonb not null default '{}'::jsonb check (jsonb_typeof(totals) = 'object'),
  open_issues integer not null default 0,
  closed_by uuid,
  closed_at timestamptz not null default now(),
  primary key (branch_id, ym, round)
);
create table if not exists public.settle_config (
  branch_id text not null references public.branches(id),
  key text not null check (key in ('expedia_rate', 'tolerance')),
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (branch_id, key),
  constraint settle_config_value check (
    (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
    or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000))
);
create table if not exists public.settle_config_log (
  id bigint generated always as identity primary key,
  branch_id text not null,
  key text not null,
  before jsonb,
  after jsonb,
  by_uid uuid,
  at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['settle_files', 'settle_runs', 'settle_results', 'settle_issues', 'settle_issue_log', 'settle_month_close', 'settle_config', 'settle_config_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;
grant select, insert on public.settle_files, public.settle_runs, public.settle_results, public.settle_month_close to authenticated;
grant delete on public.settle_files, public.settle_runs, public.settle_month_close to authenticated;
grant select, insert, update on public.settle_issues, public.settle_config to authenticated;
grant select on public.settle_issue_log, public.settle_config_log to authenticated;

-- 3) 저장 직전 검사 · 채우기 --------------------------------------------------------
-- 지점 · 작성자 · 시각은 서버가 채움(공통)
create or replace function private.settle_stamp()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  if tg_op = 'INSERT' then
    if tg_table_name <> 'settle_results' then
      new.branch_id := private.fb_branch();
      if new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
    end if;
    if tg_table_name = 'settle_files' then new.uploaded_by := auth.uid(); new.uploaded_at := now();
    elsif tg_table_name = 'settle_runs' then new.created_by := auth.uid(); new.created_at := now();
    elsif tg_table_name = 'settle_month_close' then new.closed_by := auth.uid(); new.closed_at := now();
    elsif tg_table_name = 'settle_config' then new.updated_by := auth.uid(); new.updated_at := now();
    end if;
  elsif tg_table_name = 'settle_config' then
    if new.branch_id is distinct from old.branch_id or new.key is distinct from old.key then
      raise exception '기준값의 지점 · 이름은 바꿀 수 없습니다' using errcode = '42501';
    end if;
    new.updated_by := auth.uid(); new.updated_at := now();
  end if;
  return new;
end $f$;
revoke execute on function private.settle_stamp() from public, anon;
do $$
declare t text;
begin
  foreach t in array array['settle_files', 'settle_runs', 'settle_results', 'settle_month_close', 'settle_config'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_stamp', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function private.settle_stamp()', t || '_stamp', t);
  end loop;
end $$;

-- 특이사항: 원문 개인정보 거절 · 기간(period)은 발생일로 · 판(version) 맞을 때만 고침 · 마감된 달은 관리만 · 바뀐 칸은 이력으로
create or replace function private.settle_issue_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  f text; o text; n text; run text;
begin
  if auth.uid() is null then return new; end if;
  -- 원문 개인정보 거절: 숫자 · 띄어쓰기 · 하이픈 · 괄호 · 점으로 이어진 덩어리에 숫자가 9개 이상(예약번호 전체 · 전화 · 카드). 날짜(2026-12-01)와 쉼표 금액(1,234,567)은 괜찮다
  foreach f in array array['cause', 'action', 'evidence_note', 'room'] loop
    n := to_jsonb(new) ->> f;
    if n is null then continue; end if;
    for run in select m[1] from regexp_matches(regexp_replace(n, '\d{4}-\d{2}-\d{2}', ' ', 'g'), '(\+?\d[\d \-().]*\d)', 'g') as m loop
      if length(regexp_replace(run, '\D', '', 'g')) >= 9 then
        raise exception '특이사항 "%" 칸에 예약번호 전체 · 전화번호 같은 긴 숫자를 적을 수 없습니다(예약번호는 뒤 4자리 칸에)', f using errcode = '22023';
      end if;
    end loop;
  end loop;
  new.period := to_char(new.occurred_on, 'YYYY-MM');
  new.updated_by := auth.uid(); new.updated_at := now();
  if tg_op = 'INSERT' then
    new.branch_id := private.fb_branch();
    if new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
    new.created_by := auth.uid(); new.created_at := now(); new.version := 1;
    if exists (select 1 from public.settle_month_close c where c.branch_id = new.branch_id and c.ym = new.period) and not private.settle_manage_ok() then
      raise exception '%은(는) 마감된 달입니다. 관리자만 특이사항을 넣거나 고칠 수 있습니다', new.period using errcode = '42501';
    end if;
    return new;
  end if;
  -- 고칠 때
  if new.id <> old.id or new.branch_id <> old.branch_id or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
    raise exception '특이사항의 번호 · 지점 · 작성자는 바꿀 수 없습니다' using errcode = '42501';
  end if;
  if new.version is distinct from old.version then
    raise exception '다른 사람이 먼저 고쳤습니다 — 새로 불러와 다시 고치세요' using errcode = '40001';
  end if;
  if exists (select 1 from public.settle_month_close c where c.branch_id = old.branch_id and c.ym in (old.period, new.period)) and not private.settle_manage_ok() then
    raise exception '마감된 달의 특이사항은 관리자만 고칠 수 있습니다' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  foreach f in array array['occurred_on', 'kind', 'res_last4', 'room', 'amount_before', 'amount_after', 'cause', 'action', 'owner_uid', 'status', 'evidence_note', 'evidence_sha256', 'run_id'] loop
    o := to_jsonb(old) ->> f; n := to_jsonb(new) ->> f;
    if o is distinct from n then
      insert into public.settle_issue_log (issue_id, branch_id, by_uid, field, before, after) values (new.id, new.branch_id, auth.uid(), f, o, n);
    end if;
  end loop;
  return new;
end $f$;
revoke execute on function private.settle_issue_guard() from public, anon;
drop trigger if exists settle_issues_guard on public.settle_issues;
create trigger settle_issues_guard before insert or update on public.settle_issues for each row execute function private.settle_issue_guard();

-- 기준값 바꾼 기록
create or replace function private.settle_config_log()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  insert into public.settle_config_log (branch_id, key, before, after, by_uid)
  values (new.branch_id, new.key, case when tg_op = 'UPDATE' then old.value end, new.value, auth.uid());
  return new;
end $f$;
revoke execute on function private.settle_config_log() from public, anon;
drop trigger if exists settle_config_logger on public.settle_config;
create trigger settle_config_logger after insert or update on public.settle_config for each row execute function private.settle_config_log();

-- 4) 정책(허락만. 이 밖은 모두 거절) ------------------------------------------------
drop policy if exists "settle files read" on public.settle_files;
drop policy if exists "settle files insert" on public.settle_files;
drop policy if exists "settle files delete" on public.settle_files;
create policy "settle files read" on public.settle_files for select to authenticated
  using (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle files insert" on public.settle_files for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle files delete" on public.settle_files for delete to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.fb_owner()));

drop policy if exists "settle runs read" on public.settle_runs;
drop policy if exists "settle runs insert" on public.settle_runs;
drop policy if exists "settle runs delete" on public.settle_runs;
create policy "settle runs read" on public.settle_runs for select to authenticated
  using (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle runs insert" on public.settle_runs for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle runs delete" on public.settle_runs for delete to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.fb_owner()));

drop policy if exists "settle results read" on public.settle_results;
drop policy if exists "settle results insert" on public.settle_results;
create policy "settle results read" on public.settle_results for select to authenticated
  using (exists (select 1 from public.settle_runs r where r.id = run_id));            -- 실행을 볼 수 있으면(실행 표의 읽기 정책이 그대로 걸림)
create policy "settle results insert" on public.settle_results for insert to authenticated
  with check (exists (select 1 from public.settle_runs r where r.id = run_id and r.created_by = (select auth.uid())));   -- 내가 만든 실행에만

drop policy if exists "settle issues read" on public.settle_issues;
drop policy if exists "settle issues insert" on public.settle_issues;
drop policy if exists "settle issues update" on public.settle_issues;
create policy "settle issues read" on public.settle_issues for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle issues insert" on public.settle_issues for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle issues update" on public.settle_issues for update to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()))
  with check (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));

drop policy if exists "settle issue log read" on public.settle_issue_log;
create policy "settle issue log read" on public.settle_issue_log for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));

drop policy if exists "settle close read" on public.settle_month_close;
drop policy if exists "settle close insert" on public.settle_month_close;
drop policy if exists "settle close delete" on public.settle_month_close;
create policy "settle close read" on public.settle_month_close for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_detail_ok()));
create policy "settle close insert" on public.settle_month_close for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()));
create policy "settle close delete" on public.settle_month_close for delete to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.fb_owner()));

drop policy if exists "settle config read" on public.settle_config;
drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle config insert" on public.settle_config for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()))
  with check (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()));

drop policy if exists "settle config log read" on public.settle_config_log;
create policy "settle config log read" on public.settle_config_log for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_detail_ok()));

-- 5) OPS 월 매출 · 정산 마감 읽기 넓히기(대표 결정 9): 0023 정책에 "salesMonth · salesClose는 상세(na_err_ok)도 읽기"를 더함. 넣기 · 고치기는 그대로
drop policy if exists "ops na read" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team())))
    or (col in ('salesMonth', 'salesClose') and (select private.settle_detail_ok())));

-- 6) 기준값 처음 값(지점마다): 익스피디아 82%(대표 결정 2) · 허용차 0원(지금 na/ 기본)
insert into public.settle_config (branch_id, key, value)
select b.id, k.key, k.value from public.branches b cross join (values ('expedia_rate', '82'::jsonb), ('tolerance', '0'::jsonb)) k(key, value)
on conflict (branch_id, key) do nothing;
