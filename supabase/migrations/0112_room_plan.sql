-- 0112 「객실 구조」(도면 자료 · 호수별 침대 배치) 고치는 사람 막기 — 대표 지시 2026-12-28("전체 구현해줘 ops에"). 시험 · 운영 적용은 아직 승인 전: PR 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 표 · 칸 · 기존 자료 변경 없음. 모음 roomPlan(새 모음)만 대상 — 다른 모음은 그대로. 여러 번 돌려도 같음
--   roomPlan/on                   자료가 있다는 작은 표식(이것만 먼저 읽음)
--   roomPlan/main                 도면 자료(구조 타입 · 라인 배치 · 판매 타입별 침대). 도면이라 공개 저장소에 두지 않는다
--   roomPlan/main-101 · annex-101 그 호수의 침대 · 가구 배치(객실 id와 같은 열쇠)
-- 1) 넣기 · 고치기
--    on · main = SYSTEM OWNER만
--    호수 문서 = SYSTEM OWNER · 키핑 부서장(0031 private.linen_cfg_ok와 같은 사람 — 침대 구성이 린넨 기준과 이어짐)
--    그 밖의 id는 아무도 넣지 못한다
-- 2) 읽기: 바꾸지 않음(같은 지점 직원 모두 — 룸메이드 · 시설 · 프론트가 봐야 함). 손님 정보 · 객실 상태 · 타 운영사 표시 없음
-- 3) 지우기: 바꾸지 않음(0009 SYSTEM OWNER만)
-- 4) 감사 기록(0039): 모음 등록(담당 키핑). 판 보관 없음 — 바뀌기 전/후는 감사 기록에 남는다
-- 방식: 0031 · 0110과 같은 "모음을 지정한 제한 정책"(restrictive, 기존 허용 정책과 AND)
-- 되돌리기: supabase/rollback/0112_room_plan.down.sql

create or replace function private.room_plan_ok(p_id text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if p_id in ('on', 'main') then return coalesce((a ->> 'owner')::boolean, false); end if;
  if p_id !~ '^(main|annex)-\d{3,4}$' then return false; end if;
  return coalesce((select private.linen_cfg_ok()), false);
end $f$;
revoke execute on function private.room_plan_ok(text) from public, anon;
grant execute on function private.room_plan_ok(text) to authenticated;

drop policy if exists "ops roomplan insert" on public.ops_docs;
drop policy if exists "ops roomplan update" on public.ops_docs;
create policy "ops roomplan insert" on public.ops_docs as restrictive for insert to authenticated
  with check (case when col = 'roomPlan' then private.room_plan_ok(id) else true end);
create policy "ops roomplan update" on public.ops_docs as restrictive for update to authenticated
  using (case when col = 'roomPlan' then private.room_plan_ok(id) else true end)
  with check (case when col = 'roomPlan' then private.room_plan_ok(id) else true end);

select private.audit_col('roomPlan', '객실 구조', array['HK']);
