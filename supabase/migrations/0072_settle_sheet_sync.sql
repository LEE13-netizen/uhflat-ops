-- 0072 정산 — 예약표 파일 대신 연동 자료(결정 270 · 272~276, 2026-12-17). 시험 DB 먼저, PR 합친 뒤 백업하고 적용 직전 대표 알림
--
-- 왜: 대표 결정 270 = 가(+ 요구) — 일일 · 월 정산에서 예약표 파일 올리기를 없애고, 구글 안(회사 계정 스크립트)에서 예약표를 읽어
--     정산 줄(밤 단위 원장 · 칸 · 합친 칸 · 월 집계표 · 기타 결제 · 예약 장부 · 매일 점검)만 OPS로 받는다. 설계 docs/정산-예약표연동-270-설계.md.
--     272 = 가: 메모의 예약번호 · 전화 끝 8자리 · 이름 낱말은 한 방향으로 뒤섞은 값(HMAC)만, 정산 보는 사람만 읽기, 1년 삭제.
--     273 = 가: 읽는 사람 = 지금 정산 권한 그대로(일일 = 결과 등급 = 프론트 전원 · OWNER), 공용 PIN 막음.
--     276 = 가: 플랫폼별 금액 비교 기준을 settle_config 키 하나(plat_rules)로, 상세 등급만 고침 · 바꾼 기록(settle_config_log · 0039).
-- 바꾸는 것
--   1) 새 표 public.settle_sheet_month(지점 · 달 · 동마다 1줄, 덮어씀). 사람은 표를 직접 못 읽고 못 씀 — 함수로만.
--      저장하지 않는 것: 메모 원문 · 손님 이름 · 연락처 · 국적(275 = 가) · 예약번호 전체(뒤 4자리 + 뒤섞은 값만) — 담는 쪽(Code.gs · 서버 함수)이 지키고, 여기서는 크기 · 모양만 막는다.
--   2) 뒤섞기 열쇠 private.settle_salt(지점마다 1개, 처음 부를 때 서버가 만듦). 사람 쓰기 없음.
--   3) 함수
--      - settle_sheet_put(p) · settle_sheet_srv(지점, 달, 동) · settle_sheet_salt_srv(지점) · settle_sheet_fail(p) = 서버 함수(service_role)만
--      - settle_sheet_read(달) · settle_sheet_salt() = 결과 등급 + 개인 계정(공용 PIN 거절)
--      - settle_sheet_checks(날짜) = 결과 등급(공용 계정 포함 — 매일 점검 "건수"만, 값 없음)
--   4) 연동 상태: sync_state · sync_runs의 source에 'settle' 추가(마지막 반영 · 실패 기록, 0041 방식)
--   5) settle_config 키 'plat_rules' 추가: 읽기 = 결과 등급(지금 else 갈래 그대로), 고치기 = 상세 등급 · 관리 등급
--   6) 1년 삭제: private.gsheet_purge(매일 19:40 UTC, 0041 cron)에 "12달 지난 settle_sheet_month 지우기" 한 줄 추가
-- 그대로 두는 것: 정산 표(0033) · 등급 함수 · 월 마감 · 손님 정보(0028 · 0050) · 감사 기록(0039 — settle_config 바꿈은 기존 트리거로 남음.
--   settle_sheet_month는 연동이 덮어쓰는 사본(원본은 예약표)이라 줄마다 감사 기록을 붙이지 않고, 반영 시각 · 지문만 sync_runs에 남긴다)
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0072_settle_sheet_sync.down.sql

