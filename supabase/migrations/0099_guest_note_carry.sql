-- 0099 예약표 연동 고침 둘 — ① 방 · 날짜가 바뀌어도 특이사항(0091 note)이 예약을 따라감 ② 대기가 30분을 넘어도 새로 읽은 내용이면 [확인하고 반영]이 됨
--   근거: 전체 재검수(대표 결정 467 = 가) D1. 결정 380 = 나("특이사항은 손님 · 예약에 붙는다")를 예약이 옮겨질 때도 지킨다. D4(②). 승인 = 대표 결정 468 = 가 · 469 = 가(2026-12-23): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--   원인: guest_put_sync는 새 줄을 먼저 넣고, 그 뒤 "옮김" 단계에서 옛 줄을 지운다. 0091의 특이사항 옮기기는 새 줄을 넣는 순간 이미 "사라짐"(gone_at)인 줄에서만 되어,
--         같은 연동에서 지워지는 앞으로 올 예약의 글은 옮겨지지 않고 없어졌다. 투숙 중 손님은 다음 연동에야 따라왔다.
-- 바꾸는 것(함수만 — 표 · 칸 · 권한 · 자료 변경 없음)
-- 1) private.guest_note_carry(옛 줄, 새 줄): 특이사항을 옮긴다(옛 줄은 비움). 새 줄에 다른 글이 있으면 "나중 글 / 먼저 글"로 둘 다, 같은 글이면 한 번만.
--    합쳐 200자를 넘으면 옮기지 않고 false → 부르는 쪽이 옛 줄을 지우지 않는다(글을 자르지 않음).
-- 2) guest_put_sync(0068 판 바탕): 지우기 · 표시 바로 앞에서 옮김. 특이사항이 남은 줄은 지우지 않고 "사라짐" 표시만. 결과에 notes(옮긴 수).
-- 3) guest_upsert(0091 판 바탕): 사라진 미래 줄을 지우기 전에도 옮김 · 베끼기 → 옮기기(직원이 지운 글이 다음 연동에 되살아나지 않게).
-- 4) gsheet_resv_confirm(0045 판 바탕, 조건 한 줄): 처음 멈춘 시각(hold_at)은 다시 읽어도 그대로라 30분이 지나면 계속 거절되던 것 → 마지막으로 읽은 시각 기준.
--    hold_at(화면 · 다시 읽기 판단)은 그대로 둔다. 다시 읽기가 멈춘 오래된 대기는 지금처럼 거절.
-- 한계: 예약번호가 없는 줄은 옮길 곳을 알 수 없어 옛 줄에 남는다(지우지 않음). 이미 없어진 글은 이 규칙이 되살리지 않는다(감사 기록 0039에 값이 있음).
-- 되돌리기: supabase/rollback/0099_guest_note_carry.down.sql. 여러 번 돌려도 같다.

