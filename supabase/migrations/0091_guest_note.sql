-- 0091 객실 특이사항 — 손님(예약)에 붙는 짧은 메모(대표 결정 380 = 나 · 381 = 가)
--   근거: 대표 지시(2026-12-20 Ops 11기 채팅, 줄바꿈은 " / ") "… 그냥 객실 특이사항 메모란 하나만 예약자 옆에 작게 확인 가능하게 넣어줘 … 고치기는 메모 수정이라고 바꿔주고
--         거기 안에 특이사항 메모 넣을 시 이름 옆에 들어가게" · 대표 답(같은 날, Ops 전달) "380 나 381가".
--   380 = 나: 특이사항은 객실이 아니라 손님(예약 = guest_info 한 줄)에 붙는다 — 새 DB 규칙(질문에 밝힘, Ops 해석으로 시험 DB 진행 · PR 합치기 승인).
--   381 = 가: 키핑 · 시설에도 특이사항을 보인다(이름 · 예약번호 · 연락처 · 날짜는 빼고 글만). 입력 칸 안내 "손님 이름 · 연락처는 적지 마세요".
--   Ops 확인(2026-12-20): 칸 하나 + 옮김 처리(0068 gone_at 길 포함, 옮긴 것 감사 기록) · 키핑 · 시설 읽기도 조회 기록 1줄 · 오늘 입실 예정(입실 전) 방도 키핑에 보임.
--   운영 적용은 합친 뒤 백업하고 Ops 지시 · 적용 직전 대표 알림 뒤.
-- 바꾸는 것
-- 1) guest_info 칸: note(200자) · note_at · note_by. 기한 = 줄과 같이(이름 · 예약번호 퇴실 1년 — private.guest_row_due, 0050 그대로). 따로 지우는 장치 없음.
--    저장 때 서버가 전화번호 꼴(0 또는 +로 시작하는 숫자 9자리 이상, 사이 - · 빈칸 허용)을 "[번호 가림]"으로 바꾼다(날짜 2026-12-20 같은 8자리는 그대로).
-- 2) guest_note_set(p_room, p_ci, p_note, p_version): 쓰는 사람 = 지금 예약자 정보와 같음(guest_actor: 프론트 · 관리 · OWNER 개인 계정, 서약, 공용 PIN 거절).
--    판(version)이 다르면 거절(다른 기기에서 먼저 고침). 빈 글이면 지움. 조회 기록 act 'edit' fields ['note'].
-- 3) guest_note_board(p_date): 그날 묵는 방 + 오늘 입실 예정(입실 전) 방의 {room, k, note}만 — 이름 · 예약번호 · 연락처 · 날짜 없음.
--    볼 사람 = 프론트 · 키핑 · 시설 · 관리 · OWNER 개인 계정(서약), 공용 PIN 거절. 조회 기록 act 'note'(30분에 1줄).
--    0028 조건 1(키핑 · 시설은 손님 정보를 못 봄)의 예외는 이 특이사항 글만(381 = 가). 표 직접 읽기는 그대로 막힘.
-- 4) guest_row(객실 창 · 장부 등 프론트 쪽 읽기): note · noteAt를 붙인다(볼 사람 그대로).
-- 5) guest_upsert(0062 판 바탕 — 0062가 0068을 바탕으로 했으므로 이 판이 최신): 같은 예약번호의 사라진(gone) 옛 줄에 특이사항이 있고 새 줄이 비었으면 옮긴다.
--    한계: 같은 연동 한 번 안에서는 옛 줄이 "사라짐"이 되기 전이라, 다음 연동(약 5~10분)에 옮겨진다. 예약번호가 없는 줄은 옮기지 못한다.
--    연동 · 파일 · 청소표는 note 칸을 쓰지 않는다(사람만 씀).
-- 6) 감사 기록(0039): guest_info 등록의 값 없는 칸 목록(이름 · 예약번호 · 연락처 · 출처)에 note는 넣지 않는다 → 특이사항은 값이 남는다(결정 88 메모와 같은 방식, 번호 꼴은 저장 때 이미 가림).
-- 그대로인 것: 업무 · 인수인계 · 채팅 자동 글로 옮기지 않음(0028 조건 3) · 표 잠금 · 기한 · 0062 · 0068 판 나머지.
-- 되돌리기: supabase/rollback/0091_guest_note.down.sql. 여러 번 돌려도 같다.

-- 1) 칸 ---------------------------------------------------------------------------------
alter table public.guest_info add column if not exists note text;
alter table public.guest_info add column if not exists note_at timestamptz;
alter table public.guest_info add column if not exists note_by uuid;
alter table public.guest_info drop constraint if exists guest_info_note_check;
alter table public.guest_info add constraint guest_info_note_check check (note is null or length(note) between 1 and 200);
alter table public.guest_view_log drop constraint if exists guest_view_log_act_check;
alter table public.guest_view_log add constraint guest_view_log_act_check
  check (act in ('view','list','edit','import','search','book','recon','board','move','contacts','note'));

create or replace function private.guest_note_clean(t text)
returns text language sql immutable set search_path = '' as $f$
  select nullif(left(btrim(regexp_replace(regexp_replace(coalesce(t, ''), '(?<![0-9])(\+[0-9]|0)(?:[ -]?[0-9]){8,15}', '[번호 가림]', 'g'), '\s+', ' ', 'g')), 200), '')
