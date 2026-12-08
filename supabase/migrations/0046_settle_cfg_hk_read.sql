-- 0046 정산 기준값(settle_config) 읽기에 키핑 부서장 더함 + 세탁 단가 읽기 + 키핑 부서장 청소 특이사항(결정 64 = E)
-- 0042 범위를 번호 순서 때문에 나눔(Ops 2기 2026-12-08 "가"): 0043이 settle_config 읽기 정책을 다시 만들므로, 그 위에 얹는 이 규칙은 0043 · 0044 뒤 번호여야
--   마이그레이션을 처음부터 번호순으로 올려도 같은 결과가 된다. 승인 범위 = 0042와 같음(결정 66은 0042 범위 — 시험 DB 진행 · PR 합치기, 운영 적용은 합친 뒤 백업 · 적용 직전 대표 알림).
-- 근거: 결정 52(세탁 단가 = 키핑 부서장 + 상세 등급) · 66(키핑 부서장은 청소 단가 읽기만) · 82(0043 정산 볼 사람)
-- 앞 규칙: 0042(private.linen_laundry_ok · private.linen_cfg_ok(0031) · laundry_prices 키) · 0043(이 정책의 바탕)
--   | 키 | 0043 | 0046 |
--   | tolerance · clean_prices · clean_vendor | 결과 등급 | 결과 등급 + 키핑 부서장(읽기만) |
--   | laundry_prices(0042 새 키) | (결과 등급) | 상세 등급 + 키핑 부서장 |
--   | expedia_rate | 상세 등급 | 상세 등급(그대로) |
-- 청소 특이사항(결정 64 = E, docs/키핑정산-더티룸-설계.md 2-3 ②): 키핑 부서장(개인 계정)은 kind = clean 특이사항을 읽고 남긴다.
--   settle_kind_ok는 settle_runs · files도 쓰므로 거기에 넣지 않고(정산 실행 저장이 열림, 2-3 ③ 위반) 특이사항 정책만 따로 판정. 처리 표시(update)는 넓히지 않음.
--   조각 = 0039 · 0043 작업 세션(나이트 오딧 2차)이 0043 위에서 만들어 넘김(Ops 2기 지시 2026-12-08).
-- 고치기 정책은 바꾸지 않는다(청소 키 = 상세 등급 · laundry_prices = 상세 + 키핑 부서장(0042) · 그 밖 = 관리 등급).
-- 손님 정보 없음. 감사 기록: settle_config는 0039가 이미 붙임(이 규칙은 정책만 바꿈).
-- 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0046_settle_cfg_hk_read.down.sql(0043 읽기로) — 0042를 되돌릴 때는 이것을 먼저.

drop policy if exists "settle config read" on public.settle_config;
create policy "settle config read" on public.settle_config for select to authenticated
  using (branch_id = (select private.fb_branch())
    and case when key = 'expedia_rate' then (select private.settle_detail_ok())
             when key = 'laundry_prices' then (select private.linen_laundry_ok())
             else (select private.settle_result_ok()) or coalesce((select private.linen_cfg_ok()), false) end);

-- 청소 특이사항: 키핑 부서장 읽기 · 남기기(결정 64 = E) ------------------------------------------
create or replace function private.settle_hk_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare a jsonb := private.ops_actor();
begin
  return a is not null and a ->> 'kind' = 'personal' and a ->> 'dept' = 'HK' and coalesce((a ->> 'head')::boolean, false);
end $f$;
revoke execute on function private.settle_hk_ok() from public, anon;
grant execute on function private.settle_hk_ok() to authenticated;
drop policy if exists "settle issues read" on public.settle_issues;
drop policy if exists "settle issues insert" on public.settle_issues;
create policy "settle issues read" on public.settle_issues for select to authenticated
  using (branch_id = (select private.fb_branch()) and (private.settle_kind_ok(kind) or (kind = 'clean' and (select private.settle_hk_ok()))));
create policy "settle issues insert" on public.settle_issues for insert to authenticated
  with check (branch_id = (select private.fb_branch()) and (private.settle_kind_ok(kind) or (kind = 'clean' and (select private.settle_hk_ok()))));
-- "settle issues update"는 0036 그대로(처리 표시는 넓히지 않음) · 특이사항 이력 읽기는 "그 특이사항을 볼 수 있으면"이라 저절로 따라옴
