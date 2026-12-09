-- (운영·시험 DB에는 2026-12-02에 이름 "0015_sales_admin_only"로 적용됨 — 같은 날 0015_signup_approval 다음. 저장소 번호만 0016으로 정리)
-- 월 매출(salesMonth, 2026-12-02): 예약표에서 계산한 달별 플랫폼 매출·기타 결제 합계. 0014와 같이 SYSTEM OWNER·관리자(MG)만 읽고 쓴다.
-- 금액 합계·칸 수·특이사항(호수·날짜·금액)만 저장하고 이름·연락처·예약번호·코멘트 원문은 저장하지 않지만, 매출은 경영 정보라 직원 전체 공개를 막는다.
drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok()));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok()));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok()))
  with check (col not in ('naIssue', 'naImport', 'salesMonth') or (select private.na_ok()));
