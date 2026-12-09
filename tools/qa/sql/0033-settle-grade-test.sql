-- 0033 정산 표 직급별 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 시험 행 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반 → 책임자 · 부서장으로 잠시 바꿈) · mn01(관리 부서 부서장으로 잠시 바꿈) · hk.admin · hk02 · fm01
do $t$
declare
  out text := ''; fails int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; hk uuid; fm uuid; mgdept uuid;
  n int; m int; ok boolean; v text; rid uuid; iid uuid; k int;
  who text; res_ok boolean; det_ok boolean; man_ok boolean;
  h1 constant text := repeat('a', 64); h2 constant text := repeat('b', 64);
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into fm from public.profiles where login_id = 'fm01';
  select id into mgdept from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  if owner is null or fo is null or mn is null or hkh is null or hk is null or fm is null then raise exception '시험 계정이 없습니다'; end if;
  -- 월 매출 문서 1개(서버 권한으로 미리 넣음 — 읽기 넓히기 확인용)
  insert into public.ops_docs (col, id, data, branch_id) values ('salesMonth', 't-2026-11', '{"t":1}', 'SEOCHO') on conflict do nothing;
  update public.profiles set dept_id = mgdept, role = 'dept_admin' where user_id = mn;

  -- OWNER: 준비(일일 실행 · 특이사항 · 기준값 확인)
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('XX', 'daily', '2026-11-05', h1, 'na-20261206', '불일치 있음') returning id, branch_id into rid, v;
  ok := v = 'SEOCHO'; out := out || format(E'\n[%s] OWNER: 일일 실행 넣기 · 지점은 서버가 정함', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'daily', '2026-11-05', h1, 'na-20261206', '정상 완료');
    out := out || E'\n[FAIL] 멱등: 같은 파일 묶음 · 같은 날 실행이 또 생김'; fails := fails + 1;
  exception when unique_violation then out := out || E'\n[PASS] 멱등: 같은 파일 묶음 · 같은 날 = 새 실행 안 생김(unique)'; end;
  insert into public.settle_results (run_id, channel, sheet_total, platform_total, diff, n_all, n_mismatch) values (rid, '아고다', 300000, 290000, 10000, 1, 1);
  insert into public.settle_issues (branch_id, occurred_on, kind, res_last4, room, amount_before, amount_after, cause, run_id)
    values ('SEOCHO', '2026-11-05', 'daily', '0001', '303', 300000, 290000, '2026-11-05 금액 차이 10,000원 — 시트 금액 확인', rid) returning id, period into iid, v;
  ok := v = '2026-11'; out := out || format(E'\n[%s] 특이사항: 날짜 · 쉼표 금액은 받음 · 기간은 발생일로(2026-11)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-11-06', 'daily', '예약번호 1800000001 확인 필요');
    out := out || E'\n[FAIL] 원문 거절: 예약번호 전체가 들어감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 원문 거절: 글 칸의 예약번호 전체(10자리)'; end;
  begin insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-11-06', 'daily', '손님 010-1234-5678 연락');
    out := out || E'\n[FAIL] 원문 거절: 전화번호가 들어감'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 원문 거절: 글 칸의 전화번호'; end;
  begin insert into public.settle_issues (branch_id, occurred_on, kind, res_last4, cause) values ('SEOCHO', '2026-11-06', 'daily', '12345', 'x');
    out := out || E'\n[FAIL] 원문 거절: 예약번호 칸에 5자리'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 원문 거절: 예약번호 칸은 4자리까지'; end;
  update public.settle_issues set status = '처리', action = '시트 고침', version = 1 where id = iid;
  select count(*) into n from public.settle_issue_log where issue_id = iid;
  select version into k from public.settle_issues where id = iid;
  ok := n = 2 and k = 2; out := out || format(E'\n[%s] 고치기: 판 1→%s · 이력 %s줄(상태 · 조치)', case when ok then 'PASS' else 'FAIL' end, k, n); if not ok then fails := fails + 1; end if;
  begin update public.settle_issues set cause = '늦게 고침', version = 1 where id = iid;
    out := out || E'\n[FAIL] 동시 수정: 옛 판(1)으로 고쳐짐'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 동시 수정: 옛 판으로 고치면 거절("다른 사람이 먼저 고쳤습니다")'; end;
  begin update public.settle_issue_log set after = 'x' where issue_id = iid; get diagnostics n = row_count;
    out := out || format(E'\n[%s] 이력 고치기 %s행(권한 없음이어야)', case when n = 0 then 'PASS' else 'FAIL' end, n); if n <> 0 then fails := fails + 1; end if;
  exception when others then out := out || E'\n[PASS] 이력 고치기: 권한 없음'; end;
  select (value::text)::int into k from public.settle_config where key = 'expedia_rate';
  ok := k = 82; out := out || format(E'\n[%s] 기준값: 익스피디아 %s%%(처음 값 82)', case when ok then 'PASS' else 'FAIL' end, k); if not ok then fails := fails + 1; end if;
  begin update public.settle_config set value = '120' where key = 'expedia_rate';
    out := out || E'\n[FAIL] 기준값: 120%가 저장됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 기준값: 범위 밖(120%) 거절'; end;
  execute 'reset role';

  for who, k in select * from (values ('fo-일반', 1), ('fo-책임자', 2), ('fo-부서장', 3), ('mg-부서장', 4), ('hk-부서장', 5), ('hk-일반', 6), ('fm-일반', 7)) s(a, b) loop
    declare u uuid;
    begin
      execute 'reset role';
      if k = 1 then u := fo; update public.profiles set role = 'staff', lead = false where user_id = fo; res_ok := true; det_ok := false; man_ok := false;
      elsif k = 2 then u := fo; update public.profiles set role = 'staff', lead = true where user_id = fo; res_ok := true; det_ok := true; man_ok := false;
      elsif k = 3 then u := fo; update public.profiles set role = 'dept_admin', lead = false where user_id = fo; res_ok := true; det_ok := true; man_ok := false;
      elsif k = 4 then u := mn; res_ok := true; det_ok := true; man_ok := true;
      elsif k = 5 then u := hkh; res_ok := false; det_ok := false; man_ok := false;
      elsif k = 6 then u := hk; res_ok := false; det_ok := false; man_ok := false;
      else u := fm; res_ok := false; det_ok := false; man_ok := false; end if;
      perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', u::text, true);
      execute 'set local role authenticated';
      -- 결과(일일 실행 · 요약 · 특이사항 · 기준값)
      select count(*) into n from public.settle_runs where kind = 'daily';
      ok := (n > 0) = res_ok; select count(*) into n from public.settle_results; ok := ok and ((n > 0) = res_ok);
      select count(*) into n from public.settle_issues; ok := ok and ((n > 0) = res_ok);
      select count(*) into n from public.settle_config; ok := ok and ((n > 0) = res_ok);
      out := out || format(E'\n[%s] %s: 결과 읽기(일일 실행 · 요약 · 특이사항 · 기준값) %s', case when ok then 'PASS' else 'FAIL' end, who, case when res_ok then '됨' else '0행' end); if not ok then fails := fails + 1; end if;
      begin
        insert into public.settle_issues (branch_id, occurred_on, kind, cause) values ('SEOCHO', '2026-12-01', 'daily', '시험 ' || who); m := 1;
      exception when others then m := 0; end;
      ok := (m = 1) = res_ok; out := out || format(E'\n[%s] %s: 특이사항 넣기 %s', case when ok then 'PASS' else 'FAIL' end, who, case when m = 1 then '됨' else '거절' end); if not ok then fails := fails + 1; end if;
      -- 상세(월 정산 실행 · 월 마감 보기 · OPS 월 매출 읽기)
      begin insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'month', '2026-11', md5(who) || md5(who), 'v1', '정상 완료'); m := 1;
      exception when others then m := 0; end;
      select count(*) into n from public.ops_docs where col = 'salesMonth' and id = 't-2026-11';
      ok := (m = 1) = det_ok and (n > 0) = det_ok;
      out := out || format(E'\n[%s] %s: 상세(월 정산 실행 넣기 %s · OPS 월 매출 읽기 %s행)', case when ok then 'PASS' else 'FAIL' end, who, case when m = 1 then '됨' else '거절' end, n); if not ok then fails := fails + 1; end if;
      -- 관리(기준값 바꾸기)
      update public.settle_config set value = '81' where key = 'expedia_rate'; get diagnostics n = row_count;
      ok := (n > 0) = man_ok; out := out || format(E'\n[%s] %s: 관리(익스피디아 기준값 바꾸기) %s행', case when ok then 'PASS' else 'FAIL' end, who, n); if not ok then fails := fails + 1; end if;
      -- 지우기는 OWNER만
      delete from public.settle_runs where id = rid; get diagnostics n = row_count;
      ok := n = 0; out := out || format(E'\n[%s] %s: 실행 지우기 %s행(0)', case when ok then 'PASS' else 'FAIL' end, who, n); if not ok then fails := fails + 1; end if;
    end;
  end loop;

  -- 월 마감: OWNER가 11월 마감 → 프론트 일반이 11월 특이사항 고치기 거절
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  insert into public.settle_month_close (branch_id, ym, round, totals, open_issues) values ('SEOCHO', '2026-11', 0, '{"아고다":290000}', 0);
  execute 'reset role';
  update public.profiles set role = 'staff', lead = false where user_id = fo;
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', fo::text, true);
  execute 'set local role authenticated';
  begin update public.settle_issues set action = '프론트가 고침', version = 2 where id = iid;
    get diagnostics n = row_count; out := out || format(E'\n[FAIL] 마감된 달(11월): 프론트 일반이 고침 %s행', n); fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 마감된 달(11월): 프론트 일반의 특이사항 고치기 거절'; end;
  select count(*) into n from public.settle_month_close;
  ok := n = 0; out := out || format(E'\n[%s] 프론트 일반: 월 마감 보기 %s행(0)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  execute 'reset role';

  begin execute 'set local role anon'; perform count(*) from public.settle_issues; out := out || E'\n[FAIL] 익명: 읽음'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 익명: 표 권한 없음'; end;
  execute 'reset role';
  raise exception '%', format(E'결과: %s (실패 %s) — 시험 행 · 계정 변경은 이 오류로 모두 되돌림%s', case when fails = 0 then '통과' else '실패' end, fails, out);
end $t$;
