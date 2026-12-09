-- 0048 업무 감사 기록(biz_audit) 보는 사람 다시 정함 — 0039 private.audit_viewer()만 바꾼다(작게)
-- 근거: 대표 지시(2026-12-09 약 09:35 KST, Ops 2기 전달) 원문 "감사 로그 보는사람은 책임매니저 오너 , 프론트 부서장은 전체확인가능 키핑 시설은 자기 껏만 확인 가능 하게"
--   결정 31(OWNER · 책임 매니저 = 전체, 부서장 = 자기 부서)을 바꿈:
--   · 이 지점 전체 = OWNER · 책임 매니저 · **프론트 부서장**
--   · 키핑 · 시설 부서장 = 자기 부서 기록만(지금과 같음)
--   Ops 해석(다르면 대표 정정): 관리 부서장은 지금처럼 자기 부서만 · 계정 동작 기록(audit_logs)은 지금처럼 OWNER만 ·
--   되돌리기 권한(결정 35: 본인 + 그 부서 부서장 + OWNER)은 그대로 — 프론트 부서장은 다른 부서 기록을 볼 수 있어도 되돌리지는 못한다(audit_get_for_undo 그대로)
-- 주의: 0025 ops_actor는 OWNER가 아닌 관리 부서 계정을 dept = 'FO'로 돌려준다. 그래서 '프론트 부서장'은 실제 소속(dept_id의 부서 코드 = FO)으로 판정한다.
--   → 관리 부서장은 지금(0039)과 같은 범위(서버가 보는 dept = FO 기록)이고 전체는 아니다.
-- 일반 직원 · 공용 PIN 계정은 지금처럼 거절. 쓰는 곳 = public.audit_list 하나(0039). 되돌리기 · 내 기록(0047)은 이 함수를 쓰지 않는다
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 책임 매니저 · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)) then
    raise exception '감사 기록은 OWNER · 책임 매니저 · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'lead')::boolean, false)
                                        or (coalesce((a ->> 'head')::boolean, false) and a ->> 'dept' = 'FO'   -- 0048 프론트 부서장 = 전체
                                            and exists (select 1 from public.departments dp where dp.id::text = a ->> 'dept_id' and dp.code = 'FO')),   -- 실제 소속이 프론트일 때만(관리 부서장은 서버에서 dept = FO로 보이므로 0025 · 따로 막음)
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;
