-- 0042 되돌리기: 린넨 장부 · 세탁 대조 표와 판정 함수를 없애고, settle_config 규칙을 0043 판으로.
-- 기록을 잃지 않게 먼저 내보낸다(행이 있으면):
--   create table private.backup_linen_0042_log as select * from public.linen_log;
--   create table private.backup_linen_0042_laundry as select * from public.linen_laundry;
--   create table private.backup_settle_0042_config as select * from public.settle_config where key = 'laundry_prices';
--   delete from public.settle_config where key = 'laundry_prices';
-- 감사 기록(0039): 등록표에서 두 표를 지운다(트리거는 표와 함께 없어짐). 이미 쌓인 감사 기록(biz_audit)은 지우지 않는다(추가만 되는 기록).
delete from private.audit_tables where tbl in ('public.linen_log', 'public.linen_laundry');

-- 1) 표 · 트리거 · 함수
drop table if exists public.linen_laundry;
drop table if exists public.linen_log;
drop function if exists private.linen_laundry_guard();
drop function if exists private.linen_log_guard();
drop function if exists private.linen_ref_mine(uuid);
drop function if exists private.linen_no_long_digits(text, text);

-- 2) settle_config: 키 · 값 검사 · 판 형식 검사(0036 판) · 정책(읽기 = 0043 판, 쓰기 = 0036 판 — 0043은 쓰기를 바꾸지 않음)
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check check (key in ('expedia_rate', 'tolerance', 'clean_prices', 'clean_vendor'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
    (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
    or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000)
    or (key = 'clean_prices' and jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'hist') = 'array'
        and jsonb_array_length(value -> 'hist') <= 200 and octet_length(value::text) <= 65536)
    or (key = 'clean_vendor' and jsonb_typeof(value) = 'string' and length(value #>> '{}') between 1 and 40));
create or replace function private.settle_config_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare h jsonb;
begin
  if new.key = 'clean_prices' then
    for h in select * from jsonb_array_elements(new.value -> 'hist') loop
      if jsonb_typeof(h) <> 'object' or coalesce(h ->> 'from', '') !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(h -> 'prices') <> 'object' then
        raise exception '청소 단가 판 형식이 맞지 않습니다(적용 시작일 · 단가 표)' using errcode = '22023';
      end if;
    end loop;
  end if;
  return new;
end $f$;
revoke execute on function private.settle_config_guard() from public, anon;
drop policy if exists "settle config read" on public.settle_config;
drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key = 'expedia_rate' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end);
create policy "settle config insert" on public.settle_config for insert to authenticated
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))))
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))));

-- 3) 판정 함수(정책이 더는 쓰지 않으므로 마지막에)
drop function if exists private.linen_laundry_ok();
drop function if exists private.linen_read_all();
drop function if exists private.linen_review_ok();
drop function if exists private.linen_hk_personal();
