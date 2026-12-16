-- 0069 되돌리기: gsheet_sync_mark를 0041 정의로(warn 상태 없음, nochange는 늘 비움). sync_runs 제약은 'warn' 줄이 없을 때만 원래대로(있으면 기록이라 지우지 않고 제약도 그대로 — 알림만).
create or replace function public.gsheet_sync_mark(p jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare s public.sync_state; st text := p ->> 'status'; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'clean' for update;
  if st = 'nochange' then
    update public.sync_state set last_ok_at = now(), fail_streak = 0, last_code = null, last_msg = null where source = 'clean';
  elsif st = 'fail' then
    update public.sync_state set last_code = code, last_msg = msg, fail_streak = fail_streak + 1 where source = 'clean';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (status, why, code, msg) values ('fail', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'clean';
    end if;
  else
    raise exception '알 수 없는 상태입니다' using errcode = '22023';
  end if;
end $function$;
do $$
begin
  if exists (select 1 from public.sync_runs where status = 'warn') then
    raise notice '0069 되돌리기: sync_runs에 warn 줄이 있어 제약은 그대로 둠';
  else
    alter table public.sync_runs drop constraint if exists sync_runs_status;
    alter table public.sync_runs add constraint sync_runs_status check (status = any (array['ok'::text, 'fail'::text]));
  end if;
end $$;
