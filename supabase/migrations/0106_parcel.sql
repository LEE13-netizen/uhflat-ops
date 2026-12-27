-- 0106 택배 보관 장부
-- 근거: 대표 지시(2026-12-25, Ops 11기 채팅 원문) "그 택배 보관 장부 만들어야겠다" · "ㅇㅇ 사진까지 등록가능하면 좋음" · "택배는 프론트 전직원 전부 확인가능 + 수령시 정보 삭제 로"
--       대표 결정(2026-12-25, 택배 세션 채팅 원문) "10분 뒤 삭제" · "510 승인"(= 이 규칙 1개 + 사진 지우는 서버 함수 parcel-purge 1개). 설계 docs/택배-보관장부-설계.md
--       대표 결정 510 = 가(2026-12-25, Ops 11기 채팅 원문 "510 가"): 만들기 + 안 찾아간 택배 사진 = 퇴실 후 30일 · 받은 날부터 90일 중 먼저
--       대표 요구 추가(2026-12-25, Ops 11기 채팅 원문) "택배 보관이 입실 이후 호수가 배정 되어있을수도 / 입실전이라서 배정이 안되어있을수도 있어서 / 연락처 이름 으로 등록하거나 해야함 …"
--         → 호수 없이도 등록: 손님 목록에서 고르거나(parcel_find) 이름 · 연락처를 직접 적음. 511 = 가(원문 "511가 고르거나 직접 타이핑"): 사진 자동 해석 없음
--       승인 범위: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--
-- 만드는 것(새 것만 — 기존 표 · 함수 · 정책 · 자료는 고치지 않는다)
-- 1) 표 private.parcel: 택배 하나 = 한 줄. private라 앱이 직접 읽거나 쓰지 못한다 — 아래 함수로만. 0039 감사 트리거 없음(손님 값이 biz_audit에 들어가지 않게)
--    손님 정보 = 예약 연결(res_no · ci_date · link_room) · 직접 적은 이름 · 연락처(이은 뒤에도 남겨 둠 — 잘못 이은 것을 풀 때 필요) · 사진. wipe_at에 함께 지운다. 메모 칸은 없다
-- 2) 비공개 저장 칸 parcel-photos(JPEG · 1MB) + 정책: 서버가 정한 무작위 이름에만 올림 · 보관 중인 것만 봄 · 직원은 지우지 못함(서버 함수만)
-- 3) 누가 = 예약자 정보와 같은 판정(private.guest_actor: 개인 계정 · 프론트 · 관리 · OWNER · 서약). 공용 PIN · 키핑 · 시설 · 다른 지점 = 거절
-- 4) 함수(로그인): parcel_list · parcel_room · parcel_find · parcel_add · parcel_link · parcel_shot · parcel_shot_done · parcel_photo · parcel_end · parcel_undo
--    함수(service_role): parcel_purge_take · parcel_purge_done
-- 5) 1분 예약 작업 parcel_tick: 지울 때가 된 것이 있으면 서버 함수 parcel-purge를 부른다(파일은 Storage API로만 지워짐 — SQL로 지우면 파일이 남는다)
-- 기간은 private.parcel_cfg() 한 곳: 찾아감 10분(대표 결정) / 안 찾아간 것: 퇴실 30일 · 받은 날 90일 · 예약 연결 없음 30일(510 = 가)
-- 감사 기록: "1203호 택배 받음 · 찾아감 · 반송 · 폐기 · 되돌림"과 사람 · 시각만. 사진을 연 기록 = guest_view_log(fields {parcel_photo})
-- 되돌리기: supabase/rollback/0106_parcel.down.sql(사진을 먼저 비워야 돈다). 여러 번 돌려도 같다.
-- 시험: tools/qa/sql/0106-parcel-local-test.sql

create or replace function private.parcel_cfg()
returns jsonb language sql immutable set search_path = '' as $f$
  select '{"end_min":10,"left_days":30,"max_days":90,"nolink_days":30}'::jsonb
$f$;
revoke execute on function private.parcel_cfg() from public, anon, authenticated;

