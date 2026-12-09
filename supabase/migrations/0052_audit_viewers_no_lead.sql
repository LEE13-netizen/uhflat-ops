-- 0052 업무 감사 기록(biz_audit) 보는 사람에서 책임 매니저 제외 — 0048 private.audit_viewer()만 바꾼다(작게)
-- 근거: 대표 변경(2026-12-09, Ops 2기 전달) 원문 "감사로그는 프론트 부서장 + 시스템 오너만" · "부서장과 오너만 인데 로그 기록이 현재 코드로 남아 업무 내용으로 남아야하는데"
--   Ops 해석(CLAUDE.md 2026-12-09, 대표 결정 아님 — 두 원문이 "프론트 부서장"과 "부서장"으로 다름, 다르면 대표 정정):
--   · 보는 사람 = OWNER + 부서장. 프론트 부서장 = 이 지점 전체, 키핑 · 시설 · 관리 부서장 = 자기 부서(0048 그대로)
--   · **책임 매니저는 뺀다**: 책임 매니저 자격만으로는 못 본다. 책임 매니저이면서 부서장인 계정은 부서장 범위로 본다(Ops 판단)
-- 그대로인 것: 되돌리기 권한(결정 35: 본인 + 그 부서 부서장 + OWNER — audit_get_for_undo), 내 최근 기록(0047 audit_mine — 책임 매니저도 본인이 누른 것은 되돌림),
--   계정 동작 기록(audit_logs = OWNER만), 일반 직원 · 공용 PIN 계정 거절. 쓰는 곳 = public.audit_list 하나(0039)
-- 주의(0048과 같음): 0025 ops_actor는 OWNER가 아닌 관리 부서 계정을 dept = 'FO'로 돌려준다 → '프론트 부서장'은 실제 소속(dept_id의 부서 코드 = FO)으로 판정
create or replace function private.audit_viewer()
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null or a ->> 'kind' <> 'personal' then
    raise exception '감사 기록은 개인 계정(OWNER · 부서장)만 볼 수 있습니다' using errcode = '42501';
  end if;
  if not (coalesce((a ->> 'owner')::boolean, false) or coalesce((a ->> 'head')::boolean, false)) then   -- 0052 책임 매니저(lead)만으로는 못 봄
    raise exception '감사 기록은 OWNER · 부서장만 볼 수 있습니다' using errcode = '42501';
  end if;
  return a || jsonb_build_object('all', coalesce((a ->> 'owner')::boolean, false)
                                        or (coalesce((a ->> 'head')::boolean, false) and a ->> 'dept' = 'FO'   -- 프론트 부서장 = 전체(0048)
                                            and exists (select 1 from public.departments dp where dp.id::text = a ->> 'dept_id' and dp.code = 'FO')),   -- 실제 소속이 프론트일 때만(관리 부서장 제외, 0025)
                                 'branch', private.fb_branch());
end $f$;
revoke execute on function private.audit_viewer() from public, anon;
grant execute on function private.audit_viewer() to authenticated;
