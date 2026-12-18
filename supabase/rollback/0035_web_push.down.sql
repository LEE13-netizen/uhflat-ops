-- 0035 되돌리기: 웹 푸시 함수 · 예약 작업 지움. 표(push_subs · push_log)는 남긴다 — 보낸 기록(누가 · 언제 받았나)을 지우지 않기 위해(기록 보존 규칙).
-- 표까지 지우려면 대표 승인 뒤 따로: drop table public.push_log; drop table public.push_subs;
do $d$ begin perform cron.unschedule('push_purge') where exists (select 1 from cron.job where jobname = 'push_purge'); exception when others then null; end $d$;
drop function if exists public.push_subscribe(text, text, text, text);
drop function if exists public.push_unsubscribe(text);
drop function if exists public.push_my_subs();
drop function if exists public.push_opened(bigint);
drop function if exists public.push_targets(text, uuid[]);
drop function if exists public.push_log_start(text, uuid, bigint, text, text, text);
drop function if exists public.push_log_done(bigint, text, int);
drop function if exists private.push_purge();
drop function if exists public.push_vapid_get();
drop function if exists public.push_vapid_init(text);
drop function if exists public.push_vapid_public();
-- Vault 'push_vapid'는 남긴다(다시 적용하면 같은 키 → 기기 구독 그대로).