-- 1) 표 -------------------------------------------------------------------------------
create table if not exists private.parcel (
  id uuid primary key,                       -- 화면이 만든 번호(다시 보내도 한 번만 저장)
  branch_id text not null,
  room_id text check (room_id ~ '^[a-z]+-[0-9A-Za-z]{1,8}$'),
  place text not null check (length(place) between 1 and 20),
  got_at timestamptz not null default now(),
  got_uid uuid, got_name text,
  st text not null default 'held' check (st in ('held', 'taken', 'returned', 'disposed')),
  end_at timestamptz, end_uid uuid, end_name text,
  res_no text, ci_date date, link_room text,   -- 예약 연결(서버 안에서만). link_room = 연결할 때 그 예약의 방
  who_name text check (length(who_name) between 1 and 60),                  -- 직접 적은 것. 예약과 이어도 남긴다(풀면 다시 이 이름으로)
  who_phone text check (who_phone ~ '^\+?[0-9]{4,16}$'),
  not_res text[] not null default '{}',      -- 사람이 "이 예약 아님"으로 푼 예약(다시 저절로 잇지 않음)
  photo_new text,                            -- 올리라고 내준 이름
  photo_path text,                           -- 올라온 것을 확인한 이름
  had_photo boolean not null default false,
  going boolean not null default false,      -- 지우는 중(되돌려도 사진은 돌아오지 않음)
  wipe_at timestamptz,                       -- 찾아감 · 반송 · 폐기 뒤 손님 정보를 지울 시각
  wiped_at timestamptz,
  check ((st = 'held') = (end_at is null)),
  check (wiped_at is not null or room_id is not null or ci_date is not null or who_name is not null or who_phone is not null)
);
create index if not exists parcel_open on private.parcel (branch_id, room_id) where st = 'held';
create index if not exists parcel_end on private.parcel (branch_id, end_at);
revoke all on table private.parcel from public, anon, authenticated, service_role;
comment on table private.parcel is '택배 보관 장부(0106). 함수로만. 손님 정보(예약번호 · 입실일 · 사진)는 wipe_at에 삭제, 끝난 줄은 1년';

-- 2) 판정 · 도우미 ----------------------------------------------------------------------
create or replace function private.parcel_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
begin
  return private.guest_actor() is not null;
exception when insufficient_privilege then return false;
end $f$;
revoke execute on function private.parcel_ok() from public, anon;
grant execute on function private.parcel_ok() to authenticated;

create or replace function private.parcel_today()
returns date language sql stable set search_path = '' as $f$ select (now() at time zone 'Asia/Seoul')::date $f$;
revoke execute on function private.parcel_today() from public, anon, authenticated;

-- 보관 위치 이름: 설정(settings/main parcelPlaces, OWNER가 고침). 없으면 '프론트' 하나
create or replace function private.parcel_places(b text)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select coalesce((select jsonb_agg(btrim(x)) from public.ops_docs o, jsonb_array_elements_text(case when jsonb_typeof(o.data -> 'parcelPlaces') = 'array' then o.data -> 'parcelPlaces' else '[]'::jsonb end) x
                    where o.col = 'settings' and o.id = 'main' and o.branch_id = b and length(btrim(x)) between 1 and 20), '["프론트"]'::jsonb)
$f$;
revoke execute on function private.parcel_places(text) from public, anon, authenticated;

-- 그 방의 손님 후보: left 오늘 이미 퇴실한(나간 뒤 온 택배가 새 손님 것으로 붙지 않게) · out 오늘 나갈 · stay 묵는 중 · in 오늘 들어올 · next 14일 안에 들어올(앞의 것이 없을 때만)
create or replace function private.parcel_who(b text, rid text)
returns table (k text, g public.guest_info) language sql stable security definer set search_path = '' as $f$
  with t as (select private.parcel_today() d),
  c as (select case when x.co_at is not null then 'left' when x.ci_date = t.d then 'in' when x.plan_out = t.d then 'out' when x.ci_date < t.d and x.plan_out > t.d then 'stay'
                    when x.ci_date > t.d and x.ci_date <= t.d + 14 then 'next' end k, x
          from public.guest_info x, t
         where x.branch_id = b and x.room_id = rid and x.gone_at is null and x.noshow_at is null and x.plan_out >= t.d)
  (select c.k, c.x from c where c.k in ('left', 'out', 'stay', 'in'))
  union all
  (select c.k, c.x from c where c.k = 'next' and not exists (select 1 from c c2 where c2.k in ('left', 'out', 'stay', 'in')) order by (c.x).ci_date limit 1)
$f$;
revoke execute on function private.parcel_who(text, text) from public, anon, authenticated;

