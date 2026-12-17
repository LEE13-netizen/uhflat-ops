-- 0072 되돌리기 — 정산 연동 자료 표 · 함수 · 열쇠를 지우고 settle_config · 연동 상태 · 지우기 함수를 0071 상태로.
-- 주의: settle_sheet_month(연동 사본 — 원본은 예약표)와 뒤섞기 열쇠가 사라진다. 'plat_rules' 설정 줄도 지운다(설정 기록 settle_config_log는 남김).
drop function if exists public.settle_sheet_put(jsonb);
drop function if exists public.settle_sheet_srv(text, text, text);
drop function if exists public.settle_sheet_salt_srv(text);
drop function if exists public.settle_sheet_fail(jsonb);
drop function if exists public.settle_sheet_read(text);
drop function if exists public.settle_sheet_salt();
drop function if exists public.settle_sheet_checks(date);
drop function if exists private.settle_sheet_ok();
drop function if exists private.settle_salt_of(text);
drop table if exists public.settle_sheet_month;
drop table if exists private.settle_salt;

delete from public.sync_runs where source = 'settle';
delete from public.sync_state where source = 'settle';
alter table public.sync_state drop constraint if exists sync_state_source;
alter table public.sync_state add constraint sync_state_source check (source in ('clean', 'resv'));
alter table public.sync_runs drop constraint if exists sync_runs_source;
alter table public.sync_runs add constraint sync_runs_source check (source in ('clean', 'resv'));

delete from public.settle_config where key = 'plat_rules';
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check
  check (key in ('expedia_rate', 'tolerance', 'clean_prices', 'clean_vendor', 'laundry_prices'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
  (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
  or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000)
  or (key in ('clean_prices', 'laundry_prices') and jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'hist') = 'array'
      and jsonb_array_length(value -> 'hist') <= 200 and octet_length(value::text) <= 65536)
  or (key = 'clean_vendor' and jsonb_typeof(value) = 'string' and length(value #>> '{}') between 1 and 40));

create or replace function private.settle_config_guard()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare h jsonb; k text;
begin
  if new.key in ('clean_prices', 'laundry_prices') then
    for h in select * from jsonb_array_elements(new.value -> 'hist') loop
      if jsonb_typeof(h) <> 'object' or coalesce(h ->> 'from', '') !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(h -> 'prices') <> 'object' then
        raise exception '단가 판 형식이 맞지 않습니다(적용 시작일 · 단가 표)' using errcode = '22023';
      end if;
      if new.key = 'laundry_prices' then
        for k in select jsonb_object_keys(h -> 'prices') loop
          if k not in ('large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc', 'bed') or jsonb_typeof(h -> 'prices' -> k) <> 'number' or ((h -> 'prices' ->> k)::numeric) < 0 then
            raise exception '세탁 단가는 바스 · 페이스 타월 · 매트리스 커버(퀸 · 싱글 × 침대 · 토퍼) · 베개 커버 · 이불 커버(예전 침구 세트 포함)마다 0 이상의 숫자입니다' using errcode = '22023';
          end if;
        end loop;
      end if;
    end loop;
  end if;
  return new;
end $function$;

drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
create policy "settle config insert" on public.settle_config for insert to authenticated
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok())
      or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok())
      or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))))
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok())
      or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))));

create or replace function private.gsheet_purge()
returns void language plpgsql security definer set search_path = '' as $function$
begin
  delete from public.sync_runs where at < now() - interval '1 year';
  delete from private.gsheet_seen where date < (now() at time zone 'Asia/Seoul')::date - 7;
end $function$;
