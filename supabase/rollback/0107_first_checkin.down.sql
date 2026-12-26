-- 0107 되돌리기. 화면을 먼저 이전 판으로(또는 단추가 저절로 숨음: 함수가 없으면 지금처럼 안내만).
--   남기는 것: guest_info 고유 조건(살아 있는 줄만 하나)과 "살아 있는 줄 먼저" 고르기(guest_upsert · guest_note_set) — 취소된 줄과 새 줄이 함께 있으면 예전 조건을 다시 걸 수 없고, 동작은 예전과 같다.
--   아직 예약표에 없던 손님: 표시만 떼고 예전 「직접 추가한 예약」 모양으로 남는다(판 상태 유지). 손님 줄은 다음 연동에서 예약표에 없으면 "사라짐"(지우지 않음).
do $c$ begin perform cron.unschedule('guest_first'); exception when others then null; end $c$;
drop trigger if exists ops_docs_first_day on public.ops_docs;
drop trigger if exists ops_docs_first_guard on public.ops_docs;
drop trigger if exists guest_info_first_keep on public.guest_info;
update public.ops_docs set data = data - 'pre' where col = 'manualStays' and data ? 'pre';
create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  w jsonb := '{"gone":0,"moved":0,"goneHold":null,"goneCur":0,"goneCurHold":null,"forced":false,"notes":0}';
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' - 'from' || jsonb_build_object('src', 'sheet', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;

  if p_seen is not null then w := private.guest_sweep(p_branch, p_seen); end if;   -- 0100: 뒷부분은 private.guest_sweep(하는 일 · 결과 칸은 그대로)

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip) || w;
end $f$;
create or replace function public.guest_put_many(p_rows jsonb, p_from text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb;
begin
  a := private.guest_actor();
  if p_from not in ('resv','clean') then raise exception 'p_from = resv | clean' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 올릴 수 있습니다.' using errcode = '22023';
  end if;
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      r := private.guest_upsert(a, e - 'src' || jsonb_build_object('src', 'upload', 'from', p_from,
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', p_from)), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;   -- 기한 지남 · 형식 틀림은 건너뜀
    end;
  end loop;
  perform private.guest_log(a, 'import', null, null, changed, array[p_from]);
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip);
end $f$;
drop function if exists public.guest_first_can(), public.guest_first_put(jsonb), public.guest_first_move(text, date, text), public.guest_first_cancel(text), public.guest_first_same(text);
drop function if exists private.guest_first_tick(), private.guest_first_day_saved(), private.guest_first_close(text, text), private.guest_first_sync(text, jsonb, text), private.guest_first_eq(public.guest_info, jsonb, boolean),
  private.guest_first_doc(text, jsonb, text, date, date, jsonb), private.guest_first_day(date, timestamptz), private.guest_first_busy(text, text, date, date, uuid), private.guest_first_docguard(), private.guest_first_keep(), private.guest_first_lock(text);
drop index if exists public.guest_info_first;
alter table public.guest_info drop column if exists first_doc;
