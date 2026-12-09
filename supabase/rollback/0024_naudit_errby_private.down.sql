-- 0024 되돌리기: 기입 오류자를 다시 야간 기록(naIssue) 안으로. 값은 naErr에서 되옮긴 뒤 naErr 문서는 그대로 둔다(지우지 않음 — 필요하면 SYSTEM OWNER가 확인 후 정리)
-- 주의: 되돌리면 야간 파트 동료에게 기입 오류자가 다시 보인다(0023 상태). 화면 파일도 0024 이전 판으로 함께 되돌려야 한다
drop trigger if exists ops_docs_na_no_err on public.ops_docs;
drop function if exists private.na_issue_no_err();
update public.ops_docs i set data = i.data || jsonb_build_object('errBy', e.data ->> 'errBy')
  from public.ops_docs e
 where i.col = 'naIssue' and e.col = 'naErr' and e.id = i.id and coalesce(e.data ->> 'errBy', '') <> '';
drop policy if exists "ops naerr read" on public.ops_docs;
drop policy if exists "ops naerr insert" on public.ops_docs;
drop policy if exists "ops naerr update" on public.ops_docs;
-- 정책을 지우면 naErr는 지점 직원 누구나 읽을 수 있게 되므로, 남은 문서는 관리자급만 읽게 막아 둔다
create policy "ops naerr read" on public.ops_docs as restrictive for select to authenticated
  using (col <> 'naErr' or (select private.na_ok()));
drop function if exists private.na_err_mine(text);
drop function if exists private.na_err_ok();
