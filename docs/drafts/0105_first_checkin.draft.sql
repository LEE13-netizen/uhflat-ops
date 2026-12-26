-- ⚠ 초안 — 어느 DB에도 적용하지 않았다. 질문 530의 정식 답 전에는 supabase/migrations 로 옮기지 않는다. 번호 0105는 예상.
-- 0105 금일 입실에서 먼저 입실(당일 손님 넣기 · 입실 전 방 바꾸기) — 예약표가 따라올 때까지 지우지 않기
--   설계: docs/당일입실-530-설계메모.md · 로컬 시험: docs/drafts/0105_first_checkin.local-test.sql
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
-- 되돌리기(정식 파일 때): 트리거 · 함수 지움 → first_doc 칸 지움 → guest_info 고유 조건을 0028대로(살아 있는 줄이 겹치면 먼저 정리)

-- 0) 칸 · 고유 조건 --------------------------------------------------------------------------
alter table public.guest_info add column if not exists first_doc text;
-- 지금은 (지점, 방, 입실일)이 사라진 줄까지 하나뿐이라, 오늘 취소 · 이동으로 "사라짐"이 된 줄이 남은 방에는 새 손님을 넣을 수 없다 → 살아 있는 줄만 하나
alter table public.guest_info drop constraint if exists guest_info_branch_id_room_id_ci_date_key;
create unique index if not exists guest_info_live_key on public.guest_info (branch_id, room_id, ci_date) where gone_at is null;
create index if not exists guest_info_room_ci on public.guest_info (branch_id, room_id, ci_date);
create index if not exists guest_info_first on public.guest_info (branch_id) where first_doc is not null;

-- 위 때문에 "한 줄 고르기"는 살아 있는 줄 먼저. ⚠ 초안에서만 글자 바꾸기로 고친다 — 정식 파일에는 두 함수 전문을 적는다
do $d$
declare s text; o text;
begin
  o := pg_get_functiondef('private.guest_upsert(jsonb,jsonb,int)'::regprocedure);
  if position('order by (x.gone_at is null) desc' in o) = 0 then
    s := replace(o, 'where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci for update;',
                    'where x.branch_id = b and x.room_id = v_room and x.ci_date = v_ci order by (x.gone_at is null) desc, x.updated_at desc limit 1 for update;');
    if s = o then raise exception 'guest_upsert 본문이 바뀌었습니다'; end if; execute s;
  end if;
  o := pg_get_functiondef('public.guest_note_set(text,date,text,int)'::regprocedure);
  if position('order by (x.gone_at is null) desc' in o) = 0 then
    s := replace(o, 'x.room_id = p_room and x.ci_date = p_ci for update;',
                    'x.room_id = p_room and x.ci_date = p_ci order by (x.gone_at is null) desc, x.updated_at desc limit 1 for update;');
    if s = o then raise exception 'guest_note_set 본문이 바뀌었습니다'; end if; execute s;
  end if;
end $d$;

-- 1) 막는 장치 ---------------------------------------------------------------------------------
create or replace function private.guest_first_lock(b text)
returns void language sql security definer set search_path = '' as $f$
  select pg_advisory_xact_lock(hashtextextended('guest_first:' || b, 0))
$f$;

-- 연동 · 파일이 사라짐 표시 · 지우기를 하려 하면 그 줄만 건너뛴다(판 번호 · 감사 기록도 늘지 않음). 보관 기한 삭제(1년)는 막지 않음
create or replace function private.guest_first_keep()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if coalesce(current_setting('ops.first', true), '') = '1' or old.first_doc is null then return case when tg_op = 'DELETE' then old else new end; end if;
  if tg_op = 'DELETE' then
    if old.plan_out < (now() at time zone 'Asia/Seoul')::date - 2 then return old; end if;
    return null;
  end if;
  if new.gone_at is not null and old.gone_at is null then return null; end if;
  return new;