create or replace function private.guest_note_carry(p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $f$
declare s public.guest_info; d public.guest_info; v text; newer boolean;
begin
  if p_from is null or p_to is null or p_from = p_to then return false; end if;
  select * into s from public.guest_info x where x.id = p_from for update;
  select * into d from public.guest_info x where x.id = p_to for update;
  if s.id is null or d.id is null or s.note is null or s.branch_id <> d.branch_id then return false; end if;
  newer := d.note is null or coalesce(s.note_at, '-infinity'::timestamptz) > coalesce(d.note_at, '-infinity'::timestamptz);   -- 옛 줄의 글이 더 나중인가
  v := case when d.note is null then s.note
            when position(s.note in d.note) > 0 then d.note
            when position(d.note in s.note) > 0 then s.note
            when newer then s.note || ' / ' || d.note
            else d.note || ' / ' || s.note end;
  if length(v) > 200 then return false; end if;
  if v is distinct from d.note then
    update public.guest_info x set note = v, note_at = case when newer then s.note_at else d.note_at end, note_by = case when newer then s.note_by else d.note_by end,
           updated_at = now(), version = x.version + 1 where x.id = d.id;
  end if;
  update public.guest_info x set note = null, note_at = null, note_by = null, updated_at = now(), version = x.version + 1 where x.id = s.id;
  return true;
end $f$;
revoke execute on function private.guest_note_carry(uuid, uuid) from public, anon, authenticated;

create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  t date := (now() at time zone 'Asia/Seoul')::date; s_from date; s_to date;
  mv record; nnote int := 0;
  nfut int; ncand int; ncur int; ccand int; ngone int := 0; ncgone int := 0; nmoved int := 0;
  hold boolean := false; chold boolean := false; force boolean := false;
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

  if p_seen is not null then
    if jsonb_typeof(p_seen -> 'keys') <> 'array' or jsonb_array_length(p_seen -> 'keys') > 20000 then
      raise exception 'p_seen.keys는 2만 개까지 배열입니다.' using errcode = '22023';
    end if;
    s_from := (p_seen ->> 'from')::date; s_to := (p_seen ->> 'to')::date;
    if s_from is null or s_to is null or s_to < s_from then raise exception 'p_seen.from · to가 필요합니다.' using errcode = '22023'; end if;
    create temp table if not exists guest_seen_tmp (room text, ci date) on commit drop;
    truncate guest_seen_tmp;
    insert into guest_seen_tmp select k ->> 0, (k ->> 1)::date from jsonb_array_elements(p_seen -> 'keys') k;
    -- 1회 정리(③): 기한 안의 표시가 있으면 이번 한 번 멈춤 장치 없이 적고 표시를 지운다
    delete from private.guest_sweep_once w where w.branch_id = p_branch and w.until > now();
    force := found;

    -- 미래 줄(0054와 같음)
    select count(*) into nfut from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null;
    select count(*) into ncand from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    -- 투숙 중 줄(0068): 읽은 범위 시작일(s_from ≤ 오늘)에 걸친 줄
    select count(*) into ncur from public.guest_info g
     where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null;
    select count(*) into ccand from public.guest_info g
     where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    hold := not force and ncand > 5 and ncand * 10 > nfut * 3;   -- 한꺼번에 많이 사라짐 = 읽기 잘못일 가능성 → 적지 않음
    chold := not force and ccand > 5 and ccand * 10 > ncur * 3;

    -- 0099: 이번에 사라지는 줄의 특이사항을, 지우거나 표시하기 전에 같은 예약번호의 살아 있는 줄로 옮긴다(앞으로 올 예약 · 투숙 중 모두, 같은 연동 안에서).
    --   옮길 줄이 여럿이면(한 예약에 방 둘) 이번 연동에서 새로 나타나거나 바뀐 줄 → 글이 빈 줄 → 입실일이 가까운 줄 순서
    for mv in
      select g.id, (select y.id from public.guest_info y
                     where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                       and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date)
                     order by (y.updated_at = now()) desc, (y.note is null) desc, abs(y.ci_date - g.ci_date), y.room_id limit 1) dst
        from public.guest_info g
       where g.branch_id = p_branch and g.note is not null and g.gone_at is null and private.guest_reskey(g.res_no) is not null
         and ((not hold and g.ci_date > t and g.ci_date between s_from and s_to)
           or (not chold and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null))
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
       order by g.note_at desc nulls last loop
      if mv.dst is not null and private.guest_note_carry(mv.id, mv.dst) then nnote := nnote + 1; end if;
    end loop;

    if not hold and ncand > 0 then
      -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움(0054 그대로, 미래 줄만)
      delete from public.guest_info g
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.src <> 'manual'   -- 직접 넣은 줄은 지우지 않고 아래에서 표시만
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
         and g.note is null   -- 0099: 특이사항을 옮기지 못한 줄은 지우지 않고 아래에서 표시만
         and private.guest_reskey(g.res_no) is not null
         and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                        and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                        and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
      get diagnostics nmoved = row_count;
      update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
      get diagnostics ngone = row_count;
    end if;
    if not chold and ccand > 0 then
      -- 투숙 중 줄은 지우지 않고 표시만(기록 보존 · 되돌리기 = gone_at 비움)
      update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
       where g.branch_id = p_branch and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
      get diagnostics ncgone = row_count;
    end if;
  end if;

  if changed > 0 or ngone > 0 or nmoved > 0 or ncgone > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields) values (p_branch, null, 'SYS', 'import', changed + ngone + nmoved + ncgone, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'gone', ngone, 'moved', nmoved,
    'goneHold', case when hold then ncand end, 'goneCur', ncgone, 'goneCurHold', case when chold then ccand end, 'forced', force, 'notes', nnote);
end $f$;
revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;

