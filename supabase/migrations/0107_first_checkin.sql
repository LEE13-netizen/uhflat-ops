-- 0107 금일 입실에서 먼저 입실(당일 손님 넣기 · 입실 전 방 바꾸기) — 예약표가 따라올 때까지 지우지 않기
--   근거: 대표 결정 530 = 가(타워 채팅 2026-12-27 KST 원문 "530 가 진행") — 시험 DB 진행 · PR 합치기 승인. 운영 적용은 합친 뒤 백업하고 타워 신호 뒤.
--   결정 239(예외 없이 최신 예약표만)를 이만큼 바꾼다: 「금일 입실」에서 넣거나 방을 바꾼 손님만 예약표가 따라올 때까지 남긴다. 나머지 238 · 239는 그대로.
--   설계: docs/당일입실-530-설계메모.md · 시험: tools/qa/sql/0107-first-checkin-local-test.sql
--
-- 저장하는 곳(새 표 없음)
--   · 판 상태  = ops_docs manualStays 문서(예전 「예약 추가」가 쓰던 모음 — 모든 화면이 이미 읽어 예약표 위에 덧입힌다, js/stays.js overlay).
--                문서에 pre 칸: { k: new|move, from, at, key, seen?, conf?, other?, al?, day? } — 방 번호 · 시각만. 손님 이름 · 예약번호 없음(모든 부서가 읽음)
--   · 손님 정보 = guest_info 줄(0028 · 0050 규칙 그대로) + 칸 하나 first_doc(= 그 문서 id. 값이 있으면 "예약표가 아직 따라오지 않은 줄")
-- 하는 일
--   1) guest_first_put · guest_first_move · guest_first_cancel · guest_first_same : 프론트 · 관리 · OWNER 개인 계정만(guest_actor — 공용 PIN · 키핑 · 시설 거절)
--   2) 지점마다 잠금 하나: 두 직원이 동시에 같은 방 → 한 명만. 예약표 연동과도 같은 잠금
--   3) 예약표 연동이 이 줄을 "사라짐"으로 표시하거나 지우지 못한다(guest_info 트리거 — 지금 · 앞으로의 모든 길)
--   4) 예약표에 같은 손님이 그 방으로 적히면 저절로 끝난다(판 자료 roomDays까지 바뀐 뒤에만 — 확인 대기(결정 92) 중에 방이 비어 보이지 않게)
--   5) 다른 방 · 다른 손님으로 적히면 어느 쪽도 지우지 않고 표시만(pre.other · pre.conf)
--   6) 30분 지나도 그대로면 채팅 자동 글 1번, 다음 날부터는 아침 09:00에 하루 1번
-- 되돌리기: supabase/rollback/0107_first_checkin.down.sql. 여러 번 돌려도 같다.

-- 0) 칸 · 고유 조건 --------------------------------------------------------------------------
alter table public.guest_info add column if not exists first_doc text;
-- 지금은 (지점, 방, 입실일)이 사라진 줄까지 하나뿐이라, 오늘 취소 · 이동으로 "사라짐"이 된 줄이 남은 방에는 새 손님을 넣을 수 없다 → 살아 있는 줄만 하나
alter table public.guest_info drop constraint if exists guest_info_branch_id_room_id_ci_date_key;
create unique index if not exists guest_info_live_key on public.guest_info (branch_id, room_id, ci_date) where gone_at is null;
create index if not exists guest_info_room_ci on public.guest_info (branch_id, room_id, ci_date);
create index if not exists guest_info_first on public.guest_info (branch_id) where first_doc is not null;

-- 위 때문에 "한 줄 고르기"는 살아 있는 줄 먼저. guest_upsert = 0099 본문 · guest_note_set = 0091 본문에서 그 한 줄만 바꿈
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
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci
   order by (x.gone_at is null) desc, x.updated_at desc limit 1 for update;   -- 0107: 살아 있는 줄 먼저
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

create or replace function public.guest_note_set(p_room text, p_ci date, p_note text, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; g public.guest_info; v text := private.guest_note_clean(p_note);
begin
  a := private.guest_actor(); b := private.fb_branch();
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = p_room and x.ci_date = p_ci
   order by (x.gone_at is null) desc, x.updated_at desc limit 1 for update;   -- 0107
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

-- 노쇼 줄이 뒤에 온 손님 때문에 "사라짐"(gone_at)이 되어도 장부에는 노쇼로 보이게 순서만 바꿈(0050 본문). 지금까지 두 시각이 함께 있는 줄은 생기지 않으므로 예전 줄은 그대로
create or replace function private.guest_state(g public.guest_info)
returns text language sql stable set search_path = '' as $f$
  select case when g.noshow_at is not null then 'noshow'
              when g.gone_at is not null then 'gone'
              when g.co_at is not null or g.plan_out <= (now() at time zone 'Asia/Seoul')::date then 'out'
              when g.ci_date <= (now() at time zone 'Asia/Seoul')::date then 'stay'
              else 'future' end
$f$;
revoke execute on function private.guest_state(public.guest_info) from public, anon, authenticated;

-- 1) 막는 장치(ops.first · ops.first_doc = 이 파일의 함수가 도는 동안만 켜지는 표시. 끝나기 전에 부르기 전 값(was)으로 되돌린다. 오류로 끝나면 트랜잭션이 되돌린다. 함수에 붙인 set은 Supabase postgres 역할이 거절함 — 시험 DB에서 확인 2026-12-27) ---------------------------------------------------------------------------------
create or replace function private.guest_first_lock(b text)
returns void language sql security definer set search_path = '' as $f$
  select pg_advisory_xact_lock(hashtextextended('guest_first:' || b, 0))
