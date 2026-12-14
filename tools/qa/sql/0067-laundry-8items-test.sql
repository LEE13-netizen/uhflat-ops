-- 0067 시험 DB(uhc-ops-staging) 시험 — 세탁 단가 · 세탁 대조 8품목. 기존 시험 계정(hk.admin · hk02)의 등급을 묶음 안에서 잠시 고정하고,
-- 끝에서 일부러 오류를 내어 모두 되돌린다(결과는 그 오류 글). 단가 · 수량은 지어낸 값.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare
  out text := ''; fails int := 0; ok boolean; r record; hk uuid; hkh uuid; hkdept uuid;
begin
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  if hk is null or hkh is null then raise exception '시험 계정이 없습니다'; end if;
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;

  perform pg_temp.who(hkh);
  -- ① 8품목 단가 판 저장
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'laundry_prices',
    '{"hist":[{"from":"2026-11-01","prices":{"large":100,"small":50,"bed":300}},{"from":"2026-12-01","prices":{"large":100,"small":50,"mq":300,"tq":300,"ms":200,"ts":200,"pc":80,"dc":400}}]}')
    on conflict (branch_id, key) do update set value = excluded.value;
  out := out || E'\n[PASS] ① 8품목 단가 판 저장(예전 3품목 판과 함께)';
  -- ② 모르는 품목 키는 거절
  begin
    update public.settle_config set value = '{"hist":[{"from":"2026-12-01","prices":{"large":1,"xx":1}}]}' where key = 'laundry_prices' and branch_id = 'SEOCHO';
    ok := false;
  exception when others then ok := true; end;
  out := out || format(E'\n[%s] ② 모르는 품목 키(xx) 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- ③ 8품목 세탁 판: 서버가 금액 · 차이 계산(업체가 비운 품목은 비교 안 함)
  --    우리 = 바스 40 · 페이스 30 · 퀸 4 · 싱글 2 · 싱글 토퍼 2 · 베개 2 → 4000 + 1500 + 1200 + 400 + 400 + 160 = 7660
  insert into public.linen_laundry (period, b, ops, vendor) values ('2026-12-05', 'all',
    '{"large":40,"small":30,"mq":4,"tq":0,"ms":2,"ts":2,"pc":2,"dc":0}', '{"large":38,"small":30,"mq":5,"pc":null}');
  select * into r from public.linen_laundry where period = '2026-12-05' and b = 'all' order by rev desc limit 1;
  ok := r.ops_amt = 7660 and r.diff_qty = '{"large":-2,"small":0,"mq":1}'::jsonb and r.diff_amt = (38*100 + 30*50 + 5*300) - (40*100 + 30*50 + 4*300);
  out := out || format(E'\n[%s] ③ 8품목 판: 금액 %s · 차이 %s · 차이 금액 %s', case when ok then 'PASS' else 'FAIL' end, r.ops_amt, r.diff_qty, r.diff_amt); if not ok then fails := fails + 1; end if;
  -- ④ 예전 3품목 판(11월 단가) — 침구 세트(bed)도 그대로 계산
  insert into public.linen_laundry (period, b, ops, vendor) values ('2026-11-20', 'all', '{"large":40,"small":40,"bed":20}', '{"large":38,"small":40,"bed":null}');
  select * into r from public.linen_laundry where period = '2026-11-20' and b = 'all' order by rev desc limit 1;
  ok := r.ops_amt = 12000 and r.diff_amt = -200 and r.diff_qty = '{"large":-2,"small":0}'::jsonb;
  out := out || format(E'\n[%s] ④ 예전 3품목 판 그대로: 금액 %s · 차이 %s %s', case when ok then 'PASS' else 'FAIL' end, r.ops_amt, r.diff_amt, r.diff_qty); if not ok then fails := fails + 1; end if;
  -- ⑤ 권한 그대로: 키핑 일반은 세탁 판 저장 거절
  perform pg_temp.who(hk);
  begin insert into public.linen_laundry (period, b, ops) values ('2026-12-06', 'all', '{"large":1}'); ok := false; exception when others then ok := true; end;
  out := out || format(E'\n[%s] ⑤ 키핑 일반 세탁 판 저장 거절(0042 그대로)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(null);
  raise exception '시험 끝(일부러 되돌림) — FAIL % %', fails, out;
end $t$;
