-- 0050 손님 장부 = OPS 전체 고객 목록(guest_info 넓히기) — 2026-12-09 대표 결정
--   근거: CLAUDE.md 4단계 12/9 "손님 장부" 묶음(질문 118 + "이름 예약번호 연락처 1년보관으로 ㄱㄱ" → 연락처 3개월 정정,
--         0050 시험 DB 진행 · PR 합치기 승인) · 설계 질문 125~135 = 권장안(원문 10:56 UTC "전체 권장안으로", 131 = 나)
--   설계: docs/손님장부-0050-설계.md(2 · 3 · 4 · 10장)
--
-- 바꾸는 것
-- 1) guest_info 칸 4개: platform(예약표 채널 글자, 40자) · gone_at(예약표에서 사라진 시각, 125 = 가) ·
--    sheet_pos(시트 위치 "본관 412", 20자) · locked(사람이 직접 고친 칸 이름 — 연동 · 파일이 덮지 않음, 설계 2-4)
--    넷 다 손님 정보 값이 아니다 → 0039 감사 기록에 값이 남아도 된다(이름 · 예약번호 · 연락처는 지금처럼 칸 이름만)
-- 2) 기한: 연락처 = 퇴실 예정일 · 실제 퇴실 · 노쇼 · 사라진 시각 + 90일 중 먼저 / 줄 = 퇴실 예정일 · 노쇼 + 1년 중 먼저
--    (12/9 대표 결정: 이름 · 예약번호 1년, 연락처 3개월. 125 = 가: 사라진 줄의 이름 · 번호는 원래 퇴실 + 1년)
-- 3) guest_upsert(0045 판 바탕): 새 칸 받기 · 사람이 고친 이름 · 예약번호는 연동이 덮지 않음 · 다시 나타난 줄은 gone_at 지움 ·
--    같은 예약번호가 새 객실 · 날짜에 들어오면 예약표에서 사라졌던 미래 줄(옮김)을 지움 · 거절 문구 1년 · 3개월
-- 4) guest_put_sync(p_rows, p_branch, p_seen): 연동 줄 src = 'sheet'. p_seen(읽은 범위 + 있는 객실 · 입실일 목록, 값 없음)을 주면
--    그 범위 안 미래 줄 중 목록에 없는 것을 "취소 — 확인 필요"(gone_at)로 적는다. 같은 예약번호가 다른 줄에 살아 있으면 옮김으로 보고 지운다.
--    사람이 직접 넣은 줄(src manual)은 건드리지 않는다(94 = 가). 사라질 줄이 많으면(범위 안 미래 줄의 30% 넘고 5줄 넘음) 적지 않고 숫자만 돌려준다.
--    p_seen이 없으면 지금(0045)과 같다 → 스크립트가 새 판으로 바뀌기 전에도 그대로 돈다
-- 5) 읽기 새로: guest_search(찾기 · 기간 목록, 최대 50줄 · 기간 31일) · guest_recon(정산 대조, 정산만 볼 수 있는 사람에게는 이름 · 연락처 없이) ·
--    guest_heavy(하루 100번 넘게 찾은 계정 — OWNER만, 135 = 가)
-- 6) 조회 기록 act에 search · book · recon(검색어는 남기지 않음) / guest_row에 플랫폼 · 상태 · 시트 위치
-- 7) 서약 판 3(134 = 가: 연락처 3개월 + 이름 · 예약번호 1년 문장, web/pledge.js 판 3과 함께) · guest_actor 거절 문구가 판 번호를 읽음
-- 그대로 둔 것: 표 잠금(정책 없음) · 공용 PIN 거절 · 볼 사람(프론트 · 관리 · OWNER) · 04:10 자동 삭제 작업 · 0039 감사 연결 · 객실 카드 함수 모양
-- 손님 장부 CSV 내려받기 없음(130 = 가) · 객실 카드 "지난 투숙 n번" 없음(131 = 나) · WINGS 값 서버 저장 없음(126 = 가) — 함수를 만들지 않음
-- 되돌리기: supabase/rollback/0050_guest_book.down.sql(주의: 되돌리면 기한이 30일 · 14일로 돌아가 다음 04:10에 그보다 오래된 줄이 지워진다)
-- 여러 번 돌려도 같다.

