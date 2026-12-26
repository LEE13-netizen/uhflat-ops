-- 0107 되돌리기. 화면을 먼저 이전 판으로(또는 단추가 저절로 숨음: 함수가 없으면 지금처럼 안내만).
--   남기는 것: guest_info 고유 조건(살아 있는 줄만 하나), 노쇼 상태 글 순서(guest_state), "살아 있는 줄 먼저" 고르기(guest_upsert · guest_note_set) — 취소된 줄과 새 줄이 함께 있으면 예전 조건을 다시 걸 수 없고, 동작은 예전과 같다.
--   아직 예약표에 없던 손님: 표시만 떼고 예전 「직접 추가한 예약」 모양으로 남는다(판 상태 유지). 손님 줄은 다음 연동에서 예약표에 없으면 "사라짐"(지우지 않음).
do $c$ begin perform cron.unschedule('guest_first'); exception when others then null; end $c$;
drop trigger if exists ops_docs_first_day on public.ops_docs;
drop trigger if exists ops_docs_first_guard on public.ops_docs;
drop trigger if exists ops_docs_first_guard_i on public.ops_docs;
drop trigger if exists ops_docs_first_guard_d on public.ops_docs;
drop trigger if exists guest_info_first_keep on public.guest_info;
update public.ops_docs set data = data - 'pre' where col = 'manualStays' and data ? 'pre';
create or replace function private.guest_sweep(p_branch text, p_seen jsonb, p_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare t date := (now() at time zone 'Asia/Seoul')::date; s_from date; s_to date;
  mv record; nnote int := 0;
  nfut int; ncand int; ncur int; ccand int; ngone int := 0; ncgone int := 0; nmoved int := 0;
  hold boolean := false; chold boolean := false; force boolean := false; skip text[] := '{}';
begin
  if jsonb_typeof(p_seen -> 'keys') <> 'array' or jsonb_array_length(p_seen -> 'keys') > 20000 then
    raise exception 'p_seen.keys는 2만 개까지 배열입니다.' using errcode = '22023';
  end if;
  s_from := (p_seen ->> 'from')::date; s_to := (p_seen ->> 'to')::date;
  if s_from is null or s_to is null or s_to < s_from then raise exception 'p_seen.from · to가 필요합니다.' using errcode = '22023'; end if;
  create temp table if not exists guest_seen_tmp (room text, ci date) on commit drop;
  truncate guest_seen_tmp;
  insert into guest_seen_tmp select k ->> 0, (k ->> 1)::date from jsonb_array_elements(p_seen -> 'keys') k;
  -- 0101: [확인하고 반영]은 많이 줄어도 멈추지 않으므로, 읽은 숙박이 하나도 없는 동은 통째로 못 읽은 것으로 보고 표시하지 않는다
  if p_confirmed then
    select coalesce(array_agg(distinct split_part(g.room_id, '-', 1)), '{}') into skip from public.guest_info g
     where g.branch_id = p_branch and g.gone_at is null and g.ci_date <= s_to and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where split_part(s.room, '-', 1) = split_part(g.room_id, '-', 1));
  end if;
  -- 1회 정리(③): 기한 안의 표시가 있으면 이번 한 번 멈춤 장치 없이 적고 표시를 지운다
  delete from private.guest_sweep_once w where w.branch_id = p_branch and w.until > now();
  force := found;

  -- 미래 줄(0054와 같음)
  select count(*) into nfut from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null;
  select count(*) into ncand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  -- 투숙 중 줄(0068): 읽은 범위 시작일(s_from ≤ 오늘)에 걸친 줄
  select count(*) into ncur from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null;
  select count(*) into ccand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  hold := not force and ncand > 5 and ncand * 10 > nfut * 3;   -- 한꺼번에 많이 사라짐 = 읽기 잘못일 가능성 → 적지 않음
  chold := not force and not p_confirmed and ccand > 5 and ccand * 10 > ncur * 3;

  -- 0099: 이번에 사라지는 줄의 특이사항을, 지우거나 표시하기 전에 같은 예약번호의 살아 있는 줄로 옮긴다(앞으로 올 예약 · 투숙 중 모두, 같은 연동 안에서).
  --   옮길 줄이 여럿이면(한 예약에 방 둘) 이번 연동에서 새로 나타나거나 바뀐 줄 → 글이 빈 줄 → 입실일이 가까운 줄 순서
  for mv in
    select g.id, (select y.id from public.guest_info y
                   where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                     and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date)
                   order by (y.updated_at = now()) desc, (y.note is null) desc, abs(y.ci_date - g.ci_date), y.room_id limit 1) dst
      from public.guest_info g
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.note is not null and g.gone_at is null and private.guest_reskey(g.res_no) is not null
       and ((not hold and g.ci_date > t and g.ci_date between s_from and s_to)
         or (not chold and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null))
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
     order by g.note_at desc nulls last loop
    if mv.dst is not null and private.guest_note_carry(mv.id, mv.dst) then nnote := nnote + 1; end if;
  end loop;

  if not hold and ncand > 0 then
    -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움(0054 그대로, 미래 줄만)
    delete from public.guest_info g
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.src <> 'manual'   -- 직접 넣은 줄은 지우지 않고 아래에서 표시만
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
       and g.note is null   -- 0099: 특이사항을 옮기지 못한 줄은 지우지 않고 아래에서 표시만
       and private.guest_reskey(g.res_no) is not null
       and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                      and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                      and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
    get diagnostics nmoved = row_count;
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ngone = row_count;
  end if;
  if not chold and ccand > 0 then
    -- 투숙 중 줄은 지우지 않고 표시만(기록 보존 · 되돌리기 = gone_at 비움)
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ncgone = row_count;
  end if;
  return jsonb_build_object('gone', ngone, 'moved', nmoved, 'goneHold', case when hold then ncand end, 'goneCur', ncgone, 'goneCurHold', case when chold then ccand end, 'forced', force, 'notes', nnote, 'skipB', to_jsonb(skip));
end $f$;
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
  private.guest_first_doc(text, jsonb, text, date, date, jsonb), private.guest_first_clear(text, jsonb, text, date), private.guest_first_day(date, timestamptz), private.guest_first_busy(text, text, date, date, uuid), private.guest_first_docguard(), private.guest_first_keep(), private.guest_first_lock(text);
drop index if exists public.guest_info_first;
alter table public.guest_info drop column if exists first_doc;