$f$;

-- 연동 · 파일이 사라짐 표시 · 지우기를 하려 하면 그 줄만 건너뛴다(판 번호 · 감사 기록도 늘지 않음). 보관 기한 삭제(1년)는 막지 않음
create or replace function private.guest_first_keep()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare was text;
begin
  if coalesce(current_setting('ops.first', true), '') = '1' or old.first_doc is null then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then
    if old.plan_out < (now() at time zone 'Asia/Seoul')::date - 2 then return old; end if;
    return null;
  end if;
  if new.gone_at is not null and old.gone_at is null then return null; end if;
  if new.plan_out is distinct from old.plan_out then   -- 퇴실일이 바뀌면(예약표 값 · [메모 수정]) 판에 덧입히는 박수도 같이
    was := coalesce(current_setting('ops.first_doc', true), ''); perform set_config('ops.first_doc', '1', true);
    update public.ops_docs x set data = x.data || jsonb_build_object('nights', new.plan_out - new.ci_date) where x.col = 'manualStays' and x.id = old.first_doc;
    perform set_config('ops.first_doc', was, true);
  end if;
  return new;
end $f$;
drop trigger if exists guest_info_first_keep on public.guest_info;
create trigger guest_info_first_keep before update or delete on public.guest_info for each row execute function private.guest_first_keep();

-- pre가 있는 문서는 아래 함수로만(화면이 직접 고치거나 지우면 손님 줄과 어긋남)
create or replace function private.guest_first_docguard()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is not null and coalesce(current_setting('ops.first', true), '') <> '1' and coalesce(current_setting('ops.first_doc', true), '') <> '1' then
    raise exception '먼저 입실한 손님은 「금일 입실」에서 고치거나 뺍니다' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $f$;
drop trigger if exists ops_docs_first_guard on public.ops_docs;
create trigger ops_docs_first_guard before update on public.ops_docs for each row
  when ((old.col = 'manualStays' and old.data ? 'pre') or (new.col = 'manualStays' and new.data ? 'pre')) execute function private.guest_first_docguard();
drop trigger if exists ops_docs_first_guard_i on public.ops_docs;
create trigger ops_docs_first_guard_i before insert on public.ops_docs for each row when (new.col = 'manualStays' and new.data ? 'pre') execute function private.guest_first_docguard();
drop trigger if exists ops_docs_first_guard_d on public.ops_docs;
create trigger ops_docs_first_guard_d before delete on public.ops_docs for each row when (old.col = 'manualStays' and old.data ? 'pre') execute function private.guest_first_docguard();

