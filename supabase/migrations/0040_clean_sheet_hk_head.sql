-- 0040 청소표 올리기 — 키핑 부서장 허용
-- 근거: CLAUDE.md 최종 범위 "(2026-12-08 대표 결정, Ops 질문 37 = 가) DB 규칙 0040 = 청소표 올리기 키핑 부서장 허용.
--        0040 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림."
--       3단계 결정 28(배정 기준은 구글 청소표) · 29(청소표는 지금처럼 파일로 올린다 — 키핑 부서장이 배정을 끝낸 뒤 1번, 바뀌면 다시)
--
-- 바꾸는 것: private.ops_guard()의 "객실 · 예약 반영" 가지 하나(0032와 견줘 그 가지만 다르다)
--   전: property · roomDays · stayIndex는 프론트(dept = FO)와 SYSTEM OWNER만 저장
--   후: 위에 더해, 키핑 부서장 · 키핑 책임 매니저(개인 계정, dept = HK)는 roomDays의 청소표 칸만 저장할 수 있다
--       · 청소표 칸 = cleanSheet · assign · requests · src.clean · date(문서 이름과 같은 날짜일 때)
--       · 그날 문서가 아직 없으면(예약표보다 청소표를 먼저 올림) 청소표 칸만 든 새 문서를 만들 수 있다
-- 그대로 둔 것
--   · roomDays의 예약 칸(rooms · fix:* · src.reservation · 그 밖의 모든 칸), property(객실 목록 · 객실구분), stayIndex = 계속 프론트 · SYSTEM OWNER만
--   · 키핑 일반 직원 · 키핑 공용 PIN 계정 · 시설 = 계속 거절(공용 계정은 head · lead가 항상 false — 0025 ops_actor)
--   · 프론트(관리 부서 일반 계정 포함)는 지금처럼 roomDays 전체를 저장한다(청소표도 올릴 수 있음)
--   · 업무 · 설정 · 근무 · 인수 규칙(0032와 글자까지 같음)
-- 한계: 서버는 "어느 칸이 바뀌었는가"만 본다. 칸 안의 내용(담당 이름 · 청소 종류 값)이 맞는지는 화면이 청소표 파일에서 읽은 대로다.
-- 화면(js/app.js [청소표 올리기])과 시험 흉내(tools/qa/guard-shim.js)는 같은 PR에서 함께 고친다.
-- 되돌리기: supabase/rollback/0040_clean_sheet_hk_head.down.sql (0032의 ops_guard로 되돌림)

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
                 else dept = td                                 -- 시작·완료·보류·재개·배정 = 받은 부서
                      or (dept = 'FO' and s1 in ('진행 중','완료 대기','완료'))   -- 0032 프론트: 다른 부서가 받은 업무도 시작(재개) · 완료
            end;
      if not ok then
        raise exception '% 부서는 이 업무를 % → %로 바꿀 수 없습니다', dept, s0, s1 using errcode = '42501';
      end if;
    end if;
  end if;

  -- ERR-001 객실 마스터·예약 반영
  if new.col in ('property','roomDays','stayIndex') then
    if dept <> 'FO' then
      -- 0040 청소표 올리기: 키핑 부서장 · 키핑 책임 매니저(개인 계정)는 그날 문서(roomDays)의 "청소표 칸"만 저장한다
      --   청소표 칸 = cleanSheet(청소 종류) · assign(담당) · requests(요청 시간) · src.clean(올린 파일 · 시각) · date(문서 이름과 같은 날짜)
      --   예약 칸(rooms · fix:* · src.reservation 등 그 밖의 모든 칸)이 하나라도 바뀌면 거절. property · stayIndex는 계속 프론트만
      --   공용 PIN 계정은 head · lead가 항상 false라 여기서 걸러진다(누가 올렸는지 남기기 위해 개인 계정만)
      if not (new.col = 'roomDays' and dept = 'HK' and (coalesce(head, false) or lead)) then
        raise exception '객실·예약 정보는 프론트와 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';
      end if;
      -- 견줄 기준(o): 고칠 때 = 고치기 전 문서. 넣을 때 = 같은 날짜 문서가 이미 있으면 그 문서, 없으면 빈 문서.
      --   화면의 "바꾼 칸만 저장"(ops_merge)은 넣기를 먼저 시도하고 이미 있으면 고치기로 넘어간다. 그 넣기 시도에는 보낸 칸만 들어 있으므로
      --   보낸 칸만 기준과 견준다(빠진 칸은 고치기 단계에서 합쳐진 문서 전체로 다시 검사한다). 문서가 정말 없으면 기준이 비어 있어 청소표 칸만 통과한다
      if tg_op = 'UPDATE' then o := old.data;
      else
        select d.data into o from public.ops_docs d where d.col = new.col and d.id = new.id;
        o := coalesce(o, '{}'::jsonb);
      end if;
      for k in select x from (select jsonb_object_keys(new.data) x
                              union select jsonb_object_keys(o) where tg_op = 'UPDATE') s
                where (new.data -> x) is distinct from (o -> x) loop
        if k in ('cleanSheet', 'assign', 'requests') then
          if new.data ? k and jsonb_typeof(new.data -> k) <> 'object' then
            raise exception '청소표 "%" 칸의 형식이 올바르지 않습니다', k using errcode = '42501';
          end if;
        elsif k = 'date' then
          if new.data ->> 'date' is distinct from new.id then
            raise exception '날짜 칸은 문서 날짜(%)와 같아야 합니다', new.id using errcode = '42501';
          end if;
        elsif k = 'src' then
          if jsonb_typeof(new.data -> 'src') is distinct from 'object'
             or ((new.data -> 'src') - 'clean') is distinct from (coalesce(o -> 'src', '{}'::jsonb) - 'clean') then
            raise exception '키핑은 청소표 올린 기록(src.clean)만 바꿀 수 있습니다' using errcode = '42501';
          end if;
        else
          raise exception '키핑 부서장은 청소표 칸(담당 · 청소 종류 · 요청)만 저장할 수 있습니다("%" 칸은 프론트만)', k using errcode = '42501';
        end if;
      end loop;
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
