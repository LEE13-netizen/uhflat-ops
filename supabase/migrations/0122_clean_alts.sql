-- 0122 청소표 담당 이름의 한 글자 다른 표기를 같은 사람으로 — 대표 결정 632 = 가 · 633 = 가(2027-01-01 KST, 원문 "632 가 자동으로" · "633 가 그림대로"):
--   시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 전: 청소표에 이름을 한 글자 다르게 적은 방은 그 직원 화면에 안 나오고, 눌러도 서버가 "담당 확인이 안 된 방"으로 거절
-- 뒤: "이 동에서 표기 n = 맞는 이름 k"를 표 clean_alts에 기억하고, 화면과 서버가 그것만 본다(비슷한지 계산은 서버 함수 _shared/name-near.js 한 곳)
--   s: auto 자동으로 봄 · ask 부서장에게 물을 것 · ok 부서장 [맞음] · no 부서장 [아님]. auto · ok만 담당으로 친다
--   정확히 같은 이름을 쓰는 활성 키핑 계정이 있으면 늘 그것이 먼저(기억한 표기는 쓰지 않음)
-- 바꾸는 것: 새 표 1개 · 새 함수 · 저장 검사 private.ops_svc_own의 담당 비교 두 곳(그 밖은 0101과 글자까지 같음)
-- 그대로: 청소표 원문(roomDays) · 지난 기록 · 청소 정산 · 감사 기록 내용 · own_same · 권한
-- 쓰기: 직원은 표에 직접 못 씀. 자동 = service_role 함수, [맞음] · [아님] = 키핑 부서장(담당 동이 정해졌으면 자기 동만) · OWNER 개인 계정, 이미 있는 줄만
-- 되돌리기: supabase/rollback/0122_clean_alts.down.sql · 시험: tools/qa/sql/0122-clean-alts-local-test.sql. 여러 번 돌려도 같다

create table if not exists public.clean_alts (
  branch_id text not null default 'SEOCHO',
  b text not null check (b ~ '^[a-z0-9_]{1,20}$'),
  n text not null check (length(n) between 2 and 20),          -- 청소표에 적힌 표기(공백 없이 소문자 = private.own_norm)
  k text not null check (length(k) between 2 and 20),          -- 맞는 이름(계정 이름 또는 청소표 이름, 같은 꼴)
  s text not null check (s in ('auto', 'ask', 'ok', 'no')),
  at timestamptz not null default now(),
  by_uid uuid,                                                 -- 마지막으로 누른 사람(자동은 빈칸)
  primary key (branch_id, b, n, k),
  check (n <> k)
);
create unique index if not exists clean_alts_one on public.clean_alts (branch_id, b, n) where s in ('auto', 'ok');   -- 표기 하나는 한 이름으로만
alter table public.clean_alts enable row level security;
drop policy if exists "clean alts read same branch" on public.clean_alts;
create policy "clean alts read same branch" on public.clean_alts for select to authenticated using (branch_id = (select private.my_branch()));
revoke all on public.clean_alts from public, anon, authenticated, service_role;
grant select on public.clean_alts to authenticated;

-- 이 이름을 정확히 쓰는 활성 키핑 계정이 있나(동 구분 없음)
create or replace function private.clean_exact(p_branch text, p_n text)
returns boolean language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.profiles o join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
                  where o.active and o.branch_id = p_branch and private.own_norm(p_n) in (private.own_norm(o.name), private.own_norm(o.clean_name)))
$f$;
-- 표기 → 기억한 맞는 이름(없거나 정확한 계정이 있으면 null)
create or replace function private.clean_canon(p_branch text, p_b text, p_n text)
returns text language sql stable security definer set search_path = '' as $f$
  select c.k from public.clean_alts c
   where c.branch_id = p_branch and c.b = p_b and c.n = private.own_norm(p_n) and c.s in ('auto', 'ok') and not private.clean_exact(p_branch, p_n)
