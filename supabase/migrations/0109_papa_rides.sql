-- 0109 PAPA 밴 예약 자동 연동 — 구글 시트의 서초 픽업 · 샌딩을 OPS 각 호수에
--   근거: 대표 결정 545 = 가(원문 "545 자동연동 ㄱㄱ / 권장안도포함") — 시험 DB 진행 · PR 합치기 승인. 운영은 1월 첫 주, 백업하고 적용 직전 대표에게 알림
--         가져올 칸: 원문 "고객 정보 그대로 넣어줘 … 결제방식 이후 뺴고 전부" + 548 = 가(배차여부) · 화면: "550 그림대로" · X: "551 배차 실패" → "배차 실패면 이용불가야"(그 예약으로는 PAPA를 못 탐 = 끝난 예약)
--   설계: docs/PAPA-연동-545-설계메모.md · 시험: tools/qa/sql/0109-papa-local.sh · 되돌리기: supabase/rollback/0109_papa_rides.down.sql
--
-- 하는 일
--   1) 표 셋(사람은 직접 못 읽고 못 씀)
--      papa_rides = 예약 한 건(손님 이름 · 연락처 · 금액 없음) + 직원이 누른 것 / papa_pax = 탑승자명 · 연락처 · 금액 / papa_sync = 마지막으로 시트를 확인한 시각
--   2) papa_put(p) = 서버 함수(service_role)만. 서초 줄 전부를 받아 바뀐 것만 고침. 시트 줄이 밀려 번호가 바뀌어도 같은 손님으로 찾음
--   3) 방 연결은 저장하지 않고 읽을 때마다 계산(손님 줄이 계속 바뀌므로): 우리 방 목록에 있고 그날이 투숙 기간 안일 때만. 아니면 「호수 확인」
--      "혹시 ○○호?" = 연락처 끝 8자리 또는 성함 낱말 전부가 같은 방이 딱 하나일 때 호수와 이유만. 저절로 연결하지 않음
--   4) 읽기 · 누르기 = 프론트 · 관리 · OWNER 개인 계정(private.guest_actor: 공용 PIN · 키핑 · 시설 거절, 서약 확인). 성함 · 연락처 · 금액은 papa_get · papa_pick_list로만, 읽을 때마다 조회 기록
--   5) 승하차 1시간 전 프론트 휴대폰 알림 1번(채팅 글은 만들지 않음 — 채팅은 키핑 · 시설도 봄). 배차가 새로 실패(X)로 바뀌면 읽은 때 1번(22~08시면 08:00). 글에 성함 · 연락처 · 금액 없음
--   6) 자동 삭제: 연락처 = 탑승일 + 3개월, 예약 줄 · 성함 · 금액 = 탑승일 + 1년
--   7) 감사 기록(0039): papa_rides만(손님 정보 표는 붙이지 않음)
-- 한계: 시트의 「결제 완료 여부」를 읽지 않아 고객 취소인지 배차 불가인지는 구분하지 못한다(둘 다 X = 이용 불가). 시트에서 줄이 지워지면 「시트에서 없어짐」.
-- 기존 표 · 함수 · 권한은 바꾸지 않는다. 여러 번 돌려도 같다.

