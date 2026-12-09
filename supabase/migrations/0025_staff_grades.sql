-- 0025 직급 3등급: 매니저(일반) · 책임 매니저 · 부서장 — 세 등급 모두 자기 부서만 담당(2026-12-03 대표 결정)
--
-- 바꾸는 것
-- 1) profiles.lead(기본 false) 추가: 책임 매니저 표시. role = 'staff'일 때만 뜻이 있다.
--    지정 · 해제는 서버 함수 staff-admin(set_lead)만: 부서장 = 자기 부서 매니저, SYSTEM OWNER = 전체. 직원이 스스로 바꿀 수 없다(profiles 쓰기 권한 없음)
-- 2) private.ops_actor(): 'lead'(책임 매니저) · 'dept_id'(실제 소속 부서)를 함께 돌려준다
-- 3) private.ops_guard() 설정(settings) 저장: 전에는 부서장이면 설정 전체를 저장할 수 있었다(다른 부서 직원의 bothB 포함)
--    → 부서장 · 책임 매니저는 bothB에서 자기 부서 계정만 켜고 끈다 · 템플릿(tpl)은 프론트 부서장만 · 그 밖의 칸은 SYSTEM OWNER만
-- 4) private.na_err_ok()(0024 기입 오류자 보기): 프론트 책임 매니저 추가
-- 5) private.na_ok(): 관리 부서(MG) 일반 계정(role = staff)은 월 매출 · 정산 마감 · 야간 기록 전체 읽기에서 제외
--    (화면에서는 이미 프론트로 보이고 월 매출 메뉴가 없다. SYSTEM OWNER · 관리 부서 부서장 · 공용 '관리' 계정(스위치 켜짐)은 그대로)
-- 그대로 둔 것: 업무 · 객실 · 근무 · 인수 규칙, 야간 파트 함께 보기(0023), 기입 오류자 분리 저장(0024), 직원 표 읽기 정책
-- 되돌리기: supabase/rollback/0025_staff_grades.down.sql

alter table public.profiles add column if not exists lead boolean not null default false;
comment on column public.profiles.lead is '책임 매니저(0025). role = staff일 때만 뜻이 있음. 지정 · 해제는 staff-admin set_lead만';

-- 2) 지금 로그인한 사람 ----------------------------------------------------------
create or replace function private.ops_actor()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare
  u uuid := auth.uid();
  p record;
  m jsonb;
  own boolean;
  d text;
begin
  if u is null then return null; end if;
  select pr.name, pr.role::text as role, pr.lead, pr.dept_id, dp.code into p
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = u and pr.active;
  if found then
    own := p.role = 'super_admin';
    d := case when p.code in ('FO','HK','FM') then p.code when p.code = 'MG' and own then 'MG' else 'FO' end;
    return jsonb_build_object('uid', u::text, 'kind', 'personal', 'name', p.name, 'dept', d,
                              'owner', own, 'head', (not own and p.role = 'dept_admin'),
                              'lead', (p.role = 'staff' and coalesce(p.lead, false)),        -- 0025 책임 매니저
                              'dept_id', p.dept_id::text);                                    -- 0025 실제 소속 부서(자기 부서 검사용)
  end if;
  m := auth.jwt() -> 'app_metadata';
  if (m ->> 'dept') in ('FO','HK','FM','MG') and private.legacy_on() then
    own := coalesce(m ->> 'owner', '') = 'true';
    d := case when m ->> 'dept' = 'MG' then case when own then 'MG' else 'FO' end else m ->> 'dept' end;
    return jsonb_build_object('uid', u::text, 'kind', 'legacy', 'name', null, 'dept', d, 'owner', own, 'head', false, 'lead', false, 'dept_id', null);
  end if;
  return null;
end $f$;
revoke execute on function private.ops_actor() from public, anon;
grant execute on function private.ops_actor() to authenticated;