-- 1) 표 ---------------------------------------------------------------------------------
create table if not exists public.settle_sheet_month (
  branch_id text not null references public.branches(id),
  ym text not null check (ym ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  bld text not null check (bld in ('main', 'annex')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 8388608),
  src_modified text check (length(src_modified) <= 40),
  fp text not null check (fp ~ '^[0-9a-f]{16,64}$'),
  cells integer not null default 0 check (cells >= 0),
  nights integer not null default 0 check (nights >= 0),
  synced_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  primary key (branch_id, ym, bld)
);
alter table public.settle_sheet_month enable row level security;
revoke all on public.settle_sheet_month from public, anon, authenticated, service_role;

-- 2) 뒤섞기 열쇠 ---------------------------------------------------------------------------
create table if not exists private.settle_salt (
  branch_id text primary key references public.branches(id),
  salt text not null check (salt ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
revoke all on private.settle_salt from public, anon, authenticated, service_role;

create or replace function private.settle_salt_of(p_branch text)
returns text language plpgsql security definer set search_path = '' as $f$
declare s text;
begin
  select salt into s from private.settle_salt where branch_id = p_branch;
  if s is null then
    insert into private.settle_salt (branch_id, salt)
      values (p_branch, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
      on conflict (branch_id) do nothing;
    select salt into s from private.settle_salt where branch_id = p_branch;
  end if;
  return s;
end $f$;
revoke execute on function private.settle_salt_of(text) from public, anon, authenticated;

-- 3) 연동 상태(0041 sync_state · sync_runs에 'settle') ----------------------------------------------
alter table public.sync_state drop constraint if exists sync_state_source;
alter table public.sync_state add constraint sync_state_source check (source in ('clean', 'resv', 'settle'));
alter table public.sync_runs drop constraint if exists sync_runs_source;
alter table public.sync_runs add constraint sync_runs_source check (source in ('clean', 'resv', 'settle'));
insert into public.sync_state (source) values ('settle') on conflict (source) do nothing;

-- 4) 서버 함수용(service_role만) ---------------------------------------------------------------
-- 넣기: p = { branch, ym, bld, payload, src_modified, fp, cells, nights }. 지문이 같으면 반영 시각만 바꾼다. 돌려줌 = { changed }
create or replace function public.settle_sheet_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_b text := p ->> 'branch'; v_ym text := p ->> 'ym'; v_bld text := p ->> 'bld'; v_fp text := p ->> 'fp'; v_old text; v_ch boolean;
begin
  if v_b is null or not exists (select 1 from public.branches x where x.id = v_b) then raise exception '지점이 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'payload') is distinct from 'object' then raise exception '정산 줄 묶음이 없습니다' using errcode = '22023'; end if;
  select s.fp into v_old from public.settle_sheet_month s where s.branch_id = v_b and s.ym = v_ym and s.bld = v_bld;
  v_ch := v_old is distinct from v_fp;
  insert into public.settle_sheet_month as t (branch_id, ym, bld, payload, src_modified, fp, cells, nights, synced_at, changed_at)
    values (v_b, v_ym, v_bld, p -> 'payload', left(p ->> 'src_modified', 40), v_fp,
            greatest(coalesce((p ->> 'cells')::int, 0), 0), greatest(coalesce((p ->> 'nights')::int, 0), 0), now(), now())
  on conflict (branch_id, ym, bld) do update
    set payload = case when v_ch then excluded.payload else t.payload end,
        src_modified = excluded.src_modified, fp = excluded.fp, cells = excluded.cells, nights = excluded.nights,
        synced_at = now(), changed_at = case when v_ch then now() else t.changed_at end;
  update public.sync_state set last_ok_at = now(), last_try_at = now(), fail_streak = 0, last_code = null, last_msg = null,
         last_change_at = case when v_ch then now() else last_change_at end, file_modified = left(p ->> 'src_modified', 40)
   where source = 'settle';
  if v_ch then insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'ok', 'push', null, left(v_ym || ' ' || v_bld || ' ' || v_fp, 300)); end if;
  return jsonb_build_object('changed', v_ch);
end $f$;

-- 이전 묶음의 장부 · 지문(서버 함수가 "바뀐 줄"을 붙이려고 읽음)
create or replace function public.settle_sheet_srv(p_branch text, p_ym text, p_bld text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object('fp', s.fp, 'ledger', coalesce(s.payload -> 'ledger', '[]'::jsonb), 'changed_at', s.changed_at)
    from public.settle_sheet_month s where s.branch_id = p_branch and s.ym = p_ym and s.bld = p_bld
$f$;

create or replace function public.settle_sheet_salt_srv(p_branch text)
returns text language sql security definer set search_path = '' as $f$ select private.settle_salt_of(p_branch) $f$;

-- 실패 기록(코드 · 짧은 글만 — 값 없음). 같은 코드면 1시간에 1번만 sync_runs에
create or replace function public.settle_sheet_fail(p jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
declare s public.sync_state; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'settle' for update;
  update public.sync_state set last_code = code, last_msg = msg, last_try_at = now(), fail_streak = fail_streak + 1 where source = 'settle';
  if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
    insert into public.sync_runs (source, status, why, code, msg) values ('settle', 'fail', 'push', code, msg);
    update public.sync_state set fail_logged_at = now() where source = 'settle';
  end if;
end $f$;

revoke execute on function public.settle_sheet_put(jsonb) from public, anon, authenticated;
revoke execute on function public.settle_sheet_srv(text, text, text) from public, anon, authenticated;
revoke execute on function public.settle_sheet_salt_srv(text) from public, anon, authenticated;
revoke execute on function public.settle_sheet_fail(jsonb) from public, anon, authenticated;
grant execute on function public.settle_sheet_put(jsonb) to service_role;
grant execute on function public.settle_sheet_srv(text, text, text) to service_role;
grant execute on function public.settle_sheet_salt_srv(text) to service_role;
grant execute on function public.settle_sheet_fail(jsonb) to service_role;

-- 5) 화면용 -----------------------------------------------------------------------------
-- 결과 등급(프론트 · OWNER) + 개인 계정만(273 = 가, 공용 PIN 거절)
create or replace function private.settle_sheet_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.settle_result_ok()), false) and coalesce((select private.ops_actor() ->> 'kind') = 'personal', false)
$f$;
revoke execute on function private.settle_sheet_ok() from public, anon;
grant execute on function private.settle_sheet_ok() to authenticated;

