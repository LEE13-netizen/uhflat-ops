-- 0101 입실 가능 권한 · 재고 두 번 저장 막기 · 계정 로그인 끊기 · 예약 표시 보강 — 대표 결정 474 = 가 · 471 = 가(2026-12-23): 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업하고 적용 직전 알림
-- 0100 다음에 적용한다. 표 하나 더함(private.stock_req — 요청 번호, 30일), 업무 표 · 칸 · 자료 변경 없음. 여러 번 돌려도 같음. 되돌리기: supabase/rollback/0101_server_more.down.sql
-- 1) ops_svc_own: 개인 계정 키핑 일반 직원은 퇴실 방 [입실 가능]을 새로 넣지 않는다(하우스맨 · 부서장 · 책임자 · 프론트 · 관리 · OWNER · 공용 계정 그대로, 재실 [청소 완료] 그대로)
-- 2) stock_put · stock_fix: 화면이 만든 요청 번호(p_req, 선택)가 같으면 처음 결과를 돌려준다
-- 3) staff_sessions_end: 한 계정의 로그인된 기기 끊기(서버 함수 staff-admin만)
-- 4) guest_sweep · gsheet_resv_confirm: [확인하고 반영] 때 읽은 숙박이 없는 동은 사라진 예약을 표시하지 않고 결과에 알린다

create table if not exists private.stock_req (
  branch_id text not null, uid uuid not null, req text not null, h text not null, res jsonb, at timestamptz not null default now(),
  primary key (branch_id, uid, req));
alter table private.stock_req enable row level security;
revoke all on table private.stock_req from public, anon, authenticated, service_role;
comment on table private.stock_req is '재고 저장 요청 번호(0101). 같은 번호 = 같은 저장. 30일 뒤 지움';

-- 번호 잡기: 처음이면 null(계속 저장), 이미 끝난 번호면 처음 결과. 같은 순간에 둘이 오면 뒤엣것은 앞엣것이 끝날 때까지 기다린다(기본 키). 앞엣것이 실패하면 번호도 함께 사라진다
create or replace function private.stock_req_take(me jsonb, p_req text, p_h text)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare q private.stock_req;
begin
  if p_req is null then return null; end if;
  if p_req !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception '요청 번호가 맞지 않습니다. 새로 고친 뒤 다시 저장해 주세요' using errcode = '22023'; end if;
  delete from private.stock_req s where s.at < now() - interval '30 days';
  insert into private.stock_req (branch_id, uid, req, h) values (me ->> 'branch', (me ->> 'uid')::uuid, p_req, p_h) on conflict do nothing;
  if found then return null; end if;
  select * into q from private.stock_req s where s.branch_id = me ->> 'branch' and s.uid = (me ->> 'uid')::uuid and s.req = p_req;
  if q.h is distinct from p_h then raise exception '같은 번호로 다른 내용이 왔습니다. 새로 고친 뒤 다시 저장해 주세요' using errcode = '22023'; end if;
  return q.res || '{"dup": true}';
end $f$;
create or replace function private.stock_req_done(me jsonb, p_req text, p_res jsonb)
returns void language sql security definer set search_path = '' as $f$
  update private.stock_req s set res = p_res where p_req is not null and s.branch_id = me ->> 'branch' and s.uid = (me ->> 'uid')::uuid and s.req = p_req
$f$;
revoke execute on function private.stock_req_take(jsonb, text, text), private.stock_req_done(jsonb, text, jsonb) from public, anon, authenticated;