-- 1) 표 ------------------------------------------------------------------------------------
create table if not exists public.papa_rides (
  id         bigint generated always as identity primary key,
  branch_id  text not null references public.branches(id),
  n          int not null check (n between 1 and 999999),              -- 시트의 N(사람이 "시트 n번"으로 찾음)
  booked     date,
  lead_days  int check (lead_days between -999 and 9999),
  bld        text not null check (bld in ('main', 'annex')),
  rooms      text[] not null default '{}' check (cardinality(rooms) <= 10),   -- 시트에 적힌 호수(OPS 객실 id 꼴)
  rcode      text check (rcode in ('blank', 'text')),                  -- 호수가 빈칸 | 글을 호수로 못 읽음
  kind       text not null check (kind in ('pickup', 'send')),
  dir        text check (dir in ('out', 'arr')),                       -- 시트 「출/도」(보기만. 종류와 어긋난 줄이 많아 판정에 쓰지 않음)
  airport    text check (length(airport) <= 40),
  ride_date  date,
  ride_time  time,
  flag       text[] not null default '{}' check (flag <@ array['date', 'dow', 'time']),   -- 날짜 못 읽음 | 요일이 다름 | 시각 못 읽음
  flight     text check (length(flight) <= 40),
  people     int check (people between 0 and 99),
  bags       text check (length(bags) <= 40),
  car        text check (car in ('papa', 'ext', 'wait', 'fail')),      -- PAPA | 외부 | 대기 | X(배차 실패 = 이용 불가, 결정 551) | 빈칸 = 배차 확인 안 됨
  gone_at    timestamptz,                                              -- 시트에서 줄이 없어짐
  pick_room  text,                                                     -- [방 고르기] · [○○호 맞음]
  mark       text check (mark in ('pick', 'other')),                   -- 직원이 누른 것: 방 고름 | 우리 객실 아님
  mark_uid   uuid, mark_by text, mark_at timestamptz,
  recheck    boolean not null default false,                           -- 누른 뒤 시트가 바뀌어 다시 볼 것
  alerted_at timestamptz,
  fail_new_at timestamptz,                                             -- 배차가 새로 실패로 바뀐 것을 읽은 시각(알린 뒤 비움)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((mark is null) = (mark_at is null)), check ((mark is not distinct from 'pick') = (pick_room is not null))
);
create index if not exists papa_rides_day on public.papa_rides (branch_id, ride_date);
comment on table public.papa_rides is 'PAPA 밴 예약(0109). 손님 이름 · 연락처 · 금액 없음. 표 직접 읽기 없음 — papa_* 함수로만. 탑승일 + 1년 삭제';
create table if not exists public.papa_pax (
  ride_id bigint primary key references public.papa_rides(id) on delete cascade,
  name text check (length(name) <= 80), phone text check (length(phone) <= 80), amount text check (length(amount) <= 40)
);
comment on table public.papa_pax is 'PAPA 탑승자 성함 · 연락처 · 금액(0109). papa_get · papa_pick_list로만 읽음(조회 기록). 연락처 3개월 · 나머지 1년';
create table if not exists public.papa_sync (
  branch_id text primary key references public.branches(id),
  ok_at timestamptz, try_at timestamptz, code text check (code ~ '^[a-z]{1,20}$'), src_modified timestamptz, rows int, held int
);
alter table public.papa_rides enable row level security; alter table public.papa_pax enable row level security; alter table public.papa_sync enable row level security;
revoke all on public.papa_rides, public.papa_pax, public.papa_sync from public, anon, authenticated, service_role;

-- 2) 도우미 ----------------------------------------------------------------------------------
-- 연락처 글에서 번호들의 끝 8자리(여러 번호 · 띄어쓰기 · 붙임표 허용)
create or replace function private.papa_tel8(t text) returns text[] language sql immutable set search_path = '' as $f$
  select coalesce(array_agg(distinct right(m[1], 8)), '{}') from regexp_matches(regexp_replace(coalesce(t, ''), '[ ().-]', '', 'g'), '([0-9]{8,16})', 'g') m
$f$;
-- 성함 → 낱말 묶음(순서 · 대소문자 · 호칭 무시). 영문 한 낱말("KIM")뿐이면 흔해서 비교에 쓰지 않음(null)
create or replace function private.papa_words(t text) returns text[] language sql immutable set search_path = '' as $f$
  with w as (select distinct x from regexp_split_to_table(lower(coalesce(t, '')), '[^[:alnum:]]+') x where x <> '' and x !~ '^[0-9]+$' and x not in ('mr', 'mrs', 'ms', 'miss', 'dr'))
  select case when count(*) >= 2 or (count(*) = 1 and bool_or(x ~ '[^ -~]' and length(x) >= 2)) then array_agg(x order by x) end from w
$f$;
create or replace function private.papa_due(r public.papa_rides) returns date language sql immutable set search_path = '' as $f$
  select coalesce(r.ride_date, (r.created_at at time zone 'Asia/Seoul')::date)
$f$;
-- 우리 객실인가: OPS 객실 목록에 있고 「운영 제외 객실」이 아님
create or replace function private.papa_ours(p_branch text, p_room text) returns boolean language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.ops_docs d where d.col = 'property' and d.id = 'main' and d.branch_id = p_branch and d.data -> 'rooms' ? p_room)
     and not exists (select 1 from public.ops_docs s where s.col = 'settings' and s.id = 'main' and s.branch_id = p_branch and jsonb_typeof(s.data -> 'excl') = 'object' and s.data -> 'excl' ? p_room)
$f$;
-- 그날 그 방의 손님 줄: 샌딩 = 그날 나가는 손님 먼저, 픽업 = 그날 들어올 손님 먼저, 그다음 그날 묵는 손님
create or replace function private.papa_guest(p_branch text, p_room text, p_date date, p_kind text) returns public.guest_info language sql stable security definer set search_path = '' as $f$
  select g.* from public.guest_info g
   where g.branch_id = p_branch and g.room_id = p_room and g.gone_at is null and g.noshow_at is null and g.ci_date <= p_date and g.plan_out >= p_date
   order by (case p_kind when 'send' then g.plan_out else g.ci_date end = p_date) desc, g.ci_date desc limit 1