create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end);
  g public.guest_info; old public.guest_info; ph jsonb; manual boolean; cur jsonb; chg boolean := false;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}'; v text; fromclean boolean := p ->> 'from' is not distinct from 'clean';
  redir boolean := false; mv public.guest_info;
  v_mid text; v_mk text;   -- 0062 메신저 아이디 · 종류
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
  -- 0068(239 = 나): 0054의 "옮긴 손님을 옛 방에 되살리지 않기"(158)를 없앤다 — 예약표가 가리키는 방이 기준
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci for update;
  if found then
    old := g;
    if manual and p_version is distinct from g.version then
      raise exception '다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.' using errcode = '40001';
    end if;
    if manual then
      g.plan_out := v_out;
    elsif fromclean then
      g.plan_out := greatest(g.plan_out, v_out);                    -- 청소표: 지금처럼 늘기만
    elsif g.co_at is null then
      g.plan_out := v_out;                                          -- 0068(238 · 239): 예약표 값 그대로(짧아진 숙박도 반영, 잠금 없음)
    end if;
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
  -- 0062(결정 211 · 210): 메신저 아이디 · 종류 — 예약표 연동(from resv)에서만 받는다. p에 'msg' 칸이 있으면(null 포함) 그 값으로 맞춘다 =
  --   예약표에서 아이디가 사라지면 다음 연동 때 비운다. 기한은 연락처와 같다(3개월 — 지나면 받지 않고, 04:10 삭제가 지움). 모양이 틀리면 버림(줄은 받음)
  if p ? 'msg' and not manual and not fromclean then
    v_mid := nullif(btrim(p -> 'msg' ->> 'id'), ''); v_mk := nullif(btrim(p -> 'msg' ->> 'kind'), '');
    if v_mid is null or not private.guest_msg_ok(v_mid, v_mk) or private.guest_phone_due(g) <= now() then v_mid := null; v_mk := null; end if;
    if g.msg_id is distinct from v_mid or g.msg_kind is distinct from v_mk then f := f || 'msg'::text; g.msg_id := v_mid; g.msg_kind := v_mk; end if;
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
                                   platform, sheet_pos, locked, msg_id, msg_kind)
    values (b, v_room, v_ci, g.plan_out, g.name, g.res_no, g.phone1, g.phone1_src, g.phone2, g.phone2_src, v_src, (a ->> 'uid')::uuid, 1,
            g.platform, g.sheet_pos, g.locked, g.msg_id, g.msg_kind)
    returning * into g;
  elsif cardinality(f) > 0 or chg or g.plan_out is distinct from old.plan_out or g.locked is distinct from old.locked then
    update public.guest_info x set plan_out = g.plan_out, name = g.name, res_no = g.res_no,
           phone1 = g.phone1, phone1_src = g.phone1_src, phone2 = g.phone2, phone2_src = g.phone2_src,
           platform = g.platform, sheet_pos = g.sheet_pos, gone_at = g.gone_at, locked = g.locked, moved_from = g.moved_from,
           msg_id = g.msg_id, msg_kind = g.msg_kind,
           updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
     where x.id = g.id returning * into g;
  end if;
  -- 0091(결정 380 = 나): 같은 예약번호의 "사라진" 옛 줄(미래 줄 · 투숙 중 줄 모두 — 0068 gone_at 표시 길)에 특이사항이 있고 이 줄이 비었으면 옮긴다.
  --   예약이 방 · 날짜를 옮겨도 특이사항이 따라간다. 아래 "지우기"보다 먼저. 옮긴 것은 이 update가 감사 기록(0039)에 남는다(note 칸 값 · 누가 = 연동)
  if not manual and not fromclean and g.note is null and private.guest_reskey(g.res_no) is not null then
    select x.* into mv from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.note is not null
       and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no)
     order by x.note_at desc nulls last limit 1;
    if found then
      perform private.guest_note_carry(mv.id, g.id);   -- 0099: 베끼지 않고 옮긴다(옛 줄에 남으면 직원이 지운 글이 다음 연동에 되살아남)
      select x.* into g from public.guest_info x where x.id = g.id;
    end if;
  end if;
  -- 옮김: 같은 예약번호의 "사라진 미래 줄"이 다른 객실 · 날짜에 있으면 그 줄을 지운다(룸체인지 · 날짜 변경, 125 = 가)
  --   0099: 지우기 전에 그 줄의 특이사항을 이 줄로 옮긴다(이 줄에 글이 있으면 둘 다). 옮기지 못한 줄(200자 넘음)은 지우지 않는다
  if not manual and not fromclean and private.guest_reskey(g.res_no) is not null then
    for mv in select x.* from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual' and x.ci_date > (now() at time zone 'Asia/Seoul')::date
       and x.note is not null and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no)
     order by x.note_at desc nulls last loop
      perform private.guest_note_carry(mv.id, g.id);
    end loop;
    delete from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual' and x.ci_date > (now() at time zone 'Asia/Seoul')::date
       and x.note is null and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no);
    select x.* into g from public.guest_info x where x.id = g.id;   -- 옮긴 글 · 판을 돌려줄 줄에 반영
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f), 'redirected', redir);
end $f$;
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

-- 4) 프론트 [확인하고 반영]
create or replace function public.gsheet_resv_confirm()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); s public.sync_state; r jsonb;
begin
  if a is null or a ->> 'kind' <> 'personal' or not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO', 'MG')) then
    raise exception '예약표 반영 확인은 프론트 · 관리 개인 계정만 할 수 있습니다' using errcode = '42501';
  end if;
  select * into s from public.sync_state where source = 'resv' for update;
  if s.pending is null then raise exception '확인을 기다리는 예약표 반영이 없습니다' using errcode = '22023'; end if;
  -- 0099: 30분은 "처음 멈춘 시각(hold_at)"이 아니라 "마지막으로 읽은 시각(pending.at)"부터 센다. 읽은 시각이 없으면 예전처럼 hold_at
  if coalesce((s.pending ->> 'at')::bigint, (extract(epoch from s.hold_at) * 1000)::bigint, 0) < (extract(epoch from now() - interval '30 minutes') * 1000)::bigint then
    raise exception '확인을 기다린 지 30분이 지났습니다. 다음 자동 읽기(10분 안) 뒤 다시 확인해 주십시오' using errcode = '22023';
  end if;
  r := private.resv_write(s.pending, 'button');
  update public.sync_state set pending = null, hold_at = null, hold_diff = null, last_code = null, last_msg = null,
         last_change_at = now(), rooms_changed = coalesce((s.pending ->> 'n')::int, 0)
   where source = 'resv';
  return r;
end $f$;
revoke execute on function public.gsheet_resv_confirm() from public, anon;
grant execute on function public.gsheet_resv_confirm() to authenticated;