-- 칸(p_req)이 하나 늘어 옛 꼴을 지우고 새로 만든다. 옛 화면은 번호 없이 불러도 그대로 된다
drop function if exists public.stock_put(text, text, jsonb);
create or replace function public.stock_put(p_kind text, p_b text, p_lines jsonb, p_req text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); e jsonb; i bigint; ids bigint[] := '{}'; pre jsonb; r jsonb;
begin
  if me is null then raise exception '재고는 개인 계정으로 적습니다' using errcode = '42501'; end if;
  if p_kind not in ('count', 'in') then raise exception '실사 · 입고만 적습니다' using errcode = '22023'; end if;
  if p_b not in ('main', 'annex') then raise exception '본관 · 신관을 골라 주세요' using errcode = '22023'; end if;
  if not private.stock_mgr(me, p_b) then raise exception '실사 · 입고는 키핑 부서장 · 책임 매니저 · 프론트 부서장 · SYSTEM OWNER가 적습니다(키핑은 담당 동만)' using errcode = '42501'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 60 then raise exception '적을 품목이 없습니다' using errcode = '22023'; end if;
  -- 0101: 같은 요청 번호가 다시 오면 새로 적지 않고 처음 결과(번호 없는 옛 화면은 예전 그대로)
  pre := private.stock_req_take(me, p_req, md5(jsonb_build_array('put', p_kind, p_b, (select jsonb_agg(jsonb_build_array(x -> 'item', x ->> 'qty', x -> 'note') order by o) from jsonb_array_elements(p_lines) with ordinality t(x, o)))::text));
  if pre is not null then return pre; end if;
  for e in select x from jsonb_array_elements(p_lines) x loop
    if not exists (select 1 from public.stock_items s where s.branch_id = me ->> 'branch' and s.id = e ->> 'item' and s.on_) then
      raise exception '없는 품목입니다: %', left(coalesce(e ->> 'item', ''), 20) using errcode = '22023';
    end if;
    if coalesce(e ->> 'qty', '') !~ '^[0-9]{1,5}$' then raise exception '수량은 0~99,999로 적어 주세요' using errcode = '22023'; end if;
    insert into public.stock_moves (branch_id, b, item, kind, qty, calc, note, src, by_uid, by_name, by_dept)
    values (me ->> 'branch', p_b, e ->> 'item', p_kind, (e ->> 'qty')::int,
            case when coalesce(e ->> 'calc', '') ~ '^-?[0-9]{1,6}$' then (e ->> 'calc')::int end, private.stock_note(e ->> 'note'), 'hand',
            (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code')
    returning id into i;
    ids := ids || i;
  end loop;
  r := jsonb_build_object('n', cardinality(ids), 'ids', to_jsonb(ids));
  perform private.stock_req_done(me, p_req, r);
  return r;
end $f$;
revoke execute on function public.stock_put(text, text, jsonb, text) from public, anon;
grant execute on function public.stock_put(text, text, jsonb, text) to authenticated;

drop function if exists public.stock_fix(bigint, int, text);
create or replace function public.stock_fix(p_id bigint, p_qty int, p_note text default null, p_req text default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare me jsonb := private.stock_me(); m public.stock_moves; i bigint; pre jsonb; r jsonb;
begin
  if me is null then raise exception '재고는 개인 계정으로 고칩니다' using errcode = '42501'; end if;
  select * into m from public.stock_moves x where x.id = p_id and x.branch_id = me ->> 'branch' for update;
  if not found or m.kind not in ('count', 'in', 'note') then raise exception '고칠 수 없는 줄입니다' using errcode = 'P0002'; end if;
  if not private.stock_mgr(me, m.b) then raise exception '이 동 재고를 고칠 수 없습니다' using errcode = '42501'; end if;
  pre := private.stock_req_take(me, p_req, md5(jsonb_build_array('fix', p_id, p_qty, p_note)::text));   -- 0101
  if pre is not null then return pre; end if;
  if exists (select 1 from public.stock_moves v where v.ref = m.id and v.kind = 'void') then raise exception '취소된 줄입니다' using errcode = '23514'; end if;
  if p_qty is null then
    insert into public.stock_moves (branch_id, b, item, kind, ref, note, src, msg_id, by_uid, by_name, by_dept)
    values (m.branch_id, m.b, m.item, 'void', m.id, private.stock_note(p_note), m.src, m.msg_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code') returning id into i;
  else
    if p_qty < 0 or p_qty > 99999 then raise exception '수량은 0~99,999로 적어 주세요' using errcode = '22023'; end if;
    insert into public.stock_moves (branch_id, b, item, kind, qty, ref, note, src, msg_id, by_uid, by_name, by_dept)
    values (m.branch_id, m.b, m.item, 'fix', p_qty, m.id, private.stock_note(p_note), m.src, m.msg_id, (me ->> 'uid')::uuid, me ->> 'name', me ->> 'code') returning id into i;
  end if;
  r := jsonb_build_object('id', i);
  perform private.stock_req_done(me, p_req, r);
  return r;
end $f$;
revoke execute on function public.stock_fix(bigint, int, text, text) from public, anon;
grant execute on function public.stock_fix(bigint, int, text, text) to authenticated;

create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asgch boolean; asg jsonb; who text; d text; rid text; rb text; other text; dk text; ds text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  -- 0059: 화면 저장(ops_merge)의 insert 단계는 바뀐 칸만 있어 넘기고, 합친 뒤 UPDATE 검사(전체 기록)에서 판정한다
  if tg_op = 'INSERT' and exists (select 1 from public.ops_docs o where o.col = new.col and o.id = new.id) then return new; end if;
  a := private.ops_actor();
  if a ->> 'dept' = 'FM' and not coalesce((a ->> 'owner')::boolean, false) then   -- 0100: 시설은 이 칸들을 바꾸지 않는다(화면은 보기만)
    foreach k in array keys || 'asg'::text loop
      if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k) else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then
        raise exception '퇴실 · 청소 단계 · 담당은 프론트와 키핑이 정합니다' using errcode = '42501';
      end if;
    end loop;
    return new;
  end if;
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'HK'
     or coalesce((a ->> 'owner')::boolean, false) then
    return new;                                                            -- 대상 아님(지금대로)
  end if;
  select pr.name, pr.clean_name, pr.title, pr.branch_id, pr.home_b into p from public.profiles pr where pr.user_id = me and pr.active;
  if not found then return new; end if;

  asgch := case when tg_op = 'UPDATE' then (new.data -> 'asg') is distinct from (old.data -> 'asg')
                else coalesce(new.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb end;
  foreach k in array keys loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then step := true; exit; end if;
  end loop;
  if not asgch and not step then return new; end if;

  d := split_part(new.id, '__', 1); rid := split_part(new.id, '__', 2); rb := split_part(rid, '-', 1);
  -- a) 동 검사(0061, 결정 200): 부서장 · 하우스맨 포함. 담당 동이 비면 넘김(201 = 가)
  if coalesce(p.home_b, '') <> '' and rb <> '' and rb <> p.home_b then
    raise exception '%호는 다른 동 방입니다. 담당 동 방만 누를 수 있습니다', split_part(rid, '-', 2) using errcode = '42501';
  end if;

  -- b) 담당 검사: 일반 직원만(부서장 · 책임자 · 하우스맨은 동 안에서 지금대로 — 0053 · 0059와 같음)
  if coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
     or btrim(coalesce(p.title, '')) = '하우스맨' then return new; end if;

  -- 0101(474 = 가 · 결정 217 · 223): 퇴실 방 [입실 가능]은 부서장 · 하우스맨 · 책임자가 누른다. 새로 넣을 때만 본다(지우기 · 고치기는 그대로).
  --   퇴실 방 = 그날 객실 상태가 퇴실이고 청소표가 재실 · 전체재실이 아닌 방(예약표 상태가 없으면 청소표 객실청소). 둘이 다르거나 연장 · 확인 필요 · 자료 없음이면 막지 않는다(재실 [청소 완료]와 같은 칸이라)
  if coalesce(new.data -> 'done', 'null'::jsonb) <> 'null'::jsonb and (tg_op = 'INSERT' or coalesce(old.data -> 'done', 'null'::jsonb) = 'null'::jsonb)
     and coalesce(new.data -> 'ext', 'null'::jsonb) in ('null'::jsonb, 'false'::jsonb) then
    select o.data -> 'rooms' -> rid ->> 'stay', o.data -> 'cleanSheet' ->> rid into ds, dk
      from public.ops_docs o where o.col = 'roomDays' and o.id = d and coalesce(o.data #> array['rooms', rid, 'ask'], '0'::jsonb) in ('0'::jsonb, 'false'::jsonb, 'null'::jsonb);
    if (ds in ('퇴실', '퇴실·입실') and coalesce(dk, '') not in ('재실청소', '전체재실')) or (ds is null and dk = '객실청소') then
      raise exception '%호 입실 가능은 부서장 · 하우스맨이 방을 확인하고 누릅니다', split_part(rid, '-', 2) using errcode = '42501';
    end if;
  end if;

  -- ① 담당 칸: 나에게로만
  if asgch then
    if not (jsonb_typeof(new.data -> 'asg') = 'object' and new.data -> 'asg' ->> 'to' = me::text) then
      raise exception '담당은 부서장이 바꿉니다. 룸메이드는 [이 방 내가 할게요]로 내 방으로 가져오기만 할 수 있습니다' using errcode = '42501';
    end if;
  end if;
  if not step then return new; end if;

  -- ② 청소 단계 칸
  asg := new.data -> 'asg';
  if jsonb_typeof(asg) = 'object' then
    if coalesce(asg ->> 'to', '') <> '' then
      if asg ->> 'to' = me::text then return new; end if;                  -- 계정으로 정한 내 방
      raise exception '%호는 다른 직원 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
    end if;
    who := coalesce(asg ->> 'name', '');
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
  end if;
  if not exists (select 1 from private.own_split(who)) then                -- 0059: 배정 안 된 방
    raise exception '%호는 배정 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
  end if;
  -- 내 방(화면과 같은 넓은 비교) → 허용
  if exists (select 1 from private.own_split(who) n where private.own_same(n, p.name) or private.own_same(n, p.clean_name)) then return new; end if;
  -- 남의 방(다른 활성 키핑 계정과 정확히 같은 이름) → 그 이름으로 거절
  select o.name into other
    from private.own_split(who) n
    join public.profiles o on o.active and o.user_id <> me and o.branch_id = p.branch_id
                          and (private.own_norm(o.name) = private.own_norm(n) or (o.clean_name is not null and private.own_norm(o.clean_name) = private.own_norm(n)))
    join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
   limit 1;
  if other is not null then
    raise exception '%호는 %님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2), other using errcode = '42501';
  end if;
  -- 0061(200 ④, 148 바꿈): 아무 계정과도 안 맞는 이름 = 담당 확인 안 됨 → 거절
  raise exception '%호는 담당 확인이 안 된 방입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
end $f$;

-- 한 계정의 로그인된 기기 끊기(비활성화 · 삭제 · PIN 초기화). 그 계정의 세션 줄만 지운다(이어 쓰기 표는 함께 지워짐). 돌려줌 = 끊은 수
create or replace function public.staff_sessions_end(p_uid uuid)
returns int language plpgsql security definer set search_path = '' as $f$
declare n int;
begin
  if p_uid is null then raise exception '계정이 필요합니다' using errcode = '22023'; end if;
  delete from auth.sessions s where s.user_id = p_uid;
  get diagnostics n = row_count;
  return n;
end $f$;
revoke execute on function public.staff_sessions_end(uuid) from public, anon, authenticated;
grant execute on function public.staff_sessions_end(uuid) to service_role;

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
     where g.branch_id = p_branch and g.gone_at is null and g.ci_date <= s_to and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where split_part(s.room, '-', 1) = split_part(g.room_id, '-', 1));
  end if;
  -- 1회 정리(③): 기한 안의 표시가 있으면 이번 한 번 멈춤 장치 없이 적고 표시를 지운다
  delete from private.guest_sweep_once w where w.branch_id = p_branch and w.until > now();
  force := found;

  -- 미래 줄(0054와 같음)
  select count(*) into nfut from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null;
  select count(*) into ncand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
     and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
  -- 투숙 중 줄(0068): 읽은 범위 시작일(s_from ≤ 오늘)에 걸친 줄
  select count(*) into ncur from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null;
  select count(*) into ccand from public.guest_info g
   where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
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
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.note is not null and g.gone_at is null and private.guest_reskey(g.res_no) is not null
       and ((not hold and g.ci_date > t and g.ci_date between s_from and s_to)
         or (not chold and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.co_at is null and g.noshow_at is null))
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
     order by g.note_at desc nulls last loop
    if mv.dst is not null and private.guest_note_carry(mv.id, mv.dst) then nnote := nnote + 1; end if;
  end loop;

  if not hold and ncand > 0 then
    -- 옮김: 같은 예약번호가 살아 있는 다른 줄에 있으면 지움(0054 그대로, 미래 줄만)
    delete from public.guest_info g
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null and g.src <> 'manual'   -- 직접 넣은 줄은 지우지 않고 아래에서 표시만
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date)
       and g.note is null   -- 0099: 특이사항을 옮기지 못한 줄은 지우지 않고 아래에서 표시만
       and private.guest_reskey(g.res_no) is not null
       and exists (select 1 from public.guest_info y where y.branch_id = p_branch and y.id <> g.id and y.gone_at is null
                      and private.guest_reskey(y.res_no) = private.guest_reskey(g.res_no)
                      and exists (select 1 from guest_seen_tmp s2 where s2.room = y.room_id and s2.ci = y.ci_date));
    get diagnostics nmoved = row_count;
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and g.ci_date > t and g.ci_date between s_from and s_to and g.gone_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ngone = row_count;
  end if;
  if not chold and ccand > 0 then
    -- 투숙 중 줄은 지우지 않고 표시만(기록 보존 · 되돌리기 = gone_at 비움)
    update public.guest_info g set gone_at = now(), updated_at = now(), updated_by = null, version = g.version + 1
     where g.branch_id = p_branch and split_part(g.room_id, '-', 1) <> all (skip) and s_from <= t and g.ci_date <= t and g.plan_out >= s_from and g.gone_at is null and g.co_at is null and g.noshow_at is null
       and not exists (select 1 from guest_seen_tmp s where s.room = g.room_id and s.ci = g.ci_date);
    get diagnostics ncgone = row_count;
  end if;
  return jsonb_build_object('gone', ngone, 'moved', nmoved, 'goneHold', case when hold then ncand end, 'goneCur', ncgone, 'goneCurHold', case when chold then ccand end, 'forced', force, 'notes', nnote, 'skipB', to_jsonb(skip));
end $f$;

create or replace function public.gsheet_resv_confirm()
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); s public.sync_state; r jsonb; b text := private.fb_branch(); t date := (now() at time zone 'Asia/Seoul')::date; w jsonb; keys jsonb;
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
  -- 0100: 대기 때는 예약자 줄을 넣기만 하고 사라진 예약 표시는 건너뛴다(gsheet-resv) → 확인한 지금 한다.
  --   읽은 숙박 목록 = 대기 내용의 투숙 기간(stayIndex: [입실, 퇴실] = 예약, 세 번째 값이 있으면 표기 칸) 중 오늘 ~ 7일(연동의 p_seen과 같은 범위). 목록이 비면 하지 않는다
  select jsonb_agg(jsonb_build_array(e.room, x ->> 0)) into keys
    from jsonb_each(s.pending -> 'stayIndex' -> 'rooms') e(room, list), jsonb_array_elements(case when jsonb_typeof(e.list) = 'array' then e.list else '[]'::jsonb end) x
   where jsonb_array_length(x) = 2 and (x ->> 1)::date >= t and (x ->> 0)::date <= t + 7;
  if keys is not null and b is not null then
    w := private.guest_sweep(b, jsonb_build_object('from', t, 'to', t + 7, 'keys', keys), true);
    if (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int > 0 then
      insert into public.guest_view_log (branch_id, uid, dept, act, n, fields)
      values (b, auth.uid(), a ->> 'dept', 'import', (w ->> 'gone')::int + (w ->> 'moved')::int + (w ->> 'goneCur')::int, array['resv']);
    end if;
    r := r || jsonb_build_object('gone', (w ->> 'gone')::int + (w ->> 'goneCur')::int);
    if jsonb_array_length(w -> 'skipB') > 0 then   -- 0101
      r := r || jsonb_build_object('skipB', w -> 'skipB', 'note', (select string_agg(case x when 'main' then '본관' when 'annex' then '신관' else x end, ' · ') from jsonb_array_elements_text(w -> 'skipB') x) || '은 읽은 예약이 없어 사라진 예약을 표시하지 않음');
    end if;
  end if;
  update public.sync_state set pending = null, hold_at = null, hold_diff = null, last_code = null, last_msg = null,
         last_change_at = now(), rooms_changed = coalesce((s.pending ->> 'n')::int, 0)
   where source = 'resv';
  return r;
end $f$;

notify pgrst, 'reload schema';
