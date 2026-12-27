-- 0110 「오늘 가능」(당일 불출 가능 수량) 적는 사람 막기 — 대표 결정 560 = A(2026-12-27): 시험 DB 진행 · PR 합치기 승인, 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림
-- 표 · 칸 · 자료 변경 없음. 모음 stock 안의 새 문서(id가 avc · avr · avx · avg로 시작)만 대상 — 예전 린넨실 수 문서(날짜__동)는 그대로. 여러 번 돌려도 같음
--   avc__<동>__<날짜>   그날 적은 창고 수(품목마다 수 · 시각 · 적은 사람)      avr__<동>__<불출 id>  그 불출의 회수(불출 1건 = 1문서)
--   avx__<동>__<번호>   불출로 안 올린 물건의 회수 예정(직접 더한 것)            avg__<동>             보일 품목
-- 1) 넣기 · 고치기: 개인 계정 중 SYSTEM OWNER · 책임 매니저 · 키핑 부서장 · 하우스맨. 키핑은 담당 동만(0061 · 결정 200), 담당 동이 비면 막지 않음(결정 201)
-- 2) 읽기: 바꾸지 않음(같은 지점 직원 모두 — 프론트가 봐야 함, 손님 정보 없음). 지우기: 바꾸지 않음(0009 SYSTEM OWNER만)
-- 3) 동은 문서 안의 값이 아니라 id로 본다(ops_merge의 넣기 단계에는 바뀐 칸만 있음)
-- 방식: 0031과 같은 "모음을 지정한 제한 정책"(restrictive, 기존 허용 정책과 AND). 감사 기록(0039)은 stock에 이미 붙어 있음
-- 되돌리기: supabase/rollback/0110_avail_guard.down.sql

create or replace function private.avail_ok(p_id text)
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor(); p record; b text := split_part(p_id, '__', 2);
begin
  if a is null or a ->> 'kind' <> 'personal' or p_id !~ '^av(g__(main|annex)|c__(main|annex)__\d{4}-\d{2}-\d{2}|[rx]__(main|annex)__[A-Za-z0-9_-]{1,64})$' then return false; end if;
  if coalesce((a ->> 'owner')::boolean, false) then return true; end if;
  select pr.title, pr.home_b into p from public.profiles pr where pr.user_id = auth.uid() and pr.active;
  if not found then return false; end if;
  if a ->> 'dept' = 'HK' then
    return (coalesce((a ->> 'head')::boolean, false) or coalesce((a ->> 'lead')::boolean, false) or btrim(coalesce(p.title, '')) = '하우스맨')
       and (coalesce(p.home_b, '') = '' or p.home_b = b);
  end if;
  return coalesce((a ->> 'lead')::boolean, false);
end $f$;
revoke execute on function private.avail_ok(text) from public, anon;
grant execute on function private.avail_ok(text) to authenticated;

drop policy if exists "ops avail insert" on public.ops_docs;
drop policy if exists "ops avail update" on public.ops_docs;
create policy "ops avail insert" on public.ops_docs as restrictive for insert to authenticated
  with check (case when col = 'stock' and left(id, 2) = 'av' then private.avail_ok(id) else true end);
create policy "ops avail update" on public.ops_docs as restrictive for update to authenticated
  using (case when col = 'stock' and left(id, 2) = 'av' then private.avail_ok(id) else true end)
  with check (case when col = 'stock' and left(id, 2) = 'av' then private.avail_ok(id) else true end);