end $f$;
drop trigger if exists guest_info_first_keep on public.guest_info;
create trigger guest_info_first_keep before update or delete on public.guest_info for each row execute function private.guest_first_keep();

-- pre가 있는 문서는 아래 함수로만(화면이 직접 고치거나 지우면 손님 줄과 어긋남)
create or replace function private.guest_first_docguard()
returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if auth.uid() is not null and coalesce(current_setting('ops.first', true), '') <> '1'
     and ((tg_op <> 'INSERT' and old.col = 'manualStays' and old.data ? 'pre') or (tg_op <> 'DELETE' and new.col = 'manualStays' and new.data ? 'pre')) then
    raise exception '먼저 입실한 손님은 「금일 입실」에서 고치거나 뺍니다' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $f$;
drop trigger if exists ops_docs_first_guard on public.ops_docs;
create trigger ops_docs_first_guard before insert or update or delete on public.ops_docs for each row execute function private.guest_first_docguard();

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
  -- 예약표(판 자료). 먼저 다른 방으로 옮겨 비운 방이면 그 입실은 세지 않는다
  freed := exists (select 1 from public.ops_docs d where d.col = 'manualStays' and d.branch_id = b and d.data -> 'pre' ->> 'from' = p_room and (d.data ->> 'start')::date = p_ci);
  select d.data -> 'rooms' -> p_room ->> 'stay' into s from public.ops_docs d where d.col = 'roomDays' and d.id = p_ci::text and d.branch_id = b;
  select d.data into v from public.ops_docs d where d.col = 'roomSvc' and d.id = p_ci::text || '__' || p_room and d.branch_id = b;
  if s = '연박' or coalesce(v -> 'ext', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb) then return '손님이 묵고 있는 방입니다'; end if;
  if s in ('퇴실', '퇴실·입실') and coalesce(v -> 'co', 'null'::jsonb) = 'null'::jsonb then return '아직 퇴실 처리 전인 방입니다'; end if;
  if s in ('입실', '퇴실·입실') and not freed then return '오늘 들어올 예약이 있는 방입니다'; end if;
  -- 뒤 날짜(투숙 기간표 = 예약표 −30 ~ +90일)
  select (t ->> 0)::date ci into x from public.ops_docs d, jsonb_array_elements(coalesce(d.data -> 'rooms' -> p_room, '[]'::jsonb)) t
   where d.col = 'stayIndex' and d.id = 'main' and d.branch_id = b and (t ->> 0)::date < p_out and (t ->> 1)::date > p_ci and not (freed and (t ->> 0)::date = p_ci)
   order by 1 limit 1;
  if found then return case when x.ci < p_ci then '손님이 묵고 있는 방입니다' when x.ci = p_ci then '오늘 들어올 예약이 있는 방입니다' else to_char(x.ci, 'FMMM/FMDD') || '에 들어올 예약이 있는 방입니다' end; end if;
  return null;
end $f$;

-- 오늘, 그리고 06:00 전에는 어제(결정 286과 같은 경계)만
create or replace function private.guest_first_day(p_ci date)
returns void language plpgsql stable set search_path = '' as $f$
declare t timestamp := now() at time zone 'Asia/Seoul';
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
  nm text := left(nullif(btrim(p ->> 'name'), ''), 80); why text; d text := r || '__' || ci; k text := left(coalesce(p ->> 'key', ''), 40); g public.guest_info;
