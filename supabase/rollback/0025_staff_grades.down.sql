-- 0025 되돌리기: 함수 4개를 0018 · 0024 때 정의로 돌리고 profiles.lead 칸을 지운다(책임 매니저 지정값은 사라짐 — 되돌리기 전에 필요하면 목록을 적어 둔다)
-- 화면 파일 · staff-admin 서버 함수도 0025 이전 판으로 함께 되돌린다(새 화면은 lead 칸이 없어도 로그인은 되게 만들어 둠)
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
  select pr.name, pr.role::text as role, dp.code into p
    from public.profiles pr left join public.departments dp on dp.id = pr.dept_id
   where pr.user_id = u and pr.active;
  if found then
    own := p.role = 'super_admin';
    d := case when p.code in ('FO','HK','FM') then p.code when p.code = 'MG' and own then 'MG' else 'FO' end;
    return jsonb_build_object('uid', u::text, 'kind', 'personal', 'name', p.name, 'dept', d,
                              'owner', own, 'head', (not own and p.role = 'dept_admin'));
  end if;
  m := auth.jwt() -> 'app_metadata';
  if (m ->> 'dept') in ('FO','HK','FM','MG') and private.legacy_on() then
    own := coalesce(m ->> 'owner', '') = 'true';
    d := case when m ->> 'dept' = 'MG' then case when own then 'MG' else 'FO' end else m ->> 'dept' end;
    return jsonb_build_object('uid', u::text, 'kind', 'legacy', 'name', null, 'dept', d, 'owner', own, 'head', false);
  end if;
  return null;
end $f$;

create or replace function private.ops_guard()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare
  a jsonb;
  dept text; uid text; nm text; head boolean;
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
  dept := a ->> 'dept'; uid := a ->> 'uid'; head := (a ->> 'head')::boolean;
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
  elsif new.col = 'settings' and not head then
    raise exception '설정은 부서장과 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
  elsif new.col = 'staff' then
    raise exception '직원 목록은 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
  end if;

  return new;
end $f$;

create or replace function private.na_err_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb;
begin
  if coalesce((select private.na_ok()), false) then return true; end if;
  a := private.ops_actor();
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'FO' and coalesce((a ->> 'head')::boolean, false);
end $f$;

create or replace function private.na_ok()
returns boolean language sql stable security definer set search_path = '' as $f$
  select coalesce((select private.fb_owner()), false)
      or (coalesce((select auth.jwt() -> 'app_metadata' ->> 'dept') = 'MG', false) and (select private.legacy_on()))
      or exists (
        select 1 from public.profiles p join public.departments d on d.id = p.dept_id
         where p.user_id = (select auth.uid()) and p.active and d.code = 'MG')
$f$;

alter table public.profiles drop column if exists lead;
