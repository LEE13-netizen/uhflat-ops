-- 0067 되돌리기: 세탁 대조 · 세탁 단가 품목을 0042 판(큰수건 · 작은수건 · 침구 세트 3개)으로 돌린다. 데이터는 바꾸지 않는다. 여러 번 돌려도 같다.
--   주의: 8품목 키로 저장된 세탁 단가 판이 있으면 그 뒤 단가 저장이 거절된다(판을 3품목으로 다시 저장해야 함).
create or replace function private.linen_laundry_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  cfg jsonb; h jsonb; pr jsonb; d text; k text; o bigint; v bigint; amt bigint := 0; amt_cmp bigint := 0; dq jsonb := '{}'::jsonb; vamt bigint := 0; vany boolean := false;
begin
  if auth.uid() is null then return new; end if;
  a := private.ops_actor();
  new.branch_id := private.fb_branch();
  if a is null or new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  perform private.linen_no_long_digits(new.note, '메모');
  new.by_uid := auth.uid(); new.by_name := coalesce(a ->> 'name', ''); new.at := now();
  perform pg_advisory_xact_lock(hashtext('linen_laundry:' || new.branch_id || ':' || new.period || ':' || new.b));
  select coalesce(max(l.rev), 0) + 1 into new.rev from public.linen_laundry l where l.branch_id = new.branch_id and l.period = new.period and l.b = new.b;
  -- 그날(달 판은 그 달 1일)에 적용되는 단가 판: from <= 날짜 중 가장 늦은 것
  d := case when length(new.period) = 7 then new.period || '-01' else new.period end;
  select c.value into cfg from public.settle_config c where c.branch_id = new.branch_id and c.key = 'laundry_prices';
  pr := null;
  if cfg is not null then
    for h in select * from jsonb_array_elements(cfg -> 'hist') loop
      if h ->> 'from' <= d and (pr is null or h ->> 'from' >= pr ->> 'from') then pr := h; end if;
    end loop;
  end if;
  new.price := case when pr is null then null else pr -> 'prices' end;
  new.ops_amt := null; new.diff_qty := null; new.diff_amt := null;
  if length(new.period) = 10 then
    foreach k in array array['large', 'small', 'bed'] loop
      o := coalesce((new.ops ->> k)::bigint, 0);
      if new.price is not null then amt := amt + o * coalesce((new.price ->> k)::bigint, 0); end if;
      if new.vendor is not null and new.vendor ? k and new.vendor ->> k is not null then
        v := (new.vendor ->> k)::bigint; vany := true;
        dq := dq || jsonb_build_object(k, v - o);
        if new.price is not null then vamt := vamt + v * coalesce((new.price ->> k)::bigint, 0); amt_cmp := amt_cmp + o * coalesce((new.price ->> k)::bigint, 0); end if;
      end if;
    end loop;
    if new.price is not null then new.ops_amt := amt; end if;
    if vany then new.diff_qty := dq; end if;
    if new.vendor_amt is not null and new.ops_amt is not null then new.diff_amt := new.vendor_amt - new.ops_amt;
    elsif vany and new.price is not null then new.diff_amt := vamt - amt_cmp; end if;   -- 업체가 적은 품목끼리만 비교(빈 칸 = 모름, 0이 아님)
  end if;
  return new;
end $f$;
revoke execute on function private.linen_laundry_guard() from public, anon;
create or replace function private.settle_config_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare h jsonb; k text;
begin
  if new.key in ('clean_prices', 'laundry_prices') then
    for h in select * from jsonb_array_elements(new.value -> 'hist') loop
      if jsonb_typeof(h) <> 'object' or coalesce(h ->> 'from', '') !~ '^\d{4}-\d{2}-\d{2}$' or jsonb_typeof(h -> 'prices') <> 'object' then
        raise exception '단가 판 형식이 맞지 않습니다(적용 시작일 · 단가 표)' using errcode = '22023';
      end if;
      if new.key = 'laundry_prices' then
        for k in select jsonb_object_keys(h -> 'prices') loop
          if k not in ('large', 'small', 'bed') or jsonb_typeof(h -> 'prices' -> k) <> 'number' or ((h -> 'prices' ->> k)::numeric) < 0 then
            raise exception '세탁 단가는 큰수건 · 작은수건 · 침구 세트마다 0 이상의 숫자입니다' using errcode = '22023';
          end if;
        end loop;
      end if;
    end loop;
  end if;
  return new;
end $f$;
revoke execute on function private.settle_config_guard() from public, anon;
