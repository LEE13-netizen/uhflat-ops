-- 0053 남의 방 청소 단계 저장을 서버에서 막기 + 계정별 "청소표 이름" 칸
-- 근거(CLAUDE.md 2026-12-09):
--   · 대표 결정 146 = 가(원문 13:51 UTC "146가"): 룸메이드(키핑 일반 직원)는 담당이 정해진 남의 방은 보기만,
--     대신 하려면 [이 방 내가 할게요] 1번 → 담당이 나로 바뀐 뒤 청소 단추. 화면에서 막은 것은 서버에서도 막는다(원칙 5).
--     "0053 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림".
--   · 대표 결정 147 = 가(원문 14:06 UTC "150가 147 가"): 개인 계정마다 "청소표 이름" 칸, 키핑 부서장이 처음 한 번 맞춤
--     → 0053 범위 = 146 + profiles 청소표 이름 칸 + 서버 함수 staff-admin 변경(넓어진 0053도 같은 승인).
--   · 대표 결정 148 = 가(원문 14:03 UTC "148가 149가"): 담당 이름이 어느 활성 키핑 계정과도 맞지 않는 방은 막지 않는다.
--   설계: docs/남의방-청소단추-146-설계.md(4 · 5장). 화면: #294(합쳐짐).
--
-- 바꾸는 것
-- 1) public.profiles.clean_name text(1~20자, 비어 있을 수 있음) — 청소표에 적히는 이름. 쓰기는 서버 함수 staff-admin만(지금 profiles 규칙 그대로).
-- 2) roomSvc(청소 · 재실 기록) 저장 전 검사 ops_docs_svc_own:
--    대상 = 키핑 개인 계정 · 일반 직원(부서장 · 책임 매니저 · OWNER 아님) · 직급이 "하우스맨"이 아님. 그 밖(프론트 · 공용 PIN · 서버 함수)은 검사하지 않음.
--    ① 담당(asg) 칸을 바꿀 때: 바뀐 담당이 "나"(계정 id)일 때만 허용 = [이 방 내가 할게요]. 남에게 넘기기 · 지우기는 부서장이 한다.
--    ② 청소 단계 칸(start · cleaned · done · stillIn · hkAck · co)을 바꿀 때: 그 방 담당이 다른 키핑 계정이면 거절.
--       담당 = 이 기록의 asg(계정 id가 있으면 그 id, 없으면 이름) → 없으면 그날 청소표 담당(roomDays.assign).
--       "내 방" 판정은 화면(isMine)과 같게 넓게(이름 2글자 이상 포함 일치), "남의 방" 판정은 화면보다 좁게(이름 · 청소표 이름이 정확히 같을 때만)
--       → 화면이 허용한 저장을 서버가 거절하는 일이 없다(서버가 화면보다 엄격하지 않음). 아무 계정과도 안 맞는 이름 = 허용(148 = 가).
-- 그대로인 것: 0018 · 0020 · 0021 검사 · 표 구조 · 0039 감사 기록(roomSvc 저장은 지금처럼 자동 기록) · 화면 판정.
-- 되돌리기: supabase/rollback/0053_own_room_guard.down.sql. 여러 번 돌려도 같다.

-- 1) 청소표 이름 칸 ---------------------------------------------------------------------
alter table public.profiles add column if not exists clean_name text;
alter table public.profiles drop constraint if exists profiles_clean_name_len;
alter table public.profiles add constraint profiles_clean_name_len check (clean_name is null or length(clean_name) between 1 and 20);
comment on column public.profiles.clean_name is '청소표에 적히는 이름(0053, 대표 결정 147). 쓰기 = staff-admin(부서장 · OWNER)';

-- 2) 이름 비교 도우미 ---------------------------------------------------------------------
-- 화면 normName과 같음: 공백 제거 + 소문자
create or replace function private.own_norm(v text)
returns text language sql immutable set search_path = '' as $f$
  select lower(regexp_replace(coalesce(v, ''), '\s+', '', 'g'))
$f$;
-- 화면 splitNames와 같음: / , · & + 또는 공백 두 칸 이상으로 나눔
create or replace function private.own_split(v text)
returns setof text language sql immutable set search_path = '' as $f$
  select btrim(x) from regexp_split_to_table(coalesce(v, ''), '[/,·&+]|\s{2,}') x where btrim(x) <> ''
