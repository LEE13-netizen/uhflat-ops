-- 0120 손님이 바뀌면 앞 손님 정보를 이어받지 않기 — 대표 결정 619 = 가(2026-12-30 KST, 원문 "여섯 개 모두 가"): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 알림
-- 같은 방 · 같은 입실일의 손님이 바뀌면 앞 손님의 성함 · 전화 · 메신저 · 특이사항을 새 손님이 이어받지 않게
--   전: 손님 줄을 (방, 입실일)로 찾고 빈 값은 덮지 않아, 취소 뒤 새 예약 · 방 맞바꿈에서 앞 손님 전화와 특이사항이 새 손님 것으로 보였다
--   뒤: 예약번호가 다르고 성함 · 전화 · 메신저가 하나도 안 겹치면(성함을 못 읽은 것도 안 겹침으로 봄) 다른 손님 → 앞 줄은 "사라짐"으로 남기고(지우지 않음) 새 줄을 만든다
--   바꾸는 것: 함수 private.guest_upsert(예약표에서 온 줄만) · 새 판정 함수 private.guest_other. 표 · 색인 · 권한 변경 없음(한 자리에 사라진 줄 여러 개는 0107이 이미 허용)
--   그대로: 사람이 직접 고치기 · 청소표에서 온 값 · 사람이 고쳐 잠근 줄(locked) · 당일 입실로 넣은 줄(first_doc) · 보관 기한 · 볼 사람 · 이미 섞인 줄
-- 되돌리기: supabase/rollback/0120_guest_replace.down.sql · 시험: tools/qa/sql/0120-guest-replace-local.sh. 여러 번 돌려도 같다.

-- 성함 비교 열쇠: 한글은 붙여서, 영문은 낱말을 가나다순으로(성 · 이름 순서 · 대소문자 · 쉼표 차이 무시)
create or replace function private.guest_nmkey(t text)
returns text[] language sql immutable set search_path = '' as $f$
  select case when t ~ '[가-힣]' then array[regexp_replace(t, '[^가-힣a-zA-Z]', '', 'g')]
              else coalesce((select array_agg(distinct w order by w) from regexp_split_to_table(lower(coalesce(t, '')), '[^[:alnum:]]+') w where w <> '' and w not in ('mr', 'mrs', 'ms', 'miss', 'dr', 'mstr')), '{}') end
$f$;
revoke execute on function private.guest_nmkey(text) from public, anon, authenticated;

-- 저장된 줄 g와 예약표 값 p가 다른 손님인가. 예약번호를 한쪽이라도 모르거나, 번호 · 성함 · 전화 · 메신저 중 하나라도 겹치면 아니오(= 지금처럼 합침)
create or replace function private.guest_other(g public.guest_info, p jsonb)
returns boolean language plpgsql stable set search_path = '' as $f$
declare a text[]; b text[]; ka text := private.guest_reskey(g.res_no); kb text := private.guest_reskey(p ->> 'resNo');
begin
  if g.id is null or g.first_doc is not null or cardinality(coalesce(g.locked, '{}')) > 0 then return false; end if;
  if ka is null or kb is null or ka = kb then return false; end if;
  a := private.guest_nmkey(g.name); b := private.guest_nmkey(p ->> 'name');
  -- 성함을 한쪽이라도 못 읽었으면 "겹친다"고 볼 근거가 없음 → 앞 손님 성함 · 전화가 보이는 것보다 비어 있는 쪽이 안전
  if cardinality(a) > 0 and cardinality(b) > 0 and a[1] <> '' and b[1] <> '' then
    if a <@ b or b <@ a then return false; end if;                                                     -- 같은 성함 · 가운데 이름만 더 있음
    if g.name ~ '[가-힣]' and p ->> 'name' ~ '[가-힣]' and (position(a[1] in b[1]) > 0 or position(b[1] in a[1]) > 0) then return false; end if;
  end if;
  if exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p -> 'phones') = 'array' then p -> 'phones' else '[]'::jsonb end) x,
                    unnest(array[g.phone1, g.phone2]) o
              where right(regexp_replace(x ->> 'n', '[^0-9]', '', 'g'), 8) = right(regexp_replace(o, '[^0-9]', '', 'g'), 8)) then return false; end if;
  if g.msg_id is not null and lower(g.msg_id) = lower(p -> 'msg' ->> 'id') then return false; end if;
  return true;
end $f$;
revoke execute on function private.guest_other(public.guest_info, jsonb) from public, anon, authenticated;

-- 0107의 함수에 "손님이 바뀐 줄" 칸만 더함
create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end);
  g public.guest_info; old public.guest_info; ph jsonb; manual boolean; cur jsonb; chg boolean := false;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}'; v text; fromclean boolean := p ->> 'from' is not distinct from 'clean';
  redir boolean := false; mv public.guest_info;
  was public.guest_info; hit boolean;   -- 결정 619: 손님이 바뀐 줄
  v_mid text; v_mk text;   -- 0062 메신저 아이디 · 종류
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
  -- 0068(239 = 나): 0054의 "옮긴 손님을 옛 방에 되살리지 않기"(158)를 없앤다 — 예약표가 가리키는 방이 기준
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci
   order by (x.gone_at is null) desc, x.updated_at desc limit 1 for update;   -- 0107: 살아 있는 줄 먼저
  hit := found;
  -- 결정 619: 예약표가 같은 방 · 같은 입실일에 다른 손님을 가리킴(private.guest_other) → 앞 손님 줄은 값 그대로 "사라짐"으로 남기고(장부 · 보관 기한 그대로),
  --   새 손님은 자기 줄로. 그 손님의 사라진 줄이 이 자리에 있으면(되돌아온 예약) 그 줄을 다시 쓴다
  if hit and not manual and not fromclean and private.guest_other(g, p) then
    was := g; g := null;
    select * into g from public.guest_info x where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci and x.id <> was.id and x.gone_at is not null
       and private.guest_reskey(x.res_no) = private.guest_reskey(p ->> 'resNo') order by x.updated_at desc limit 1 for update;
    hit := found;
    if was.gone_at is null then
      update public.guest_info x set gone_at = now(), updated_at = now(), updated_by = null, version = x.version + 1 where x.id = was.id;
      -- 앞 손님이 다른 방 · 날짜에 살아 있으면(방 맞바꿈) 특이사항이 그 줄로 따라가고(0099), 앞으로 올 예약이면 옛 줄은 지운다(옮긴 예약 — 125 = 가 규칙 그대로)
      select x.* into mv from public.guest_info x where x.branch_id = b and x.id <> was.id and x.gone_at is null
         and private.guest_reskey(x.res_no) = private.guest_reskey(was.res_no) order by (x.note is null) desc, abs(x.ci_date - v_ci), x.room_id limit 1;
      if found then
        if was.note is not null then perform private.guest_note_carry(was.id, mv.id); end if;
        delete from public.guest_info x where x.id = was.id and x.note is null and x.src <> 'manual' and x.ci_date > (now() at time zone 'Asia/Seoul')::date;
      end if;
    end if;
  end if;
  if hit then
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