-- 2) 그 방에 지금 들어갈 수 있나 — 되면 null, 안 되면 까닭 한 줄 ---------------------------------------
--    p_gid = 옮기는 손님 줄(자기 자신은 빼고 봄)
create or replace function private.guest_first_busy(b text, p_room text, p_ci date, p_out date, p_gid uuid default null)
returns text language plpgsql stable security definer set search_path = '' as $f$
declare s text; v jsonb; x record; mine text; freed boolean;
begin
  if not exists (select 1 from public.ops_docs d where d.col = 'property' and d.id = 'main' and d.branch_id = b and d.data -> 'rooms' ? p_room) then return '객실 목록에 없는 방입니다'; end if;
  if exists (select 1 from public.ops_docs d where d.col = 'settings' and d.id = 'main' and d.branch_id = b and coalesce(d.data -> 'excl' -> p_room, 'null'::jsonb) <> 'null'::jsonb) then return '운영하지 않는 객실입니다'; end if;
  select g.first_doc into mine from public.guest_info g where g.id = p_gid;
  -- 다른 먼저 입실 · 예전 직접 추가
  if exists (select 1 from public.ops_docs d where d.col = 'manualStays' and d.branch_id = b and d.data ->> 'roomId' = p_room and d.id is distinct from mine
              and (d.data ->> 'start')::date < p_out and (d.data ->> 'start')::date + (d.data ->> 'nights')::int > p_ci) then return '방금 다른 손님이 배정된 방입니다'; end if;
  -- 손님 줄
  select g.ci_date ci into x from public.guest_info g
   where g.branch_id = b and g.room_id = p_room and g.id is distinct from p_gid and g.gone_at is null and g.noshow_at is null and g.co_at is null
     and g.ci_date < p_out and g.plan_out > p_ci order by g.ci_date limit 1;
  if found then return case when x.ci < p_ci then '손님이 묵고 있는 방입니다' when x.ci = p_ci then '오늘 들어올 예약이 있는 방입니다' else to_char(x.ci, 'FMMM/FMDD') || '에 들어올 예약이 있는 방입니다' end; end if;
  -- 먼저 입실한 손님이 오늘 나가는데 아직 퇴실 처리 전(예약표에 없어 판 자료로는 모름)
  if exists (select 1 from public.guest_info g where g.branch_id = b and g.room_id = p_room and g.id is distinct from p_gid and g.first_doc is not null and g.gone_at is null and g.noshow_at is null and g.co_at is null and g.plan_out = p_ci and g.ci_date < p_ci) then return '아직 퇴실 처리 전인 방입니다'; end if;
  -- 예약표(판 자료). 먼저 다른 방으로 옮겨 비운 방이면 그 입실은 세지 않는다
  freed := exists (select 1 from public.ops_docs d where d.col = 'manualStays' and d.branch_id = b and d.data -> 'pre' ->> 'from' = p_room and (d.data ->> 'start')::date = p_ci);
  select d.data -> 'rooms' -> p_room ->> 'stay' into s from public.ops_docs d where d.col = 'roomDays' and d.id = p_ci::text and d.branch_id = b;
  select d.data into v from public.ops_docs d where d.col = 'roomSvc' and d.id = p_ci::text || '__' || p_room and d.branch_id = b;
  if s = '연박' or coalesce(v -> 'ext', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb) then return '손님이 묵고 있는 방입니다'; end if;
  if s in ('퇴실', '퇴실·입실') and coalesce(v -> 'co', 'null'::jsonb) = 'null'::jsonb then return '아직 퇴실 처리 전인 방입니다'; end if;
  if s in ('입실', '퇴실·입실') and not freed and coalesce(v -> 'ns', 'null'::jsonb) <> 'null'::jsonb then return '노쇼 처리한 방입니다(예약표에서 지우면 10~15분 뒤 들어갈 수 있음)'; end if;   -- 287: 다시 팔지는 예약표가 정함
  if s in ('입실', '퇴실·입실') and not freed then return '오늘 들어올 예약이 있는 방입니다'; end if;
  -- 뒤 날짜(투숙 기간표 = 예약표 −30 ~ +90일)
  select (t ->> 0)::date ci into x from public.ops_docs d, jsonb_array_elements(coalesce(d.data -> 'rooms' -> p_room, '[]'::jsonb)) t
   where d.col = 'stayIndex' and d.id = 'main' and d.branch_id = b and (t ->> 0)::date < p_out and (t ->> 1)::date > p_ci and not (freed and (t ->> 0)::date = p_ci)
   order by 1 limit 1;
  if found then return case when x.ci < p_ci then '손님이 묵고 있는 방입니다' when x.ci = p_ci then '오늘 들어올 예약이 있는 방입니다' else to_char(x.ci, 'FMMM/FMDD') || '에 들어올 예약이 있는 방입니다' end; end if;
  if coalesce(v -> 'ci', 'null'::jsonb) <> 'null'::jsonb then return '입실 표시가 남은 방입니다(그 방의 [입실 취소]를 먼저)'; end if;
  return null;
end $f$;

-- 노쇼 · 퇴실로 끝난 같은 방 · 같은 입실일 줄을 비킨다: 줄 · 노쇼 시각 · 연락처 기한은 그대로 두고 gone_at만 적는다(살아 있는 줄은 하나 — guest_info_live_key).
--   그다음 그날 객실 기록의 노쇼 표시를 뗀다(남으면 새 손님이 노쇼로 보임. 0073은 사라진 줄의 노쇼 시각을 건드리지 않음)
create or replace function private.guest_first_clear(b text, a jsonb, p_room text, p_ci date)
returns void language plpgsql security definer set search_path = '' as $f$
declare ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  update public.guest_info x set gone_at = now(), first_doc = null, updated_at = now(), version = x.version + 1
   where x.branch_id = b and x.room_id = p_room and x.ci_date = p_ci and x.gone_at is null and (x.noshow_at is not null or x.co_at is not null);
  update public.ops_docs x set data = x.data || jsonb_build_object('ns', null, 'updatedAt', ms, 'log', (select jsonb_agg(z.e order by z.o) from (
      select jsonb_build_object('at', ms, 'by', coalesce((select p.name from public.profiles p where p.user_id = (a ->> 'uid')::uuid), ''), 'uid', a ->> 'uid', 'role', a ->> 'dept', 'act', '노쇼 방에 당일 손님') e, 0::bigint o
      union all select l.e, l.o from jsonb_array_elements(case when jsonb_typeof(x.data -> 'log') = 'array' then x.data -> 'log' else '[]'::jsonb end) with ordinality l(e, o) where l.o < 20) z))   -- 객실 기록 이력 한 줄(0020)
   where x.col = 'roomSvc' and x.branch_id = b and x.id = p_ci::text || '__' || p_room and coalesce(x.data -> 'ns', 'null'::jsonb) <> 'null'::jsonb;
end $f$;

-- 오늘, 그리고 06:00 전에는 어제(결정 286과 같은 경계)만
create or replace function private.guest_first_day(p_ci date, p_now timestamptz default now())
returns void language plpgsql stable set search_path = '' as $f$
declare t timestamp := p_now at time zone 'Asia/Seoul';
begin
  if p_ci is null or not (p_ci = t::date or (p_ci = t::date - 1 and t::time < '06:00')) then
    raise exception '오늘 들어오는 손님만 넣고 옮길 수 있습니다(06:00 전에는 어제 손님까지)' using errcode = '22023';
  end if;