$f$;
-- 화면 sameName과 같음(내 방 판정용): 같거나, 둘 다 2글자 이상일 때 한쪽이 다른 쪽을 품음
create or replace function private.own_same(a text, b text)
returns boolean language sql immutable set search_path = '' as $f$
  select x <> '' and y <> '' and (x = y or (least(length(x), length(y)) >= 2 and (strpos(x, y) > 0 or strpos(y, x) > 0)))
    from (select private.own_norm(a) x, private.own_norm(b) y) s
$f$;

-- 3) 저장 전 검사 -------------------------------------------------------------------------
create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asg jsonb; who text; d text; rid text; nm text; other text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  a := private.ops_actor();
  if a is null or a ->> 'kind' <> 'personal' or a ->> 'dept' <> 'HK'
     or coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false) then
    return new;                                                            -- 대상 아님(지금대로)
  end if;
  select pr.name, pr.clean_name, pr.title, pr.branch_id into p from public.profiles pr where pr.user_id = me and pr.active;
  if not found or btrim(coalesce(p.title, '')) = '하우스맨' then return new; end if;   -- 하우스맨 = 두 동 전체(지금대로)

  -- ① 담당 칸: 나에게로만
  if (case when tg_op = 'UPDATE' then (new.data -> 'asg') is distinct from (old.data -> 'asg')
           else coalesce(new.data -> 'asg', 'null'::jsonb) <> 'null'::jsonb end) then
    if not (jsonb_typeof(new.data -> 'asg') = 'object' and new.data -> 'asg' ->> 'to' = me::text) then
      raise exception '담당은 부서장이 바꿉니다. 룸메이드는 [이 방 내가 할게요]로 내 방으로 가져오기만 할 수 있습니다' using errcode = '42501';
    end if;
  end if;

  -- ② 청소 단계 칸이 바뀌는가
  foreach k in array keys loop
    if (case when tg_op = 'UPDATE' then (new.data -> k) is distinct from (old.data -> k)
             else coalesce(new.data -> k, 'null'::jsonb) <> 'null'::jsonb end) then step := true; exit; end if;
  end loop;
  if not step then return new; end if;

  d := split_part(new.id, '__', 1); rid := split_part(new.id, '__', 2);
  asg := new.data -> 'asg';
  if jsonb_typeof(asg) = 'object' then
    if coalesce(asg ->> 'to', '') <> '' then
      if asg ->> 'to' = me::text then return new; end if;                  -- 계정으로 정한 내 방
      raise exception '%호는 다른 직원 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2) using errcode = '42501';
    end if;
    who := coalesce(asg ->> 'name', '');
    if who = '' then return new; end if;                                   -- 담당 없음(배정 대기)
  else
    select o.data -> 'assign' ->> rid into who from public.ops_docs o where o.col = 'roomDays' and o.id = d;   -- 청소표 담당
    if coalesce(who, '') = '' then return new; end if;
  end if;

  -- 내 방(화면과 같은 넓은 비교) → 허용
  if exists (select 1 from private.own_split(who) n where private.own_same(n, p.name) or private.own_same(n, p.clean_name)) then return new; end if;
  -- 남의 방(정확히 같은 이름 · 청소표 이름의 다른 활성 키핑 계정) → 거절. 아무와도 안 맞으면 허용(148 = 가)
  select o.name into other
    from private.own_split(who) n
    join public.profiles o on o.active and o.user_id <> me and o.branch_id = p.branch_id
                          and (private.own_norm(o.name) = private.own_norm(n) or (o.clean_name is not null and private.own_norm(o.clean_name) = private.own_norm(n)))
    join public.departments dp on dp.id = o.dept_id and dp.code = 'HK'
   limit 1;
  if other is not null then
    raise exception '%호는 %님 담당입니다. [이 방 내가 할게요]를 먼저 눌러 주세요', split_part(rid, '-', 2), other using errcode = '42501';
  end if;
  return new;
end $f$;
revoke execute on function private.ops_svc_own() from public, anon;

drop trigger if exists ops_docs_svc_own on public.ops_docs;
create trigger ops_docs_svc_own before insert or update on public.ops_docs
  for each row when (new.col = 'roomSvc') execute function private.ops_svc_own();
