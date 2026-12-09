-- 0031 린넨 기준표(linenCfg) 고치기: SYSTEM OWNER + 키핑 부서장만
-- 근거: CLAUDE.md 3단계 "(2026-12-07 대표 승인) DB 규칙 0031 = 린넨 기준표 수정 OWNER + 키핑 부서장"
-- 설계: docs/린넨-재고-설계.md 3-1(기준표) · 3-10(저장 구조: ops_docs의 모음 linenCfg, 지점마다 한 문서)
-- 화면은 아직 없다(3단계 "린넨 투입 자동 기록" 묶음에서 만든다). 규칙을 먼저 둔다 — 지금은 linenCfg 문서가 없어 기존 동작에 영향 없음
--
-- 바꾸는 것(모음 linenCfg만. 다른 모음은 그대로)
-- 1) 넣기 · 고치기: SYSTEM OWNER + 키핑 부서장
--    키핑 부서장 = 개인 계정 · dept_admin · 실제 소속 부서 코드 HK
--    → 책임 매니저 · 매니저(일반) · 다른 부서 부서장 · 공용 부서 계정(키핑 공용 포함)은 안 됨
-- 2) 읽기: 바꾸지 않음(같은 지점 계정 모두). 청소 완료 때 인실별 기본 수량을 모든 키핑 직원 화면이 읽어야 한다. 손님 정보 없음
-- 3) 지우기: 바꾸지 않음. 0009 "ops guard delete"가 이미 SYSTEM OWNER만 허용
-- 4) 마지막으로 고친 계정: 0018 ops_guard가 모든 모음에서 updated_by를 로그인 계정으로 채운다(그대로)
-- 넣지 않은 것: 고친 이력(전 값 보관) · 린넨실 수량(stock) 키핑 전용 · linenLog/linenOrders 규칙 — 린넨 화면을 만들 때 따로 정한다
-- 방식: 0016 · 0019 · 0024 · 0027과 같은 "모음을 지정한 제한 정책"(restrictive). 기존 허용 정책과 AND로 걸린다
-- 되돌리기: supabase/rollback/0031_linen_cfg_guard.down.sql

create or replace function private.linen_cfg_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare
  a jsonb := private.ops_actor();
begin
  if a is null then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) then return true; end if;
  return a ->> 'kind' = 'personal' and coalesce((a ->> 'head')::boolean, false)
     and exists (select 1 from public.departments d where d.id::text = a ->> 'dept_id' and d.code = 'HK');
end $f$;
revoke execute on function private.linen_cfg_ok() from public, anon;
grant execute on function private.linen_cfg_ok() to authenticated;

drop policy if exists "ops linencfg insert" on public.ops_docs;
drop policy if exists "ops linencfg update" on public.ops_docs;
create policy "ops linencfg insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col <> 'linenCfg' or (select private.linen_cfg_ok()));
create policy "ops linencfg update" on public.ops_docs as restrictive for update to authenticated
  using (col <> 'linenCfg' or (select private.linen_cfg_ok()))
  with check (col <> 'linenCfg' or (select private.linen_cfg_ok()));
