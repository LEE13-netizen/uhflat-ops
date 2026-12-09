-- 0036 정산 종류별 볼 사람 + 청소 단가 · 업체 한 곳 (2026-12-07 대표 승인 "가 승인" · "가", Ops 전달 — 시험 DB 먼저, PR 합친 뒤 백업하고 적용 직전 대표 알림)
--
-- 왜: 0033은 청소 정산(kind=clean) · DB 명단(kind=sdb) 기록과 특이사항(종류 상관없이)을 결과 등급(프론트 전원)이 읽게 했다.
--     대표 결정(12-07): 일일 정산 = 프론트 전원, DB 명단 · 청소 정산 · 월 정산 = OWNER · 책임 매니저 · 프론트 · 관리 부서장(상세 등급).
--     화면(js/app.js settleCan · settle/settle-store.js CAN)은 이미 이렇게 막는다 → 서버도 같게(원칙 5 "화면에서 막은 것은 서버에서도").
-- 바꾸는 것
--   1) settle_kind_ok: month · clean · sdb = 상세(settle_detail_ok = na_err_ok), daily · platform · sheet = 결과(settle_result_ok)
--      → 파일 지문 · 실행 · 요약 표의 정책은 0033 그대로(이미 settle_kind_ok(kind)를 씀)
--   2) 특이사항 · 이력: 읽기 · 넣기 · 고치기에 종류별 판정(settle_kind_ok(kind)). 이력은 "그 특이사항을 볼 수 있으면"
--   3) 기준값 settle_config에 청소 단가 'clean_prices' · 업체 이름 'clean_vendor' 키 추가(대표 승인 12-07)
--      - 고치기 = 상세 등급(기존 키 expedia_rate · tolerance는 그대로 관리 등급), 바꾼 기록 = settle_config_log(0033 트리거 그대로)
--      - 읽기 = 청소 키는 상세 등급, 그 밖 키는 결과 등급(일일 정산이 허용차를 읽음)
--      - clean_prices 모양: { "hist": [ { "from": "YYYY-MM-DD", "prices": {...}, "by": "...", "at": n } ], "delivOn": { "main": bool, "annex": bool } } — 64KB 이하
--      - clean_vendor 모양: 글자 1~40자(값은 저장소 · 시험 자료에 넣지 않음)
-- 그대로 두는 것: 표 구조 · 자료 · 0033의 나머지 규칙(월 마감 · 기준값 로그 읽기 · OPS 월 매출 읽기)
-- 되돌리기: supabase/rollback/0036_settle_kind_grades.down.sql

-- 1) 종류별 판정 ---------------------------------------------------------------------
create or replace function private.settle_kind_ok(p_kind text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when p_kind in ('month', 'clean', 'sdb') then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end
$f$;
revoke execute on function private.settle_kind_ok(text) from public, anon;
grant execute on function private.settle_kind_ok(text) to authenticated;

-- 2) 특이사항 · 이력 --------------------------------------------------------------------
drop policy if exists "settle issues read" on public.settle_issues;
drop policy if exists "settle issues insert" on public.settle_issues;
drop policy if exists "settle issues update" on public.settle_issues;
create policy "settle issues read" on public.settle_issues for select to authenticated
  using (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle issues insert" on public.settle_issues for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));
create policy "settle issues update" on public.settle_issues for update to authenticated
  using (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind))
  with check (branch_id = (select private.fb_branch()) and private.settle_kind_ok(kind));

drop policy if exists "settle issue log read" on public.settle_issue_log;
create policy "settle issue log read" on public.settle_issue_log for select to authenticated
  using (branch_id = (select private.fb_branch()) and exists (select 1 from public.settle_issues i where i.id = issue_id));   -- 특이사항 읽기 정책이 그대로 걸림

-- 3) 청소 단가 · 업체 키 -----------------------------------------------------------------
alter table public.settle_config drop constraint if exists settle_config_key_check;
alter table public.settle_config add constraint settle_config_key_check check (key in ('expedia_rate', 'tolerance', 'clean_prices', 'clean_vendor'));
alter table public.settle_config drop constraint if exists settle_config_value;
alter table public.settle_config add constraint settle_config_value check (
    (key = 'expedia_rate' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 50 and 100)
    or (key = 'tolerance' and jsonb_typeof(value) = 'number' and (value::text)::numeric between 0 and 100000)
    or (key = 'clean_prices' and jsonb_typeof(value) = 'object' and jsonb_typeof(value -> 'hist') = 'array'
        and jsonb_array_length(value -> 'hist') <= 200 and octet_length(value::text) <= 65536)
    or (key = 'clean_vendor' and jsonb_typeof(value) = 'string' and length(value #>> '{}') between 1 and 40));

-- 단가 판의 날짜 · 모양 검사(판마다 from = 날짜, prices = 객체). 잘못된 판은 거절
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
drop trigger if exists settle_config_guard on public.settle_config;
create trigger settle_config_guard before insert or update on public.settle_config for each row execute function private.settle_config_guard();

drop policy if exists "settle config read" on public.settle_config;
drop policy if exists "settle config insert" on public.settle_config;
drop policy if exists "settle config update" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key in ('clean_prices', 'clean_vendor') then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end);
create policy "settle config insert" on public.settle_config for insert to authenticated
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))));
create policy "settle config update" on public.settle_config for update to authenticated
  using (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))))
  with check (branch_id = (select private.fb_branch())
    and ((select private.settle_manage_ok()) or (key in ('clean_prices', 'clean_vendor') and (select private.settle_detail_ok()))));