-- 1) 칸 -----------------------------------------------------------------------------
alter table public.guest_info add column if not exists platform  text;
alter table public.guest_info add column if not exists gone_at   timestamptz;
alter table public.guest_info add column if not exists sheet_pos text;
alter table public.guest_info add column if not exists locked    text[] not null default '{}';
alter table public.guest_info drop constraint if exists guest_info_platform_len;
alter table public.guest_info add constraint guest_info_platform_len check (platform is null or length(platform) between 1 and 40);
alter table public.guest_info drop constraint if exists guest_info_sheet_pos_len;
alter table public.guest_info add constraint guest_info_sheet_pos_len check (sheet_pos is null or length(sheet_pos) between 1 and 20);
alter table public.guest_info drop constraint if exists guest_info_locked_ok;
alter table public.guest_info add constraint guest_info_locked_ok check (locked <@ array['name','res_no']::text[]);
create index if not exists guest_info_ci on public.guest_info (branch_id, ci_date);
comment on table public.guest_info is '예약자 정보 = 손님 장부(0028 · 0050). 표 직접 읽기 없음 — guest_* 함수로만. 자동 삭제: 연락처 3개월(90일), 줄 1년';

alter table public.guest_view_log drop constraint if exists guest_view_log_act_check;
alter table public.guest_view_log add constraint guest_view_log_act_check check (act in ('view','list','edit','import','search','book','recon'));

-- 2) 기한 ---------------------------------------------------------------------------
create or replace function private.guest_phone_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst(g.plan_out, 90), g.co_at + interval '90 days', g.noshow_at + interval '90 days', g.gone_at + interval '90 days')
$f$;

create or replace function private.guest_row_due(g public.guest_info)
returns timestamptz language sql stable set search_path = '' as $f$
  select least(private.guest_kst((g.plan_out + interval '1 year')::date, 0), g.noshow_at + interval '1 year')
$f$;
revoke execute on function private.guest_phone_due(public.guest_info), private.guest_row_due(public.guest_info) from public, anon, authenticated;

-- 상태(저장하지 않고 읽을 때 계산, 설계 2-1): gone · noshow · out · stay · future
create or replace function private.guest_state(g public.guest_info)
returns text language sql stable set search_path = '' as $f$
  select case when g.gone_at is not null then 'gone'
              when g.noshow_at is not null then 'noshow'
              when g.co_at is not null or g.plan_out <= (now() at time zone 'Asia/Seoul')::date then 'out'
              when g.ci_date <= (now() at time zone 'Asia/Seoul')::date then 'stay'
              else 'future' end
$f$;
revoke execute on function private.guest_state(public.guest_info) from public, anon, authenticated;

-- 3) 누가 볼 수 있나(범위 그대로, 문구만 판 번호를 읽음) ------------------------------------
create or replace function private.guest_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb;
begin
  a := private.ops_actor();
  if a is null then raise exception '로그인이 필요합니다.' using errcode = '42501'; end if;
  if a ->> 'kind' <> 'personal' then
    raise exception '공용 계정으로는 예약자 정보를 볼 수 없습니다. 개인 계정으로 들어와 주십시오.' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or a ->> 'dept' in ('FO','MG')) then
    raise exception '예약자 정보는 프론트 · 관리만 볼 수 있습니다.' using errcode = '42501';
  end if;
  if not coalesce(private.pledge_ok(private.pledge_cur()), false) then
    raise exception '개인정보 보호 서약(판 %)에 동의한 뒤 볼 수 있습니다.', private.pledge_cur() using errcode = '42501', hint = 'pledge';
  end if;
  if private.fb_branch() is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  return a;
