-- 0063 인스펙 항목(linenCfg/insp)은 SYSTEM OWNER만 쓴다 — 린넨 기준표(linenCfg/main) 등 나머지 linenCfg 문서는 0031 그대로(OWNER + 키핑 부서장)
-- 근거(CLAUDE.md 2026-12-12):
--   · 대표 결정 216 = 가(원문 약 13:00 UTC "가", Ops 해석): 인스펙 항목은 고정, 고치는 사람 = SYSTEM OWNER만(화면은 키핑 부서장 보기만)
--   · 대표 결정 218 = 가(원문 약 13:05 UTC "218 가"): 서버에서도 OWNER만 — DB 규칙 0063. 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업 · 직전 알림
-- 바꾸는 것: 제한 정책(restrictive) 2개 추가 — 모음 linenCfg · 문서 id 'insp'의 넣기 · 고치기는 OWNER만.
--   0031 정책(linenCfg 전체 = OWNER + 키핑 부서장)과 AND로 걸린다 → insp만 좁아지고 main은 그대로.
--   private.linen_cfg_ok()는 바꾸지 않는다(0042 · 0046이 폐기 확인 · 단가 읽기에 쓰므로)
-- 그대로인 것: 읽기(같은 지점 계정 모두 — 룸메이드 화면이 항목을 읽어야 함) · 지우기(0009 OWNER만) · 0039 감사 기록 · 서버 함수(service_role)
-- 되돌리기: supabase/rollback/0063_insp_owner_only.down.sql
create or replace function private.insp_cfg_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  return a is not null and coalesce((a ->> 'owner')::boolean, false);
end $f$;
revoke execute on function private.insp_cfg_ok() from public, anon;
grant execute on function private.insp_cfg_ok() to authenticated;

drop policy if exists "ops insp cfg insert" on public.ops_docs;
drop policy if exists "ops insp cfg update" on public.ops_docs;
create policy "ops insp cfg insert" on public.ops_docs as restrictive for insert to authenticated
  with check (col <> 'linenCfg' or id <> 'insp' or (select private.insp_cfg_ok()));
create policy "ops insp cfg update" on public.ops_docs as restrictive for update to authenticated
  using (col <> 'linenCfg' or id <> 'insp' or (select private.insp_cfg_ok()))
  with check (col <> 'linenCfg' or id <> 'insp' or (select private.insp_cfg_ok()));