-- 그 택배 손님의 지금 숙박 한 줄. 예약번호로 룸체인지 · 연장을 따라감: 같은 방 줄, 또는 그 줄이 끝난 날 뒤에 시작하는 같은 예약번호 줄(같은 예약의 다른 방은 섞지 않음)
create or replace function private.parcel_stay(p private.parcel)
returns public.guest_info language sql stable security definer set search_path = '' as $f$
  with own as (select max(x.plan_out) o from public.guest_info x
                where x.branch_id = p.branch_id and x.room_id = p.link_room and x.gone_at is null and x.res_no = p.res_no)
  select x from public.guest_info x, own
   where x.branch_id = p.branch_id and x.gone_at is null
     and ((p.res_no is not null and x.res_no = p.res_no and (x.room_id = p.link_room or own.o is null or x.ci_date >= own.o))
          or (p.res_no is null and p.ci_date is not null and x.room_id = p.link_room and x.ci_date = p.ci_date))
   order by x.plan_out desc, (x.room_id = p.link_room) desc limit 1
$f$;
revoke execute on function private.parcel_stay(private.parcel) from public, anon, authenticated;

-- 손님 정보를 지울 시각: 끝난 것 = wipe_at, 보관 중 = 퇴실 + 30일 · 받은 날 + 90일 중 먼저(연결 없으면 받은 날 + 30일)
create or replace function private.parcel_due(p private.parcel)
returns timestamptz language plpgsql stable security definer set search_path = '' as $f$
declare c jsonb := private.parcel_cfg(); g public.guest_info;
begin
  if p.st <> 'held' or p.wipe_at is not null then return p.wipe_at; end if;
  if p.res_no is null and p.ci_date is null then return p.got_at + make_interval(days => (c ->> 'nolink_days')::int); end if;
  g := private.parcel_stay(p);
  return least(p.got_at + make_interval(days => (c ->> 'max_days')::int),
               coalesce(g.co_at, g.noshow_at, private.guest_kst(g.plan_out, 0)) + make_interval(days => (c ->> 'left_days')::int));
end $f$;
revoke execute on function private.parcel_due(private.parcel) from public, anon, authenticated;

-- 직접 적은 이름 · 연락처와 맞는 예약(아직 안 나간 것만). 서로 다른 예약이 둘 이상이면 고르지 않는다
create or replace function private.parcel_match(p private.parcel, by_phone boolean)
returns public.guest_info language sql stable security definer set search_path = '' as $f$
  with m as (select x from public.guest_info x
    where x.branch_id = p.branch_id and x.gone_at is null and x.noshow_at is null and x.co_at is null and x.plan_out >= private.parcel_today()
      and not coalesce(x.res_no, x.id::text) = any(p.not_res)
      and case when by_phone then length(regexp_replace(coalesce(p.who_phone, ''), '[^0-9]', '', 'g')) >= 8
                 and right(regexp_replace(p.who_phone, '[^0-9]', '', 'g'), 8) in (right(regexp_replace(x.phone1, '[^0-9]', '', 'g'), 8), right(regexp_replace(x.phone2, '[^0-9]', '', 'g'), 8))
               else p.who_name is not null and lower(regexp_replace(x.name, '\s', '', 'g')) = lower(regexp_replace(p.who_name, '\s', '', 'g')) end)
  select (m.x).* from m where (select count(distinct coalesce((m2.x).res_no, (m2.x).id::text)) from m m2) = 1 order by (m.x).ci_date limit 1
$f$;
revoke execute on function private.parcel_match(private.parcel, boolean) from public, anon, authenticated;

create or replace function private.parcel_note(a jsonb, b text, rid text, k text, label text)
returns void language sql security definer set search_path = '' as $f$
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, actor_grade, tbl, col, doc_id, op, paths, after, depts, room, label)
  values (b, (a ->> 'uid')::uuid, a ->> 'name', 'personal', a ->> 'dept',
          case when (a ->> 'owner')::boolean then 'owner' when (a ->> 'head')::boolean then 'head' when (a ->> 'lead')::boolean then 'lead' else 'staff' end,
          'parcel', 'parcel', coalesce(rid, 'none'), 'note', array['st'], jsonb_build_object('kind', k, 'room', split_part(rid, '-', 2)), array['FO', 'MG'], rid,
          coalesce(split_part(rid, '-', 2) || '호 택배 ', '택배(호수 없음) ') || label)
$f$;
revoke execute on function private.parcel_note(jsonb, text, text, text, text) from public, anon, authenticated;