$f$;
-- 같은 손님으로 보이는 방(같은 동, 그날 앞뒤 1일까지). near = 0 그날 나가는/들어올 · 1 그날 묵음 · 2 앞뒤 1일
create or replace function private.papa_match(r public.papa_rides) returns table (room text, ci date, why text[], near int) language sql stable security definer set search_path = '' as $f$
  select distinct on (q.room_id) q.room_id, q.ci_date, q.why, q.near from (
    select g.room_id, g.ci_date,
           array_remove(array[case when private.papa_tel8(p.phone) && (private.papa_tel8(g.phone1) || private.papa_tel8(g.phone2)) then 'phone' end,
                              case when private.papa_words(p.name) = private.papa_words(g.name) then 'name' end], null) as why,
           case when case r.kind when 'send' then g.plan_out else g.ci_date end = r.ride_date then 0 when r.ride_date between g.ci_date and g.plan_out then 1 else 2 end as near
      from public.papa_pax p join public.guest_info g on g.branch_id = r.branch_id and g.gone_at is null and g.noshow_at is null
       and g.ci_date <= r.ride_date + 1 and g.plan_out >= r.ride_date - 1 and split_part(g.room_id, '-', 1) = r.bld
     where p.ride_id = r.id) q
   where cardinality(q.why) > 0 and private.papa_ours(r.branch_id, q.room_id) order by q.room_id, q.near, q.ci_date
$f$;
-- 지금 상태. st: our(우리 객실) | check(호수 확인) | other(우리 객실 아님) | fail(배차 실패 = 이용 불가) | gone(시트에서 없어짐)
--   why(check): noroom · stay(그날 투숙 기간이 아님) · moved(같은 손님이 다른 방에) · changed(누른 뒤 시트가 바뀜) · date(날짜를 못 읽음) / why(other): hand · notlist
create or replace function private.papa_state(r public.papa_rides) returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare rm text[]; fit text[]; c record; ncand int := 0; best text; bw text[]; t date := (now() at time zone 'Asia/Seoul')::date; st text; why text; same boolean;
begin
  if r.gone_at is not null then return jsonb_build_object('st', 'gone', 'rooms', to_jsonb(coalesce(array[r.pick_room], r.rooms))); end if;
  rm := array(select x from unnest(r.rooms) x where private.papa_ours(r.branch_id, x));
  if r.car = 'fail' then return jsonb_build_object('st', 'fail', 'rooms', to_jsonb(case when r.mark = 'pick' and not r.recheck then array[r.pick_room] when cardinality(rm) > 0 then rm else r.rooms end)); end if;
  if not r.recheck and r.mark = 'other' then return jsonb_build_object('st', 'other', 'why', 'hand', 'rooms', to_jsonb(r.rooms)); end if;
  if not r.recheck and r.mark = 'pick' then return jsonb_build_object('st', 'our', 'by', 'hand', 'rooms', to_jsonb(array[r.pick_room])); end if;
  if cardinality(r.rooms) > 0 and cardinality(rm) = 0 then return jsonb_build_object('st', 'other', 'why', 'notlist', 'rooms', to_jsonb(r.rooms)); end if;
  if r.ride_date is null then return jsonb_build_object('st', 'check', 'why', 'date', 'rooms', to_jsonb(rm)); end if;
  if r.ride_date < t then   -- 지난 예약: 할 일이 아니므로 투숙 날짜를 따지지 않음(연동 전 예약은 손님 줄이 없음)
    return jsonb_build_object('st', case when cardinality(rm) > 0 then 'our' else 'check' end, 'why', case when cardinality(rm) = 0 then 'noroom' end, 'rooms', to_jsonb(rm));
  end if;
  fit := array(select x from unnest(rm) x where (private.papa_guest(r.branch_id, x, r.ride_date, r.kind)).id is not null);
  select count(*), min(m.room) into ncand, best from private.papa_match(r) m where m.near = (select min(z.near) from private.papa_match(r) z);
  if ncand = 1 then select m.why into bw from private.papa_match(r) m where m.room = best; end if;
  same := cardinality(rm) > 0 and exists (select 1 from private.papa_match(r) m where m.room = any (rm));
  why := case when r.recheck then 'changed' when cardinality(rm) = 0 then 'noroom' when cardinality(fit) = 0 then 'stay' when ncand = 1 and not same then 'moved' end;
  st := case when why is null then 'our' else 'check' end;
  return jsonb_build_object('st', st, 'why', why, 'rooms', to_jsonb(case when st = 'our' then fit else rm end),
    'may', case when st = 'check' and ncand = 1 then best end, 'mayBy', case when st = 'check' and ncand = 1 then to_jsonb(bw) end);
