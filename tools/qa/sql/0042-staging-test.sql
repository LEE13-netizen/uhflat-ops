-- 0042 · 0046 시험 DB(uhc-ops-staging) 직급별 시험 — 기존 시험 계정(fo01 · mn01 · hk02 · hk.admin)의 등급을 묶음 안에서 잠시 고정하고,
-- 끝에서 일부러 오류를 내어 모두 되돌린다(결과는 그 오류 글). 2026-12-09 시험 DB 적용 뒤 15/15 통과. 업체 이름 · 단가는 지어낸 값.
-- 로컬 PostgreSQL용(가짜 계정)은 0042-linen-grade-test.sql.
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
  out text := ''; fails int := 0; ok boolean; n int; m int; d1 uuid; r record;
  fo uuid; mn uuid; hk uuid; hkh uuid; fodept uuid; hkdept uuid;
begin
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  if fo is null or mn is null or hk is null or hkh is null then raise exception '시험 계정이 없습니다'; end if;
  select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = fodept, role = 'staff', lead = true, active = true where user_id = mn;       -- 프론트 책임 매니저로 잠시
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_vendor', '"시험업체0042"'), ('SEOCHO', 'expedia_rate', '82'), ('SEOCHO', 'tolerance', '0')
    on conflict (branch_id, key) do update set value = excluded.value;
  insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-05', 'daily', '시험0042 일일', '2026-12'), ('SEOCHO', '2026-12-05', 'clean', '시험0042 청소', '2026-12');

  -- ① 키핑 일반: 폐기 기입(작성자 서버) · 확인 거절 · 고치기 · 지우기 막힘 · 긴 숫자 거절
  perform pg_temp.who(hk);
  insert into public.linen_log (b, kind, item, qty, why, room) values ('main', 'discard', 'large', 2, 'torn', '1203') returning id into d1;
  select by_uid = hk and by_dept = 'HK' and branch_id = 'SEOCHO' into ok from public.linen_log where id = d1;
  out := out || format(E'\n[%s] ① 키핑 일반 폐기 기입 · 작성자 서버', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); ok := false; exception when others then ok := true; end;
  out := out || format(E'\n[%s] ① 키핑 일반 확인 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin update public.linen_log set qty = 9 where id = d1; get diagnostics n = row_count; ok := n = 0; exception when insufficient_privilege then ok := true; end;
  out := out || format(E'\n[%s] ① 고치기 막힘(추가만)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin delete from public.linen_log where id = d1; get diagnostics n = row_count; ok := n = 0; exception when insufficient_privilege then ok := true; end;
  out := out || format(E'\n[%s] ① 지우기 막힘(추가만)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_log (b, kind, item, qty, why, note) values ('main', 'discard', 'small', 1, 'stain', '010-1234-5678'); ok := false; exception when others then ok := true; end;
  out := out || format(E'\n[%s] ① 사유 긴 숫자 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- ② 프론트 일반: 읽기 0 · 확인 거절
  perform pg_temp.who(fo);
  select count(*) into n from public.linen_log;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); ok := false; exception when others then ok := true; end;
  ok := ok and n = 0; out := out || format(E'\n[%s] ② 프론트 일반 읽기 %s · 확인 거절', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  -- ③ 프론트 책임 매니저: 확인 · 중복 확인 거절(결정 54 · 57)
  perform pg_temp.who(mn);
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); ok := true; exception when others then ok := false; out := out || ' ' || sqlerrm; end;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); ok := false; exception when others then null; end;
  out := out || format(E'\n[%s] ③ 프론트 책임 확인 · 중복 확인 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- ④ 키핑 부서장: 세탁 단가 저장 · 세탁 판 서버 계산 · 기준값 읽기(0046) · 업체 이름 고치기 0 · 청소 특이사항(결정 64 = E)
  perform pg_temp.who(hkh);
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'laundry_prices', '{"hist":[{"from":"2026-12-01","prices":{"large":100,"small":50,"bed":300}}]}')
    on conflict (branch_id, key) do update set value = excluded.value;
  insert into public.linen_laundry (period, b, ops, vendor) values ('2026-12-05', 'main', '{"large":40,"small":40,"bed":20}', '{"large":38,"small":40,"bed":null}');
  select * into r from public.linen_laundry where period = '2026-12-05' and b = 'main' order by rev desc limit 1;
  ok := r.ops_amt = 12000 and r.diff_amt = -200 and r.diff_qty = '{"large":-2,"small":0}'::jsonb;
  out := out || format(E'\n[%s] ④ 부서장 세탁 단가 · 판: 금액 %s · 차이 %s %s', case when ok then 'PASS' else 'FAIL' end, r.ops_amt, r.diff_amt, r.diff_qty); if not ok then fails := fails + 1; end if;
  select count(*) filter (where key in ('tolerance','clean_vendor','laundry_prices')), count(*) filter (where key = 'expedia_rate') into n, m from public.settle_config;
  ok := n = 3 and m = 0; out := out || format(E'\n[%s] ④ 부서장 기준값 읽기 %s · 수수료율 %s', case when ok then 'PASS' else 'FAIL' end, n, m); if not ok then fails := fails + 1; end if;
  update public.settle_config set value = '"x"' where key = 'clean_vendor'; get diagnostics n = row_count;
  ok := n = 0; out := out || format(E'\n[%s] ④ 부서장 업체 이름 고치기 %s행', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  select count(*) filter (where kind = 'clean'), count(*) filter (where kind <> 'clean') into n, m from public.settle_issues where cause like '시험0042%';
  insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-06', 'clean', '시험0042 부서장', '2026-12');
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-06', 'daily', '시험0042 x', '2026-12'); ok := false; exception when others then ok := true; end;
  ok := ok and n = 1 and m = 0 and not private.settle_kind_ok('clean');
  out := out || format(E'\n[%s] ④ 부서장 청소 특이사항 읽기 %s · 일일 %s · 남기기 · 일일 거절 · 정산 실행 안 열림', case when ok then 'PASS' else 'FAIL' end, n, m); if not ok then fails := fails + 1; end if;
  update public.settle_issues set status = '처리' where cause like '시험0042%'; get diagnostics n = row_count;
  ok := n = 0; out := out || format(E'\n[%s] ④ 부서장 처리 표시 %s행', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  -- ⑤ 키핑 일반 · 프론트 일반
  perform pg_temp.who(hk);
  select count(*) into n from public.linen_laundry; select count(*) into m from public.settle_issues where cause like '시험0042%';
  begin insert into public.linen_laundry (period, b, ops) values ('2026-12-06', 'main', '{}'); ok := false; exception when others then ok := true; end;
  ok := ok and n = 0 and m = 0; out := out || format(E'\n[%s] ⑤ 키핑 일반 세탁 판 %s · 특이사항 %s · 저장 거절', case when ok then 'PASS' else 'FAIL' end, n, m); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  select count(*) filter (where key = 'laundry_prices'), count(*) filter (where key = 'clean_vendor') into n, m from public.settle_config;
  ok := n = 0 and m = 1; out := out || format(E'\n[%s] ⑤ 프론트 일반 세탁 단가 %s · 업체 이름 %s(0043 그대로)', case when ok then 'PASS' else 'FAIL' end, n, m); if not ok then fails := fails + 1; end if;
  -- ⑥ 감사 기록(0039)
  perform pg_temp.who(null);
  select count(*) into n from private.biz_audit where tbl = 'public.linen_log' and at > now() - interval '5 minutes';
  select count(*) into m from private.biz_audit where tbl = 'public.linen_laundry' and at > now() - interval '5 minutes';
  ok := n >= 2 and m >= 1; out := out || format(E'\n[%s] ⑥ 감사 기록 린넨 장부 %s줄 · 세탁 대조 %s줄', case when ok then 'PASS' else 'FAIL' end, n, m); if not ok then fails := fails + 1; end if;
  raise exception '시험 끝(일부러 되돌림) — FAIL % %', fails, out;
end $t$;