-- 3) 저장 전 검사(설정 칸만 바뀜) --------------------------------------------------
create or replace function private.ops_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  dept text; uid text; nm text; head boolean; lead boolean;
  o jsonb; k text; did uuid;
  s0 text; s1 text; fd text; td text; ok boolean;
  n0 int; n1 int;
  flow constant jsonb := '{"접수":["배정","진행 중","보류","취소"],"배정":["진행 중","접수","보류","취소"],"진행 중":["완료 대기","완료","보류"],"완료 대기":["완료","진행 중"],"보류":["진행 중","접수","취소"],"완료":["진행 중"],"취소":[]}';
  free constant text[] := array['status','updatedAt','startedAt','doneAt','ack'];   -- 관리자가 아니어도 바뀌는 칸(상태 이동·확인·댓글)
begin
  if auth.uid() is null then return new; end if;                 -- 서버 함수(service_role)
  new.updated_by := auth.uid();                                   -- ERR-002: 넣을 때도 로그인 계정으로
  a := private.ops_actor();
  if a is null then return new; end if;                           -- 허용 계정이 아니면 RLS가 막음
  if (a ->> 'owner')::boolean then return new; end if;            -- SYSTEM OWNER: 모두 허용
  dept := a ->> 'dept'; uid := a ->> 'uid'; head := (a ->> 'head')::boolean; lead := coalesce((a ->> 'lead')::boolean, false);
  nm := case when a ->> 'kind' = 'personal' then a ->> 'name' end;

  -- ERR-002 작성자 강제 (넣을 때)
  if tg_op = 'INSERT' then
    if new.col in ('taskEvents','handoffs','handovers') then
      new.data := new.data || jsonb_build_object('uid', uid, 'role', dept)
                           || case when nm is not null then jsonb_build_object('by', nm) else '{}'::jsonb end;
    elsif new.col = 'duty' then                                    -- uid·name = 근무한 사람(부서장이 대신 찍을 수 있음), byUid·by = 누른 사람
      new.data := new.data || jsonb_build_object('byUid', uid)
                           || case when nm is not null then jsonb_build_object('by', nm) else '{}'::jsonb end;
    elsif new.col = 'daySnap' then
      new.data := new.data || jsonb_build_object('uid', uid)
                           || case when nm is not null then jsonb_build_object('by', nm) else '{}'::jsonb end;
    elsif new.col = 'tasks' then
      if coalesce(new.data ->> 'status', '') <> '접수' then
        raise exception '새 업무는 접수 상태로만 만들 수 있습니다' using errcode = '42501';
      end if;
      if new.data ->> 'fromDept' is distinct from dept then
        raise exception '요청 부서는 내 부서(%)여야 합니다', dept using errcode = '42501';
      end if;
      new.data := new.data || jsonb_build_object('createdUid', uid, 'createdRole', dept)
                           || case when nm is not null then jsonb_build_object('createdBy', nm) else '{}'::jsonb end;
    end if;
  end if;

  -- ERR-001 업무 상태 이동·내용 (고칠 때)
  if tg_op = 'UPDATE' and new.col = 'tasks' then
    if (new.data - free) is distinct from (old.data - free) then
      raise exception '업무 내용(제목·부서·작성자 등)은 SYSTEM OWNER만 고칠 수 있습니다' using errcode = '42501';
    end if;
    s0 := old.data ->> 'status'; s1 := new.data ->> 'status';
    if s1 is distinct from s0 then
      if not coalesce((flow -> s0) ? s1, false) then
        raise exception '허용되지 않는 상태 이동입니다(% → %)', s0, s1 using errcode = '42501';
      end if;
      fd := old.data ->> 'fromDept'; td := old.data ->> 'toDept';
      ok := (head and (dept = td or dept = fd))                   -- 부서장: 자기 부서가 보내거나 받은 업무 전부
         or case when s0 in ('완료 대기','완료') then dept = fd   -- 완료 확인·반려·다시 열기 = 요청 부서
                 when s1 = '취소' then dept = fd                 -- 취소 = 요청 부서
                 else dept = td end;                            -- 시작·완료·보류·재개·배정 = 받은 부서
      if not ok then
        raise exception '% 부서는 이 업무를 % → %로 바꿀 수 없습니다', dept, s0, s1 using errcode = '42501';
      end if;
    end if;
  end if;

  -- ERR-001 객실 마스터·예약 반영
  if new.col in ('property','roomDays','stayIndex') then
    if dept <> 'FO' then
      raise exception '객실·예약 정보는 프론트와 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
    end if;
    if new.col = 'property' and new.id = 'main' then
      n1 := case when jsonb_typeof(new.data -> 'rooms') = 'object' then (select count(*) from jsonb_object_keys(new.data -> 'rooms')) else 0 end;
      n0 := case when tg_op = 'UPDATE' and jsonb_typeof(old.data -> 'rooms') = 'object' then (select count(*) from jsonb_object_keys(old.data -> 'rooms')) else 0 end;
      if n1 = 0 or n1 < n0 then
        raise exception '객실 목록을 비우거나 줄이는 저장은 SYSTEM OWNER만 할 수 있습니다(지금 % → %)', n0, n1 using errcode = '42501';
      end if;
    end if;
  elsif new.col = 'settings' then
    -- 0025 각 부서만: 부서장 · 책임 매니저는 "본관·신관 모두 보는 직원(bothB)"에서 자기 부서 계정만 켜고 끈다.
    --   룸체인지 · 안내 템플릿(tpl)은 프론트 부서장만. 그 밖의 설정 칸은 SYSTEM OWNER만(위에서 이미 통과)
    if not (head or lead) then
      raise exception '설정은 부서장 · 책임 매니저 · SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
    end if;
    o := case when tg_op = 'UPDATE' then old.data else '{}'::jsonb end;
    for k in select x from (select jsonb_object_keys(new.data) x union select jsonb_object_keys(o)) s
              where x not in ('updatedAt', 'id') and (new.data -> x) is distinct from (o -> x) loop
      if k = 'bothB' then null;
      elsif k = 'tpl' and head and dept = 'FO' then null;
      else raise exception '설정 "%" 칸은 SYSTEM OWNER만 바꿀 수 있습니다', k using errcode = '42501';
      end if;
    end loop;
    if (new.data -> 'bothB') is distinct from (o -> 'bothB') then
      if new.data ? 'bothB' and jsonb_typeof(new.data -> 'bothB') <> 'array' then
        raise exception '본관·신관 모두 보는 직원 목록 형식이 올바르지 않습니다' using errcode = '42501';
      end if;
      did := nullif(a ->> 'dept_id', '')::uuid;
      for k in (select v from jsonb_array_elements_text(case when jsonb_typeof(new.data -> 'bothB') = 'array' then new.data -> 'bothB' else '[]'::jsonb end) v
                except select v from jsonb_array_elements_text(case when jsonb_typeof(o -> 'bothB') = 'array' then o -> 'bothB' else '[]'::jsonb end) v)
               union
               (select v from jsonb_array_elements_text(case when jsonb_typeof(o -> 'bothB') = 'array' then o -> 'bothB' else '[]'::jsonb end) v
                except select v from jsonb_array_elements_text(case when jsonb_typeof(new.data -> 'bothB') = 'array' then new.data -> 'bothB' else '[]'::jsonb end) v) loop
        if did is null or not exists (select 1 from public.profiles p where p.user_id::text = k and p.dept_id = did) then
          raise exception '본관·신관 모두 보는 직원은 자기 부서 직원만 켜고 끌 수 있습니다' using errcode = '42501';
        end if;
      end loop;
    end if;
  elsif new.col = 'staff' then
    raise exception '직원 목록은 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
  end if;

  return new;
end $f$;

-- 4) 기입 오류자 보기 ------------------------------------------------------------
create or replace function private.na_err_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb;
begin
  if coalesce((select private.na_ok()), false) then return true; end if;
  a := private.ops_actor();
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'FO'
     and (coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false));   -- 0025: 프론트 책임 매니저 추가
end $f$;

-- 5) 관리 부서 일반 계정 제외 -------------------------------------------------------
create or replace function private.na_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.fb_owner()), false)
      or (coalesce((select auth.jwt() -> 'app_metadata' ->> 'dept') = 'MG', false) and (select private.legacy_on()))
      or exists (
        select 1 from public.profiles p join public.departments d on d.id = p.dept_id
         where p.user_id = (select auth.uid()) and p.active and d.code = 'MG'
           and p.role <> 'staff')   -- 0025: 관리 부서 일반 계정(매니저)은 제외
$f$;
