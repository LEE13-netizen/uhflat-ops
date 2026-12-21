-- 0093 운영 제외 객실 — 프론트 부서장도 등록 · 해제
-- 근거: CLAUDE.md 6단계 결정 410(2026-12-21 대표, Ops 11기 채팅 원문 "410 가" — 앞선 지시 원문 "운영제외 객실은 프론트 부서장도 가능하게 해야함").
--       물은 것(Ops 문구): "「운영 제외 객실」을 프론트 부서장도 등록 · 해제하게 DB 규칙 0093을 만들까요? 가(권장): 만듭니다 — 서버 검사에
--       '운영 제외 칸은 프론트 부서장(개인 계정)도 됨' 한 줄(템플릿과 같은 방식, 표 변경 없음), 공용 PIN은 그대로 막힘, 감사 기록 남음.
--       시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 직전 알림 / 나: 만들지 않음"
--
-- 바꾸는 것: private.ops_guard()의 설정(settings) 갈래 두 곳 — 나머지는 0032와 글자까지 같다
--   1) 바꿀 수 있는 칸 목록에 excl(운영 제외 객실)을 더한다: 프론트 부서장 + 개인 계정만(공용 PIN 계정 · 책임 매니저만인 계정 · 다른 부서 부서장은 계속 거절)
--   2) excl이 바뀌면 모양 검사: 객체(방 → {b, no, why, by, uid, at}) 또는 null만
-- 그대로 둔 것: 표 구조 · 다른 설정 칸(OWNER만) · bothB · tpl · 업무 · 객실 · 근무 규칙 · 감사 기록(0039 트리거가 settings 변경을 그대로 남김)
-- 화면(js/app.js exclOk)과 시험 흉내(tools/qa/guard-shim.js)는 같은 PR 묶음의 화면 PR에서 고친다
-- 되돌리기: supabase/rollback/0093_excl_fohead.down.sql (0032의 ops_guard로 되돌림). 여러 번 돌려도 같다.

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
      elsif k = 'excl' and head and dept = 'FO' and a ->> 'kind' = 'personal' then null;   -- 0093 결정 410: 운영 제외 객실 = 프론트 부서장(개인 계정)도
      else raise exception '설정 "%" 칸은 SYSTEM OWNER만 바꿀 수 있습니다', k using errcode = '42501';
      end if;
    end loop;
    if (new.data -> 'excl') is distinct from (o -> 'excl') and new.data ? 'excl' and jsonb_typeof(new.data -> 'excl') not in ('object', 'null') then
      raise exception '운영 제외 객실 형식이 올바르지 않습니다' using errcode = '42501';   -- 0093: 모양 검사(OWNER는 위에서 이미 통과)
    end if;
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
