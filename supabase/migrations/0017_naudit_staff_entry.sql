-- 야간 기록을 직원이 OPS에서 직접 적는다(2026-12-02). 전에는 나이트 오딧에서 적어 파일로 보내고 관리자가 올렸다.
-- naIssue(기록)·naImport(야간 마감): 관리자(na_ok)는 지금처럼 전부 읽고 쓴다.
--   직원은 "자기가 OPS에서 적은 것"만 읽고 쓰고 고친다: data.dev = 'ops' 이고 data.uid = 내 계정.
--   다른 직원의 기록, 파일로 받은 기록, 금액 합계는 직원에게 보이지 않는다.
-- salesMonth(월 매출): 그대로 관리자만.
-- 정책만 바꾼다(데이터 변경 없음). 지우기는 0009 규칙(SYSTEM OWNER만)이 그대로 막는다.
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
