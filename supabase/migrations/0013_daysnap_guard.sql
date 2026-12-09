-- 하루 마감 스냅샷(daySnap)도 추가만: 고치기는 SYSTEM OWNER만(지우기는 0009에서 이미 manualStays 외 SYSTEM OWNER만).
-- 0011 규칙에 daySnap을 더한다(같은 정책 이름을 다시 만든다).
drop policy if exists "ops guard history update" on public.ops_docs;
create policy "ops guard history update" on public.ops_docs as restrictive for update to authenticated
  using (col not in ('taskEvents', 'handoffs', 'handovers', 'duty', 'daySnap') or (select private.fb_owner()));
