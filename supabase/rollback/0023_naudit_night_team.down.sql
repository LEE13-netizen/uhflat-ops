-- 0023 되돌리기: 야간 파트 공동 열람을 끄고 0022 상태(직원은 자기 계정 것만)로. 데이터는 지우지 않는다
-- (되돌리면 동료 · 관리자가 올린 기록은 직원에게 다시 보이지 않고, 관리자 화면에는 그대로 남는다. 설정의 "본관·신관 모두 보는 직원"은 건물 보기에만 쓰인다)
drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'uid' = (select auth.uid())::text))
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'uid' = (select auth.uid())::text));
drop function if exists private.na_team();