end $f$;

create or replace function private.guest_first_doc(b text, a jsonb, p_room text, p_ci date, p_out date, p_pre jsonb)
returns void language plpgsql security definer set search_path = '' as $f$
begin
  insert into public.ops_docs (col, id, branch_id, data) values ('manualStays', p_room || '__' || p_ci, b,
    jsonb_build_object('roomId', p_room, 'b', split_part(p_room, '-', 1), 'no', split_part(p_room, '-', 2), 'start', p_ci, 'nights', p_out - p_ci, 'memo', '',
      'by', coalesce((select p.name from public.profiles p where p.user_id = (a ->> 'uid')::uuid), ''), 'uid', a ->> 'uid', 'role', a ->> 'dept',
      'at', (extract(epoch from now()) * 1000)::bigint, 'propertyId', b, 'pre', p_pre));
end $f$;

-- 3) 당일 손님 넣기. p = {room, ci, out, name, resNo?, platform?, key}  key = 화면이 만든 번호(느린 망에서 두 번 눌러도 한 번)
create or replace function public.guest_first_put(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r text := btrim(p ->> 'room'); ci date := (p ->> 'ci')::date; o date := (p ->> 'out')::date;
  nm text := left(nullif(btrim(p ->> 'name'), ''), 60); why text; d text := r || '__' || ci; k text := left(coalesce(p ->> 'key', ''), 40); g public.guest_info;
declare was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  perform private.guest_first_day(ci);
  if nm is null then raise exception '손님 성함을 적어 주십시오' using errcode = '22023'; end if;
  if o is null or o <= ci or o > ci + 60 then raise exception '퇴실일을 확인해 주십시오' using errcode = '22023'; end if;
  perform private.guest_first_lock(b);
  if k <> '' and exists (select 1 from public.ops_docs x where x.col = 'manualStays' and x.id = d and x.data -> 'pre' ->> 'key' = k) then
    select * into g from public.guest_info x where x.branch_id = b and x.first_doc = d and x.gone_at is null;
    perform set_config('ops.first', was, true); return jsonb_build_object('doc', d, 'row', private.guest_row(g), 'again', true);
  end if;
  why := private.guest_first_busy(b, r, ci, o);
  if why is not null then raise exception '%호: % — 다른 방을 골라 주십시오', split_part(r, '-', 2), why using errcode = '23P01'; end if;
  perform private.guest_first_clear(b, a, r, ci);
  perform private.guest_first_doc(b, a, r, ci, o, jsonb_build_object('k', 'new', 'at', (extract(epoch from now()) * 1000)::bigint, 'key', k));
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, platform, src, updated_by, version, locked, first_doc)
  values (b, r, ci, o, nm, nullif(btrim(p ->> 'resNo'), ''), left(nullif(btrim(p ->> 'platform'), ''), 40), 'manual', (a ->> 'uid')::uuid, 1, '{}', d) returning * into g;
  perform private.guest_log(a, 'edit', r, ci, 1, array['name']);
  perform set_config('ops.first', was, true); return jsonb_build_object('doc', d, 'row', private.guest_row(g));
exception when unique_violation then raise exception '%호: 방금 다른 손님이 배정된 방입니다 — 다른 방을 골라 주십시오', split_part(r, '-', 2) using errcode = '23P01';
end $f$;

-- 4) 입실 전 손님의 방 바꾸기. 원래 방으로 되돌리는 것도 이 함수(새 방 = 처음 방이면 표시가 없어짐)
create or replace function public.guest_first_move(p_room text, p_ci date, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); g public.guest_info; why text; d text := btrim(p_new) || '__' || p_ci; pre jsonb; o date; home text;
declare was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  perform private.guest_first_day(p_ci);
  perform private.guest_first_lock(b);
  if p_new = p_room then raise exception '같은 방입니다' using errcode = '22023'; end if;
  if exists (select 1 from public.ops_docs x where x.col = 'roomSvc' and x.branch_id = b and x.id = p_ci::text || '__' || p_room and coalesce(x.data -> 'ci', 'null'::jsonb) <> 'null'::jsonb) then
    raise exception '이미 입실한 손님입니다. 객실 창의 [룸체인지]로 옮겨 주십시오' using errcode = '22023';
  end if;
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = p_room and x.ci_date = p_ci and x.gone_at is null for update;
  if found and (g.co_at is not null or g.noshow_at is not null) then raise exception '퇴실 · 노쇼 처리된 손님은 옮기지 않습니다' using errcode = '22023'; end if;
  if not found then   -- 예약표에 성함이 없어 손님 줄이 없는 방: 기간만으로 줄을 만든다
    select (t ->> 1)::date into o from public.ops_docs x, jsonb_array_elements(coalesce(x.data -> 'rooms' -> p_room, '[]'::jsonb)) t
     where x.col = 'stayIndex' and x.id = 'main' and x.branch_id = b and (t ->> 0)::date = p_ci limit 1;
    if o is null then raise exception '그 방에 오늘 들어올 예약이 없습니다' using errcode = '22023'; end if;
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, src, updated_by, version, locked) values (b, p_room, p_ci, o, 'manual', (a ->> 'uid')::uuid, 1, '{}') returning * into g;
  end if;
  why := private.guest_first_busy(b, p_new, p_ci, g.plan_out, g.id);
  select x.data -> 'pre' into pre from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc;
  home := case when pre is null then p_room when pre ->> 'k' = 'move' then pre ->> 'from' end;   -- 예약표가 가리키는 방(새로 넣은 손님은 없음)
  if home = p_new and why = '오늘 들어올 예약이 있는 방입니다' then why := null; end if;            -- 자기 예약
  if why is not null then raise exception '%호: % — 다른 방을 골라 주십시오', split_part(p_new, '-', 2), why using errcode = '23P01'; end if;
  if g.first_doc is not null then delete from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc; end if;
  perform private.guest_first_clear(b, a, p_new, p_ci);
  if home = p_new then d := null;
  else perform private.guest_first_doc(b, a, p_new, p_ci, g.plan_out, jsonb_strip_nulls(jsonb_build_object('k', case when home is null then 'new' else 'move' end, 'from', home, 'at', (extract(epoch from now()) * 1000)::bigint)));
  end if;
  update public.guest_info x set room_id = p_new, first_doc = d, updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1 where x.id = g.id returning * into g;
  perform private.guest_log(a, 'move', p_room, p_ci, 1, array['room']);
  perform set_config('ops.first', was, true); return jsonb_build_object('doc', d, 'row', private.guest_row(g));
