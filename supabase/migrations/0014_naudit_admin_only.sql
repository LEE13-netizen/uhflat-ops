-- 나이트 오딧 특이사항(naIssue)·받은 파일 기록(naImport): SYSTEM OWNER와 관리자(MG) 계정만 읽고 쓴다.
-- ops_docs는 같은 지점 직원 누구나 읽을 수 있어서, 이 두 칸만 제한 정책(restrictive)으로 막는다.
-- 다른 칸(col)은 지금 규칙 그대로. 지우기는 0009 규칙(SYSTEM OWNER만)이 이미 막는다.
-- MG 포함: 개인 계정의 부서가 관리자(MG)이거나, 부서 공용 '관리' 계정(app_metadata.dept = MG).

create or replace function private.na_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.fb_owner()), false)
      or coalesce((select auth.jwt() -> 'app_metadata' ->> 'dept') = 'MG', false)
      or exists (
        select 1 from public.profiles p join public.departments d on d.id = p.dept_id
         where p.user_id = (select auth.uid()) and p.active and d.code = 'MG')
$$;
revoke execute on function private.na_ok() from public, anon;
grant execute on function private.na_ok() to authenticated;

drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport') or (select private.na_ok()));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport') or (select private.na_ok()));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport') or (select private.na_ok()))
  with check (col not in ('naIssue', 'naImport') or (select private.na_ok()));
