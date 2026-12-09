-- 0033 되돌리기: 정산 표 7개와 규칙을 없애고, OPS 월 매출 · 정산 마감 읽기를 0023 판(na_ok만)으로 되돌린다
-- 주의: 표를 지우므로 정산 실행 · 결과 · 특이사항(+이력) · 월 마감 · 기준값이 사라진다. 되돌리기 전에 내보낸다:
--   create table private.backup_settle_0033_issues as select * from public.settle_issues; (다른 표도 같은 방식)
drop policy if exists "ops na read" on public.ops_docs;
create policy "ops na read" on public.ops_docs as restrictive for select to authenticated
  using (col not in ('naIssue', 'naImport', 'salesMonth', 'salesClose') or (select private.na_ok())
    or (col in ('naIssue', 'naImport') and (data ->> 'uid' = (select auth.uid())::text or (select private.na_team()))));
drop table if exists public.settle_config_log, public.settle_config, public.settle_month_close, public.settle_issue_log,
  public.settle_issues, public.settle_results, public.settle_runs, public.settle_files;
drop function if exists private.settle_stamp(), private.settle_issue_guard(), private.settle_config_log(),
  private.settle_kind_ok(text), private.settle_result_ok(), private.settle_detail_ok(), private.settle_manage_ok();