end $f$;
create or replace function private.papa_row(r public.papa_rides) returns jsonb language sql stable security definer set search_path = '' as $f$
  select s || jsonb_build_object('id', r.id, 'n', r.n, 'bld', r.bld, 'kind', r.kind, 'airport', r.airport, 'date', r.ride_date, 'time', to_char(r.ride_time, 'HH24:MI'), 'flag', r.flag, 'rcode', r.rcode,
    'flight', r.flight, 'people', r.people, 'bags', r.bags, 'car', r.car, 'booked', r.booked, 'lead', r.lead_days, 'dir', r.dir, 'mark', r.mark, 'markBy', r.mark_by, 'markAt', r.mark_at,
    -- 같은 날 나가고 들어오는 방에서 어느 손님 것인지: 그 손님의 입실일
    'gci', case when s ->> 'st' in ('our', 'fail') and r.ride_date is not null then (select jsonb_object_agg(x, (private.papa_guest(r.branch_id, x, r.ride_date, r.kind)).ci_date) from jsonb_array_elements_text(s -> 'rooms') x) end)
  from (select private.papa_state(r) s) q
$f$;
create or replace function private.papa_purge() returns jsonb language plpgsql security definer set search_path = '' as $f$
declare t date := (now() at time zone 'Asia/Seoul')::date; a int; b int;
begin
  update public.papa_pax p set phone = null from public.papa_rides r where r.id = p.ride_id and p.phone is not null and private.papa_due(r) + interval '3 months' <= t;
  get diagnostics a = row_count;
  delete from public.papa_rides r where private.papa_due(r) + interval '1 year' <= t;
  get diagnostics b = row_count;
  return jsonb_build_object('phones', a, 'rows', b);
end $f$;

