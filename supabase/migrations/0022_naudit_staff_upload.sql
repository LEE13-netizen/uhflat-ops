-- 야간 직원이 나이트 오딧 "OPS로 자료 전달" 파일을 직접 올린다(2026-12-03).
-- 전에는(0017) 직원이 읽고 쓸 수 있는 야간 기록이 "OPS에서 직접 적은 것(dev = 'ops')이면서 자기 계정 것"뿐이라, 나이트 오딧 파일(dev = 기기 번호)은 관리자만 올릴 수 있었다.
-- 바꾸는 것: naIssue · naImport에서 직원 조건을 "자기 계정 것(data.uid = 내 계정)"으로 넓힌다. dev 값은 따지지 않는다.
--   · 직원은 여전히 자기가 적거나 올린 기록만 읽고 고친다. 다른 직원이 올린 기록 · 관리자가 올린 기록(uid 없음)은 읽지도 고치지도 못한다(자기 것으로 바꾸지도 못함)
--   · 월 매출(salesMonth) · 정산 마감(salesClose)은 그대로 SYSTEM OWNER · 관리자만. 지우기(0009) · 이력 고치기 금지(0019)도 그대로
-- 정책만 바꾼다(표 구조·데이터 변경 없음). 되돌리기: supabase/rollback/0022_naudit_staff_upload.down.sql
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