-- 화면에 돌려주는 한 줄. 예약번호 · 사진 이름은 없다. 이름 · 연락처는 직접 적은 것만(예약자 이름은 돌려주지 않음)
--   now = 지금 그 손님의 방(호수 없이 등록했거나 옮겼을 때) · maybe = 이름이 같은 예약 하나(사람이 [맞음]을 눌러야 이어짐)
create or replace function private.parcel_row(p private.parcel)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare g public.guest_info; t date := private.parcel_today(); r jsonb; m public.guest_info;
begin
  r := jsonb_build_object('id', p.id, 'room', p.room_id, 'place', p.place, 'at', p.got_at, 'by', p.got_name, 'uid', p.got_uid, 'st', p.st,
    'endAt', p.end_at, 'endBy', p.end_name, 'endUid', p.end_uid,
    'photo', case when not p.had_photo then 'none' when p.photo_path is null or p.going then 'gone' else 'ok' end,
    'wipeAt', case when p.st <> 'held' and p.wiped_at is null then p.wipe_at end);
  if p.st = 'held' then
    g := private.parcel_stay(p);
    if g.id is not null then
      r := r || jsonb_build_object('out', g.plan_out, 'now', case when g.room_id is distinct from p.room_id then g.room_id end,
        'guest', case when g.co_at is not null or g.noshow_at is not null or g.plan_out < t then 'left' when g.plan_out = t then 'today' when g.ci_date > t then 'coming' else 'stay' end);
    elsif p.ci_date is null and p.who_name is not null then
      m := private.parcel_match(p, false);
      if m.id is not null then r := r || jsonb_build_object('maybe', jsonb_build_object('gid', m.id, 'room', m.room_id, 'ci', m.ci_date)); end if;
    end if;
    r := r || jsonb_strip_nulls(jsonb_build_object('name', p.who_name, 'phone', p.who_phone));
  end if;
  return r;
end $f$;
revoke execute on function private.parcel_row(private.parcel) from public, anon, authenticated;

-- 3) 화면이 부르는 함수 ------------------------------------------------------------------
create or replace function public.parcel_list()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch();
begin
  if exists (select 1 from private.parcel p where p.branch_id = b and p.st = 'held' and (p.who_name is not null or p.who_phone is not null)) then
    perform private.guest_log(a, 'list', null, private.parcel_today(), null, array['parcel']);   -- 직접 적은 이름이 보이는 목록
  end if;
  return jsonb_build_object(
    'held', coalesce((select jsonb_agg(private.parcel_row(p) order by p.got_at) from private.parcel p where p.branch_id = b and p.st = 'held'), '[]'::jsonb),
    'done', coalesce((select jsonb_agg(private.parcel_row(p) order by p.end_at desc) from (select * from private.parcel q where q.branch_id = b and q.st <> 'held' and q.end_at > now() - interval '7 days' order by q.end_at desc limit 200) p), '[]'::jsonb),
    'places', private.parcel_places(b),
    'late', case when (a ->> 'owner')::boolean then (select count(*) from private.parcel p where p.branch_id = b and p.wiped_at is null and private.parcel_due(p) < now() - interval '1 hour') end);
end $f$;

-- 받기 전에: 그 방 손님 후보(송장 이름과 눈으로 맞춰 봄). 이름을 보여 주므로 조회 기록을 남긴다
create or replace function public.parcel_room(p_room text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r jsonb;
begin
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('k', w.k, 'name', (w.g).name, 'ci', (w.g).ci_date, 'out', (w.g).plan_out) order by (w.g).ci_date), '[]'::jsonb) into r from private.parcel_who(b, p_room) w;
  perform private.guest_log(a, 'view', p_room, private.parcel_today(), jsonb_array_length(r), null);
  return jsonb_build_object('who', r,
    'place', (select p.place from private.parcel p where p.branch_id = b and split_part(p.room_id, '-', 1) = split_part(p_room, '-', 1) order by p.got_at desc limit 1));
end $f$;