end $f$;
revoke execute on function private.guest_actor() from public, anon;
grant execute on function private.guest_actor() to authenticated;

-- 화면에 돌려주는 한 줄(0028 칸 + 플랫폼 · 상태 · 시트 위치 · 사라짐)
create or replace function private.guest_row(g public.guest_info)
returns jsonb language sql stable set search_path = '' as $f$
  select jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out,
    'name', g.name, 'resNo', g.res_no,
    'phone1', g.phone1, 'phone1Src', g.phone1_src, 'phone2', g.phone2, 'phone2Src', g.phone2_src,
    'checkedOut', g.co_at is not null, 'version', g.version,
    'platform', g.platform, 'sheetPos', g.sheet_pos, 'state', private.guest_state(g), 'gone', g.gone_at is not null,
    'phoneGone', g.phone1 is null and private.guest_phone_due(g) <= now())
$f$;
revoke execute on function private.guest_row(public.guest_info) from public, anon, authenticated;

-- 예약번호 비교 키(영문 · 숫자만 대문자, 정산 엔진 normKey와 같음)
create or replace function private.guest_reskey(t text)
returns text language sql immutable set search_path = '' as $f$
  select nullif(upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')), '')
$f$;
revoke execute on function private.guest_reskey(text) from public, anon, authenticated;

-- 4) 넣기 ---------------------------------------------------------------------------
-- p: {room, ci, out, name?, resNo?, phones?: [{n, s}], src, from?, platform?, sheetPos?}
create or replace function private.guest_upsert(a jsonb, p jsonb, p_version int)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := coalesce(private.fb_branch(), case when auth.uid() is null then nullif(current_setting('ops.sync_branch', true), '') end);
  g public.guest_info; old public.guest_info; ph jsonb; manual boolean; cur jsonb; chg boolean := false;
  v_room text := nullif(btrim(p ->> 'room'), ''); v_ci date := (p ->> 'ci')::date; v_out date := (p ->> 'out')::date;
  v_src text := coalesce(p ->> 'src', 'manual'); f text[] := '{}'; v text; fromclean boolean := p ->> 'from' is not distinct from 'clean';
begin
  if v_room is null or v_ci is null or v_out is null then raise exception '객실 · 입실일 · 퇴실일이 필요합니다.' using errcode = '22023'; end if;
  manual := v_src = 'manual';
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
           platform = g.platform, sheet_pos = g.sheet_pos, gone_at = g.gone_at, locked = g.locked,
           updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1
     where x.id = g.id returning * into g;
  end if;
  -- 옮김: 같은 예약번호의 "사라진 미래 줄"이 다른 객실 · 날짜에 있으면 그 줄을 지운다(룸체인지 · 날짜 변경, 125 = 가)
  if not manual and not fromclean and private.guest_reskey(g.res_no) is not null then
    delete from public.guest_info x
     where x.branch_id = b and x.id <> g.id and x.gone_at is not null and x.src <> 'manual'
       and private.guest_reskey(x.res_no) = private.guest_reskey(g.res_no);
  end if;
  return jsonb_build_object('row', private.guest_row(g), 'fields', to_jsonb(f));
end $f$;
revoke execute on function private.guest_upsert(jsonb, jsonb, int) from public, anon, authenticated;

-- 예약표 연동(서버 전용). p_seen = {"from": 날짜, "to": 날짜, "keys": [["객실","입실일"], …]} — 이번에 읽은 범위 안 예약표에 있는 줄 전부(값 없음)
drop function if exists public.guest_put_sync(jsonb, text);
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
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null;
    select count(*) into ncand from public.guest_info g
     where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    if ncand > 5 and ncand * 10 > nfut * 3 then
      hold := true;   -- 한꺼번에 많이 사라짐 = 읽기 잘못일 가능성 → 적지 않음(숫자만 돌려줌, 연동 화면이 표시)
    elsif ncand > 0 then
      -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움
      delete from public.guest_info g
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null
         and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
         and private.guest_reskey(g.res_no) is not null
         and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                        and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                        and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
      get diagnostics nmoved = row_count;
      update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
       where g.branch_id = p_branch and g.ci_date > t and g.ci_date between s_from and s_to and g.src <> 'manual' and g.gone_at is null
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

