-- 0046 되돌리기: settle_config 읽기를 0043 판으로(키핑 부서장 읽기 · 세탁 단가 따로 판정 없앰) + 특이사항 읽기 · 넣기를 0036 판으로. 0042 되돌리기보다 먼저.
-- 키핑 부서장이 남긴 청소 특이사항 행은 지우지 않는다(상세 · 결과 등급이 계속 봄).
drop policy if exists "settle config read" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key = 'expedia_rate' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end);
drop policy if exists "settle issues read" on public.settle_issues;
drop policy if exists "settle issues insert" on public.settle_issues;
create policy "settle issues read" on public.settle_issues for select to authenticated
  using (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle issues insert" on public.settle_issues for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
drop function if exists private.settle_hk_ok();
