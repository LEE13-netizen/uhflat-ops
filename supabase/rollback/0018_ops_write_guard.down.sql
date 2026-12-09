-- 0018 되돌리기: 트리거와 새 함수를 지우고, 바꾼 함수 3개를 0007·0014 때 정의(0017 야간 기록 규칙은 이 함수들을 바꾸지 않음)로 돌린다. 데이터는 건드리지 않는다.
drop trigger if exists ops_docs_guard on public.ops_docs;
drop function if exists private.ops_guard();
drop function if exists private.ops_actor();

create or replace function private.fb_branch()
returns text language sql stable security definer set search_path = '' as $f$
  select coalesce(
    (select p.branch_id from public.profiles p where p.user_id = (select auth.uid()) and p.active),
    case when (select auth.jwt() -> 'app_metadata' ->> 'dept') in ('FO','HK','FM','MG') then 'SEOCHO' end)
$f$;

create or replace function private.fb_owner()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select p.role::text = 'super_admin' from public.profiles p where p.user_id = (select auth.uid()) and p.active), false)
      or coalesce((select auth.jwt() -> 'app_metadata' ->> 'owner') = 'true', false)
$f$;

create or replace function private.na_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.fb_owner()), false)
      or coalesce((select auth.jwt() -> 'app_metadata' ->> 'dept') = 'MG', false)
      or exists (
        select 1 from public.profiles p join public.departments d on d.id = p.dept_id
         where p.user_id = (select auth.uid()) and p.active and d.code = 'MG')
$f$;
