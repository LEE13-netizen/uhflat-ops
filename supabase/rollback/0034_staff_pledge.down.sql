-- 0034 되돌리기: 직원 보호 서약 동의 기록 표(staff_pledges)와 규칙을 없앤다(0033까지의 상태)
-- 주의: 표를 지우므로 쌓인 동의 기록이 사라진다. 되돌리기 전에 내보낸다:
--       create table private.backup_staff_pledges_0034 as select * from public.staff_pledges;
-- 화면(web/auth.js)은 표가 없으면 서약을 띄우지 않고 예전처럼 시작한다(로그인이 막히지 않음).
drop table if exists public.staff_pledges;
drop function if exists private.pledge_guard();
drop function if exists private.pledge_ok(integer);
drop function if exists private.pledge_cur();