exception when unique_violation then raise exception '%호: 방금 다른 손님이 배정된 방입니다 — 다른 방을 골라 주십시오', split_part(p_new, '-', 2) using errcode = '23P01';
end $f$;

-- 5) 빼기(잘못 넣음). 새로 넣은 손님만 — 옮긴 손님은 4)로 원래 방에. 예약표가 제3의 방을 가리킬 때(pre.other)는 [예약표대로 ○○호] = 이 함수(예약표 줄은 이미 그 방에 있음). [입실]이 남아 있으면 먼저 [입실 취소]
create or replace function public.guest_first_cancel(p_doc text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); g public.guest_info; pre jsonb;
declare was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  perform private.guest_first_lock(b);
  select x.data -> 'pre' into pre from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b;
  if pre is null then perform set_config('ops.first', was, true); return jsonb_build_object('gone', true); end if;   -- 이미 예약표와 합쳐졌거나 다른 직원이 뺌
  select * into g from public.guest_info x where x.branch_id = b and x.first_doc = p_doc and x.gone_at is null for update;
  if pre ->> 'k' = 'move' and not pre ? 'other' then raise exception '옮긴 손님은 [원래 방으로]를 눌러 주십시오' using errcode = '22023'; end if;
  if exists (select 1 from public.ops_docs x where x.col = 'roomSvc' and x.branch_id = b and x.id = g.ci_date::text || '__' || g.room_id and coalesce(x.data -> 'ci', 'null'::jsonb) <> 'null'::jsonb) then
    raise exception '먼저 [입실 취소]를 눌러 주십시오' using errcode = '22023';
  end if;
  delete from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc;
  update public.guest_info x set gone_at = now(), first_doc = null, updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1 where x.id = g.id;   -- 지우지 않고 사라짐(0050 기한)
  perform private.guest_log(a, 'edit', g.room_id, g.ci_date, 1, array['gone']);
  perform set_config('ops.first', was, true); return jsonb_build_object('ok', true);
end $f$;

