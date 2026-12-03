-- 0022 되돌리기: 직원 조건을 0019 상태(OPS에서 직접 적은 자기 기록만)로. 데이터는 지우지 않는다
-- (되돌리면 직원이 올린 나이트 오딧 파일의 기록은 그 직원에게 다시 보이지 않고, 관리자 화면에는 그대로 남는다)
drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text))
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
