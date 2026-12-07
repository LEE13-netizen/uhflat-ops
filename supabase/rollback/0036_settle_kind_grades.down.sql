-- 0036 되돌리기: 종류별 판정 · 특이사항 정책 · 기준값 규칙을 0033 판으로. 청소 키 행이 있으면 먼저 내보내고 지운다:
--   create table private.backup_settle_0036_config as select * from public.settle_config where key in ('clean_prices', 'clean_vendor');
--   delete from public.settle_config where key in ('clean_prices', 'clean_vendor');
create or replace function private.settle_kind_ok(p_kind text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when p_kind = 'month' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end
$f$;
drop policy if exists "settle issues read" on public.settle_issues;
drop policy if exists "settle issues insert" on public.settle_issues;
drop policy if exists "settle issues update" on public.settle_issues;
create policy "settle issues read" on public.settle_issues for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle issues insert" on public.settle_issues for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle issues update" on public.settle_issues for update to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()))
  with check (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
drop policy if exists "settle issue log read" on public.settle_issue_log;
create policy "settle issue log read" on public.settle_issue_log for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
drop trigger if exists settle_config_guard on public.settle_config;
drop function if exists private.settle_config_guard();
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check check (key in ('expedia_rate', 'tolerance'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
    (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
    or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000));
drop policy if exists "settle config read" on public.settle_config;
drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
create policy "settle config insert" on public.settle_config for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()))
  with check (branch_id = (select private.fb_branch()) and (select private.settle_manage_ok()));
