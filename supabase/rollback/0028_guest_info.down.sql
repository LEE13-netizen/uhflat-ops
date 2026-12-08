-- 0028 되돌리기: 예약자 정보 표 · 함수 · 트리거 · 예약 작업을 지운다(이전에 없던 것만 — 백업 불필요)
-- 주의: guest_info의 예약자 정보가 모두 지워진다(되살리지 않음). pg_cron 확장은 다른 곳에서 쓸 수 있어 남긴다
select cron.unschedule(jobid) from cron.job where jobname = 'guest_purge';
drop trigger if exists ops_docs_guest_co on public.ops_docs;
drop function if exists private.guest_co_sync();
drop function if exists public.guest_get(text, date);
drop function if exists public.guest_list(date);
drop function if exists public.guest_put(jsonb, int);
drop function if exists public.guest_put_many(jsonb, text);
drop function if exists public.guest_log_list(date, date);
drop function if exists private.guest_upsert(jsonb, jsonb, int);
drop function if exists private.guest_phones(jsonb, jsonb, boolean);
drop function if exists private.guest_row(public.guest_info);
drop function if exists private.guest_stale();
drop function if exists private.guest_cofail();
drop function if exists private.guest_purge_branch(text);
drop function if exists private.guest_purge();
drop function if exists private.guest_log(jsonb, text, text, date, int, text[]);
drop function if exists private.guest_actor();
drop function if exists private.guest_row_due(public.guest_info);
drop function if exists private.guest_phone_due(public.guest_info);
drop function if exists private.guest_kst(date, int);
drop table if exists public.guest_view_log;
drop table if exists public.guest_purge_log;
drop table if exists public.guest_sync_fail;
drop table if exists public.guest_info;
-- 서약 판을 1로 되돌린다(0034가 만든 모양 그대로)
create or replace function private.pledge_cur()
returns integer language sql stable set search_path = '' as $f$ select 1 $f$;