$f$;
revoke execute on function private.clean_exact(text, text), private.clean_canon(text, text, text) from public, anon, authenticated;

-- 서버 함수(gsheet-sync · staff-admin)가 읽는 것: 그날 청소표의 담당 이름과 동 · 활성 키핑 계정 이름 · 기억한 표기. 손님 정보 · 방 번호 · 계정 번호 없음
create or replace function public.clean_alt_input(p_date date)
returns jsonb language sql stable security definer set search_path = '' as $f$
  select jsonb_build_object(
    'names', coalesce((select jsonb_agg(distinct jsonb_build_object('b', split_part(e.key, '-', 1), 'n', private.own_norm(x)))
                         from public.ops_docs o cross join lateral jsonb_each_text(case when jsonb_typeof(o.data -> 'assign') = 'object' then o.data -> 'assign' else '{}'::jsonb end) e
                         cross join lateral private.own_split(e.value) x
                        where o.col = 'roomDays' and o.id = to_char(p_date, 'YYYY-MM-DD')), '[]'::jsonb),
    'accts', coalesce((select jsonb_agg(jsonb_build_object('name', private.own_norm(pr.name), 'clean', private.own_norm(pr.clean_name), 'b', coalesce(pr.home_b, '')))
                         from public.profiles pr join public.departments dp on dp.id = pr.dept_id and dp.code = 'HK'
                        where pr.active and pr.branch_id = 'SEOCHO'), '[]'::jsonb),
    'alts', coalesce((select jsonb_agg(jsonb_build_object('b', c.b, 'n', c.n, 'k', c.k, 's', c.s)) from public.clean_alts c where c.branch_id = 'SEOCHO'), '[]'::jsonb))
$f$;
-- 자동으로 본 것(auto) · 물을 것(ask)을 넣는다. 이미 있는 줄은 바꾸지 않고(사람이 정한 것이 먼저), 그 표기에 정해진 이름이 있거나 정확한 계정이 있으면 넣지 않는다.
--   drop: 이제 후보가 둘 이상이라 물을 수 없게 된 ask 줄 지우기
create or replace function public.clean_alt_fill(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare x jsonb; na int := 0; nq int := 0; c int;
begin
  if jsonb_typeof(p -> 'add') is distinct from 'array' or jsonb_array_length(p -> 'add') > 60 then raise exception '형식이 맞지 않습니다' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'drop') = 'array' then p -> 'drop' else '[]'::jsonb end) loop
    delete from public.clean_alts a where a.branch_id = 'SEOCHO' and a.b = x ->> 'b' and a.n = x ->> 'n' and a.k = x ->> 'k' and a.s = 'ask';
  end loop;
  for x in select * from jsonb_array_elements(p -> 'add') loop
    -- 꼴이 안 맞는 줄은 그 줄만 건너뛴다
    if coalesce(x ->> 'b', '') !~ '^[a-z0-9_]{1,20}$' or coalesce(length(x ->> 'n'), 0) not between 2 and 20 or coalesce(length(x ->> 'k'), 0) not between 2 and 20 or x ->> 'n' = x ->> 'k' then continue; end if;
    if coalesce(x ->> 's', '') not in ('auto', 'ask') or private.clean_exact('SEOCHO', x ->> 'n') or not private.clean_exact('SEOCHO', x ->> 'k')
       or exists (select 1 from public.clean_alts a where a.branch_id = 'SEOCHO' and a.b = x ->> 'b' and a.n = x ->> 'n' and a.s in ('auto', 'ok')) then continue; end if;
    insert into public.clean_alts (b, n, k, s) values (x ->> 'b', x ->> 'n', x ->> 'k', x ->> 's') on conflict do nothing;
    get diagnostics c = row_count; if c = 0 then continue; end if;
    if x ->> 's' = 'auto' then na := na + 1;
      insert into public.audit_logs (action, target_type, target_id, after) values ('clean_alt', 'clean_alt', x ->> 'b', jsonb_build_object('n', x ->> 'n', 'k', x ->> 'k', 's', 'auto'));
    else nq := nq + 1; end if;
  end loop;
  return jsonb_build_object('auto', na, 'ask', nq);