-- 5) 손님 장부 찾기 · 목록(127 = 가: 보관함 "손님") ----------------------------------------------
-- p_q: 이름 2글자 이상 또는 숫자 4자리 이상(예약번호 · 연락처). 없으면 기간 목록(act book).
-- 기간 = 머문 날이 [p_from, p_to]와 겹치는 예약, 최대 31일. 결과 최대 50줄(more = 더 있음). 검색어는 기록에 남기지 않는다
create or replace function public.guest_search(p_q text, p_from date, p_to date, p_room text default null, p_state text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; b text; q text := nullif(btrim(coalesce(p_q, '')), ''); qd text; qn text; rows jsonb; n int;
begin
  a := private.guest_actor(); b := private.fb_branch();
  if p_from is null or p_to is null or p_to < p_from then raise exception '기간을 골라 주십시오.' using errcode = '22023'; end if;
  if p_to - p_from > 31 then raise exception '기간은 31일까지 볼 수 있습니다.' using errcode = '22023'; end if;
  if p_state is not null and p_state not in ('gone','noshow','out','stay','future') then raise exception '상태 값이 올바르지 않습니다.' using errcode = '22023'; end if;
  if q is not null then
    qd := regexp_replace(q, '[^0-9]', '', 'g');
    qn := lower(regexp_replace(q, '[\s.,·]', '', 'g'));
    if not (length(qd) >= 4 or (qd = '' and char_length(qn) >= 2)) then
      raise exception '이름은 2글자, 번호는 4자리 이상 넣어 주십시오.' using errcode = '22023';
    end if;
  end if;
  perform private.guest_purge_branch(b);
  with hit as (
    select g.*, private.guest_state(g) st from public.guest_info g
     where g.branch_id = b and g.ci_date <= p_to and g.plan_out >= p_from
       and (p_room is null or g.room_id = p_room)
       and (p_state is null or private.guest_state(g) = p_state)
       and (q is null
            or (qd <> '' and length(qd) >= 4 and (regexp_replace(coalesce(g.res_no, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone1, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or regexp_replace(coalesce(g.phone2, ''), '[^0-9]', '', 'g') like '%' || qd || '%'
                                               or private.guest_reskey(g.res_no) like '%' || upper(regexp_replace(q, '[^A-Za-z0-9]', '', 'g')) || '%'))
            or (qd = '' and lower(regexp_replace(coalesce(g.name, ''), '[\s.,·]', '', 'g')) like '%' || qn || '%'))
     order by g.ci_date desc, g.room_id
     limit 51)
  select coalesce(jsonb_agg(jsonb_build_object('room', h.room_id, 'ci', h.ci_date, 'out', h.plan_out, 'nights', h.plan_out - h.ci_date,
           'name', h.name, 'resLast4', right(private.guest_reskey(h.res_no), 4), 'platform', h.platform,
           'state', h.st, 'hasPhone', h.phone1 is not null, 'sheetPos', h.sheet_pos) order by h.ci_date desc, h.room_id)
           filter (where h.rn <= 50), '[]'::jsonb),
         count(*)
    into rows, n
    from (select hit.*, row_number() over (order by hit.ci_date desc, hit.room_id) rn from hit) h;
  perform private.guest_log(a, case when q is null then 'book' else 'search' end, p_room, p_from, least(n, 50), null);
  return jsonb_build_object('rows', rows, 'more', n > 50, 'stale', private.guest_stale());
end $f$;

-- 6) 정산 대조용 목록(6장): 장부 볼 사람 = 이름 포함 / 정산만 볼 사람(0043 결과 등급) = 이름 · 연락처 없이 예약번호 뒤 4자리
--    기간 = 입실일 [p_from, p_to], 최대 62일. 플랫폼 · WINGS 파일 줄은 화면에서만 맞춘다(서버 저장 없음, 126 = 가)
create or replace function public.guest_recon(p_from date, p_to date)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; full_ boolean := true; b text; rows jsonb; n int; last_sync timestamptz;
begin
  begin a := private.guest_actor();
  exception when sqlstate '42501' then
    full_ := false;
    if not coalesce(private.settle_result_ok(), false) then raise exception '정산 대조는 정산을 볼 수 있는 사람만 씁니다.' using errcode = '42501'; end if;
    a := private.ops_actor();
  end;
  b := private.fb_branch();
  if b is null then raise exception '지점을 알 수 없습니다.' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then raise exception '기간은 62일까지입니다.' using errcode = '22023'; end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(case when full_ then
             jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out, 'nights', g.plan_out - g.ci_date, 'platform', g.platform,
               'state', private.guest_state(g), 'sheetPos', g.sheet_pos, 'resKey', private.guest_reskey(g.res_no), 'resLast4', right(private.guest_reskey(g.res_no), 4),
               'name', g.name, 'src', g.src)
           else
             jsonb_build_object('room', g.room_id, 'ci', g.ci_date, 'out', g.plan_out, 'nights', g.plan_out - g.ci_date, 'platform', g.platform,
               'state', private.guest_state(g), 'sheetPos', g.sheet_pos, 'resLast4', right(private.guest_reskey(g.res_no), 4), 'src', g.src)
           end order by g.ci_date, g.room_id), '[]'::jsonb), count(*)
    into rows, n
    from (select * from public.guest_info x where x.branch_id = b and x.ci_date between p_from and p_to order by x.ci_date, x.room_id limit 5000) g;
  begin
    select s.last_ok_at into last_sync from public.sync_state s where s.source = 'resv';
  exception when undefined_table or undefined_column then last_sync := null;
  end;
  if full_ then perform private.guest_log(a, 'recon', null, p_from, n, null);
  elsif a ->> 'uid' is not null then
    insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n, fields) values (b, (a ->> 'uid')::uuid, a ->> 'dept', 'recon', p_from, n, array['last4']);
  end if;
  return jsonb_build_object('rows', rows, 'full', full_, 'n', n, 'lastSync', last_sync, 'stale', private.guest_stale());
