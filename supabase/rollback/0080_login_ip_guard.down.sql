-- 0080 되돌리기: IP 실패 표 · 함수 2개를 지운다(하루 보관 기록이라 지워도 업무 기록 손실 없음).
-- 서버 함수 login은 함수가 없으면 IP 검사를 건너뛰고(열림 쪽) 계정별 시간 잠금만 쓴다.
drop function if exists public.login_ip_fail_add(text);
drop function if exists public.login_ip_count(text, int);
drop table if exists public.login_ip_fail;
