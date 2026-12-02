-- 2026-12-02 가입 신청 · 관리자 승인 + 부서 공용 PIN 스위치를 서버에서 실제로 적용
-- 1) 직원이 로그인 화면에서 부서를 고르고 이름 + PIN으로 가입 신청 → profiles.pending = true, active = false
--    (active = false 이므로 private.my_branch()가 비어 업무 데이터에 전혀 접근할 수 없다)
--    SYSTEM OWNER 또는 그 부서 부서장이 승인하면 active = true. 거절하면 계정을 지운다(서버 함수 staff-admin)
-- 2) app_settings.legacy_dept_login 을 끄면 부서 공용 계정(app_metadata.dept)의 업무 데이터 접근이 즉시 막힌다
--    (전에는 화면 설정값일 뿐이었다)

alter table public.profiles add column if not exists pending boolean not null default false;
alter table public.profiles add column if not exists approved_at timestamptz;
alter table public.profiles add column if not exists approved_by uuid;
create index if not exists profiles_pending on public.profiles (branch_id) where pending;

-- 공용 PIN 스위치(설정 행이 없으면 켜짐으로 본다 = 지금 동작 그대로)
create or replace function private.legacy_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.legacy_dept_login from public.app_settings s where s.branch_id = 'SEOCHO'), true)
$$;
revoke execute on function private.legacy_on() from public, anon;
grant execute on function private.legacy_on() to authenticated;

drop policy if exists "ops read for dept accounts" on public.ops_docs;
drop policy if exists "ops insert for dept accounts" on public.ops_docs;
drop policy if exists "ops update for dept accounts" on public.ops_docs;
drop policy if exists "ops delete for dept accounts" on public.ops_docs;
create policy "ops read for dept accounts" on public.ops_docs for select to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') and (select private.legacy_on()));
create policy "ops insert for dept accounts" on public.ops_docs for insert to authenticated
  with check ((select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') and (select private.legacy_on()));
create policy "ops update for dept accounts" on public.ops_docs for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') and (select private.legacy_on()))
  with check ((select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') and (select private.legacy_on()));
create policy "ops delete for dept accounts" on public.ops_docs for delete to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') and (select private.legacy_on()));

-- 로그인 화면(로그인 전)이 "부서 공용 PIN" 버튼을 보일지 알기 위한 값 하나. 다른 정보는 주지 않는다
create or replace function public.ops_login_cfg() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('legacy', coalesce((select s.legacy_dept_login from public.app_settings s where s.branch_id = 'SEOCHO'), true), 'signup', true)
$$;
revoke execute on function public.ops_login_cfg() from public;
grant execute on function public.ops_login_cfg() to anon, authenticated;
