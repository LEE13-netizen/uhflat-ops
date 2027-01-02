-- 0126 되돌리기: 함수와 예약 작업만 없앤다. 기록 표(private.minor_stay · private.minor_form)는 남긴다 — 표까지 지우려면 대표 승인 뒤 따로
do $$ begin perform cron.unschedule('minor_purge'); exception when others then null; end $$;
drop function if exists private.minor_purge();
drop function if exists public.minor_form_put(text, text, text);
drop function if exists public.minor_form();
drop function if exists public.minor_act(text, date, text, text);
drop function if exists public.minor_get(text, date);
drop function if exists private.minor_row(private.minor_stay);
drop function if exists private.minor_find(text, text, date);
drop function if exists private.minor_note(jsonb, text, text, text, text);
