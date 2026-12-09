-- 0043 되돌리기 = 0036 상태로(DB 명단 · 청소 정산 = 상세 등급, 청소 단가 · 업체 읽기 = 상세 등급). 자료는 건드리지 않는다
create or replace function private.settle_kind_ok(p_kind text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when p_kind in ('month', 'clean', 'sdb') then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end
$f$;
revoke execute on function private.settle_kind_ok(text) from public, anon;
grant execute on function private.settle_kind_ok(text) to authenticated;
drop policy if exists "settle config read" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key in ('clean_prices', 'clean_vendor') then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end);