-- 3) 넣기(서버 함수만) --------------------------------------------------------------------------
-- p = { branch, modified?, code? | same? | rows: [{ n, booked, lead, bld, rooms, rcode, kind, dir, airport, date, time, flag, flight, people, bags, car, name, phone, amount }] }
--   same = 시트가 그대로(확인 시각만) · code = 읽지 못함(머리글이 다름 등). rows = 서초 줄 전부
create or replace function public.papa_put(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text := p ->> 'branch'; e jsonb; o public.papa_rides; w public.papa_rides; px public.papa_pax; seen bigint[] := '{}'; t date := (now() at time zone 'Asia/Seoul')::date;
  nnew int := 0; nchg int := 0; ngone int := 0; nskip int := 0; nlive int; ncand int; v_held int;
begin
  if auth.uid() is not null then raise exception '서버 연동 전용입니다' using errcode = '42501'; end if;
  if b is null or not exists (select 1 from public.branches x where x.id = b) then raise exception '지점을 알 수 없습니다' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('papa:' || b));
  insert into public.papa_sync (branch_id) values (b) on conflict do nothing;
  if p ->> 'code' is not null then
    update public.papa_sync set try_at = now(), code = left(p ->> 'code', 20) where branch_id = b; return jsonb_build_object('code', p ->> 'code');
  end if;
  if (p ->> 'same')::boolean then
    update public.papa_sync set try_at = now(), ok_at = case when code is null then now() else ok_at end where branch_id = b; return '{"same":true}';
  end if;
  if jsonb_typeof(p -> 'rows') is distinct from 'array' or jsonb_array_length(p -> 'rows') > 3000 then raise exception '한 번에 3000줄까지입니다' using errcode = '22023'; end if;
  perform set_config('ops.system_actor', '구글 연동', true);
  perform private.papa_purge();
  for e in select x from jsonb_array_elements(p -> 'rows') x order by (x ->> 'n')::int loop
    begin
      w := null; w.branch_id := b; w.n := (e ->> 'n')::int; w.booked := (e ->> 'booked')::date; w.lead_days := (e ->> 'lead')::int; w.bld := e ->> 'bld';
      w.rooms := array(select jsonb_array_elements_text(coalesce(e -> 'rooms', '[]'))); w.rcode := e ->> 'rcode'; w.kind := e ->> 'kind'; w.dir := e ->> 'dir'; w.airport := e ->> 'airport';
      w.ride_date := (e ->> 'date')::date; w.ride_time := (e ->> 'time')::time; w.flag := array(select jsonb_array_elements_text(coalesce(e -> 'flag', '[]')));
      w.flight := e ->> 'flight'; w.people := (e ->> 'people')::int; w.bags := e ->> 'bags'; w.car := e ->> 'car';
      if coalesce(w.ride_date, w.booked, t) + interval '1 year' <= t then continue; end if;   -- 기한이 지난 옛 줄은 다시 넣지 않음
      -- 같은 예약 찾기: 같은 종류이면서 ① 성함과 탑승일이 같음 ② 번호와 성함이 같음 ③ 번호 · 예약일 · 탑승일이 같음 ④ 성함과 예약일이 같음(번호가 밀리고 탑승일도 바뀜)
      select r.* into o from public.papa_rides r join public.papa_pax q on q.ride_id = r.id
       where r.branch_id = b and r.kind = w.kind and r.id <> all (seen) and (
             (q.name = e ->> 'name' and r.ride_date = w.ride_date) or (r.n = w.n and q.name = e ->> 'name')
          or (r.n = w.n and r.booked is not distinct from w.booked and r.ride_date is not distinct from w.ride_date)
          or (q.name = e ->> 'name' and r.booked = w.booked))
       order by (q.name is not distinct from e ->> 'name' and r.ride_date is not distinct from w.ride_date) desc, (r.n = w.n) desc, (r.ride_time is not distinct from w.ride_time) desc, r.gone_at nulls first, r.id
       limit 1 for update of r;
      if o.id is null then
        insert into public.papa_rides (branch_id, n, booked, lead_days, bld, rooms, rcode, kind, dir, airport, ride_date, ride_time, flag, flight, people, bags, car, alerted_at)
        values (b, w.n, w.booked, w.lead_days, w.bld, w.rooms, w.rcode, w.kind, w.dir, w.airport, w.ride_date, w.ride_time, w.flag, w.flight, w.people, w.bags, w.car, null) returning * into o;
        insert into public.papa_pax (ride_id, name, phone, amount) values (o.id, e ->> 'name', case when coalesce(w.ride_date, t) + interval '3 months' > t then e ->> 'phone' end, e ->> 'amount');
        nnew := nnew + 1;
      else
        if (o.n, o.booked, o.lead_days, o.bld, o.rooms, o.rcode, o.dir, o.airport, o.ride_date, o.ride_time, o.flag, o.flight, o.people, o.bags, o.car) is distinct from
           (w.n, w.booked, w.lead_days, w.bld, w.rooms, w.rcode, w.dir, w.airport, w.ride_date, w.ride_time, w.flag, w.flight, w.people, w.bags, w.car) or o.gone_at is not null then
          update public.papa_rides r set n = w.n, booked = w.booked, lead_days = w.lead_days, bld = w.bld, rooms = w.rooms, rcode = w.rcode, dir = w.dir, airport = w.airport, ride_date = w.ride_date, ride_time = w.ride_time,
              flag = w.flag, flight = w.flight, people = w.people, bags = w.bags, car = w.car, gone_at = null, updated_at = now(),
              -- 누른 뒤 시트가 바뀌면 다시 보게: 고른 방과 다른 방이 적힘 · 「우리 객실 아님」인데 우리 방이 적힘
              recheck = r.recheck or case r.mark
                when 'pick' then (w.rooms is distinct from r.rooms and cardinality(w.rooms) > 0 and not r.pick_room = any (w.rooms)) or w.ride_date is distinct from r.ride_date
                when 'other' then w.rooms is distinct from r.rooms and exists (select 1 from unnest(w.rooms) x where private.papa_ours(b, x)) else false end,
              alerted_at = case when (w.ride_date, w.ride_time) is distinct from (r.ride_date, r.ride_time) or (r.car = 'fail' and w.car is distinct from 'fail') then null else r.alerted_at end,
              fail_new_at = case when w.car is distinct from 'fail' then null when r.car is distinct from 'fail' then now() else r.fail_new_at end
           where r.id = o.id;
          nchg := nchg + 1;
        end if;
        update public.papa_pax q set name = e ->> 'name', amount = e ->> 'amount', phone = case when coalesce(w.ride_date, private.papa_due(o)) + interval '3 months' > t then e ->> 'phone' end
         where q.ride_id = o.id and (q.name, q.amount, q.phone) is distinct from (e ->> 'name', e ->> 'amount', case when coalesce(w.ride_date, private.papa_due(o)) + interval '3 months' > t then e ->> 'phone' end);
      end if;
      seen := seen || o.id;
    exception when sqlstate '22023' or sqlstate '23514' or sqlstate '23502' or sqlstate '22007' or sqlstate '22008' or sqlstate '22P02' or sqlstate '22003' then nskip := nskip + 1;   -- 한 줄이 이상해도 나머지는 받음
    end;
  end loop;
  -- 시트에서 없어진 줄: 오늘 이후(또는 날짜 모름)만 표시. 한꺼번에 많이 사라지면(3건 넘고 절반 넘음) 또는 못 읽은 줄이 있으면 적지 않음
  select count(*), count(*) filter (where r.id <> all (seen)) into nlive, ncand from public.papa_rides r where r.branch_id = b and r.gone_at is null and coalesce(r.ride_date, t) >= t;
  if ncand > 0 and (nskip > 0 or (ncand > 3 and ncand * 2 > nlive)) then v_held := ncand;
  elsif ncand > 0 then
    update public.papa_rides r set gone_at = now(), updated_at = now() where r.branch_id = b and r.gone_at is null and coalesce(r.ride_date, t) >= t and r.id <> all (seen);
    get diagnostics ngone = row_count;
  end if;
  update public.papa_sync set ok_at = now(), try_at = now(), code = null, src_modified = (p ->> 'modified')::timestamptz, rows = cardinality(seen), held = v_held where branch_id = b;
  return jsonb_build_object('new', nnew, 'changed', nchg, 'gone', ngone, 'held', v_held, 'skipped', nskip, 'rows', cardinality(seen));