create or replace function public.settle_sheet_read(p_ym text)
returns table (bld text, payload jsonb, synced_at timestamptz, changed_at timestamptz, src_modified text, fp text)
language plpgsql stable security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  if p_ym is null or p_ym !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception '달 형식이 맞지 않습니다' using errcode = '22023'; end if;
  return query select s.bld, s.payload, s.synced_at, s.changed_at, s.src_modified, s.fp
    from public.settle_sheet_month s where s.branch_id = (select private.fb_branch()) and s.ym = p_ym order by s.bld;
end $f$;

create or replace function public.settle_sheet_salt()
returns text language plpgsql security definer set search_path = '' as $f$
begin
  if not (select private.settle_sheet_ok()) then raise exception '정산 자료를 볼 수 없는 계정입니다(개인 계정 · 정산 권한)' using errcode = '42501'; end if;
  return private.settle_salt_of((select private.fb_branch()));
end $f$;

-- 매일 점검 건수(3A ④): 그 날짜의 checks 수만. 공용 계정도(첫 화면 숫자, 값 없음)
create or replace function public.settle_sheet_checks(p_date date)
returns integer language plpgsql stable security definer set search_path = '' as $f$
declare n integer;
begin
  if not coalesce((select private.settle_result_ok()), false) then raise exception '정산 자료를 볼 수 없는 계정입니다' using errcode = '42501'; end if;
  select count(*) into n from public.settle_sheet_month s, jsonb_array_elements(coalesce(s.payload -> 'checks', '[]'::jsonb)) c
   where s.branch_id = (select private.fb_branch()) and s.ym = to_char(p_date, 'YYYY-MM') and c ->> 'd' = to_char(p_date, 'YYYY-MM-DD');
  return n;
end $f$;

revoke execute on function public.settle_sheet_read(text) from public, anon;
revoke execute on function public.settle_sheet_salt() from public, anon;
revoke execute on function public.settle_sheet_checks(date) from public, anon;
grant execute on function public.settle_sheet_read(text) to authenticated;
grant execute on function public.settle_sheet_salt() to authenticated;
grant execute on function public.settle_sheet_checks(date) to authenticated;

-- 6) 플랫폼별 금액 비교 기준(276 = 가) -----------------------------------------------------------
-- 값 = { "<플랫폼 이름>": { "base": "sale" | "net" | "pay", "vat": "incl" | "excl", "fee": 0~50 }, … } (플랫폼 40개까지)
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check
  check (key in ('expedia_rate', 'tolerance', 'clean_prices', 'clean_vendor', 'laundry_prices', 'plat_rules'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
  (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
  or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000)
  or (key in ('clean_prices', 'laundry_prices') and jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'hist') = 'array'
      and jsonb_array_length(value -> 'hist') <= 200 and octet_length(value::text) <= 65536)
  or (key = 'clean_vendor' and jsonb_typeof(value) = 'string' and length(value #>> '{}') between 1 and 40)
  or (key = 'plat_rules' and jsonb_typeof(value) = 'object' and octet_length(value::text) <= 8192));

create or replace function private.settle_config_guard()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare h jsonb; k text; n integer := 0;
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
  if new.key = 'plat_rules' then   -- 0072(276 = 가)
    for k, h in select * from jsonb_each(new.value) loop
      n := n + 1;
      if n > 40 or length(k) not between 1 and 20 or jsonb_typeof(h) <> 'object'
         or coalesce(h ->> 'base', '') not in ('sale', 'net', 'pay')
         or (h ? 'vat' and coalesce(h ->> 'vat', '') not in ('incl', 'excl'))
         or (h ? 'fee' and (jsonb_typeof(h -> 'fee') <> 'number' or (h ->> 'fee')::numeric not between 0 and 50))
         or exists (select 1 from jsonb_object_keys(h) x where x not in ('base', 'vat', 'fee')) then
        raise exception '플랫폼 금액 기준은 플랫폼마다 비교 금액(판매가 · 정산가 · 결제액) · 세금 포함 여부 · 수수료율(0~50%%)입니다' using errcode = '22023';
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
      or (key in ('clean_prices', 'clean_vendor', 'plat_rules') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok())
      or (key in ('clean_prices', 'clean_vendor', 'plat_rules') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))))
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok())
      or (key in ('clean_prices', 'clean_vendor', 'plat_rules') and (select private.settle_detail_ok()))
      or (key = 'laundry_prices' and (select private.linen_laundry_ok()))));

-- 7) 1년 삭제(272 = 가) -------------------------------------------------------------------------
create or replace function private.gsheet_purge()
returns void language plpgsql security definer set search_path = '' as $function$
begin
  delete from public.sync_runs where at < now() - interval '1 year';
  delete from private.gsheet_seen where date < (now() at time zone 'Asia/Seoul')::date - 7;
  delete from public.settle_sheet_month where ym < to_char((now() at time zone 'Asia/Seoul')::date - interval '12 months', 'YYYY-MM');   -- 0072
end $function$;