$f$;
revoke execute on function private.guest_note_clean(text) from public, anon, authenticated;

-- 4) guest_row ---------------------------------------------------------------------------
create or replace function private.guest_row(g public.guest_info)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out,
    'name', g.name, 'resNo', g.res_no,
    'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src,
    'checkedOut', g.co_at is not null, 'version', g.version,
    'platform', g.platform, 'sheetPos', g.sheet_pos, 'state', private.guest_state(g), 'gone', g.gone_at is not null,
    'phoneGone', g.phone1 is null and private.guest_phone_due(g) <= now(),
    'movedFrom', g.moved_from, 'note', g.note, 'noteAt', g.note_at)
$f$;
revoke execute on function private.guest_row(public.guest_info) from public, anon, authenticated;

-- 5) guest_upsert ------------------------------------------------------------------------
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
      update public.guest_info x set note = mv.note, note_at = mv.note_at, note_by = mv.note_by,
             updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
       where x.id = g.id returning * into g;
    end if;
  end if;
  -- 옮김: 같은 예약번호의 "사라진 미래 줄"이 다른 객실 · 날짜에 있으면 그 줄을 지운다(룸체인지 · 날짜 변경, 125 = 가)
  if not manual and not fromclean and private.guest_reskey(g.res_no) is not null then
    delete from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual' and x.ci_date > (now() at time zone 'Asia/Seoul')::date
       and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no);
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f), 'redirected', redir);
end $f$;
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

-- 2) 쓰기 ---------------------------------------------------------------------------------
create or replace function public.guest_note_set(p_room text, p_ci date, p_note text, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info; v text := private.guest_note_clean(p_note);
begin
  a := private.guest_actor(); b := private.fb_branch();
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = p_room and x.ci_date = p_ci for update;
  if not found then raise exception '예약자 정보가 없어 특이사항을 적을 수 없습니다.' using errcode = 'P0002'; end if;
  if p_version is distinct from g.version then
    raise exception '다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.' using errcode = '40001';
  end if;
  if private.guest_row_due(g) <= now() then raise exception '퇴실 1년이 지난 예약입니다.' using errcode = '22023'; end if;
  if g.note is not distinct from v then return private.guest_row(g); end if;
  update public.guest_info x set note = v, note_at = case when v is null then null else now() end,
         note_by = case when v is null then null else (a ->> 'uid')::uuid end,
         updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
   where x.id = g.id returning * into g;
  perform private.guest_log(a, 'edit', p_room, p_ci, 1, array['note']);
  return private.guest_row(g);
end $f$;
revoke execute on function public.guest_note_set(text, date, text, int) from public, anon;
grant execute on function public.guest_note_set(text, date, text, int) to authenticated;

-- 3) 키핑 · 시설도 읽는 특이사항(글만) --------------------------------------------------------
create or replace function public.guest_note_board(p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; t date := (now() at time zone 'Asia/Seoul')::date; rows jsonb; n int; u uuid;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 객실 특이사항을 볼 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO','HK','FM','MG')) then
    raise exception '객실 특이사항을 볼 수 없는 계정입니다.' using errcode = '42501';
  end if;
  if not coalesce(private.pledge_ok(private.pledge_cur()), false) then
    raise exception '개인정보 보호 서약(판 %)에 동의한 뒤 볼 수 있습니다.', private.pledge_cur() using errcode = '42501', hint = 'pledge';
  end if;
  b := private.fb_branch(); if b is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  if p_date is null or p_date < t - 7 or p_date > t + 1 then
    raise exception '특이사항은 오늘 앞뒤(7일 전 ~ 내일)만 봅니다.' using errcode = '22023';
  end if;
  perform private.guest_purge_branch(b);
  with q as (   -- 그날에 걸친 줄 + 그날 입실 예정(입실 전) 줄 — guest_board와 같은 조건에서 "입실해야 보임"만 뺌
    select g.room_id, g.ci_date, g.note, case when g.plan_out = p_date then 'out' else 'in' end k
      from public.guest_info g
     where g.branch_id = b and g.noshow_at is null and g.gone_at is null
       and g.ci_date <= p_date
       and (g.plan_out > p_date or (g.plan_out = p_date and g.co_at is null and g.ci_date < p_date))
  ), one as (
    select distinct on (q.room_id, q.k) q.room_id, q.k, q.note from q order by q.room_id, q.k, q.ci_date desc
  )
  select coalesce(jsonb_agg(jsonb_build_object('room', o.room_id, 'k', o.k, 'note', o.note) order by o.room_id), '[]'::jsonb), count(*)
    into rows, n
    from one o where o.note is not null;
  u := (a ->> 'uid')::uuid;
  if not exists (select 1 from public.guest_view_log l
                  where l.branch_id = b and l.uid = u and l.act = 'note' and l.ref_date = p_date and l.at > now() - interval '30 minutes') then
    insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n) values (b, u, a ->> 'dept', 'note', p_date, n);
  end if;
  return jsonb_build_object('rows', rows);
end $f$;
revoke execute on function public.guest_note_board(date) from public, anon;
grant execute on function public.guest_note_board(date) to authenticated;
