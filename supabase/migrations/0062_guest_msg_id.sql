-- 0062 객실 카드에 메신저 아이디(대표 결정 211 = 가 · 210, 282 = 가 지금 진행)
--   근거: CLAUDE.md 결정 210(객실 투숙객 정보에는 번호와 메신저 아이디 둘 다) · 211 = 가(새 DB 규칙 — 시험 DB 진행 · PR 합치기 승인,
--         운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림) · 282 = 가(2026-12-18 지금 진행).
-- 바꾸는 것
-- 1) guest_info 칸 2개: msg_id(메신저 아이디) · msg_kind(라인 · 왓츠앱 · 위챗 · 카톡). 아이디 모양 = 영문자로 시작, 영문 · 숫자 · _ . - 3~30자,
--    숫자 8자리 이상 이어진 것(전화 · 카드 꼴)은 거절 — Code.gs(구글 안) · 서버 함수(resv-sync-core) · 이 표 검사가 같은 규칙(private.guest_msg_ok).
-- 2) guest_upsert(0068 판 바탕): 예약표 연동(from resv)이 보낸 msg { id, kind } | null을 그대로 맞춘다(사라지면 비움). 사람이 직접 고치는 길 · 청소표 · 파일 올리기는 손대지 않음.
--    기한은 연락처와 같은 3개월(guest_phone_due) — 지나면 받지 않음. 바뀐 칸 이름 'msg'(값 없음).
-- 3) guest_purge_branch: 연락처를 지울 때 msg_id · msg_kind도 함께 지운다(서약 판 3 "연락처 3개월" 그대로 — 판을 올리지 않음).
-- 4) guest_get(객실 카드): msgId · msgKind를 붙인다. 볼 사람(guest_actor: 프론트 · 관리 · OWNER 개인 계정, 서약 판 3, 공용 PIN 거절) · 조회 기록 그대로.
--    장부(guest_search) · 손님 목록 · DB 명단(guest_contacts 0071) · 재실 안내(guest_list) · 판(guest_board)에는 넣지 않는다(이번 범위 밖).
-- 5) 감사 기록(0039): msg_id · msg_kind는 칸 이름만(값 없음, 0028 조건 3).
-- 그대로인 것: 표 잠금(함수로만) · 0068 판의 나머지 · 결정 91(메모 원문은 구글 밖으로 안 나감 — 아이디는 구글 안에서 뽑아 보냄).
-- 되돌리기: supabase/rollback/0062_guest_msg_id.down.sql. 여러 번 돌려도 같다.

-- 1) 칸 ---------------------------------------------------------------------------------
create or replace function private.guest_msg_ok(p_id text, p_kind text)
returns boolean language sql immutable set search_path = '' as $f$
  select p_id ~ '^[A-Za-z][A-Za-z0-9_.-]{2,29}$' and p_id !~ '[0-9]{8}' and coalesce(p_kind, '') in ('라인', '왓츠앱', '위챗', '카톡')
$f$;
revoke execute on function private.guest_msg_ok(text, text) from public, anon;
alter table public.guest_info add column if not exists msg_id   text;
alter table public.guest_info add column if not exists msg_kind text;
alter table public.guest_info drop constraint if exists guest_info_msg_ok;
alter table public.guest_info add constraint guest_info_msg_ok
  check ((msg_id is null and msg_kind is null) or (msg_id is not null and private.guest_msg_ok(msg_id, msg_kind)));
select private.audit_mask('public.guest_info', array['!msg_id', '!msg_kind']);   -- 0039: 값 없이 칸 이름만

-- 2) guest_upsert ------------------------------------------------------------------------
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
  -- 옮김: 같은 예약번호의 "사라진 미래 줄"이 다른 객실 · 날짜에 있으면 그 줄을 지운다(룸체인지 · 날짜 변경, 125 = 가)
  if not manual and not fromclean and private.guest_reskey(g.res_no) is not null then
    delete from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual' and x.ci_date > (now() at time zone 'Asia/Seoul')::date
       and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no);
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f), 'redirected', redir);
end $f$;
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

-- 3) 자동 삭제: 연락처와 같이 --------------------------------------------------------------
create or replace function private.guest_purge_branch(b text)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  update public.guest_info g set phone1 = null, phone1_src = null, phone2 = null, phone2_src = null, msg_id = null, msg_kind = null
   where g.branch_id = b and (g.phone1 is not null or g.phone2 is not null or g.msg_id is not null) and private.guest_phone_due(g) <= now();
  delete from public.guest_info g where g.branch_id = b and private.guest_row_due(g) <= now();
end $f$;
revoke execute on function private.guest_purge_branch(text) from public, anon, authenticated;

-- 4) 객실 카드 ---------------------------------------------------------------------------
create or replace function public.guest_get(p_room text, p_date date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info;
begin
  a := private.guest_actor(); b := private.fb_branch();
  perform private.guest_purge_branch(b);
  select * into g from public.guest_info x
   where x.branch_id = b and x.room_id = p_room and x.ci_date <= p_date and x.plan_out >= p_date
   order by (x.gone_at is null and x.noshow_at is null) desc, x.ci_date desc limit 1;   -- 0068: 살아 있는 줄 먼저
  perform private.guest_log(a, 'view', p_room, p_date, case when found then 1 else 0 end, null);
  -- 0062: 메신저 아이디 · 종류는 객실 카드(이 함수)에만 붙인다 — 장부 · 손님 목록 · DB 명단(guest_row를 쓰는 다른 함수)에는 넣지 않음
  return jsonb_build_object('row', case when found then private.guest_row(g) || jsonb_build_object('msgId', g.msg_id, 'msgKind', g.msg_kind) end, 'stale', private.guest_stale(), 'coFail', private.guest_cofail());
end $f$;
