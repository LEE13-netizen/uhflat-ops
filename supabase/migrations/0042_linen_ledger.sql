-- 0042 린넨 장부(폐기) · 세탁 대조 · 세탁 단가 키 + 키핑 부서장 청소 단가 읽기
-- 근거(CLAUDE.md 2026-12-08 추가 승인 ②): 38 = 가(폐기 · 회수 · 세탁 보류 해제) · 40 = 가(키핑 직원 기입 → 부서장 확인) · 42 = 가(세탁 단가 한 곳 · 날짜별 대조 저장)
--   · 52 = 가(세탁 단가 = 키핑 부서장 + 상세 등급) · 53 = 가(업체 칸 비워 둠 — 화면) · 54 · 57(폐기 확인 = 키핑 부서장 · OWNER + 프론트 책임 매니저)
--   · 55 = 가(사진은 0038 뒤 — 이 파일에 없음) · 56(세탁 = 청소와 같은 외부 업체, 청구 모양 미정 → 날짜 판 + 달 판 둘 다)
--   · 59 = 가(순서 0034 → 0028 → 0039 → 0043 → 0041 → 0042 → 0040 — 이 파일은 0039 · 0043 뒤) · 61 = 가(추가만 되는 기록은 "취소 기록"으로 되돌림)
--   · 66 = 가(키핑 부서장 청소 단가 읽기만 + 세탁 대조 읽기 = 키핑 부서장 + 상세 등급, 승인 범위 포함)
-- 승인 범위: 시험 DB 진행 · PR 합치기(Ops 해석, 질문 38). 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림. 시험 DB 쓰기 직전 Ops에 알림.
-- 설계: docs/키핑-린넨세탁-고도화-설계.md 2 · 4 · 6-3 · 7장
--
-- 만드는 것
--   1) 판정 함수 private.linen_*                                   — 기존 판정(ops_actor · fb_branch · linen_cfg_ok · settle_detail_ok)만 묶음. 새 인증 없음
--   2) public.linen_log     폐기 장부. 한 줄 = 한 사건, 추가만     — discard(기입) · ok(확인) · back(돌려보냄) · void(취소)
--   3) public.linen_laundry 세탁 대조. 한 줄 = 한 판, 추가만       — period = 날짜(날짜별 품목 수량) 또는 달(월 합계 금액)
--   4) settle_config 키 laundry_prices(적용 시작일별 판) + 0043 읽기(결과 등급 키)에 키핑 부서장 추가(쓰기 · expedia_rate는 그대로)
--   5) 감사 기록 붙이기(0039 2-5절) — 파일 끝
-- 손님 정보 칸 없음(0028 조건 3). 돌려보낸 사유(note)는 짧은 글, 긴 숫자 거절, 감사 기록에는 가린 글로(결정 88)
-- 되돌리기: supabase/rollback/0042_linen_ledger.down.sql

-- 1) 누구인가 --------------------------------------------------------------------
-- 키핑 개인 계정(일반 · 책임 · 부서장, 업체 직원 개인 계정 포함). 공용 PIN 계정은 아니다(CLAUDE.md 업무 단톡 ① — 누가 했는지 남기기 위해)
create or replace function private.linen_hk_personal()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'HK';
end $f$;
-- 폐기 확인 · 돌려보내기: 키핑 부서장 · OWNER(0031 linen_cfg_ok) + 프론트 책임 매니저(개인 계정, 결정 54 · 57)
create or replace function private.linen_review_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb;
begin
  if coalesce((select private.linen_cfg_ok()), false) then return true; end if;
  a := private.ops_actor();
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'FO' and coalesce((a ->> 'lead')::boolean, false);
end $f$;
-- 폐기 목록 전체 보기: 키핑 부서장 · 책임 매니저 · OWNER · 폐기 확인하는 사람 · 상세 등급. 키핑 일반은 내 것만(정책에서)
create or replace function private.linen_read_all()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) then return true; end if;
  if a ->> 'kind' = 'personal' and a ->> 'dept' = 'HK' and (coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)) then return true; end if;
  return coalesce((select private.linen_review_ok()), false) or coalesce((select private.settle_detail_ok()), false);
