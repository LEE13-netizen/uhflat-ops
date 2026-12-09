-- 야간 파트는 야간 기록을 함께 본다(2026-12-03).
-- 전에는(0022) 직원이 읽고 고칠 수 있는 야간 기록이 "자기 계정 것"뿐이라, 개인 계정으로 근무를 바꿔 가며 서는 야간 프론트에서
--   · 앞 근무자가 적은 "아직 안 끝난 특이사항"(예: 환불 대기)을 다음 근무자가 보지도 끝내지도 못했고
--   · 나이트 오딧에서 고친 내용을 다른 사람이 다시 올리면 반영되지 않았다.
-- 바꾸는 것: 설정 "본관·신관 모두 보는 직원"(ops_docs settings/main 의 bothB = 계정 id 목록)에 켜진 "프론트 개인 계정"을 야간 파트로 보고,
--   naIssue · naImport 를 지점 안에서 함께 읽고 고치게 한다(자기 것 + 동료 것 + 관리자가 올린 것).
--   · 켜고 끄는 것은 부서장 · SYSTEM OWNER만(0018 저장 검사 — settings). 끄면 바로 자기 것만 보인다
--   · 프론트가 아닌 계정(하우스키핑 · 시설)은 켜져 있어도 해당 없음. 공용(부서) 계정도 해당 없음
--   · 월 매출(salesMonth) · 정산 마감(salesClose)은 그대로 SYSTEM OWNER · 관리자만. 지우기(0009) · 이력 고치기 금지(0019)도 그대로
-- 정책 3개와 확인 함수 1개만 바꾼다(표 구조 · 데이터 변경 없음). 되돌리기: supabase/rollback/0023_naudit_night_team.down.sql
create or replace function private.na_team()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'FO' then return false; end if;
  return exists (
    select 1 from public.ops_docs s
     where s.col = 'settings' and s.id = 'main' and s.branch_id = (select private.my_branch())
       and jsonb_typeof(s.data -> 'bothB') = 'array' and s.data -> 'bothB' ? (a ->> 'uid'));
end $f$;
revoke execute on function private.na_team() from public, anon;
grant execute on function private.na_team() to authenticated;

drop policy if exists "ops na read" on public.ops_docs;
drop policy if exists "ops na insert" on public.ops_docs;
drop policy if exists "ops na update" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team()))));
create policy "ops na insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team()))));
create policy "ops na update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team()))))
  with check (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team()))));
