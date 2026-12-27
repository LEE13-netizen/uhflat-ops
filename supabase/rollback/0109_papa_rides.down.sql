-- 0109 되돌리기. 화면 · 구글 스크립트의 PAPA를 먼저 끈다. 원본은 시트라 다시 채울 수 있지만, 직원이 누른 것(방 고름 · 우리 객실 아님)은 사라진다(감사 기록에는 남음).
do $c$ begin perform cron.unschedule('papa_tick'); exception when others then null; end $c$;
do $c$ begin perform cron.unschedule('papa_purge'); exception when others then null; end $c$;
drop function if exists public.papa_can(), public.papa_list(date, date), public.papa_get(bigint), public.papa_pick_list(bigint), public.papa_act(bigint, text, text), public.papa_put(jsonb);
drop function if exists private.papa_tick(timestamptz), private.papa_push(public.papa_rides, text), private.papa_purge(), private.papa_one(bigint), private.papa_log(jsonb, public.papa_rides, int, text[]), private.papa_row(public.papa_rides), private.papa_state(public.papa_rides),
  private.papa_match(public.papa_rides), private.papa_guest(text, text, date, text), private.papa_ours(text, text), private.papa_due(public.papa_rides), private.papa_words(text), private.papa_tel8(text);
drop table if exists public.papa_pax, public.papa_sync, public.papa_rides;
delete from private.audit_tables where tbl = 'public.papa_rides';