end $f$;

-- 4) 화면 --------------------------------------------------------------------------------------
create or replace function public.papa_can() returns boolean language plpgsql stable security definer set search_path = '' as $f$
begin perform private.guest_actor(); return true; exception when insufficient_privilege then return false; end $f$;
-- 목록(성함 · 연락처 · 금액 없음). 기간을 안 주면 오늘 ~ 앞으로 전부 + 날짜 모르는 줄
create or replace function public.papa_list(p_from date default null, p_to date default null) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare b text; t date := (now() at time zone 'Asia/Seoul')::date;
begin
  perform private.guest_actor(); b := private.fb_branch();
  if p_from is not null and coalesce(p_to, p_from) - p_from not between 0 and 366 then raise exception '기간은 1년까지입니다.' using errcode = '22023'; end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(private.papa_row(r) order by r.ride_date nulls last, r.ride_time nulls last, r.n) from public.papa_rides r
      where r.branch_id = b and private.papa_due(r) + interval '1 year' > t
        and case when p_from is null then r.ride_date >= t or (r.ride_date is null and coalesce(r.booked, t) >= t - 60) else private.papa_due(r) between p_from and coalesce(p_to, p_from) end), '[]'),
    'sync', (select jsonb_build_object('okAt', s.ok_at, 'tryAt', s.try_at, 'code', s.code, 'held', s.held) from public.papa_sync s where s.branch_id = b));
end $f$;
create or replace function private.papa_one(p_id bigint) returns public.papa_rides language plpgsql stable security definer set search_path = '' as $f$
declare r public.papa_rides; begin
  select * into r from public.papa_rides x where x.id = p_id and x.branch_id = private.fb_branch();
  if r.id is null then raise exception '이 PAPA 예약이 없습니다. 목록을 새로 고쳐 주세요.' using errcode = 'P0002'; end if; return r; end $f$;
create or replace function private.papa_log(a jsonb, r public.papa_rides, p_n int, p_fields text[]) returns void language sql security definer set search_path = '' as $f$
  insert into public.guest_view_log (branch_id, uid, dept, act, room_id, ref_date, n, fields)
  values (r.branch_id, (a ->> 'uid')::uuid, a ->> 'dept', case when p_n > 1 then 'list' else 'view' end, null, r.ride_date, p_n, array['papa'] || p_fields)
$f$;
-- 줄을 펼칠 때: 성함 · 연락처 · 금액
create or replace function public.papa_get(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; r public.papa_rides; q public.papa_pax;
begin
  a := private.guest_actor(); r := private.papa_one(p_id); perform private.papa_purge(); select * into q from public.papa_pax x where x.ride_id = p_id;
  perform private.papa_log(a, r, 1, array['name', 'phone', 'amount']);
  return jsonb_build_object('name', q.name, 'phone', q.phone, 'amount', q.amount, 'phoneGone', q.phone is null and private.papa_due(r) + interval '3 months' <= (now() at time zone 'Asia/Seoul')::date);
end $f$;
-- [방 고르기]: 탑승자 + 같은 동의 그날 손님. 맞는 손님이 맨 위
create or replace function public.papa_pick_list(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; r public.papa_rides; q public.papa_pax; g jsonb; k int;
begin
  a := private.guest_actor(); r := private.papa_one(p_id); select * into q from public.papa_pax x where x.ride_id = p_id;
  if r.ride_date is null then raise exception '시트의 날짜를 읽지 못해 손님을 찾을 수 없습니다. 시트 %번의 탑승일을 확인해 주세요.', r.n using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('room', z.room_id, 'name', z.name, 'ci', z.ci_date, 'out', z.plan_out, 'by', z.why) order by (z.why is null), z.side desc, z.room_id), '[]'), count(*) into g, k from (
    select i.room_id, i.name, i.ci_date, i.plan_out, m.why, (case r.kind when 'send' then i.plan_out else i.ci_date end = r.ride_date) side
      from public.guest_info i left join private.papa_match(r) m on m.room = i.room_id and m.ci = i.ci_date
     where i.branch_id = r.branch_id and i.gone_at is null and i.noshow_at is null and split_part(i.room_id, '-', 1) = r.bld and private.papa_ours(r.branch_id, i.room_id)
       and (m.room is not null or r.ride_date between i.ci_date and i.plan_out)) z;
  perform private.papa_log(a, r, greatest(k, 2), array['name', 'phone']);
  return jsonb_build_object('name', q.name, 'phone', q.phone, 'n', r.n, 'rows', g);
