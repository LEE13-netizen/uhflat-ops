-- 0034 되돌리기: 직원 보호 서약 동의 기록 표(staff_pledges)와 규칙을 없앤다(0033까지의 상태)
-- 주의: 표를 지우므로 쌓인 동의 기록이 사라진다. 되돌리기 전에 내보낸다:
--       create table private.backup_staff_pledges_0034 as select * from public.staff_pledges;
-- 주의(2026-12-08부터): 화면(web/auth.js)은 표가 없으면 로그인 직후 모든 계정을 막는다("동의 기록을 확인하지 못했습니다").
--       되돌리기 전에 화면을 먼저 고쳐 배포한다(건너뛰는 길은 0034 운영 적용 뒤 지웠다).
drop table if exists public.staff_pledges;
drop function if exists private.pledge_guard();
drop function if exists private.pledge_ok(integer);
drop function if exists private.pledge_cur();