end $f$;
-- 세탁 대조 · 세탁 단가 · 청소 단가 읽기(결정 52 · 66): 키핑 부서장 · OWNER + 상세 등급
create or replace function private.linen_laundry_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.linen_cfg_ok()), false) or coalesce((select private.settle_detail_ok()), false)
$f$;
revoke execute on function private.linen_hk_personal(), private.linen_review_ok(), private.linen_read_all(), private.linen_laundry_ok() from public, anon;
grant execute on function private.linen_hk_personal(), private.linen_review_ok(), private.linen_read_all(), private.linen_laundry_ok() to authenticated;

-- 2) 표 --------------------------------------------------------------------------
create table if not exists public.linen_log (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  b text not null check (b ~ '^[a-z0-9_-]{1,20}$'),
  kind text not null check (kind in ('discard', 'ok', 'back', 'void')),
  ref uuid references public.linen_log(id),
  item text check (item in ('large', 'small', 'cover_m', 'cover_d', 'cover_p')),
  qty integer check (qty between 1 and 50),
  why text check (why in ('dirty', 'torn', 'stain', 'foreign')),
  room text check (room ~ '^[0-9A-Za-z\-]{1,10}$'),
  note text check (length(note) between 1 and 40),
  by_uid uuid,
  by_name text,
  by_dept text,
  at timestamptz not null default now(),
  constraint linen_log_shape check (
    (kind = 'discard' and ref is null and item is not null and qty is not null and why is not null)
    or (kind <> 'discard' and ref is not null and item is null and qty is null and why is null and room is null))
);
create index if not exists linen_log_branch_at on public.linen_log (branch_id, at);
create index if not exists linen_log_ref on public.linen_log (ref);

create table if not exists public.linen_laundry (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id),
  period text not null check (period ~ '^\d{4}-\d{2}(-\d{2})?$'),
  b text not null check (b ~ '^[a-z0-9_-]{1,20}$'),
  rev integer not null default 1,
  ops jsonb,                       -- 저장 순간의 OPS 걷음 합 {large, small, bed}(날짜 판) — 화면이 계산해 보냄(설계 7-2 한계)
  vendor jsonb,                    -- 업체 수량 {large, small, bed}, 모르는 칸은 null
  vendor_amt bigint check (vendor_amt >= 0),
  price jsonb,                     -- 그날(달은 1일) 적용 단가 사본 — 서버가 채움
  ops_amt bigint,                  -- OPS 수량 × 단가 — 서버
  diff_qty jsonb,                  -- 업체 − OPS(품목별) — 서버
  diff_amt bigint,                 -- 업체 금액 − OPS 금액 — 서버
  note text check (length(note) <= 40),
  by_uid uuid,
  by_name text,
  at timestamptz not null default now(),
  unique (branch_id, period, b, rev),
  constraint linen_laundry_shape check (
    (length(period) = 10 and ops is not null and jsonb_typeof(ops) = 'object' and (vendor is null or jsonb_typeof(vendor) = 'object'))
    or (length(period) = 7 and vendor_amt is not null))
);

alter table public.linen_log enable row level security;
alter table public.linen_laundry enable row level security;
revoke all on public.linen_log, public.linen_laundry from anon, authenticated;
grant select, insert on public.linen_log, public.linen_laundry to authenticated;

-- 3) 저장 직전 검사 · 채우기 --------------------------------------------------------
-- 긴 숫자(예약번호 · 전화) 거절 — 0033 settle_issue_guard와 같은 규칙
create or replace function private.linen_no_long_digits(p text, p_field text)
returns void language plpgsql immutable set search_path = '' as $f$
declare run text;
begin
  if p is null then return; end if;
  for run in select m[1] from regexp_matches(regexp_replace(p, '\d{4}-\d{2}-\d{2}', ' ', 'g'), '(\+?\d[\d \-().]*\d)', 'g') as m loop
    if length(regexp_replace(run, '\D', '', 'g')) >= 9 then
      raise exception '"%" 칸에 전화번호 · 예약번호 같은 긴 숫자를 적을 수 없습니다', p_field using errcode = '22023';
    end if;
  end loop;
end $f$;
revoke execute on function private.linen_no_long_digits(text, text) from public, anon;

create or replace function private.linen_log_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  r public.linen_log;
  live text;
