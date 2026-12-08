-- 0043 정산 볼 사람 다시 정함 — 2026-12-08 대표 결정 82 = 가(Ops 2기 전달). 시험 DB 먼저, PR 합친 뒤 백업하고 적용 직전 대표 알림
--
-- 왜: 0036은 DB 명단 · 청소 정산 · 월 정산을 상세 등급(OWNER · 책임 매니저 · 프론트 · 관리 부서장)만 보게 했다.
--     대표 결정 82 = 가: DB 명단 · 청소 정산 · 일일 정산 = 프론트 전원(키핑 · 시설 제외), 월 정산 = OWNER · 책임 매니저 · 관리자급(프론트 · 관리) 부서장,
--     청소 단가 · 업체 이름 고치기는 지금처럼 상세 등급만.
--     화면(js/app.js settleCan · settle/settle-store.js CAN · settle/clean.html 단가 칸)도 같은 PR에서 같게 바꾼다(원칙 5 "화면에서 막은 것은 서버에서도").
-- 바꾸는 것
--   1) private.settle_kind_ok: month = 상세(settle_detail_ok), 그 밖(daily · clean · sdb · platform · sheet) = 결과(settle_result_ok)
--      → 정산 파일 지문 · 실행 · 요약 · 특이사항 · 특이사항 이력 정책은 이 함수를 그대로 쓰므로 함께 바뀐다(정책 정의는 0033 · 0036 그대로)
--   2) 기준값 settle_config 읽기: 청소 단가 'clean_prices' · 업체 'clean_vendor'도 결과 등급이 읽는다(청소 정산 계산에 필요)
--      고치기 정책은 그대로: 청소 키 = 상세 등급, expedia_rate · tolerance = 관리 등급(settle_manage_ok)
-- 그대로 두는 것: 표 구조 · 자료 · 월 마감(settle_month_close) · 월 매출(salesMonth) · 기준값 로그 읽기 · 등급 함수(settle_result_ok · settle_detail_ok · settle_manage_ok) 정의
-- 손님 정보: 이 규칙이 넓히는 표에는 손님 이름 · 연락처가 없다(정산 기록은 합계 · 건수 · 예약번호 뒤 4자리만, 0033). 청소 업체 이름이 프론트 전원에게 보이게 된다(결정 82의 범위)
-- 0039(업무 감사 기록)와 무관: 그 표 · 함수를 쓰지 않는다 → 0039보다 먼저 합쳐도 된다
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0043_settle_viewers.down.sql(0036 상태로)

-- 1) 종류별 판정 ---------------------------------------------------------------------
create or replace function private.settle_kind_ok(p_kind text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select case when p_kind = 'month' then (select private.settle_detail_ok()) else (select private.settle_result_ok()) end
$f$;
revoke execute on function private.settle_kind_ok(text) from public, anon;
grant execute on function private.settle_kind_ok(text) to authenticated;

-- 2) 기준값 읽기: 모든 키 = 결과 등급(고치기 정책은 0036 그대로) ---------------------------------
drop policy if exists "settle config read" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch()) and (select private.settle_result_ok()));