end $f$;
revoke execute on function public.clean_alt_input(date), public.clean_alt_fill(jsonb) from public, anon, authenticated;
grant execute on function public.clean_alt_input(date), public.clean_alt_fill(jsonb) to service_role;

-- [맞음] · [되돌리기] = ok, [아님] = no. 이미 있는 줄만 바꾼다(마음대로 두 이름을 잇는 길이 아님)
create or replace function public.clean_alt_set(p_b text, p_n text, p_k text, p_s text)
returns void language plpgsql security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); me record; n0 text := private.own_norm(p_n); k0 text := private.own_norm(p_k); s0 text; own boolean;
begin
  own := coalesce((a ->> 'owner')::boolean, false);   -- 값이 비어도 막는 쪽으로
  if coalesce(a ->> 'kind', '') <> 'personal' or not (own or (coalesce((a ->> 'head')::boolean, false) and coalesce(a ->> 'dept', '') = 'HK')) then
    raise exception '청소표 이름은 키핑 부서장이나 관리자(OWNER)가 정합니다' using errcode = '42501'; end if;
  select pr.branch_id, pr.home_b into me from public.profiles pr where pr.user_id = auth.uid();
  if not own and coalesce(me.home_b, '') not in ('', coalesce(p_b, '?')) then raise exception '다른 동의 이름은 그 동 부서장이 정합니다' using errcode = '42501'; end if;
  if p_s is null or p_s not in ('ok', 'no') then raise exception '형식이 맞지 않습니다' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('clean_alts:' || p_b || ':' || n0));
  select c.s into s0 from public.clean_alts c where c.branch_id = me.branch_id and c.b = p_b and c.n = n0 and c.k = k0 for update;
  if not found then raise exception '이 이름은 목록에 없습니다. 화면을 새로 고쳐 주세요' using errcode = 'P0002'; end if;
  if s0 = p_s then return; end if;
  if p_s = 'ok' and exists (select 1 from public.clean_alts c where c.branch_id = me.branch_id and c.b = p_b and c.n = n0 and c.k <> k0 and c.s in ('auto', 'ok')) then
    raise exception '이 표기는 이미 다른 직원으로 정해져 있습니다. 먼저 그쪽에서 [아님]을 눌러 주세요' using errcode = '23505'; end if;
  update public.clean_alts c set s = p_s, at = now(), by_uid = auth.uid() where c.branch_id = me.branch_id and c.b = p_b and c.n = n0 and c.k = k0;
  insert into public.audit_logs (branch_id, actor_id, action, target_type, target_id, before, after)
    values (me.branch_id, auth.uid(), 'clean_alt', 'clean_alt', p_b, jsonb_build_object('n', n0, 'k', k0, 's', s0), jsonb_build_object('n', n0, 'k', k0, 's', p_s));
end $f$;
revoke execute on function public.clean_alt_set(text, text, text, text) from public, anon;
grant execute on function public.clean_alt_set(text, text, text, text) to authenticated;

-- 저장 전 검사(0101 정의 + 담당 비교 두 곳)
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
  -- 0122(632 · 633): 한 글자 다른 표기로 기억한 이름 = 그 이름을 쓰는 계정의 방
  if exists (select 1 from private.own_split(who) n cross join lateral private.clean_canon(p.branch_id, rb, n) c
              where c is not null and c in (private.own_norm(p.name), private.own_norm(p.clean_name))) then return new; end if;
  -- 남의 방(다른 활성 키핑 계정과 정확히 같은 이름) → 그 이름으로 거절
  select o.name into other
    from (select coalesce(private.clean_canon(p.branch_id, rb, x), x) n from private.own_split(who) x) s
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