begin
  if auth.uid() is null then return new; end if;                  -- 서버 함수(service_role)
  a := private.ops_actor();
  new.branch_id := private.fb_branch();
  if a is null or new.branch_id is null then raise exception '지점을 알 수 없는 계정입니다' using errcode = '42501'; end if;
  new.by_uid := auth.uid(); new.by_name := coalesce(a ->> 'name', ''); new.by_dept := a ->> 'dept'; new.at := now();
  perform private.linen_no_long_digits(new.note, '사유');
  if new.kind = 'discard' then
    if not (private.linen_hk_personal() or coalesce((a ->> 'owner')::boolean, false)) then
      raise exception '폐기는 키핑 개인 계정으로 적습니다' using errcode = '42501';
    end if;
    return new;
  end if;
  -- ok · back · void: 가리키는 줄은 같은 지점이어야 한다
  select * into r from public.linen_log l where l.id = new.ref and l.branch_id = new.branch_id;
  if not found then raise exception '가리키는 폐기 기록이 없습니다' using errcode = '22023'; end if;
  new.b := r.b;
  if new.kind in ('ok', 'back') then
    if r.kind <> 'discard' then raise exception '확인 · 돌려보내기는 폐기 기입에만 합니다' using errcode = '22023'; end if;
    if not private.linen_review_ok() then raise exception '폐기 확인은 키핑 부서장 · 프론트 책임 매니저 · OWNER가 합니다' using errcode = '42501'; end if;
    -- 이미 취소된 기입 · 이미 살아 있는 확인/돌려보냄이 있으면 거절(중복 확인 막기)
    if exists (select 1 from public.linen_log v where v.ref = r.id and v.kind = 'void') then
      raise exception '취소된 폐기 기록입니다' using errcode = '22023';
    end if;
    select x.kind into live from public.linen_log x
     where x.ref = r.id and x.kind in ('ok', 'back')
       and not exists (select 1 from public.linen_log v where v.ref = x.id and v.kind = 'void')
     limit 1;
    if live is not null then raise exception '이미 % 처리된 기록입니다 — 먼저 그 처리를 취소하세요', case live when 'ok' then '확인' else '돌려보냄' end using errcode = '22023'; end if;
    if new.kind = 'back' and new.note is null then raise exception '돌려보낼 때는 사유를 적습니다' using errcode = '22023'; end if;
    return new;
  end if;
  -- void(취소): 두 번 취소 · 취소를 취소하기는 막는다(결정 62 = 가)
  if r.kind = 'void' then raise exception '취소를 다시 취소할 수 없습니다' using errcode = '22023'; end if;
  if exists (select 1 from public.linen_log v where v.ref = r.id and v.kind = 'void') then raise exception '이미 취소된 기록입니다' using errcode = '22023'; end if;
  if r.kind = 'discard' then
    -- 기입 취소: 적은 본인(아직 확인 전) · 키핑 부서장 · OWNER(질문 35 = 가)
    if coalesce((select private.linen_cfg_ok()), false) then return new; end if;
    if r.by_uid = auth.uid() and not exists (
         select 1 from public.linen_log x where x.ref = r.id and x.kind in ('ok', 'back')
            and not exists (select 1 from public.linen_log v where v.ref = x.id and v.kind = 'void')) then
      return new;
    end if;
    raise exception '확인된 폐기는 키핑 부서장이 취소합니다' using errcode = '42501';
  end if;
  -- 확인 · 돌려보냄 취소: 그 처리를 한 본인 · 키핑 부서장 · OWNER
  if coalesce((select private.linen_cfg_ok()), false) or (r.by_uid = auth.uid() and private.linen_review_ok()) then return new; end if;
  raise exception '이 처리는 처리한 사람이나 키핑 부서장이 취소합니다' using errcode = '42501';
end $f$;
revoke execute on function private.linen_log_guard() from public, anon;
drop trigger if exists linen_log_guard on public.linen_log;
create trigger linen_log_guard before insert on public.linen_log for each row execute function private.linen_log_guard();

-- 세탁 대조: 판 번호 · 단가 사본 · 금액 · 차이는 서버가 채운다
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
drop trigger if exists linen_laundry_guard on public.linen_laundry;
create trigger linen_laundry_guard before insert on public.linen_laundry for each row execute function private.linen_laundry_guard();

