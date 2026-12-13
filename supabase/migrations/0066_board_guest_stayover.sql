-- 0066 판 성함: 입실일이 지난 투숙객은 [입실] 기록이 없어도 보임 — guest_board 한 함수의 조건 한 줄만 바꿈
-- 근거(대표 지시 2026-12-13, Ops 6기 전달): Ops 6기 채팅 원문(약 03:5x UTC) "퇴실 o 은 진짜 아닌거같아 , / 그리고 카드아래에 투숙 중 객실은 성함 표기해줘야해"
--   Ops 해석(대표가 다르면 정정): 질문 229 = 나 · 질문 221(입실일이 지난 연박 손님 성함)도 함께 닫음.
--   결정 157 "[입실]을 누른 손님만 성함"을 바꾼다: 입실일이 지났고 퇴실 전인 투숙객은 [입실] 기록이 없어도 판에 성함.
--   오늘 입실 예정이면서 [입실]을 아직 안 누른 방은 지금처럼 성함을 감춘다("입실 대기").
--   승인 범위(Ops 해석 — 0048 · 0052 때처럼 이 지시를 승인으로 봄): 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 Ops "적용 직전" 알림 뒤.
-- 원인(검수 수정 1 보고, 운영 읽기만): 0054 guest_board가 private.guest_ci_done(roomSvc ci 칸)이 있는 줄만 돌려줌 →
--   OPS 운영 전(12월 말 오픈)에 들어온 연박 손님은 [입실] 기록이 없어 판에 성함이 하나도 안 보였다.
-- 바꾸는 것: where 조건 "private.guest_ci_done(b, g)" → "(g.ci_date < p_date or private.guest_ci_done(b, g))". 나머지는 0054와 한 글자도 같다.
-- 그대로인 것: 볼 사람(guest_actor = 프론트 · 관리 · OWNER 개인 계정, 공용 PIN 거절) · 조회 기록(guest_view_log 30분 묶음) · 날짜 범위(7일 전 ~ 내일)
--   · 돌려주는 칸(room · name · k만, 예약번호 · 연락처 없음) · 0028 · 0050 자동 삭제(guest_purge_branch) · 노쇼 · 사라진 줄 제외 · 권한(grant)
--   · 키핑 · 시설은 화면도 서버도 호수만(guest_actor가 거절). guest_ci_done · guest_move · guest_put_sync · 표 구조 변경 없음.
-- 한계: 입실일이 지났는데 실제로 오지 않은 손님(노쇼 처리 전)도 "투숙 중" 성함으로 보인다 — 노쇼 처리(6단계)를 하면 빠진다.
-- 되돌리기: supabase/rollback/0066_board_guest_stayover.down.sql(0054 판으로). 여러 번 돌려도 같다.

create or replace function public.guest_board(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; t date := (now() at time zone 'Asia/Seoul')::date; rows jsonb; n int; u uuid;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_date is null or p_date < t - 7 or p_date > t + 1 then
    raise exception '판 성함은 오늘 앞뒤(7일 전 ~ 내일)만 봅니다.' using errcode = '22023';
  end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'k', case when g.plan_out = p_date then 'out' else 'in' end) order by g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from public.guest_info g
   where g.branch_id = b and g.noshow_at is null and g.gone_at is null and g.name is not null
     and g.ci_date <= p_date
     and (g.plan_out > p_date or (g.plan_out = p_date and g.co_at is null and g.ci_date < p_date))
     and (g.ci_date < p_date or private.guest_ci_done(b, g));   -- 0066: 입실일이 지난 투숙객은 [입실] 기록 없이도 · 오늘 입실은 [입실] 뒤에만
  u := (a ->> 'uid')::uuid;
  if not exists (select 1 from public.guest_view_log l
                  where l.branch_id = b and l.uid = u and l.act = 'board' and l.ref_date = p_date and l.at > now() - interval '30 minutes') then
    insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n) values (b, u, a ->> 'dept', 'board', p_date, n);
  end if;
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale());
end $f$;
