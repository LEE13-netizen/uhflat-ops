-- 정산 마감(2026-12-03): salesClose = 마감한 때의 월 매출 합계를 차수(0차·1차·2차 …)별로 보관.
-- 1) 읽기·넣기: 월 매출(salesMonth)과 같이 SYSTEM OWNER·관리자(na_ok)만. 야간 기록(naIssue·naImport)의 "직원은 자기 기록만" 규칙(0017)은 그대로
-- 2) 추가만: 마감 기록은 고치지 못한다(고치기는 SYSTEM OWNER만). 지우기(마지막 마감 취소)는 0009 규칙대로 SYSTEM OWNER만
-- 정책만 바꾼다(표 구조·데이터 변경 없음). 되돌리기: supabase/rollback/0019_sales_close.down.sql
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

drop policy if exists "ops guard history update" on public.ops_docs;
create policy "ops guard history update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('taskEvents', 'handoffs', 'handovers', 'duty', 'daySnap', 'salesClose') or (select private.fb_owner()));
