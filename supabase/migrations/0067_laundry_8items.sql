-- 0067 세탁 대조 8품목 — 세탁 단가(settle_config laundry_prices) · 세탁 대조(linen_laundry)가 받는 품목을 3개 → 8개(+ 예전 침구 세트)로 넓힘
-- 근거(CLAUDE.md 2026-12-13, #394): 대표 결정 232 = 가(린넨 8품목 — 바스 · 페이스 타월, 매트리스 커버 퀸 · 싱글 × 침대 · 토퍼, 베개 커버, 이불 커버)
--   · 235 = 나(물은 것: "가: 3묶음 DB 없음 / 나: 8품목 새 DB 규칙") — 질문에 "새 DB 규칙 필요"를 밝혔으므로 시험 DB 진행 · PR 합치기 승인으로 봄(Ops 해석),
--     운영 적용은 합친 뒤 백업하고 Ops "적용 직전" 뒤. 번호 0067 = 0066 다음 빈 번호(0060~0063은 다른 작업이 잡아 둠).
-- 품목 키(화면 web/hk-linen.js ITEMS와 같음): large(바스) · small(페이스) · mq · tq · ms · ts · pc · dc. bed(예전 침구 세트)는 지난 판 · 지난 단가를 읽기 위해 남긴다.
-- 바꾸는 것: 함수 두 개의 품목 목록만(나머지 한 글자도 0042와 같음)
--   1) private.linen_laundry_guard(): 서버가 채우는 금액 · 차이를 8품목(+ bed)으로 계산
--   2) private.settle_config_guard(): 세탁 단가 판이 받는 품목 키를 8품목(+ bed)으로
-- 그대로인 것: 표 구조 · 읽기/쓰기 정책(0042 · 0046) · 판 번호 · 단가 사본 · 폐기 장부(linen_log, 품목 5개 — 이번 범위 밖) · 청소 단가 검사.
-- 지난 줄: 이미 저장된 세탁 대조 줄은 다시 계산하지 않는다(운영 0줄 — 2026-12-13 읽기만 확인).
-- 되돌리기: supabase/rollback/0067_laundry_8items.down.sql(0042 판으로). 여러 번 돌려도 같다.

-- 1) 세탁 대조: 품목 8개(+ 예전 침구 세트) ------------------------------------------------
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
    foreach k in array array['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc', 'bed'] loop   -- 0067: 8품목 + 예전 침구 세트(bed, 지난 판 읽기)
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

-- 2) 세탁 단가 판: 품목 키 8개(+ 예전 침구 세트) ------------------------------------------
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
          if k not in ('large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc', 'bed') or jsonb_typeof(h -> 'prices' -> k) <> 'number' or ((h -> 'prices' ->> k)::numeric) < 0 then
            raise exception '세탁 단가는 바스 · 페이스 타월 · 매트리스 커버(퀸 · 싱글 × 침대 · 토퍼) · 베개 커버 · 이불 커버(예전 침구 세트 포함)마다 0 이상의 숫자입니다' using errcode = '22023';
          end if;
        end loop;
      end if;
    end loop;
  end if;
  return new;
end $f$;
revoke execute on function private.settle_config_guard() from public, anon;