-- 호수를 모를 때: 이름(2자 이상) 또는 전화 뒤 4자리로 지금 · 앞으로의 예약을 찾는다(예약표에는 방이 함께 있음). 조회 기록 act 'search'(하루 100번 넘으면 OWNER 알림 — 결정 135)
create or replace function public.parcel_find(p_q text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); q text := lower(regexp_replace(coalesce(p_q, ''), '[\s%_\\-]', '', 'g')); ph boolean; r jsonb;
begin
  ph := q ~ '^[0-9]{4,}$';
  if not ph and length(q) < 2 then raise exception '이름 두 글자 이상 또는 전화 뒤 4자리를 넣어 주십시오' using errcode = '22023'; end if;
  perform private.guest_purge_branch(b);
  select coalesce(jsonb_agg(jsonb_build_object('gid', x.id, 'room', x.room_id, 'name', x.name, 'ci', x.ci_date, 'out', x.plan_out, 'phone4', right(x.phone1, 4)) order by x.ci_date), '[]'::jsonb) into r
    from (select * from public.guest_info g where g.branch_id = b and g.gone_at is null and g.noshow_at is null and g.plan_out >= private.parcel_today()
             and case when ph then regexp_replace(coalesce(g.phone1, ''), '[^0-9]', '', 'g') like '%' || q or regexp_replace(coalesce(g.phone2, ''), '[^0-9]', '', 'g') like '%' || q
                      else lower(regexp_replace(g.name, '[\s-]', '', 'g')) like q || '%' end
           order by g.ci_date limit 20) x;
  insert into public.guest_view_log (branch_id, uid, dept, act, n, fields) values (b, (a ->> 'uid')::uuid, a ->> 'dept', 'search', jsonb_array_length(r), array['parcel']);
  return r;
end $f$;

-- 예약 고르기(받기 · 잇기 공통): gid(목록에서 고른 예약) 또는 room + k(손님이 둘일 때 고른 것)
create or replace function private.parcel_pick(b text, p jsonb)
returns public.guest_info language plpgsql stable security definer set search_path = '' as $f$
declare g public.guest_info; n int; rid text := p ->> 'room';
begin
  if p ->> 'gid' is not null then
    select * into g from public.guest_info x where x.id = (p ->> 'gid')::uuid and x.branch_id = b and x.gone_at is null and x.noshow_at is null and x.plan_out >= private.parcel_today();
    if g.id is null then raise exception '그 예약을 찾지 못했습니다. 다시 찾아 주십시오' using errcode = '22023'; end if;
    return g;
  end if;
  if rid is null then return null; end if;
  if not exists (select 1 from public.ops_docs o where o.col = 'property' and o.id = 'main' and o.branch_id = b and jsonb_typeof(o.data -> 'rooms') = 'object' and (o.data -> 'rooms') ? rid) then
    raise exception '이 지점 객실이 아닙니다' using errcode = '22023'; end if;
  select count(*) into n from private.parcel_who(b, rid);
  if n > 1 then
    select (w.g).* into g from private.parcel_who(b, rid) w where w.k = p ->> 'k' limit 1;
    if g.id is null then raise exception '이 방의 어느 손님 것인지 골라 주십시오' using errcode = '22023', hint = 'who'; end if;
  else
    select (w.g).* into g from private.parcel_who(b, rid) w limit 1;
  end if;
  return g;
end $f$;
revoke execute on function private.parcel_pick(text, jsonb) from public, anon, authenticated;