-- [같은 손님입니다]: 예약표의 성함 표기가 달라 멈춘 줄(pre.conf) — 다음 연동부터 같은 손님으로 받는다
create or replace function public.guest_first_same(p_doc text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch();
declare ok boolean; was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  perform private.guest_first_lock(b);
  update public.ops_docs x set data = jsonb_set(x.data #- '{pre,conf}', '{pre,same}', 'true'::jsonb) where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b and x.data ? 'pre';
  ok := found; perform set_config('ops.first', was, true); return jsonb_build_object('ok', ok);
end $f$;

-- 이 계정이 쓸 수 있나(화면이 단추를 보일지 정함). 0107이 없는 서버 = 함수 없음 → 화면은 예전 안내 그대로
create or replace function public.guest_first_can()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
begin perform private.guest_actor(); return true;
exception when insufficient_privilege then return false; end $f$;

-- 6) 예약표 연동이 읽은 줄 하나를 먼저 본다. 돌려줌 = 넣을 줄(방을 바꿔서 돌려줄 수 있음) 또는 null(넣지 않음) ---------------------
create or replace function private.guest_first_eq(g public.guest_info, e jsonb, same boolean)
returns boolean language sql immutable set search_path = '' as $f$
  select case when coalesce(same, false) then true
    when private.guest_reskey(g.res_no) is not null and private.guest_reskey(e ->> 'resNo') is not null then private.guest_reskey(g.res_no) = private.guest_reskey(e ->> 'resNo')
    when nullif(btrim(g.name), '') is null or nullif(btrim(e ->> 'name'), '') is null then true
    else lower(regexp_replace(g.name, '[\s,.\-]', '', 'g')) = lower(regexp_replace(e ->> 'name', '[\s,.\-]', '', 'g')) end
$f$;

-- p_from = resv(예약표) | clean(청소표 파일). 청소표는 "적혔다"는 근거로 쓰지 않는다(표시를 끝내지 않음)
create or replace function private.guest_first_sync(b text, e jsonb, p_from text default 'resv')
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare r text := e ->> 'room'; c date := (e ->> 'ci')::date; g public.guest_info; pre jsonb; ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not exists (select 1 from public.guest_info x where x.branch_id = b and x.first_doc is not null and x.ci_date = c) then return e; end if;   -- 거의 모든 줄은 여기서 끝
  -- ① 옮기기 전 방에 그 손님이 아직 적힘 → 옮긴 줄을 고친다(옛 방에 되살리지 않음). 비운 방에 다른 손님을 넣었을 수도 있어 가장 먼저 본다
  select x.* into g from public.guest_info x join public.ops_docs y on y.col = 'manualStays' and y.id = x.first_doc
   where x.branch_id = b and x.ci_date = c and x.gone_at is null and y.data -> 'pre' ->> 'from' = r limit 1;
  if found and private.guest_first_eq(g, e, null) then return e || jsonb_build_object('room', g.room_id); end if;
  if p_from = 'clean' then return e; end if;
  if g.id is not null then   -- 예약표가 비운 방에 다른 손님을 적음 → 그 방은 이제 그 손님 것(비운 방 표시만 끝냄)
    update public.ops_docs x set data = x.data #- '{pre,from}' where x.col = 'manualStays' and x.id = g.first_doc;
  end if;
  -- ② 먼저 입실한 방에 적힘
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = r and x.ci_date = c and x.first_doc is not null and x.gone_at is null;
  if found then
    select x.data -> 'pre' into pre from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc;
    if private.guest_first_eq(g, e, (pre ->> 'same')::boolean) then
      if not pre ? 'seen' or pre ? 'conf' or pre ? 'other' then
        update public.ops_docs x set data = jsonb_set(x.data, '{pre}', (pre - 'conf' - 'other') || jsonb_build_object('seen', ms)) where x.col = 'manualStays' and x.id = g.first_doc;
      end if;
      return e;
    end if;
    if not pre ? 'conf' then update public.ops_docs x set data = jsonb_set(x.data #- '{pre,seen}', '{pre,conf}', to_jsonb(ms)) where x.col = 'manualStays' and x.id = g.first_doc; end if;
    return null;   -- 다른 손님: OPS 줄을 덮지 않고 표시만. 예약표에는 그대로 있으므로 정리되면 다음 연동 때 들어온다
  end if;
  -- ③ 같은 예약번호(없으면 같은 성함)가 제3의 방에 새로 적힘 → 둘 다 두고 표시
  if not exists (select 1 from public.guest_info x where x.branch_id = b and x.room_id = r and x.ci_date = c and x.gone_at is null) then
    for g in select x.* from public.guest_info x where x.branch_id = b and x.ci_date = c and x.first_doc is not null and x.gone_at is null
        and case when private.guest_reskey(x.res_no) is not null and private.guest_reskey(e ->> 'resNo') is not null then private.guest_reskey(x.res_no) = private.guest_reskey(e ->> 'resNo')
                 else nullif(btrim(x.name), '') is not null and nullif(btrim(e ->> 'name'), '') is not null and private.guest_first_eq(x, e, null) end loop
      update public.ops_docs x set data = jsonb_set(x.data, '{pre,other}', to_jsonb(r)) where x.col = 'manualStays' and x.id = g.first_doc;
    end loop;
  end if;
  return e;
end $f$;

-- 7) 판 자료(roomDays)가 그 방을 정말 투숙으로 보일 때 끝낸다. 손님 줄이 먼저, 판이 나중에 저장되므로(gsheet-resv) 여기서 닫는다
create or replace function private.guest_first_close(b text, p_doc text)
returns void language plpgsql security definer set search_path = '' as $f$
declare was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  delete from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b;
  update public.guest_info x set first_doc = null, src = 'sheet', version = x.version + 1, updated_at = now() where x.branch_id = b and x.first_doc = p_doc;
  perform set_config('ops.first', was, true);
end $f$;

create or replace function private.guest_first_day_saved()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare r record; dd date; s text;
begin
  if new.id !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
  dd := new.id::date;
  if dd > (now() at time zone 'Asia/Seoul')::date then return null; end if;
  for r in select x.id, x.data from public.ops_docs x where x.col = 'manualStays' and x.branch_id = new.branch_id and x.data -> 'pre' ? 'seen' and (x.data ->> 'start')::date <= dd loop
    s := new.data -> 'rooms' -> (r.data ->> 'roomId') ->> 'stay';
    if (dd = (r.data ->> 'start')::date and s in ('입실', '퇴실·입실')) or (dd > (r.data ->> 'start')::date and s in ('연박', '퇴실', '퇴실·입실')) then
      perform private.guest_first_close(new.branch_id, r.id);
    end if;
  end loop;
  return null;
end $f$;
drop trigger if exists ops_docs_first_day on public.ops_docs;
create trigger ops_docs_first_day after insert or update on public.ops_docs for each row when (new.col = 'roomDays') execute function private.guest_first_day_saved();

-- 8-1) guest_sweep = 0101 본문. 바뀐 곳: 먼저 입실한 줄(first_doc)은 세지도 고르지도 않음("g.first_doc is null" 9곳) — 먼저 입실이 많은 날 멈춤 장치(5줄 · 30%)가 켜져 정상 정리가 멈추지 않게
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
     where g.branch_id = p_branch and g.gone_at is null and g.first_doc is null and g.ci_date <= s_to and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where split_part(s.room, '-', 1) = split_part(g.room_id, '-', 1));
  end if;
  -- 1회 정리(③): 기한 안의 표시가 있으면 이번 한 번 멈춤 장치 없이 적고 표시를 지운다
  delete from private.guest_sweep_once w where w.branch_id = p_branch and w.until > now();
  force := found;

  -- 미래 줄(0054와 같음)
  select count(*) into nfut from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.first_doc is null;
  select count(*) into ncand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.first_doc is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  -- 투숙 중 줄(0068): 읽은 범위 시작일(s_from ≤ 오늘)에 걸친 줄
  select count(*) into ncur from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.first_doc is null and g.co_at is null and g.noshow_at is null;
  select count(*) into ccand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.first_doc is null and g.co_at is null and g.noshow_at is null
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
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.note is not null and g.gone_at is null and g.first_doc is null and private.guest_reskey(g.res_no) is not null
       and ((not hold and g.ci_date > t and g.ci_date between s_from and s_to)
         or (not chold and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null))
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
     order by g.note_at desc nulls last loop
    if mv.dst is not null and private.guest_note_carry(mv.id, mv.dst) then nnote := nnote + 1; end if;
  end loop;

  if not hold and ncand > 0 then
    -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움(0054 그대로, 미래 줄만)
    delete from public.guest_info g
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.first_doc is null and g.src <> 'manual'   -- 직접 넣은 줄은 지우지 않고 아래에서 표시만
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
       and g.note is null   -- 0099: 특이사항을 옮기지 못한 줄은 지우지 않고 아래에서 표시만
       and private.guest_reskey(g.res_no) is not null
       and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                      and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                      and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
    get diagnostics nmoved = row_count;
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.first_doc is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ngone = row_count;
  end if;
  if not chold and ccand > 0 then
    -- 투숙 중 줄은 지우지 않고 표시만(기록 보존 · 되돌리기 = gone_at 비움)
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.first_doc is null and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ncgone = row_count;
  end if;
  return jsonb_build_object('gone', ngone, 'moved', nmoved, 'goneHold', case when hold then ncand end, 'goneCur', ncgone, 'goneCurHold', case when chold then ccand end, 'forced', force, 'notes', nnote, 'skipB', to_jsonb(skip));