-- 정책 안에서 같은 표를 다시 읽으면 정책이 또 걸려 무한 반복이 되므로, "가리키는 줄이 내가 적은 것인가"는 definer 함수로 본다
create or replace function private.linen_ref_mine(p_ref uuid)
returns boolean language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.linen_log m where m.id = p_ref and m.by_uid = (select auth.uid()))
$f$;
revoke execute on function private.linen_ref_mine(uuid) from public, anon;
grant execute on function private.linen_ref_mine(uuid) to authenticated;

-- 4) 정책(허락만. 이 밖은 모두 거절 — 고치기 · 지우기 정책 없음 = 추가만) ------------------
drop policy if exists "linen log read" on public.linen_log;
drop policy if exists "linen log insert" on public.linen_log;
create policy "linen log read" on public.linen_log for select to authenticated
  using (branch_id = (select private.fb_branch()) and (
    (select private.linen_read_all())
    or by_uid = (select auth.uid())                                                   -- 내가 적은 것
    or (ref is not null and private.linen_ref_mine(ref))));                            -- 내 기입에 대한 확인 · 돌려보냄 · 취소
create policy "linen log insert" on public.linen_log for insert to authenticated
  with check (branch_id = (select private.fb_branch()));                              -- 누가 무엇을 적을 수 있는지는 트리거(linen_log_guard)가 종류별로 막는다

drop policy if exists "linen laundry read" on public.linen_laundry;
drop policy if exists "linen laundry insert" on public.linen_laundry;
create policy "linen laundry read" on public.linen_laundry for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.linen_laundry_ok()));
create policy "linen laundry insert" on public.linen_laundry for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (select private.linen_laundry_ok()));

-- 5) 세탁 단가 키 · 청소 단가 읽기(0036을 넓힘) -----------------------------------------
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check check (key in ('expedia_rate', 'tolerance', 'clean_prices', 'clean_vendor', 'laundry_prices'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
    (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
    or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000)
    or (key in ('clean_prices', 'laundry_prices') and jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'hist') = 'array'
        and jsonb_array_length(value -> 'hist') <= 200 and octet_length(value::text) <= 65536)
    or (key = 'clean_vendor' and jsonb_typeof(value) = 'string' and length(value #>> '{}') between 1 and 40));

-- 단가 판 형식: 0036의 검사를 laundry_prices에도(판마다 from = 날짜, prices = 품목 → 0 이상 정수)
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

drop policy if exists "settle config read" on public.settle_config;
drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
-- 읽기(0043 위에 키핑 부서장만 더함 — 0043을 되돌리지 않는다, Ops 2기 확인 2026-12-08):
--   | 키 | 0043 | 0042 |
--   | tolerance · clean_prices · clean_vendor | 결과 등급 | 결과 등급 + 키핑 부서장(결정 66: 청소 단가는 읽기만) |
--   | laundry_prices(새 키) | — | 상세 등급 + 키핑 부서장(결정 52) |
--   | expedia_rate | 상세 등급 | 상세 등급(그대로) |
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key = 'expedia_rate' then (select private.settle_detail_ok())
             when key = 'laundry_prices' then (select private.linen_laundry_ok())
             else (select private.settle_result_ok()) or coalesce((select private.linen_cfg_ok()), false) end);
-- 쓰기: 관리 · (clean_* = 상세 등급, 0036 그대로) · (laundry_prices = 상세 등급 + 키핑 부서장, 결정 52)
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
-- 바꾼 기록 읽기(settle_config_log): 0033 정책 그대로. laundry_prices 기록을 키핑 부서장이 볼지는 화면 PR 때 정한다(설계 6-3 · 지금은 상세 등급)

-- 6) 감사 기록(0039, 결정 59 — 0042는 0039 뒤) ------------------------------------------------
-- 0039 private.audit_attach(표, 이름, 담당 부서, 객실 칸, 가릴 칸). 가릴 칸(note)은 결정 88 = 가대로 전화번호 꼴만 가린 글로 남는다.
-- 담당 부서 = HK(부서장은 자기 부서 기록만 봄, 결정 31). 0039 없이 이 파일을 적용하면 여기서 멈춘다(순서 보호).
select private.audit_attach('public.linen_log', '린넨 폐기', array['HK'], 'room', array['note']);
select private.audit_attach('public.linen_laundry', '세탁 대조', array['HK'], null, array['note']);