begin
  perform private.guest_first_day(ci);
  if nm is null then raise exception '손님 성함을 적어 주십시오' using errcode = '22023'; end if;
  if o is null or o <= ci or o > ci + 60 then raise exception '퇴실일을 확인해 주십시오' using errcode = '22023'; end if;
  perform private.guest_first_lock(b);
  if k <> '' and exists (select 1 from public.ops_docs x where x.col = 'manualStays' and x.id = d and x.data -> 'pre' ->> 'key' = k) then
    select * into g from public.guest_info x where x.branch_id = b and x.first_doc = d and x.gone_at is null;
    return jsonb_build_object('doc', d, 'row', private.guest_row(g), 'again', true);
  end if;
  why := private.guest_first_busy(b, r, ci, o);
  if why is not null then raise exception '%호: % — 다른 방을 골라 주십시오', split_part(r, '-', 2), why using errcode = '23P01'; end if;
  perform set_config('ops.first', '1', true);
  perform private.guest_first_doc(b, a, r, ci, o, jsonb_build_object('k', 'new', 'at', (extract(epoch from now()) * 1000)::bigint, 'key', k));
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, platform, src, updated_by, version, locked, first_doc)
  values (b, r, ci, o, nm, nullif(btrim(p ->> 'resNo'), ''), left(nullif(btrim(p ->> 'platform'), ''), 40), 'manual', (a ->> 'uid')::uuid, 1, '{}', d) returning * into g;
  perform private.guest_log(a, 'edit', r, ci, 1, array['name']);
  perform set_config('ops.first', '', true);
  return jsonb_build_object('doc', d, 'row', private.guest_row(g));
end $f$;

-- 4) 입실 전 손님의 방 바꾸기. 원래 방으로 되돌리는 것도 이 함수(새 방 = 처음 방이면 표시가 없어짐)
create or replace function public.guest_first_move(p_room text, p_ci date, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); g public.guest_info; why text; d text := btrim(p_new) || '__' || p_ci; pre jsonb; o date; home text;
begin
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
  perform set_config('ops.first', '1', true);
  if g.first_doc is not null then delete from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc; end if;
  if home = p_new then d := null;
  else perform private.guest_first_doc(b, a, p_new, p_ci, g.plan_out, jsonb_strip_nulls(jsonb_build_object('k', case when home is null then 'new' else 'move' end, 'from', home, 'at', (extract(epoch from now()) * 1000)::bigint)));
  end if;
  update public.guest_info x set room_id = p_new, first_doc = d, updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1 where x.id = g.id returning * into g;
  perform private.guest_log(a, 'move', p_room, p_ci, 1, array['room']);
  perform set_config('ops.first', '', true);
  return jsonb_build_object('doc', d, 'row', private.guest_row(g));
end $f$;

-- 5) 빼기(잘못 넣음). 새로 넣은 손님만 — 옮긴 손님은 4)로 원래 방에. 예약표가 제3의 방을 가리킬 때(pre.other)는 [예약표대로 ○○호] = 이 함수(예약표 줄은 이미 그 방에 있음). [입실]이 남아 있으면 먼저 [입실 취소]
create or replace function public.guest_first_cancel(p_doc text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); g public.guest_info; pre jsonb;
begin
  perform private.guest_first_lock(b);
  select x.data -> 'pre' into pre from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b;
  if pre is null then return jsonb_build_object('gone', true); end if;   -- 이미 예약표와 합쳐졌거나 다른 직원이 뺌
  select * into g from public.guest_info x where x.branch_id = b and x.first_doc = p_doc and x.gone_at is null for update;
  if pre ->> 'k' = 'move' and not pre ? 'other' then raise exception '옮긴 손님은 [원래 방으로]를 눌러 주십시오' using errcode = '22023'; end if;
  if exists (select 1 from public.ops_docs x where x.col = 'roomSvc' and x.branch_id = b and x.id = g.ci_date::text || '__' || g.room_id and coalesce(x.data -> 'ci', 'null'::jsonb) <> 'null'::jsonb) then
    raise exception '먼저 [입실 취소]를 눌러 주십시오' using errcode = '22023';
  end if;
  perform set_config('ops.first', '1', true);
  delete from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc;
  update public.guest_info x set gone_at = now(), first_doc = null, updated_at = now(), updated_by = (a ->> 'uid')::uuid, version = x.version + 1 where x.id = g.id;   -- 지우지 않고 사라짐(0050 기한)
  perform private.guest_log(a, 'edit', g.room_id, g.ci_date, 1, array['gone']);
  perform set_config('ops.first', '', true);
  return jsonb_build_object('ok', true);