end $f$;
-- 누르기: pick(방) | other(우리 객실 아님) | undo. 다른 사람이 먼저 누른 것은 덮지 않음
create or replace function public.papa_act(p_id bigint, p_act text, p_room text default null) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb; r public.papa_rides;
begin
  a := private.guest_actor(); r := private.papa_one(p_id); select * into r from public.papa_rides x where x.id = p_id for update;
  if p_act is null or p_act not in ('pick', 'other', 'undo') then raise exception '알 수 없는 동작입니다' using errcode = '22023'; end if;
  if r.mark is not null and not r.recheck and p_act <> 'undo' then
    if r.mark = p_act and r.pick_room is not distinct from p_room then return private.papa_row(r); end if;   -- 연타
    raise exception '%님이 이미 눌렀습니다. 바꾸려면 먼저 되돌려 주세요.', coalesce(r.mark_by, '다른 직원') using errcode = '40001';
  end if;
  if p_act = 'pick' then
    if p_room is null or not private.papa_ours(r.branch_id, p_room) then raise exception '우리 객실 목록에 없는 방입니다' using errcode = '22023'; end if;
    if r.ride_date is not null and not exists (select 1 from public.guest_info g where g.branch_id = r.branch_id and g.room_id = p_room and g.gone_at is null and g.noshow_at is null and r.ride_date between g.ci_date - 1 and g.plan_out + 1) then
      raise exception '그날 이 방에 묵는 손님이 없습니다' using errcode = '22023'; end if;
  elsif p_act = 'undo' and r.mark is null then return private.papa_row(r); end if;
  update public.papa_rides x set mark = nullif(p_act, 'undo'), pick_room = case when p_act = 'pick' then p_room end, recheck = false, updated_at = now(),
    mark_uid = case when p_act <> 'undo' then (a ->> 'uid')::uuid end, mark_by = case when p_act <> 'undo' then left(a ->> 'name', 40) end, mark_at = case when p_act <> 'undo' then now() end
   where x.id = p_id returning * into r;
  return private.papa_row(r);
end $f$;

-- 5) 휴대폰 알림(5분마다): ① 승하차 1시간 전 1번 ② 배차가 새로 실패로 바뀌면 1번(처음 넣을 때 이미 X인 줄은 알리지 않음) --------------------------
create or replace function private.papa_push(r public.papa_rides, p_title text) returns void language plpgsql security definer set search_path = '' as $f$
declare u uuid[] := coalesce(private.chat_dept_uids(r.branch_id, 'FO', '', false), '{}');
begin
  if cardinality(u) = 0 then u := coalesce(private.chat_dept_uids(r.branch_id, 'FO', '', true), '{}'); end if;   -- 근무 중 프론트가 없으면 프론트 부서장
  if cardinality(u) = 0 then return; end if;
  perform private.chat_out_put('push-send', null, jsonb_build_object('act', 'send', 'branch', r.branch_id, 'uids', to_jsonb(u), 'kind', 'papa', 'ref', r.id::text, 'title', p_title,
    'body', concat_ws(' · ', case when r.car is distinct from 'fail' then coalesce('배차 ' || (jsonb_build_object('papa', '완료', 'ext', '완료(외부)', 'wait', '대기') ->> r.car), '배차 확인 안 됨') end, r.airport, r.flight, r.people || '명'),
    'url', '?papa=' || r.id, 'tag', 'papa-' || r.id, 'urgent', false));
