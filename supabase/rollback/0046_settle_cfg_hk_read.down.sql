-- 0046 되돌리기: settle_config 읽기를 0043 판으로(키핑 부서장 읽기 · 세탁 단가 따로 판정 없앰). 0042 되돌리기보다 먼저.
drop policy if exists "settle config read" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key = 'expedia_rate' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end);