end $f$;
revoke execute on function private.guest_sweep(text, jsonb, boolean) from public, anon, authenticated;

-- 8) guest_put_sync(0100) — 바뀐 곳은 셋뿐: 잠금 · 줄마다 guest_first_sync · 표시 풀기. 파일 올리기 guest_put_many(0028)도 같은 두 줄
create or replace function public.guest_put_sync(p_rows jsonb, p_branch text, p_seen jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare e jsonb; ok int := 0; skip int := 0; changed int := 0; held int := 0; r jsonb; a jsonb := jsonb_build_object('uid', null, 'dept', 'SYS');
  w jsonb := '{"gone":0,"moved":0,"goneHold":null,"goneCur":0,"goneCurHold":null,"forced":false,"notes":0}';
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if not exists (select 1 from public.branches b where b.id = p_branch) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 넣을 수 있습니다.' using errcode = '22023';
  end if;
  perform set_config('ops.sync_branch', p_branch, true);
  perform set_config('ops.system_actor', 'gsheet', true);
  perform private.guest_first_lock(p_branch);   -- 0107
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      e := private.guest_first_sync(p_branch, e);   -- 0107
      if e is null then held := held + 1; continue; end if;
      r := private.guest_upsert(a, e - 'src' - 'from' || jsonb_build_object('src', 'sheet', 'from', 'resv',
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', 'resv')), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;
    end;
  end loop;

  if p_seen is not null then
    -- 0107: 예약표에서 다시 지워지면 표시도 풀림(제3의 방 · 이 방에 적힌 것)
    update public.ops_docs x set data = x.data #- '{pre,other}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ? 'other'
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'pre' -> 'other', x.data -> 'start')));
    update public.ops_docs x set data = x.data #- '{pre,seen}' #- '{pre,conf}'
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ?| array['seen', 'conf']
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'roomId', x.data -> 'start')));
    w := private.guest_sweep(p_branch, p_seen);
  end if;

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'held', held) || w;
end $f$;

