-- 0036 정산 종류별 볼 사람 · 청소 단가/업체 키 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 시험 행 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반 → 책임자로 잠시 바꿈) · mn01(관리 부서 부서장으로 잠시 바꿈) · hk.admin(키핑 부서장) · fm01
-- 확인: 일일 = 프론트 일반도 읽음 / 청소 · DB 명단 · 월 = 상세 등급만(일반 · 키핑 부서장 못 봄) / 특이사항 종류별 / 청소 단가 · 업체 = 상세 등급 읽기 · 고치기, 로그 남음 / 잘못된 단가 판 거절
do $t$
declare
  out text := ''; fails int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; fm uuid; mgdept uuid;
  n int; ok boolean; v text; rd uuid; rc uuid; rs uuid; rm uuid; idaily uuid; iclean uuid;
  h1 constant text := repeat('a', 64); h2 constant text := repeat('b', 64); h3 constant text := repeat('c', 64); h4 constant text := repeat('d', 64);
  P constant jsonb := '{"hist":[{"from":"2026-12-01","prices":{"main":{"A":{"청소":26000,"재실":13000}}},"by":"시험","at":1}],"delivOn":{"main":true,"annex":false}}';
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into fm from public.profiles where login_id = 'fm01';
  select id into mgdept from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  if owner is null or fo is null or mn is null or hkh is null or fm is null then raise exception '시험 계정이 없습니다'; end if;
  update public.profiles set dept_id = mgdept, role = 'dept_admin' where user_id = mn;
  update public.profiles set lead = false where user_id = fo;

  -- OWNER: 종류마다 실행 1개 · 특이사항 2개(일일 · 청소) · 청소 단가 · 업체 넣기
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'daily', '2026-11-05', h1, 't', '정상 완료') returning id into rd;
  insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'clean', '2026-11-05', h2, 't', '확인 대기') returning id into rc;
  insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'sdb', '2026-11-05', h3, 't', '정상 완료') returning id into rs;
  insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'month', '2026-11', h4, 't', '불일치 있음') returning id into rm;
  insert into public.settle_results (run_id, channel, n_all) values (rd, '아고다', 1), (rc, '본관', 1), (rs, '본관', 1), (rm, '아고다', 1);
  insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-11-05', 'daily', '시험 일일') returning id into idaily;
  insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-11-05', 'clean', '시험 청소') returning id into iclean;
  insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_prices', P), ('SEOCHO', 'clean_vendor', '"시험 업체"')
    on conflict (branch_id, key) do update set value = excluded.value;
  select count(*) into n from public.settle_config_log where key in ('clean_prices', 'clean_vendor');
  ok := n >= 2; out := out || format(E'\n[%s] OWNER: 청소 단가 · 업체 넣기 + 바꾼 기록 %s줄', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  begin insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_prices', '{"hist":[{"from":"12월1일","prices":{}}]}') on conflict (branch_id, key) do update set value = excluded.value;
    out := out || E'\n[FAIL] 단가 판: 날짜 형식이 틀린 판이 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 단가 판: 날짜 형식이 틀리면 거절'; end;
  begin insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'clean_vendor', to_jsonb(repeat('가', 41))) on conflict (branch_id, key) do update set value = excluded.value;
    out := out || E'\n[FAIL] 업체 이름 41자가 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 업체 이름: 40자 넘으면 거절'; end;
  begin insert into public.settle_config (branch_id, key, value) values ('SEOCHO', 'pin', '"1234"');
    out := out || E'\n[FAIL] 기준값: 정해진 키 밖(pin)이 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 기준값: 정해진 키 밖은 거절'; end;
  execute 'reset role';

  -- 등급별 읽기 · 쓰기
  for v in select unnest(array['fo_staff', 'fo_lead', 'mn_head', 'hk_head', 'fm']) loop
    declare u uuid; want_detail boolean; want_result boolean; c_d int; c_c int; c_s int; c_m int; c_id int; c_ic int; c_cfg int; c_tol int; c_log int; w boolean;
    begin
      u := case v when 'fo_staff' then fo when 'fo_lead' then fo when 'mn_head' then mn when 'hk_head' then hkh else fm end;
      if v = 'fo_lead' then update public.profiles set lead = true where user_id = fo; end if;
      want_detail := v in ('fo_lead', 'mn_head'); want_result := v in ('fo_staff', 'fo_lead', 'mn_head');
      perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', u::text, true);
      execute 'set local role authenticated';
      select count(*) into c_d from public.settle_runs where id = rd;
      select count(*) into c_c from public.settle_runs where id = rc;
      select count(*) into c_s from public.settle_runs where id = rs;
      select count(*) into c_m from public.settle_runs where id = rm;
      select count(*) into c_id from public.settle_issues where id = idaily;
      select count(*) into c_ic from public.settle_issues where id = iclean;
      select count(*) into c_cfg from public.settle_config where key in ('clean_prices', 'clean_vendor');
      select count(*) into c_tol from public.settle_config where key = 'tolerance';
      select count(*) into c_log from public.settle_issue_log where issue_id = iclean;
      ok := c_d = (case when want_result then 1 else 0 end) and c_c = (case when want_detail then 1 else 0 end) and c_s = c_c and c_m = c_c
        and c_id = (case when want_result then 1 else 0 end) and c_ic = c_c and c_cfg = (case when want_detail or (v = 'hk_head' and to_regclass('public.linen_log') is not null) then 2 else 0 end)   -- 0042(결정 66) 뒤: 키핑 부서장은 청소 단가 · 업체를 읽기만
        and c_tol = (case when want_result then 1 else 0 end);
      out := out || format(E'\n[%s] %s 읽기: 일일 %s · 청소 %s · DB 명단 %s · 월 %s · 특이사항 일일 %s / 청소 %s · 청소 단가 · 업체 %s · 허용차 %s',
        case when ok then 'PASS' else 'FAIL' end, v, c_d, c_c, c_s, c_m, c_id, c_ic, c_cfg, c_tol); if not ok then fails := fails + 1; end if;
      -- 쓰기: 청소 실행 넣기 · 청소 특이사항 넣기 · 청소 단가 고치기
      begin
        insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'clean', '2026-11-06', repeat(substr(md5(v), 1, 1), 64), 't', '확인 대기');
        w := true;
      exception when others then w := false; end;
      ok := w = want_detail; out := out || format(E'\n[%s] %s 청소 실행 넣기: %s', case when ok then 'PASS' else 'FAIL' end, v, case when w then '됨' else '막힘' end); if not ok then fails := fails + 1; end if;
      begin
        insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-11-06', 'clean', '시험 ' || v);
        w := true;
      exception when others then w := false; end;
      ok := w = want_detail; out := out || format(E'\n[%s] %s 청소 특이사항 넣기: %s', case when ok then 'PASS' else 'FAIL' end, v, case when w then '됨' else '막힘' end); if not ok then fails := fails + 1; end if;
      update public.settle_config set value = jsonb_set(value, '{delivOn,annex}', 'true') where key = 'clean_prices';
      get diagnostics n = row_count;
      ok := (n = 1) = want_detail; out := out || format(E'\n[%s] %s 청소 단가 고치기: %s행', case when ok then 'PASS' else 'FAIL' end, v, n); if not ok then fails := fails + 1; end if;
      update public.settle_config set value = '5' where key = 'tolerance';
      get diagnostics n = row_count;
      ok := n = (case when v = 'mn_head' then 1 else 0 end); out := out || format(E'\n[%s] %s 허용차(관리 등급 키 — 관리 부서장만) 고치기: %s행', case when ok then 'PASS' else 'FAIL' end, v, n); if not ok then fails := fails + 1; end if;
      execute 'reset role';
    end;
  end loop;

  raise exception E'시험 끝(되돌림) — 실패 %건%', fails, out;
end $t$;
