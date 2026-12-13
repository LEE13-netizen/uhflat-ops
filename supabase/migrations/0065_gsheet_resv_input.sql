-- 0065 예약표 연동 — 서버 함수(gsheet-resv)가 계산에 읽을 OPS 자료를 함수 하나로(DB 규칙, 2026-12-13 대표 결정 질문 227 = 가 — 시험 DB 진행 · PR 합치기 승인,
--   운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림). 0064(gsheet_make_input)와 같은 방식.
--   배경(사실, 2026-12-13 운영 로그 · 감사 기록 읽기만): gsheet-resv dataStep이 ops_docs 표를 직접 4곳 읽는데 운영 service_role에는 그 표 권한이 없어
--   매 실행 403 → 빈 값으로 계산. 그래서 ① 예약표가 크게 줄면 멈추는 장치(ERR-029 · 결정 92)가 꺼진 채 ② 재실 · 전체재실 계산에 지난 청소표 기록이 빠진 채
--   ③ 프론트 "실제 퇴실"(fix:) · 설정(전체재실 주기) · 오늘 진행 중인 방(busy) 없이 ④ 객실 정보(property)를 이전 값 없이 예약표만으로 다시 만들어 저장했다.
--   12/10 이후 사람이 쓴 OPS 기록이 덮어써진 것은 0건(감사 기록).
--   고침: security definer 함수 하나(service_role만 실행)가 필요한 칸만 돌려준다. ops_docs 표 권한은 넓히지 않는다.
--   돌려주는 것(손님 정보 없음 — 예약자명 · 예약번호 · 연락처 · 메모 글은 roomDays · property에 없고, 아래 칸만 고른다):
--     prop     = 객실 정보 문서(property/main) 전체 — 서버가 계산 뒤 이 문서를 통째로 다시 저장하므로(0045 resv_write) 전체가 있어야 다른 칸을 잃지 않음.
--                지금 칸 = buildings · rooms(b · building · no · dong · type · sheetType · hid) · src · updatedAt
--     days     = 오늘 − 62일 ~ 내일 roomDays마다 cleanSheet(방 → 청소 종류) · fix(방 → "out"/"stay", 프론트 확정) · 오늘만 rooms(방 → stay · clean)
--     settings = stayCycle · forceDays(숫자만)
--     busy     = 오늘 roomSvc 중 co · start · cleaned · done 가운데 하나라도 있는 방 id 목록
--   되돌리기: drop function public.gsheet_resv_input(date); + gsheet-resv 이전 판 재배포

create or replace function public.gsheet_resv_input(p_today date)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v_prop jsonb; v_days jsonb; v_set jsonb; v_busy jsonb;
begin
  if p_today is null then raise exception '날짜가 없습니다' using errcode = '22023'; end if;
  select d.data into v_prop from public.ops_docs d where d.col = 'property' and d.id = 'main';
  select coalesce(jsonb_object_agg(d.id, jsonb_strip_nulls(jsonb_build_object(
           'cleanSheet', case when jsonb_typeof(d.data -> 'cleanSheet') = 'object' then d.data -> 'cleanSheet' end,
           'fix', (select jsonb_object_agg(substr(k.key, 5), k.value -> 'v') from jsonb_each(d.data) k
                    where k.key like 'fix:%' and jsonb_typeof(k.value) = 'object' and k.value ->> 'v' in ('out', 'stay')),
           'rooms', case when d.id = p_today::text and jsonb_typeof(d.data -> 'rooms') = 'object' then
                      (select coalesce(jsonb_object_agg(r.key, jsonb_strip_nulls(jsonb_build_object('stay', r.value -> 'stay', 'clean', r.value -> 'clean'))), '{}'::jsonb)
                         from jsonb_each(d.data -> 'rooms') r where jsonb_typeof(r.value) = 'object') end))), '{}'::jsonb)
    into v_days
    from public.ops_docs d
   where d.col = 'roomDays' and d.id >= (p_today - 62)::text and d.id <= (p_today + 1)::text and d.id ~ '^\d{4}-\d{2}-\d{2}$';
  select jsonb_strip_nulls(jsonb_build_object(
           'stayCycle', case when jsonb_typeof(d.data -> 'stayCycle') = 'number' then d.data -> 'stayCycle' end,
           'forceDays', case when jsonb_typeof(d.data -> 'forceDays') = 'number' then d.data -> 'forceDays' end))
    into v_set from public.ops_docs d where d.col = 'settings' and d.id = 'main';
  select coalesce(jsonb_agg(substr(d.id, length(p_today::text) + 3) order by d.id), '[]'::jsonb)
    into v_busy
    from public.ops_docs d
   where d.col = 'roomSvc' and d.id like p_today::text || '\_\_%'
     and exists (select 1 from unnest(array['co', 'start', 'cleaned', 'done']) k   -- 서버 함수의 r.co || r.start || r.cleaned || r.done(참 값)과 같게
                  where d.data -> k is not null and d.data -> k not in ('null'::jsonb, 'false'::jsonb, '""'::jsonb, '0'::jsonb));
  return jsonb_build_object('today', p_today, 'prop', v_prop, 'days', coalesce(v_days, '{}'::jsonb),
    'settings', coalesce(v_set, '{}'::jsonb), 'busy', coalesce(v_busy, '[]'::jsonb));
end $f$;
revoke execute on function public.gsheet_resv_input(date) from public, anon, authenticated;
grant execute on function public.gsheet_resv_input(date) to service_role;