end $f$;
create or replace function private.papa_tick(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = '' as $f$
declare r public.papa_rides; s jsonb; k int := 0; l timestamp := p_now at time zone 'Asia/Seoul'; w text; at timestamp; morning timestamp;
begin
  morning := case when l::time < '08:00' then l::date + time '08:00' when l::time >= '22:00' then l::date + 1 + time '08:00' end;   -- 밤이면 다음 08:00, 낮이면 null
  for r in select * from public.papa_rides x where x.gone_at is null and (x.fail_new_at is not null
      or (x.alerted_at is null and x.car is distinct from 'fail' and x.ride_date + x.ride_time > l and x.ride_date + x.ride_time <= l + interval '60 minutes')) order by x.id for update skip locked loop
    s := private.papa_state(r); at := r.ride_date + r.ride_time;
    w := coalesce((select string_agg(case split_part(x, '-', 1) when 'main' then '본 ' else '신 ' end || split_part(x, '-', 2), ' · ') from jsonb_array_elements_text(s -> 'rooms') x where s ->> 'st' <> 'check'), case r.bld when 'main' then '본관' else '신관' end || ' 호수 확인');
    if r.fail_new_at is not null then
      if coalesce(at, r.ride_date + time '23:59', 'infinity') > l then   -- 앞으로 탈 예약만
        if morning is not null and coalesce(at, 'infinity') > morning then continue; end if;   -- 밤에는 08:00까지 기다림(그 전에 타면 바로)
        if not (r.mark is not distinct from 'other' and not r.recheck) and (cardinality(r.rooms) = 0 or exists (select 1 from unnest(r.rooms) x where private.papa_ours(r.branch_id, x))) then
          perform private.papa_push(r, 'PAPA 이용 불가(배차 실패) · ' || case r.kind when 'send' then '샌딩' else '픽업' end || coalesce(' ' || to_char(r.ride_date, 'FMMM/FMDD'), '') || coalesce(' ' || to_char(r.ride_time, 'HH24:MI'), '') || ' · ' || w); k := k + 1;
        end if;
      end if;
      update public.papa_rides x set fail_new_at = null where x.id = r.id;
    elsif s ->> 'st' in ('our', 'check') then   -- 「우리 객실 아님」은 표시하지 않고 넘김: 되돌리면 다시 알릴 수 있게
      perform private.papa_push(r, 'PAPA ' || case r.kind when 'send' then '샌딩 ' else '픽업 ' end || to_char(r.ride_time, 'HH24:MI') || ' · ' || w);
      update public.papa_rides x set alerted_at = p_now where x.id = r.id; k := k + 1;
    end if;
  end loop;
  return k;
end $f$;

-- 6) 감사 기록 · 권한 · 예약 작업 -----------------------------------------------------------------------
select private.audit_attach('public.papa_rides', 'PAPA 예약', array['FO', 'MG'], 'pick_room', '{}');
drop trigger if exists zz_biz_audit on public.papa_rides;
drop trigger if exists zz_biz_audit_upd on public.papa_rides;
create trigger zz_biz_audit after insert on public.papa_rides for each row execute function private.biz_audit_row();
-- 알림용 시각 · 고친 시각만 바뀐 것은 남기지 않음. 자동 삭제(delete)도 남기지 않음
create trigger zz_biz_audit_upd after update on public.papa_rides for each row
  when (to_jsonb(old) - '{alerted_at,fail_new_at,updated_at}'::text[] is distinct from to_jsonb(new) - '{alerted_at,fail_new_at,updated_at}'::text[]) execute function private.biz_audit_row();

revoke execute on function private.papa_tel8(text), private.papa_words(text), private.papa_due(public.papa_rides), private.papa_ours(text, text), private.papa_guest(text, text, date, text), private.papa_match(public.papa_rides),
  private.papa_state(public.papa_rides), private.papa_row(public.papa_rides), private.papa_purge(), private.papa_one(bigint), private.papa_log(jsonb, public.papa_rides, int, text[]), private.papa_push(public.papa_rides, text), private.papa_tick(timestamptz) from public, anon, authenticated, service_role;
revoke execute on function public.papa_put(jsonb) from public, anon, authenticated;
grant execute on function public.papa_put(jsonb) to service_role;
revoke execute on function public.papa_can(), public.papa_list(date, date), public.papa_get(bigint), public.papa_pick_list(bigint), public.papa_act(bigint, text, text) from public, anon;
grant execute on function public.papa_can(), public.papa_list(date, date), public.papa_get(bigint), public.papa_pick_list(bigint), public.papa_act(bigint, text, text) to authenticated;
do $c$ begin
  perform cron.schedule('papa_tick', '*/5 * * * *', 'select private.papa_tick()');
  perform cron.schedule('papa_purge', '25 19 * * *', 'select private.papa_purge()');   -- 매일 04:25 KST
exception when undefined_function or invalid_schema_name then null; end $c$;