end $f$;

-- [같은 손님입니다]: 예약표의 성함 표기가 달라 멈춘 줄(pre.conf) — 다음 연동부터 같은 손님으로 받는다
create or replace function public.guest_first_same(p_doc text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch();
begin
  perform private.guest_first_lock(b);
  perform set_config('ops.first', '1', true);
  update public.ops_docs x set data = jsonb_set(x.data #- '{pre,conf}', '{pre,same}', 'true'::jsonb) where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b and x.data ? 'pre';
  perform set_config('ops.first', '', true);
  return jsonb_build_object('ok', found);
end $f$;

-- 6) 예약표 연동이 읽은 줄 하나를 먼저 본다. 돌려줌 = 넣을 줄(방을 바꿔서 돌려줄 수 있음) 또는 null(넣지 않음) ---------------------
create or replace function private.guest_first_eq(g public.guest_info, e jsonb, same boolean)
returns boolean language sql immutable set search_path = '' as $f$
  select case when coalesce(same, false) then true
    when private.guest_reskey(g.res_no) is not null and private.guest_reskey(e ->> 'resNo') is not null then private.guest_reskey(g.res_no) = private.guest_reskey(e ->> 'resNo')
    when nullif(btrim(g.name), '') is null or nullif(btrim(e ->> 'name'), '') is null then true
    else lower(regexp_replace(g.name, '[\s,.\-]', '', 'g')) = lower(regexp_replace(e ->> 'name', '[\s,.\-]', '', 'g')) end
$f$;

create or replace function private.guest_first_sync(b text, e jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare r text := e ->> 'room'; c date := (e ->> 'ci')::date; o date := (e ->> 'out')::date; g public.guest_info; d public.ops_docs; pre jsonb; ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not exists (select 1 from public.guest_info x where x.branch_id = b and x.first_doc is not null and x.ci_date = c) then return e; end if;   -- 거의 모든 줄은 여기서 끝
  -- ① 옮기기 전 방에 그 손님이 아직 적힘 → 옮긴 줄을 고친다(옛 방에 되살리지 않음). 비운 방에 다른 손님을 넣었을 수도 있어 가장 먼저 본다
  select x.* into g from public.guest_info x join public.ops_docs y on y.col = 'manualStays' and y.id = x.first_doc
   where x.branch_id = b and x.ci_date = c and x.gone_at is null and y.data -> 'pre' ->> 'from' = r limit 1;
  if found and private.guest_first_eq(g, e, null) then
    select * into d from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc;
    if (d.data ->> 'nights')::int <> o - c then update public.ops_docs x set data = d.data || jsonb_build_object('nights', o - c) where x.col = d.col and x.id = d.id; end if;
    return e || jsonb_build_object('room', g.room_id);
  elsif g.id is not null then   -- 예약표가 비운 방에 다른 손님을 적음 → 그 방은 이제 그 손님 것(비운 방 표시만 끝냄)
    update public.ops_docs x set data = x.data #- '{pre,from}' where x.col = 'manualStays' and x.id = g.first_doc;
  end if;
  -- ② 먼저 입실한 방에 적힘
  select * into g from public.guest_info x where x.branch_id = b and x.room_id = r and x.ci_date = c and x.first_doc is not null and x.gone_at is null;
  if found then
    select * into d from public.ops_docs x where x.col = 'manualStays' and x.id = g.first_doc; pre := d.data -> 'pre';
    if private.guest_first_eq(g, e, (pre ->> 'same')::boolean) then
      if pre ->> 'seen' is null or pre ? 'conf' or pre ? 'other' or (d.data ->> 'nights')::int <> o - c then
        update public.ops_docs x set data = jsonb_set(d.data, '{pre}', (pre - 'conf' - 'other') || jsonb_build_object('seen', ms)) || jsonb_build_object('nights', o - c) where x.col = d.col and x.id = d.id;
      end if;
      return e;
    end if;
    if not pre ? 'conf' then update public.ops_docs x set data = jsonb_set(d.data, '{pre,conf}', to_jsonb(ms)) where x.col = d.col and x.id = d.id; end if;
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
begin
  perform set_config('ops.first', '1', true);
  delete from public.ops_docs x where x.col = 'manualStays' and x.id = p_doc and x.branch_id = b;
  update public.guest_info x set first_doc = null, src = 'sheet', version = x.version + 1, updated_at = now() where x.branch_id = b and x.first_doc = p_doc;
  perform set_config('ops.first', '', true);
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

-- 8) guest_put_sync(0100) — 바뀐 곳은 셋뿐: 잠금 · 줄마다 guest_first_sync · 제3의 방 표시 풀기. 예약표 파일 올리기(guest_put_many)도 정식 파일에서 같게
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
  perform private.guest_first_lock(p_branch);   -- 0105
  for e in select x from jsonb_array_elements(p_rows) x loop
    begin
      e := private.guest_first_sync(p_branch, e);   -- 0105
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
    update public.ops_docs x set data = x.data #- '{pre,other}'   -- 0105: 예약표에서 제3의 방이 지워지면 표시도 풀림
     where x.col = 'manualStays' and x.branch_id = p_branch and x.data -> 'pre' ? 'other'
       and not (p_seen -> 'keys' @> jsonb_build_array(jsonb_build_array(x.data -> 'pre' -> 'other', x.data -> 'start')));
    w := private.guest_sweep(p_branch, p_seen);
  end if;

  if changed > 0 or (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
    insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
    values (p_branch, null, 'SYS', 'import', changed + (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
  end if;
  return jsonb_build_object('ok', ok, 'changed', changed, 'skipped', skip, 'held', held) || w;
end $f$;

-- 9) 30분 알림 · 끝난 숙박 정리(5분마다). 글에는 호수 · 시각만(0028 조건 3)
create or replace function private.guest_first_tick()
returns int language plpgsql security definer set search_path = '' as $f$
declare r record; t timestamp := now() at time zone 'Asia/Seoul'; n int := 0; pre jsonb; txt text;
begin
  for r in select x.id, x.branch_id b, x.data from public.ops_docs x where x.col = 'manualStays' and x.data ? 'pre' loop
    pre := r.data -> 'pre';
    if (r.data ->> 'start')::date + (r.data ->> 'nights')::int < t::date then   -- 퇴실 예정일이 지남: 표시만 끝냄(손님 줄 · 감사 기록은 남음)
      perform set_config('ops.first', '1', true);
      delete from public.ops_docs x where x.col = 'manualStays' and x.id = r.id;
      update public.guest_info g set first_doc = null where g.branch_id = r.b and g.first_doc = r.id;
      perform set_config('ops.first', '', true); continue;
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
  return n;
end $f$;
do $c$ begin perform cron.schedule('guest_first', '*/5 * * * *', 'select private.guest_first_tick()'); exception when undefined_function or invalid_schema_name then null; end $c$;

revoke execute on function private.guest_first_lock(text), private.guest_first_keep(), private.guest_first_docguard(), private.guest_first_busy(text, text, date, date, uuid), private.guest_first_day(date),
  private.guest_first_doc(text, jsonb, text, date, date, jsonb), private.guest_first_eq(public.guest_info, jsonb, boolean), private.guest_first_sync(text, jsonb), private.guest_first_close(text, text),
  private.guest_first_day_saved(), private.guest_first_tick() from public, anon, authenticated;
revoke execute on function public.guest_first_put(jsonb), public.guest_first_move(text, date, text), public.guest_first_cancel(text), public.guest_first_same(text) from public, anon;
grant execute on function public.guest_first_put(jsonb), public.guest_first_move(text, date, text), public.guest_first_cancel(text), public.guest_first_same(text) to authenticated;
revoke execute on function public.guest_put_sync(jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.guest_put_sync(jsonb, text, jsonb) to service_role;