end $f$;

-- 7) 많이 찾은 계정(135 = 가): 오늘(한국) 찾기 · 목록이 100번 넘은 계정 — OWNER만. 값 없이 계정 · 횟수
create or replace function public.guest_heavy()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); b text := private.fb_branch();
begin
  if a is null or not coalesce((a ->> 'owner')::boolean, false) then raise exception 'SYSTEM OWNER만 봅니다.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('uid', l.uid, 'who', pr.name, 'n', l.n) order by l.n desc)
                     from (select x.uid, count(*)::int n from public.guest_view_log x
                            where x.branch_id = b and x.act in ('search','book') and x.uid is not null
                              and x.at >= private.guest_kst((now() at time zone 'Asia/Seoul')::date, 0)
                            group by x.uid having count(*) > 100) l
                     left join public.profiles pr on pr.user_id = l.uid), '[]'::jsonb);
end $f$;

revoke execute on function public.guest_search(text, date, date, text, text), public.guest_recon(date, date), public.guest_heavy() from public, anon;
grant execute on function public.guest_search(text, date, date, text, text), public.guest_recon(date, date), public.guest_heavy() to authenticated;

-- 8) 서약 판 3(134 = 가, web/pledge.js 판 3과 함께 나간다) ---------------------------------------
create or replace function private.pledge_cur()
returns integer language sql stable set search_path = '' as $f$ select 3 $f$;
