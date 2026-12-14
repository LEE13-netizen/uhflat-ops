-- 0068 되돌리기: 0054 guest_upsert · guest_put_sync, 0066 guest_board, 0028 guest_get · guest_list로. gone 표시는 그대로 둔다(필요하면 백업 표와 비교해 gone_at 비움).

update public.guest_info set locked = array_remove(locked, 'plan_out') where 'plan_out' = any(locked);

alter table public.guest_info drop constraint if exists guest_info_locked_ok;

alter table public.guest_info add constraint guest_info_locked_ok check (locked <@ array['name','res_no']::text[]);

drop table if exists private.guest_sweep_once;

create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end);
  g public.guest_info; old public.guest_info; ph jsonb; manual boolean; cur jsonb; chg boolean := false;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}'; v text; fromclean boolean := p ->> 'from' is not distinct from 'clean';
  redir boolean := false; mv public.guest_info;
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
  -- 0054(158 = 가): OPS에서 옮긴 손님이 예약표(청소표)에는 아직 옛 방이면, 옛 방에 줄을 되살리지 않고 옮긴 줄을 고친다
  if not manual and not exists (select 1 from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci) then
    select * into mv from public.guest_info x
     where x.branch_id = b and x.moved_from = v_room and x.ci_date = v_ci
       and (private.guest_reskey(x.res_no) is null or private.guest_reskey(p ->> 'resNo') is null or private.guest_reskey(x.res_no) = private.guest_reskey(p ->> 'resNo'))
     order by x.moved_at desc nulls last limit 1;
    if found then v_room := mv.room_id; redir := true; end if;
  end if;
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci for update;
  if found then
    old := g;
    if manual and p_version is distinct from g.version then
      raise exception '다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.' using errcode = '40001';
    end if;
    g.plan_out := greatest(g.plan_out, v_out);
    if manual then g.plan_out := v_out; end if;
  else
    g.branch_id := b; g.room_id := v_room; g.ci_date := v_ci; g.plan_out := v_out; g.src := v_src; g.version := 0; g.locked := '{}';
  end if;
  if private.guest_row_due(g) <= now() then
    raise exception '퇴실 1년이 지난 예약은 저장하지 않습니다.' using errcode = '22023';
  end if;
  -- 이름 · 예약번호: 사람이 고치면 잠금(locked), 연동 · 파일은 잠긴 칸 · 빈 값 · 청소표 값으로 덮지 않음
  if p ? 'name' and (manual or (nullif(btrim(p ->> 'name'), '') is not null and not fromclean and not 'name' = any(g.locked))) then
    v := nullif(btrim(p ->> 'name'), '');
    if g.name is distinct from v then f := f || 'name'::text; g.name := v; end if;
    if manual and 'name' = any(f) and not 'name' = any(g.locked) then g.locked := g.locked || 'name'::text; end if;
  end if;
  if p ? 'resNo' and (manual or (nullif(btrim(p ->> 'resNo'), '') is not null and not fromclean and not 'res_no' = any(g.locked))) then
    v := nullif(btrim(p ->> 'resNo'), '');
    if g.res_no is distinct from v then f := f || 'res_no'::text; g.res_no := v; end if;
    if manual and 'res_no' = any(f) and not 'res_no' = any(g.locked) then g.locked := g.locked || 'res_no'::text; end if;
  end if;
  if p ? 'phones' then
    if private.guest_phone_due(g) <= now() then
      if jsonb_array_length(coalesce(p -> 'phones', '[]'::jsonb)) > 0 and manual then
        raise exception '퇴실 3개월이 지나 연락처는 저장하지 않습니다.' using errcode = '22023';
      end if;
    else
      cur := '[]'::jsonb;
      if g.phone1 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone1, 's', g.phone1_src)); end if;
      if g.phone2 is not null then cur := cur || jsonb_build_array(jsonb_build_object('n', g.phone2, 's', g.phone2_src)); end if;
      ph := private.guest_phones(cur, p -> 'phones', manual);
      if ph is distinct from cur then f := f || 'phone'::text; end if;
      g.phone1 := ph -> 0 ->> 'n'; g.phone1_src := ph -> 0 ->> 's';
      g.phone2 := ph -> 1 ->> 'n'; g.phone2_src := ph -> 1 ->> 's';
    end if;
  end if;
  -- 손님 정보가 아닌 칸: 예약표 쪽에서만 받음(청소표 · 직접 고치기는 보내지 않음)
  if not manual and not fromclean then
    v := nullif(btrim(p ->> 'platform'), '');
    if v is not null and g.platform is distinct from v then g.platform := left(v, 40); chg := true; end if;
    v := nullif(btrim(p ->> 'sheetPos'), '');
    if v is not null and g.sheet_pos is distinct from v then g.sheet_pos := left(v, 20); chg := true; end if;
    if g.gone_at is not null then g.gone_at := null; chg := true; end if;   -- 예약표에 다시 나타남
    -- 0054: 예약표가 옮긴 뒤 방을 가리키면 "예약표와 다름"이 풀림(옛 방을 가리키면 redir = 그대로 둠)
    if not redir and g.moved_from is not null and g.id is not null then g.moved_from := null; chg := true; end if;
  end if;
  if g.id is null then
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src, updated_by, version,
                                   platform, sheet_pos, locked)
    values (b, v_room, v_ci, g.plan_out, g.name, g.res_no, g.phone1, g.phone1_src, g.phone2, g.phone2_src, v_src, (a ->> 'uid')::uuid, 1,
            g.platform, g.sheet_pos, g.locked)
    returning * into g;
  elsif cardinality(f) > 0 or chg or g.plan_out is distinct from old.plan_out or g.locked is distinct from old.locked then
    update public.guest_info x set plan_out = g.plan_out, name = g.name, res_no = g.res_no,
           phone1 = g.phone1, phone1_src = g.phone1_src, phone2 = g.phone2, phone2_src = g.phone2_src,
           platform = g.platform, sheet_pos = g.sheet_pos, gone_at = g.gone_at, locked = g.locked, moved_from = g.moved_from,
           updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
     where x.id = g.id returning * into g;
  end if;
  -- 옮김: 같은 예약번호의 "사라진 미래 줄"이 다른 객실 · 날짜에 있으면 그 줄을 지운다(룸체인지 · 날짜 변경, 125 = 가)
  if not manual and not fromclean and private.guest_reskey(g.res_no) is not null then
    delete from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual'
       and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no);
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f), 'redirected', redir);
end $f$;

revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  t date := (now() at time zone 'Asia/Seoul')::date; s_from date; s_to date; nfut int; ncand int; ngone int := 0; nmoved int := 0; hold boolean := false;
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

  -- 사라진 미래 줄(125 = 가). 읽은 범위 안 · 입실일이 오늘 뒤 · 직접 넣은 줄 아님 · 아직 사라짐 표시 없음
  if p_seen is not null then
    if jsonb_typeof(p_seen -> 'keys') <> 'array' or jsonb_array_length(p_seen -> 'keys') > 20000 then
      raise exception 'p_seen.keys는 2만 개까지 배열입니다.' using errcode = '22023';
    end if;
    s_from := (p_seen ->> 'from')::date; s_to := (p_seen ->> 'to')::date;
    if s_from is null or s_to is null or s_to < s_from then raise exception 'p_seen.from · to가 필요합니다.' using errcode = '22023'; end if;
    create temp table if not exists guest_seen_tmp (room text, ci date) on commit drop;
    truncate guest_seen_tmp;
    insert into guest_seen_tmp select k ->> 0, (k ->> 1)::date from jsonb_array_elements(p_seen -> 'keys') k;
    select count(*) into nfut from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null and g.moved_from is null;
    select count(*) into ncand from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null and g.moved_from is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    if ncand > 5 and ncand * 10 > nfut * 3 then
      hold := true;   -- 한꺼번에 많이 사라짐 = 읽기 잘못일 가능성 → 적지 않음(숫자만 돌려줌, 연동 화면이 표시)
    elsif ncand > 0 then
      -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움
      delete from public.guest_info g
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null and g.moved_from is null
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
         and private.guest_reskey(g.res_no) is not null
         and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                        and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                        and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
      get diagnostics nmoved = row_count;
      update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null and g.moved_from is null
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
      get diagnostics ngone = row_count;
    end if;
  end if;

  if changed > 0 or ngone > 0 or nmoved > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields) values (p_branch, null, 'SYS', 'import', changed + ngone + nmoved, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'gone', ngone, 'moved', nmoved, 'goneHold', case when hold then ncand end);
end $f$;

revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;

grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;

create or replace function public.guest_board(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; t date := (now() at time zone 'Asia/Seoul')::date; rows jsonb; n int; u uuid;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_date is null or p_date < t - 7 or p_date > t + 1 then
    raise exception '판 성함은 오늘 앞뒤(7일 전 ~ 내일)만 봅니다.' using errcode = '22023';
  end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'k', case when g.plan_out = p_date then 'out' else 'in' end) order by g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from public.guest_info g
   where g.branch_id = b and g.noshow_at is null and g.gone_at is null and g.name is not null
     and g.ci_date <= p_date
     and (g.plan_out > p_date or (g.plan_out = p_date and g.co_at is null and g.ci_date < p_date))
     and (g.ci_date < p_date or private.guest_ci_done(b, g));   -- 0066: 입실일이 지난 투숙객은 [입실] 기록 없이도 · 오늘 입실은 [입실] 뒤에만
  u := (a ->> 'uid')::uuid;
  if not exists (select 1 from public.guest_view_log l
                  where l.branch_id = b and l.uid = u and l.act = 'board' and l.ref_date = p_date and l.at > now() - interval '30 minutes') then
    insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n) values (b, u, a ->> 'dept', 'board', p_date, n);
  end if;
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale());
end $f$;

create or replace function public.guest_get(p_room text, p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select * into g from public.guest_info x
   where x.branch_id = b and x.room_id = p_room and x.ci_date <= p_date and x.plan_out >= p_date
   order by x.ci_date desc limit 1;
  perform private.guest_log(a, 'view', p_room, p_date, case when found then 1 else 0 end, null);
  return jsonb_build_object('row', case when found then private.guest_row(g) end, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;

create or replace function public.guest_list(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('room', g.room_id, 'name', g.name,
           'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src) order by g.room_id), '[]'::jsonb),
         count(*)
    into rows, n
    from public.guest_info g
    join public.ops_docs d on d.col = 'roomDays' and d.id = to_char(p_date, 'YYYY-MM-DD') and d.branch_id = b
   where g.branch_id = b and g.ci_date < p_date and g.plan_out > p_date
     and d.data -> 'rooms' -> g.room_id ->> 'stay' = '연박';
  perform private.guest_log(a, 'list', null, p_date, n, null);
  return jsonb_build_object('rows', rows, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;
