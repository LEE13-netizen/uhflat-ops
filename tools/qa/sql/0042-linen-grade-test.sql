-- 0042 린넨 장부 · 세탁 대조 · 단가 키 — 직급별 허용 · 거절 시험
-- **로컬 PostgreSQL 전용**(Supabase 흉내 위에 supabase/migrations 전부 + 0042를 올린 DB). 가짜 계정을 만들고 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 시험 DB(uhc-ops-staging)에서는 이 파일을 쓰지 않는다 — auth.users에 가짜 계정을 넣기 때문. 시험 DB용은 0036 시험처럼 기존 시험 계정으로 0042 적용 때 따로 만든다.
-- (0046 읽기 정책도 함께 확인 — 번호순으로 모두 올린 DB)
-- 확인: 폐기 기입(키핑 개인만) · 확인/돌려보냄(키핑 부서장 · OWNER · 프론트 책임 매니저만, 키핑 책임 매니저 · 일반은 거절) · 중복 확인 거절
--       · 취소(본인 확인 전 · 부서장) · 취소의 취소 거절 · 읽기(키핑 일반은 내 것만, 시설 0) · 고치기 · 지우기 없음(추가만)
--       · 세탁 판(서버가 판 번호 · 단가 · 금액 · 차이) · 세탁 단가 쓰기(키핑 부서장 · 상세) · 청소 단가(키핑 부서장 읽기만, 쓰기 거절) · 긴 숫자 거절
do $t$
declare
  out text := ''; fails int := 0;
  hk uuid := (select id from public.departments where code = 'HK' and branch_id = 'SEOCHO');
  fo uuid := (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO');
  fm uuid := (select id from public.departments where code = 'FM' and branch_id = 'SEOCHO');
  u_owner uuid := gen_random_uuid(); u_hkh uuid := gen_random_uuid(); u_hkl uuid := gen_random_uuid(); u_hk1 uuid := gen_random_uuid(); u_hk2 uuid := gen_random_uuid();
  u_fol uuid := gen_random_uuid(); u_fo uuid := gen_random_uuid(); u_fm uuid := gen_random_uuid();
  d1 uuid; d2 uuid; d3 uuid; ok1 uuid; n int; d_n int; ok boolean; r record;
begin
  -- 가짜 계정
  insert into auth.users (id) select unnest(array[u_owner, u_hkh, u_hkl, u_hk1, u_hk2, u_fol, u_fo, u_fm]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (u_owner, 't.owner', 't.owner@x', '시험오너', fo, 'super_admin', false, false),
    (u_hkh, 't.hkh', 't.hkh@x', '키핑부서장', hk, 'dept_admin', false, false),
    (u_hkl, 't.hkl', 't.hkl@x', '키핑책임', hk, 'staff', true, false),
    (u_hk1, 't.hk1', 't.hk1@x', '룸메이드1', hk, 'staff', false, false),
    (u_hk2, 't.hk2', 't.hk2@x', '룸메이드2', hk, 'staff', false, false),
    (u_fol, 't.fol', 't.fol@x', '프론트책임', fo, 'staff', true, false),
    (u_fo, 't.fo', 't.fo@x', '프론트일반', fo, 'staff', false, false),
    (u_fm, 't.fm', 't.fm@x', '시설일반', fm, 'staff', false, false);


  -- ① 룸메이드1: 폐기 2건 기입(지점 · 작성자 · 시각은 서버가 채움 — 화면이 보낸 가짜 값 무시)
  perform set_config('request.jwt.claim.sub', u_hk1::text, true); execute 'set local role authenticated';
  insert into public.linen_log (branch_id, b, kind, item, qty, why, room, by_uid, by_name) values ('ZZZ', 'main', 'discard', 'large', 2, 'torn', '1203', u_owner, '가짜') returning id into d1;
  insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'small', 1, 'stain') returning id into d2;
  select * into r from public.linen_log where id = d1;
  ok := r.branch_id = 'SEOCHO' and r.by_uid = u_hk1 and r.by_name = '룸메이드1' and r.by_dept = 'HK';
  out := out || format(E'\n[%s] ① 키핑 일반: 폐기 기입 · 지점 · 작성자는 서버가 채움(%s · %s)', case when ok then 'PASS' else 'FAIL' end, r.branch_id, r.by_name); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); out := out || E'\n[FAIL] ② 키핑 일반이 확인함'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ② 키핑 일반은 확인 거절'; end;
  begin update public.linen_log set qty = 9 where id = d1; get diagnostics n = row_count;
    ok := n = 0; out := out || format(E'\n[%s] ③ 고치기 0행(추가만)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when others then out := out || E'\n[PASS] ③ 고치기 거절(추가만)'; end;
  begin delete from public.linen_log where id = d1; get diagnostics n = row_count;
    ok := n = 0; out := out || format(E'\n[%s] ③ 지우기 0행(추가만)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when others then out := out || E'\n[PASS] ③ 지우기 거절(추가만)'; end;
  begin insert into public.linen_log (b, kind, item, qty, why, note) values ('main', 'discard', 'large', 1, 'dirty', '010-1234-5678'); out := out || E'\n[FAIL] ④ 사유에 전화번호가 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ④ 사유 칸 긴 숫자(전화) 거절'; end;
  reset role;

  -- ⑤ 룸메이드2: 남의 기록은 안 보이고 내 것만
  perform set_config('request.jwt.claim.sub', u_hk2::text, true); execute 'set local role authenticated';
  insert into public.linen_log (b, kind, item, qty, why) values ('annex', 'discard', 'cover_p', 1, 'foreign') returning id into d3;
  select count(*) into n from public.linen_log;
  ok := n = 1; out := out || format(E'\n[%s] ⑤ 키핑 일반은 내 기록만 봄(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;

  -- ⑥ 키핑 책임 매니저: 전체를 보지만 확인은 못 함
  perform set_config('request.jwt.claim.sub', u_hkl::text, true); execute 'set local role authenticated';
  select count(*) into n from public.linen_log;
  ok := n = 3; out := out || format(E'\n[%s] ⑥ 키핑 책임: 전체 %s줄 봄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); out := out || E'\n[FAIL] ⑥ 키핑 책임이 확인함'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑥ 키핑 책임은 확인 거절(결정 54 · 57 범위 밖)'; end;
  reset role;

  -- ⑦ 프론트 책임 매니저: 확인 가능 · 같은 기록 두 번 확인은 거절 · 돌려보낼 때 사유 필수
  perform set_config('request.jwt.claim.sub', u_fol::text, true); execute 'set local role authenticated';
  insert into public.linen_log (b, kind, ref) values ('zz', 'ok', d1) returning id into ok1;
  select b into r from public.linen_log where id = ok1;
  ok := r.b = 'main'; out := out || format(E'\n[%s] ⑦ 프론트 책임: 확인 · 동은 가리키는 기록에서(%s)', case when ok then 'PASS' else 'FAIL' end, r.b); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1); out := out || E'\n[FAIL] ⑦ 같은 기록을 두 번 확인함'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑦ 같은 기록 두 번 확인 거절'; end;
  begin insert into public.linen_log (b, kind, ref) values ('main', 'back', d2); out := out || E'\n[FAIL] ⑦ 사유 없이 돌려보냄'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑦ 사유 없는 돌려보냄 거절'; end;
  insert into public.linen_log (b, kind, ref, note) values ('main', 'back', d2, '수량 다시 세기');
  begin insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'large', 1, 'dirty'); out := out || E'\n[FAIL] ⑦ 프론트가 폐기 기입'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑦ 프론트는 폐기 기입 거절(키핑 개인 계정만)'; end;
  reset role;

  -- ⑧ 프론트 일반 · 시설: 확인 거절 · 읽기 0
  perform set_config('request.jwt.claim.sub', u_fo::text, true); execute 'set local role authenticated';
  begin insert into public.linen_log (b, kind, ref) values ('main', 'ok', d3); out := out || E'\n[FAIL] ⑧ 프론트 일반이 확인'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑧ 프론트 일반 확인 거절'; end;
  select count(*) into n from public.linen_log;
  ok := n = 0; out := out || format(E'\n[%s] ⑧ 프론트 일반 읽기 %s줄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fm::text, true); execute 'set local role authenticated';
  select count(*) into n from public.linen_log;
  ok := n = 0; out := out || format(E'\n[%s] ⑧ 시설 읽기 %s줄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;

  -- ⑨ 취소: 룸메이드1은 확인된 d1을 취소 못 함 · 돌려보낸 d2(살아 있는 처리 있음)도 못 함 / 룸메이드1이 내 기록의 처리 줄을 봄
  perform set_config('request.jwt.claim.sub', u_hk1::text, true); execute 'set local role authenticated';
  begin insert into public.linen_log (b, kind, ref) values ('main', 'void', d1); out := out || E'\n[FAIL] ⑨ 확인된 기록을 본인이 취소'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑨ 확인된 폐기는 본인이 취소 못 함(부서장이)'; end;
  select count(*) into n from public.linen_log where kind in ('ok', 'back');
  ok := n = 2; out := out || format(E'\n[%s] ⑨ 본인은 내 기록에 대한 확인 · 돌려보냄 %s줄을 봄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_hk2::text, true); execute 'set local role authenticated';
  insert into public.linen_log (b, kind, ref) values ('annex', 'void', d3);
  begin insert into public.linen_log (b, kind, ref) values ('annex', 'void', d3); out := out || E'\n[FAIL] ⑨ 두 번 취소'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑨ 확인 전 본인 취소 1번 · 두 번 취소 거절'; end;
  reset role;

  -- ⑩ 키핑 부서장: 확인 취소 → 다시 확인 가능 · 취소의 취소 거절
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  insert into public.linen_log (b, kind, ref) values ('main', 'void', ok1);
  insert into public.linen_log (b, kind, ref) values ('main', 'ok', d1);
  begin insert into public.linen_log (b, kind, ref) select 'main', 'void', id from public.linen_log where kind = 'void' and ref = ok1; out := out || E'\n[FAIL] ⑩ 취소를 취소함'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑩ 부서장: 확인 취소 → 다시 확인 · 취소의 취소 거절(결정 62)'; end;

  -- ⑪ 세탁 단가 · 세탁 대조(키핑 부서장)
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'laundry_prices', '{"hist":[{"from":"2026-12-01","prices":{"large":100,"small":50,"bed":300}},{"from":"2026-12-10","prices":{"large":110,"small":50,"bed":300}}]}');
  begin insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'laundry_prices', '{"hist":[{"from":"2026-12-01","prices":{"towel":-1}}]}')
      on conflict (branch_id, key) do update set value = excluded.value; out := out || E'\n[FAIL] ⑪ 틀린 세탁 단가 판 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑪ 세탁 단가: 키핑 부서장 저장 · 틀린 품목/음수 거절'; end;
  insert into public.linen_laundry (period, b, ops, vendor) values ('2026-12-05', 'main', '{"large":40,"small":40,"bed":20}', '{"large":38,"small":40,"bed":null}');
  insert into public.linen_laundry (period, b, ops, vendor) values ('2026-12-05', 'main', '{"large":40,"small":40,"bed":20}', '{"large":40,"small":40,"bed":20}');
  select * into r from public.linen_laundry where period = '2026-12-05' and rev = 1;
  ok := r.ops_amt = 40*100 + 40*50 + 20*300 and r.diff_qty = '{"large":-2,"small":0}'::jsonb and r.diff_amt = (38*100 + 40*50) - (40*100 + 40*50) and r.price ->> 'large' = '100';
  out := out || format(E'\n[%s] ⑪ 날짜 판: 단가 사본 · 금액 %s · 품목 차이 %s · 차이 금액 %s — 업체가 비운 침구는 비교에서 뺌(서버 계산)', case when ok then 'PASS' else 'FAIL' end, r.ops_amt, r.diff_qty, r.diff_amt); if not ok then fails := fails + 1; end if;
  select max(rev) into n from public.linen_laundry where period = '2026-12-05';
  ok := n = 2; out := out || format(E'\n[%s] ⑪ 같은 날 다시 저장 = 새 판(rev %s), 앞 판은 남음', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  insert into public.linen_laundry (period, b, vendor_amt) values ('2026-12', 'main', 1234567);
  begin insert into public.linen_laundry (period, b) values ('2026-12', 'main'); out := out || E'\n[FAIL] ⑪ 금액 없는 달 판 저장'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑪ 달 판(월 합계 금액) 저장 · 금액 없는 달 판 거절'; end;
  -- ⑫ 청소 단가: 키핑 부서장 읽기만
  reset role;
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_prices', '{"hist":[{"from":"2026-12-01","prices":{}}]}') on conflict (branch_id, key) do nothing;
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  select count(*) into n from public.settle_config where key = 'clean_prices';
  ok := n = 1; out := out || format(E'\n[%s] ⑫ 키핑 부서장: 청소 단가 읽기(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  update public.settle_config set value = '{"hist":[]}' where key = 'clean_prices'; get diagnostics n = row_count;
  ok := n = 0; out := out || format(E'\n[%s] ⑫ 키핑 부서장: 청소 단가 고치기 %s행(쓰기는 그대로 상세 등급만)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;

  -- ⑫-2 0043 위에 얹었는가(Ops 2기 확인): 키핑 부서장 = tolerance · clean_* 읽기, expedia_rate 안 보임 / 프론트 일반(결과 등급) = clean_* 보임 · laundry_prices · expedia_rate 안 보임
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'tolerance', '100'), ('SEOCHO', 'clean_vendor', '"업체"'), ('SEOCHO', 'expedia_rate', '80') on conflict (branch_id, key) do nothing;
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  select count(*) filter (where key in ('tolerance', 'clean_prices', 'clean_vendor', 'laundry_prices')), count(*) filter (where key = 'expedia_rate') into n, d_n from public.settle_config;
  ok := n = 4 and d_n = 0; out := out || format(E'\n[%s] ⑫-2 키핑 부서장: 허용차 · 청소 단가 · 업체 · 세탁 단가 %s줄, 익스피디아 %s줄(0043 상세 등급 그대로)', case when ok then 'PASS' else 'FAIL' end, n, d_n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fo::text, true); execute 'set local role authenticated';
  select count(*) filter (where key in ('tolerance', 'clean_prices', 'clean_vendor')), count(*) filter (where key in ('laundry_prices', 'expedia_rate')) into n, d_n from public.settle_config;
  ok := n = 3 and d_n = 0; out := out || format(E'\n[%s] ⑫-2 프론트 일반(결과 등급): 허용차 · 청소 단가 · 업체 %s줄(0043 그대로), 세탁 단가 · 익스피디아 %s줄', case when ok then 'PASS' else 'FAIL' end, n, d_n); if not ok then fails := fails + 1; end if;
  reset role;
  -- ⑫-3 감사 기록(0039): 두 표 등록 · 폐기 기입이 기록됨 · 사유(note)는 가릴 칸
  select count(*) into n from private.audit_tables where tbl in ('public.linen_log', 'public.linen_laundry') and depts = array['HK'] and 'note' = any(masks);
  select count(*) into d_n from private.biz_audit where tbl = 'public.linen_log';
  ok := n = 2 and d_n > 0; out := out || format(E'\n[%s] ⑫-3 감사 기록: 등록 %s표(HK · note 가림) · 린넨 장부 기록 %s줄', case when ok then 'PASS' else 'FAIL' end, n, d_n); if not ok then fails := fails + 1; end if;

  -- ⑫-4 청소 특이사항(0046, 결정 64 = E): 키핑 부서장 clean 읽기 · 남기기만, daily · 처리 표시 · 정산 실행 저장은 거절 / 키핑 일반 막힘 / 프론트 일반 그대로
  insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-05', 'daily', '시험 일일', '2026-12'), ('SEOCHO', '2026-12-05', 'clean', '시험 청소', '2026-12');
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  select count(*) filter (where kind = 'clean'), count(*) filter (where kind <> 'clean') into n, d_n from public.settle_issues;
  ok := n = 1 and d_n = 0; out := out || format(E'\n[%s] ⑫-4 키핑 부서장: 청소 특이사항 %s줄 봄 · 그 밖 %s줄', case when ok then 'PASS' else 'FAIL' end, n, d_n); if not ok then fails := fails + 1; end if;
  insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-06', 'clean', '부서장 남김', '2026-12');
  out := out || E'\n[PASS] ⑫-4 키핑 부서장: 청소 특이사항 남기기';
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-06', 'daily', 'x', '2026-12'); out := out || E'\n[FAIL] ⑫-4 키핑 부서장이 일일 특이사항 넣음'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑫-4 키핑 부서장: 일일 특이사항 넣기 거절'; end;
  update public.settle_issues set status = '처리' where kind = 'clean'; get diagnostics n = row_count;
  ok := n = 0 and not private.settle_kind_ok('clean'); out := out || format(E'\n[%s] ⑫-4 키핑 부서장: 처리 표시 %s줄 · settle_kind_ok(clean) = 거짓(정산 실행 저장 안 열림)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_hk1::text, true); execute 'set local role authenticated';
  select count(*) into n from public.settle_issues;
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause, period) values ('SEOCHO', '2026-12-06', 'clean', 'x', '2026-12'); d_n := 1;
  exception when others then d_n := 0; end;
  ok := n = 0 and d_n = 0; out := out || format(E'\n[%s] ⑫-4 키핑 일반: 특이사항 읽기 %s줄 · 넣기 %s', case when ok then 'PASS' else 'FAIL' end, n, case when d_n = 0 then '거절' else '됨' end); if not ok then fails := fails + 1; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fo::text, true); execute 'set local role authenticated';
  select count(*) into n from public.settle_issues;
  update public.settle_issues set status = '처리' where cause = '부서장 남김'; get diagnostics d_n = row_count;
  ok := n = 3 and d_n = 1; out := out || format(E'\n[%s] ⑫-4 프론트 일반: 특이사항 %s줄 봄 · 키핑 부서장 글 처리 표시 %s줄', case when ok then 'PASS' else 'FAIL' end, n, d_n); if not ok then fails := fails + 1; end if;
  reset role;

  -- ⑬ 키핑 책임 · 일반: 세탁 대조 · 단가 안 보임 / 프론트 책임(상세 등급): 보임
  perform set_config('request.jwt.claim.sub', u_hkl::text, true); execute 'set local role authenticated';
  select (select count(*) from public.linen_laundry) + (select count(*) from public.settle_config where key in ('laundry_prices', 'clean_prices')) into n;
  ok := n = 0; out := out || format(E'\n[%s] ⑬ 키핑 책임: 세탁 대조 · 단가 %s줄(안 보임)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  begin insert into public.linen_laundry (period, b, ops) values ('2026-12-06', 'main', '{}'); out := out || E'\n[FAIL] ⑬ 키핑 책임이 세탁 판 저장'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ⑬ 키핑 책임: 세탁 판 저장 거절'; end;
  reset role;
  perform set_config('request.jwt.claim.sub', u_fol::text, true); execute 'set local role authenticated';
  select count(*) into n from public.linen_laundry;
  ok := n = 3; out := out || format(E'\n[%s] ⑬ 프론트 책임(상세 등급): 세탁 대조 %s판 봄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  reset role;

  raise exception E'시험 끝(되돌림) — 실패 %개%', fails, out;
end $t$;