-- 받기. p = {id(화면이 만든 uuid), place, 그리고 room(+k) | gid | name · phone}. 같은 id를 다시 보내면 새로 만들지 않는다
create or replace function public.parcel_add(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel; v_id uuid := (p ->> 'id')::uuid; rid text := p ->> 'room'; g public.guest_info; nm text; ph text;
begin
  if v_id is null then raise exception '번호가 없습니다' using errcode = '22023'; end if;
  select * into r from private.parcel x where x.id = v_id;
  if found then
    if r.branch_id <> b or r.got_uid is distinct from (a ->> 'uid')::uuid then raise exception '저장할 수 없습니다' using errcode = '42501'; end if;
    return private.parcel_row(r);
  end if;
  if not coalesce(private.parcel_places(b) ? (p ->> 'place'), false) then raise exception '보관 위치를 골라 주십시오' using errcode = '22023'; end if;
  g := private.parcel_pick(b, p);
  if g.id is null then
    nm := nullif(left(btrim(p ->> 'name'), 60), ''); ph := nullif(regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g'), '');
    if rid is null and nm is null and ph is null then raise exception '호수 · 이름 · 연락처 중 하나는 있어야 합니다' using errcode = '22023'; end if;
    if ph is not null and ph !~ '^\+?[0-9]{4,16}$' then raise exception '연락처를 다시 확인해 주십시오' using errcode = '22023'; end if;
  end if;
  insert into private.parcel (id, branch_id, room_id, place, got_uid, got_name, res_no, ci_date, link_room, who_name, who_phone)
  values (v_id, b, rid, p ->> 'place', (a ->> 'uid')::uuid, a ->> 'name', g.res_no, g.ci_date, g.room_id, nm, ph)
  on conflict (id) do nothing returning * into r;
  if r.id is null then raise exception '저장 중입니다. 잠시 뒤 다시 눌러 주십시오' using errcode = '40001'; end if;
  perform private.parcel_note(a, b, coalesce(rid, g.room_id), 'add', '받음');
  return private.parcel_row(r);
end $f$;

-- 예약에 잇기 · 바로잡기(보관 중). p = room(+k) | gid. p = {unlink: true}면 잘못 이은 것을 푼다: 직접 적은 이름 · 연락처로 돌아가고 그 예약에는 다시 저절로 잇지 않는다. 적은 것이 없으면(목록에서 골라 등록) 이름이나 연락처를 함께 적어야 한다 — 누구 것인지 모르는 택배가 되지 않게
create or replace function public.parcel_link(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel; g public.guest_info; nm text; ph text;
begin
  if p ->> 'unlink' = 'true' then
    select * into r from private.parcel x where x.id = p_id and x.branch_id = b and x.st = 'held' and x.wiped_at is null and not x.going for update;
    if r.id is null then raise exception '보관 중인 택배가 아닙니다' using errcode = '22023'; end if;
    if r.ci_date is null then return private.parcel_row(r); end if;
    nm := coalesce(nullif(left(btrim(p ->> 'name'), 60), ''), r.who_name);
    ph := coalesce(nullif(regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g'), ''), r.who_phone);
    if nm is null and ph is null then raise exception '누구 택배인지 이름이나 연락처를 적어 주십시오' using errcode = '22023', hint = 'name'; end if;
    if ph is not null and ph !~ '^\+?[0-9]{4,16}$' then raise exception '연락처를 다시 확인해 주십시오' using errcode = '22023'; end if;
    g := private.parcel_stay(r);
    update private.parcel x set room_id = null, res_no = null, ci_date = null, link_room = null, who_name = nm, who_phone = ph,
           not_res = case when coalesce(r.res_no, g.id::text) is null then x.not_res else x.not_res || coalesce(r.res_no, g.id::text) end
     where x.id = p_id returning * into r;
    perform private.parcel_note(a, b, null, 'unlink', '손님 연결 풂');
    return private.parcel_row(r);
  end if;
  g := private.parcel_pick(b, p);
  if g.id is null and p ->> 'room' is null then raise exception '호수나 예약을 골라 주십시오' using errcode = '22023'; end if;
  update private.parcel x set room_id = p ->> 'room', res_no = g.res_no, ci_date = g.ci_date, link_room = g.room_id
   where x.id = p_id and x.branch_id = b and x.st = 'held' and x.wiped_at is null and not x.going returning * into r;
  if r.id is null then raise exception '보관 중인 택배가 아닙니다' using errcode = '22023'; end if;
  perform private.parcel_note(a, b, coalesce(r.room_id, g.room_id), 'link', '손님 연결');
  return private.parcel_row(r);
end $f$;

-- 사진 올릴 이름을 내줌(무작위). 다시 찍기도 같은 함수 — 앞 사진은 새 사진을 확인한 뒤 주인 없는 파일로 지워진다
create or replace function public.parcel_shot(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); n text := b || '/' || gen_random_uuid() || '.jpg';
begin
  update private.parcel x set photo_new = n where x.id = p_id and x.branch_id = b and x.st = 'held' and x.wiped_at is null and not x.going;
  if not found then raise exception '보관 중인 택배가 아니거나 사진 기한이 지났습니다' using errcode = '22023'; end if;
  return n;
end $f$;

create or replace function public.parcel_shot_done(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel;
begin
  update private.parcel x set photo_path = x.photo_new, photo_new = null, had_photo = true
   where x.id = p_id and x.branch_id = b and x.st = 'held' and x.wiped_at is null and not x.going and x.photo_new is not null
     and exists (select 1 from storage.objects o where o.bucket_id = 'parcel-photos' and o.name = x.photo_new) returning * into r;
  if r.id is null then
    select * into r from private.parcel x where x.id = p_id and x.branch_id = b;
    if r.id is null or r.photo_path is null or r.photo_new is not null then raise exception '사진이 올라오지 않았습니다' using errcode = '22023'; end if;   -- 두 번 눌러도 같음
  end if;
  return private.parcel_row(r);
end $f$;

-- 사진 보기: 이름을 돌려주고 조회 기록을 남긴다
create or replace function public.parcel_photo(p_id uuid)
returns text language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel;
begin
  select * into r from private.parcel x where x.id = p_id and x.branch_id = b;
  if r.id is null or r.st <> 'held' or r.photo_path is null or r.going then raise exception '볼 수 있는 사진이 없습니다' using errcode = '22023'; end if;
  insert into public.guest_view_log (branch_id, uid, dept, act, room_id, ref_date, n, fields)
  values (b, (a ->> 'uid')::uuid, a ->> 'dept', 'view', r.room_id, private.parcel_today(), 1, array['parcel_photo']);
  return r.photo_path;
end $f$;

-- 찾아감 · 반송 · 폐기(한 방의 여러 개를 한 번에). 이미 끝난 것은 바꾸지 않고 누가 했는지 돌려준다
create or replace function public.parcel_end(p_ids uuid[], p_st text default 'taken')
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel; outp jsonb := '[]'::jsonb; n int := 0;
begin
  if p_st is null or p_st not in ('taken', 'returned', 'disposed') then raise exception '상태가 올바르지 않습니다' using errcode = '22023'; end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 50 then raise exception '택배를 골라 주십시오' using errcode = '22023'; end if;
  for r in select * from private.parcel x where x.id = any(p_ids) and x.branch_id = b order by x.id for update loop
    if r.st = 'held' then
      update private.parcel x set st = p_st, room_id = coalesce(x.room_id, (private.parcel_stay(x)).room_id, x.link_room), end_at = now(), end_uid = (a ->> 'uid')::uuid, end_name = a ->> 'name', photo_new = null,
             wipe_at = case when x.wiped_at is null then coalesce(x.wipe_at, now() + make_interval(mins => (private.parcel_cfg() ->> 'end_min')::int)) end
       where x.id = r.id returning * into r;
      perform private.parcel_note(a, b, r.room_id, p_st, case p_st when 'taken' then '찾아감' when 'returned' then '반송' else '폐기' end);
      n := n + 1;
    end if;
    outp := outp || jsonb_build_array(private.parcel_row(r));
  end loop;
  if jsonb_array_length(outp) = 0 then raise exception '택배를 찾지 못했습니다' using errcode = '22023'; end if;
  return jsonb_build_object('n', n, 'rows', outp);
end $f$;

-- 되돌리기(기한 없음): 누른 본인 · 부서장 · OWNER(결정 35). 이미 지웠거나 지우는 중인 사진은 돌아오지 않는다
create or replace function public.parcel_undo(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.guest_actor(); b text := private.fb_branch(); r private.parcel;
begin
  select * into r from private.parcel x where x.id = p_id and x.branch_id = b for update;
  if r.id is null then raise exception '택배를 찾지 못했습니다' using errcode = '22023'; end if;
  if r.st = 'held' then return private.parcel_row(r); end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or r.end_uid = (a ->> 'uid')::uuid) then
    raise exception '되돌리기는 누른 본인 · 부서장만 할 수 있습니다' using errcode = '42501'; end if;
  update private.parcel x set st = 'held', end_at = null, end_uid = null, end_name = null, wipe_at = case when x.going then x.wipe_at end where x.id = p_id returning * into r;
  perform private.parcel_note(a, b, r.room_id, 'undo', '되돌림(보관 중)');
  return private.parcel_row(r);
end $f$;

do $$ declare f text; begin
  foreach f in array array['parcel_list()', 'parcel_room(text)', 'parcel_find(text)', 'parcel_add(jsonb)', 'parcel_link(uuid, jsonb)', 'parcel_shot(uuid)', 'parcel_shot_done(uuid)', 'parcel_photo(uuid)', 'parcel_end(uuid[], text)', 'parcel_undo(uuid)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- 4) 사진 저장 칸 -----------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parcel-photos', 'parcel-photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

create or replace function private.parcel_file_ok(p_name text, p_put boolean)
returns boolean language sql stable security definer set search_path = '' as $f$
  select private.parcel_ok() and exists (select 1 from private.parcel x
    where x.branch_id = private.fb_branch() and x.st = 'held' and not x.going and x.wiped_at is null and p_name = case when p_put then x.photo_new else x.photo_path end)
$f$;
revoke execute on function private.parcel_file_ok(text, boolean) from public, anon;
grant execute on function private.parcel_file_ok(text, boolean) to authenticated;

drop policy if exists "parcel photos insert" on storage.objects;
drop policy if exists "parcel photos read" on storage.objects;
create policy "parcel photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'parcel-photos' and private.parcel_file_ok(name, true));
create policy "parcel photos read" on storage.objects for select to authenticated
  using (bucket_id = 'parcel-photos' and private.parcel_file_ok(name, false)
         and storage.allow_any_operation(array['storage.object.get_authenticated', 'storage.object.info_authenticated', 'object.get_authenticated_info', 'object.head_authenticated_info']));
-- 지우기 · 고치기 · 목록 정책 없음 = 직원은 못 함

-- 5) 지우기 ----------------------------------------------------------------------------
-- 지울 파일(서버 함수용): 때가 된 것 + 주인 없는 파일(올린 지 1시간 넘음 — 다시 찍은 앞 사진 · 확인 안 된 사진)
create or replace function public.parcel_purge_take()
returns text[] language plpgsql security definer set search_path = '' as $f$
declare v text[];
begin
  update private.parcel p set going = true, wipe_at = coalesce(p.wipe_at, now())
   where p.wiped_at is null and not p.going and p.photo_path is not null and private.parcel_due(p) <= now();
  select array_agg(n) into v from (
    select o.name n from storage.objects o left join private.parcel p on p.photo_path = o.name
     where o.bucket_id = 'parcel-photos' and (p.going or (p.id is null and o.created_at < now() - interval '1 hour'))
     order by o.created_at limit 100) s;
  return coalesce(v, '{}');
end $f$;

-- 파일이 실제로 없어진 것만 "지움"으로 적고 손님 연결도 지운다
create or replace function public.parcel_purge_done()
returns int language plpgsql security definer set search_path = '' as $f$
declare n int;
begin
  update private.parcel p set photo_path = null, photo_new = null, res_no = null, ci_date = null, who_name = null, who_phone = null, not_res = '{}', room_id = coalesce(p.room_id, (private.parcel_stay(p)).room_id, p.link_room), link_room = null, wiped_at = now(), going = false, wipe_at = null
   where p.wiped_at is null and p.going and not exists (select 1 from storage.objects o where o.bucket_id = 'parcel-photos' and o.name = p.photo_path);
  get diagnostics n = row_count;
  return n;
end $f$;
revoke execute on function public.parcel_purge_take(), public.parcel_purge_done() from public, anon, authenticated;
grant execute on function public.parcel_purge_take(), public.parcel_purge_done() to service_role;

create or replace function private.parcel_tick()
returns void language plpgsql security definer set search_path = '' as $f$
declare base text;
begin
  -- 직접 적은 연락처와 같은 예약이 예약표에 들어오면 저절로 잇는다(번호 뒤 8자리가 같고 예약이 하나일 때만). 이름만 같은 것은 화면의 maybe로 사람이 확인
  update private.parcel p set res_no = (z.g).res_no, ci_date = (z.g).ci_date, link_room = (z.g).room_id
    from (select q.id, private.parcel_match(q, true) g from private.parcel q where q.st = 'held' and q.wiped_at is null and not q.going and q.ci_date is null and q.who_phone is not null) z
   where p.id = z.id and (z.g).id is not null;
  -- 사진 없는 것은 여기서 바로 손님 연결을 지운다
  update private.parcel p set res_no = null, ci_date = null, who_name = null, who_phone = null, not_res = '{}', room_id = coalesce(p.room_id, (private.parcel_stay(p)).room_id, p.link_room), link_room = null, photo_new = null, wiped_at = now(), wipe_at = null
   where p.wiped_at is null and p.photo_path is null and private.parcel_due(p) <= now();
  delete from private.parcel p where p.st <> 'held' and p.wiped_at is not null and p.end_at < now() - interval '1 year';
  if exists (select 1 from private.parcel p where p.wiped_at is null and p.photo_path is not null and (p.going or private.parcel_due(p) <= now()))
     or exists (select 1 from storage.objects o where o.bucket_id = 'parcel-photos' and o.created_at < now() - interval '1 hour' and not exists (select 1 from private.parcel p where p.photo_path = o.name)) then
    select v into base from private.chat_cfg where k = 'fn_base';
    if base is null then return; end if;   -- 1시간 넘게 밀리면 parcel_list의 late로 OWNER에게 보임
    begin
      perform net.http_post(url := base || '/functions/v1/parcel-purge', body := '{}'::jsonb,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-ops-secret', private.chat_secret()), timeout_milliseconds := 8000);
    exception when others then raise warning 'parcel_tick %', sqlstate;
    end;
  end if;
end $f$;
revoke execute on function private.parcel_tick() from public, anon, authenticated, service_role;

do $$ begin
  perform cron.schedule('parcel_tick', '* * * * *', 'select private.parcel_tick()');
exception when invalid_schema_name or undefined_function then raise notice 'pg_cron 없음 — parcel_tick 예약 안 함';
end $$;
