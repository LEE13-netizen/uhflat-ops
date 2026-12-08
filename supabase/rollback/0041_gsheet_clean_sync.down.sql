-- 0041 되돌리기: 예약 작업 해제 → 함수 · 표 삭제. 확장(pg_cron · pg_net)은 남긴다(0028 · 0039 삭제 작업도 씀).
-- roomDays에 들어간 청소표 값은 파일 올리기와 같은 자리라 지우지 않는다(되돌릴 것 없음). sync_runs(반영 기록)는 지우기 전에 내보낸다.
do $c$ begin
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname in ('gsheet-clean', 'gsheet-purge');
exception when undefined_table or invalid_schema_name then null;
end $c$;
drop function if exists public.gsheet_apply_clean(jsonb);
drop function if exists public.gsheet_sync_mark(jsonb);
drop function if exists public.gsheet_seen_get(date);
drop function if exists public.gsheet_try_start(text);
drop function if exists public.gsheet_may_trigger(uuid);
drop function if exists public.gsheet_call_ok(text);
drop function if exists private.gsheet_purge();
drop function if exists private.clean_sheet_keys_ok(jsonb);   -- 0040이 이미 쓰고 있으면 0040을 먼저 되돌린다
drop policy if exists "sync runs read" on public.sync_runs;
drop policy if exists "sync state read" on public.sync_state;
drop function if exists private.gsheet_viewer();
drop table if exists private.gsheet_seen;
drop table if exists public.sync_state;
drop table if exists public.sync_runs;
