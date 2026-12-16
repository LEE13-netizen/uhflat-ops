-- 0061 키핑 담당 동(계정마다 한 동) + 다른 동 방 청소 단계 저장 막기 + 담당 확인 안 된 방도 [이 방 내가 할게요] 먼저
-- 근거(CLAUDE.md 2026-12-12):
--   · 대표 결정 200 = 가(원문 02:32:53 UTC "200 가  키핑관련부서느 전체 한동만 관리"):
--     ① 계정마다 담당 동(가입 때 고름, 부서장 · OWNER가 고침) ② 키핑은 일반 직원 · 부서장 모두 자기 동 방만
--     ③ 자기 동 안 [전체 방 보기] = 보기만 ④ 청소표 담당 이름이 계정과 안 맞는 방도 [할게요] 먼저(148 바꿈) ⑤ 서버도.
--     "새 DB 규칙 0061 — 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 직전 알림"(질문 문구, Ops 전달).
--     뒤 줄 = Ops 해석: 하우스맨 · 키핑 부서장 · 책임자 포함 키핑 전원 한 동(하우스맨 두 동 예외 없앰).
--   · 대표 결정 201 = 가: 담당 동을 안 정한 키핑 계정은 저장을 막지 않는다(화면이 "담당 동을 정해 주세요" 안내). 대가: 그 계정은 두 동 저장 가능.
--   · 대표 결정 202 = 가: 다른 동 방은 화면에서 숨기고 저장은 서버가 막는다. 읽기는 막지 않는다(대가: 우회하면 읽기는 됨).
--
-- 바꾸는 것
-- 1) public.profiles.home_b text(비어 있을 수 있음) — 담당 동(건물 id, 예: 'main' · 'annex'). 쓰기는 서버 함수 signup · staff-admin만(지금 profiles 규칙 그대로).
-- 2) private.ops_svc_own()(roomSvc 저장 전 검사, 0053 · 0059):
--    a) 동 검사(새): 키핑 개인 계정 · OWNER 아님 — 부서장 · 책임자(lead) · 하우스맨 포함(키핑 전원 한 동, 200 뒤 줄 Ops 해석) — 이고 home_b가 있으면,
--       담당(asg) 칸이나 청소 단계 칸(start · cleaned · done · stillIn · hkAck · co)을 바꿀 때 방의 동(기록 id의 방 id 앞부분)이 home_b와 다르면 거절.
--       home_b가 비면 검사하지 않음(201 = 가).
--    b) 담당 검사(0053 · 0059 그대로 + 148 바꿈): 대상은 그대로 키핑 개인 계정 · 일반 직원 · 하우스맨 아님.
--       담당 이름이 어느 활성 키핑 계정과도 안 맞는 방("담당 확인 안 됨")도 거절 → [이 방 내가 할게요](asg.to = 나) 뒤에만 저장(200 ④).
--    [이 방 내가 할게요]도 asg 칸을 바꾸므로 a)의 동 검사를 받는다(다른 동 방은 가져올 수 없음).
-- 그대로인 것: 0018 · 0020 · 0021 · 0054 검사 · 0039 감사 기록 · 공용 PIN · 프론트 · 관리 · 시설 · OWNER · 서버 함수(연동)는 검사 안 함 · 읽기 규칙.
-- 키핑 부서장은 동마다 한 명 상주(대표 2026-12-12 06:21 "각각 신관 본관. 각동마다 상주") — 부서장의 직원 관리 범위는 서버 함수 staff-admin이 담당 동으로 나눈다(이 파일 아님).
-- 되돌리기: supabase/rollback/0061_home_building.down.sql(검사를 0059 판으로, home_b 칸은 남김). 여러 번 돌려도 같다.

-- 1) 담당 동 칸 --------------------------------------------------------------------------
alter table public.profiles add column if not exists home_b text;
alter table public.profiles drop constraint if exists profiles_home_b_fmt;
alter table public.profiles add constraint profiles_home_b_fmt check (home_b is null or home_b ~ '^[a-z0-9_]{1,20}$');
comment on column public.profiles.home_b is '키핑 담당 동(건물 id, 0061, 대표 결정 200). 비면 동 검사 안 함(201). 쓰기 = signup · staff-admin';

-- 2) 저장 전 검사 ------------------------------------------------------------------------
create or replace function private.ops_svc_own()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb; me uuid := auth.uid(); p record;
  keys constant text[] := array['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
  k text; step boolean := false; asgch boolean; asg jsonb; who text; d text; rid text; rb text; other text;
begin
  if me is null then return new; end if;                                   -- 서버 함수(연동 · 초기화)
  -- 0059: 화면 저장(ops_merge)의 insert 단계는 바뀐 칸만 있어 넘기고, 합친 뒤 UPDATE 검사(전체 기록)에서 판정한다
  if tg_op = 'INSERT' and exists (select 1 from public.ops_docs o where o.col = new.col and o.id = new.id) then return new; end if;
  a := private.ops_actor();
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
revoke execute on function private.ops_svc_own() from public, anon;
