-- 0111 최종 청소표의 완료를 객실 기록에서 읽기 — 대표 결정 579 = 가(2026-12-28): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 새 읽기 함수 하나만. 표 · 칸 · 자료 · 기존 함수 · 권한 변경 없음(roomSvc · roomDays에 쓰지 않음 — 누가 · 언제가 없는 값을 직원 기록처럼 만들지 않는다). 여러 번 돌려도 같음
--   clean_sheet_done(시작일, 끝일, 동, 호수) → { rows: [[날짜, 동, 호수, 종류, 상태]], days: [[날짜, 동, 최종]] }
--     상태 1 = 완료 · 0 = 완료 칸은 「완료」인데 메모에 청소 안 함(결정 180과 같은 뜻) — 화면이 청소로 세지 않게 따로 준다. 노쇼 · 정비X는 돌려주지 않는다
--     최종 1 = 그 날이 지난 뒤 다시 읽은 자료(그 전에는 그날 아침에 읽은 중간본). 오늘 · 앞날은 돌려주지 않는다
--   돌려주지 않는 것: 배달 · 까닭 코드 · 금액 · 정산 탭 · 완료 칸의 다른 글 · 건수 — settle_clean_read(0102)의 볼 사람은 그대로
-- 보는 사람: 같은 지점 활성 로그인 직원(ops_docs 읽기와 같은 fb_branch — 공용 PIN 계정은 스위치가 켜졌을 때만). 로그인 전 · 비활성 거절
-- 한 번에: 호수를 정하면 400일, 아니면 31일까지
-- 되돌리기: supabase/rollback/0111_clean_sheet_done.down.sql

create or replace function public.clean_sheet_done(p_from date, p_to date, p_bld text default null, p_no text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare v_b text := (select private.fb_branch()); v_today date := (now() at time zone 'Asia/Seoul')::date; v_to date;
begin
  if v_b is null then raise exception '로그인한 직원만 볼 수 있습니다' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > (case when p_no is null then 30 else 400 end)
     or (p_bld is not null and p_bld not in ('main', 'annex')) or (p_no is not null and p_no !~ '^\d{3,4}$') then
    raise exception '날짜 · 동 · 호수가 맞지 않습니다' using errcode = '22023'; end if;
  v_to := least(p_to, v_today - 1);
  return (
    with s as (
      select t.date, t.bld, t.payload,
             (t.code is null and greatest(t.updated_at, l.checked_at) >= ((t.date + 1)::timestamp at time zone 'Asia/Seoul')) fin
        from public.settle_clean_day t
        left join public.settle_clean_list l on l.branch_id = t.branch_id and l.ym = to_char(t.date, 'YYYY-MM')
       where t.branch_id = v_b and t.date between p_from and v_to and (p_bld is null or t.bld = p_bld) and t.payload is not null),
    r as (
      select distinct s.date, s.bld, x ->> 0 no, case x ->> 2 when '청소' then '객실청소' when '전체' then '전체재실' else '재실청소' end kind, case when x ->> 4 = 'neg' then 0 else 1 end st
        from s, jsonb_array_elements(s.payload -> 'list') x
       where x ->> 6 = '1' and x ->> 2 in ('청소', '전체', '재실') and x ->> 4 not in ('noshow', 'x') and (p_no is null or x ->> 0 = p_no))
    select jsonb_build_object(
      'rows', coalesce((select jsonb_agg(jsonb_build_array(r.date, r.bld, r.no, r.kind, r.st) order by r.date, r.bld, r.no, r.st desc, r.kind) from r), '[]'::jsonb),
      'days', coalesce((select jsonb_agg(jsonb_build_array(s.date, s.bld, s.fin::int) order by s.date, s.bld) from s), '[]'::jsonb)));
end $f$;
revoke execute on function public.clean_sheet_done(date, date, text, text) from public, anon;
grant execute on function public.clean_sheet_done(date, date, text, text) to authenticated;