create or replace function public.guest_put_many(p_rows jsonb, p_from text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; e jsonb; ok int := 0; skip int := 0; changed int := 0; r jsonb;
declare was text := coalesce(current_setting('ops.first_doc', true), '');
begin
  perform set_config('ops.first_doc', '1', true);
  a := private.guest_actor();
  if p_from not in ('resv','clean') then raise exception 'p_from = resv | clean' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 2000 then
    raise exception '한 번에 2000건까지 올릴 수 있습니다.' using errcode = '22023';
  end if;
  perform private.guest_first_lock(private.fb_branch());   -- 0107
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      e := private.guest_first_sync(private.fb_branch(), e, p_from);   -- 0107
      if e is null then skip := skip + 1; continue; end if;
      r := private.guest_upsert(a, e - 'src' || jsonb_build_object('src', 'upload', 'from', p_from,
             'phones', (select coalesce(jsonb_agg(jsonb_build_object('n', v, 's', p_from)), '[]'::jsonb)
                          from jsonb_array_elements_text(coalesce(e -> 'phones', '[]'::jsonb)) v)), null);
      ok := ok + 1;
      if jsonb_array_length(r -> 'fields') > 0 then changed := changed + 1; end if;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '22007' or sqlstate '22008' then skip := skip + 1;   -- 기한 지남 · 형식 틀림은 건너뜀
    end;
  end loop;
  perform private.guest_log(a, 'import', null, null, changed, array[p_from]);
  perform set_config('ops.first_doc', was, true); return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip);
end $f$;

-- 9) 30분 알림 · 끝난 숙박 정리(5분마다). 글에는 호수 · 시각만(0028 조건 3)
create or replace function private.guest_first_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare r record; t timestamp := now() at time zone 'Asia/Seoul'; n int := 0; pre jsonb; txt text;
declare was text := coalesce(current_setting('ops.first', true), '');
begin
  perform set_config('ops.first', '1', true);
  for r in select x.id, x.branch_id b, x.data from public.ops_docs x where x.col = 'manualStays' and x.data ? 'pre' loop
    pre := r.data -> 'pre';
    if (r.data ->> 'start')::date + (r.data ->> 'nights')::int < t::date then   -- 퇴실 예정일이 지남: 표시만 끝냄(손님 줄 · 감사 기록은 남음)
      delete from public.ops_docs x where x.col = 'manualStays' and x.id = r.id;
      update public.guest_info g set first_doc = null where g.branch_id = r.b and g.first_doc = r.id;
      continue;
    end if;
    if pre ? 'seen' and not pre ? 'conf' and not pre ? 'other' then continue; end if;
    if (pre ->> 'at')::bigint > (extract(epoch from now() - interval '30 minutes') * 1000)::bigint then continue; end if;
    if pre ->> 'al' = t::date::text or (pre ? 'al' and t::time < '09:00') then continue; end if;   -- 처음은 30분 뒤, 그다음 날부터 09:00에 하루 1번
    txt := '⚠ 예약표에 아직 없음 · ' || split_part(r.data ->> 'roomId', '-', 2)
      || case when pre ->> 'from' is not null then ' (예약표에는 ' || split_part(pre ->> 'from', '-', 2) || ')' else '' end || ' — 예약표에 적어 주세요';
    insert into public.chat_msgs (branch_id, at, uid, name, dept, kind, body, rooms, bld, auto)
    values (r.b, clock_timestamp(), null, null, 'FO', 'auto', txt, array[r.data ->> 'roomId'], split_part(r.data ->> 'roomId', '-', 1), jsonb_build_object('key', 'first_late', 'n', 1, 'uid', ''));
    update public.ops_docs x set data = jsonb_set(x.data, '{pre,al}', to_jsonb(t::date::text)) where x.col = 'manualStays' and x.id = r.id;
    n := n + 1;
  end loop;
  -- 표시 문서가 다른 길로 없어졌으면(초기화 등) 손님 줄의 표시도 푼다 — 다음 연동부터 예약표 기준
  update public.guest_info g set first_doc = null where g.first_doc is not null and not exists (select 1 from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc);
  perform set_config('ops.first', was, true); return n;
end $f$;
do $c$ begin perform cron.schedule('guest_first', '*/5 * * * *', 'select private.guest_first_tick()'); exception when undefined_function or invalid_schema_name then null; end $c$;

revoke execute on function private.guest_first_lock(text), private.guest_first_keep(), private.guest_first_docguard(), private.guest_first_busy(text, text, date, date, uuid), private.guest_first_day(date, timestamptz),
  private.guest_first_doc(text, jsonb, text, date, date, jsonb), private.guest_first_clear(text, jsonb, text, date), private.guest_first_eq(public.guest_info, jsonb, boolean), private.guest_first_sync(text, jsonb, text), private.guest_first_close(text, text),
  private.guest_first_day_saved(), private.guest_first_tick() from public, anon, authenticated;
revoke execute on function public.guest_first_can(), public.guest_first_put(jsonb), public.guest_first_move(text, date, text), public.guest_first_cancel(text), public.guest_first_same(text) from public, anon;
grant execute on function public.guest_first_can(), public.guest_first_put(jsonb), public.guest_first_move(text, date, text), public.guest_first_cancel(text), public.guest_first_same(text) to authenticated;
revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;
revoke execute on function public.guest_put_many(jsonb, text) from public, anon;
grant execute on function public.guest_put_many(jsonb, text) to authenticated;
