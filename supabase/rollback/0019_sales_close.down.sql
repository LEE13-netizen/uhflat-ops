-- 0019 되돌리기: 정산 마감(salesClose) 규칙을 빼고 0017·0013 상태로. 데이터는 지우지 않는다(salesClose 줄은 남고, 같은 지점 직원이 읽을 수 있게 되므로 필요하면 먼저 지운다)
drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text))
  with check (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and data ->> 'dev' = 'ops' and data ->> 'uid' = (select auth.uid())::text));
drop policy if exists "ops guard history update" on public.ops_docs;
create policy "ops guard history update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('taskEvents', 'handoffs', 'handovers', 'duty', 'daySnap') or (select private.fb_owner()));
