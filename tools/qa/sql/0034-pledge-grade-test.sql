-- 0034 직원 서약 동의 기록 등급별 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 시험 행 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반) · mn01(관리 부서 부서장으로 잠시 바꿈) · hk.admin(키핑 부서장) · hk02(키핑 일반)
do $t$
declare
  out text := ''; fails int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; hk uuid; mgdept uuid;
  n int; ok boolean; r record; t0 timestamptz := clock_timestamp(); cur0 int;
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select id into mgdept from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  if owner is null or fo is null or mn is null or hkh is null or hk is null then raise exception '시험 계정이 없습니다'; end if;
  update public.profiles set dept_id = mgdept, role = 'dept_admin' where user_id = mn;
  -- 시험 판 번호 9001~9005를 쓰려고 "현재 판"을 이 묶음 안에서만 9004로 바꾼다(끝의 오류로 되돌아간다). 판은 현재 판 + 1까지만 받는다
  select private.pledge_cur() into cur0;
  execute 'create or replace function private.pledge_cur() returns integer language sql stable set search_path = '''' as $x$ select 9004 $x$';

  -- 프론트 일반: 본인 동의 넣기 — 남의 계정 · 옛 시각 · 다른 지점을 적어 보내도 서버가 본인 · 지금 · 본인 지점으로 채움
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  ok := not private.pledge_ok(9001); out := out || format(E'\n[%s] 동의 확인 함수: 동의 전에는 false', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  insert into public.staff_pledges (user_id, version, lang, agreed_at, branch_id) values (owner, 9001, 'ko', '2000-01-01', 'XX');
  ok := private.pledge_ok(9001) and private.pledge_ok(1) and not private.pledge_ok(9002) and private.pledge_ok(null) is not true;
  out := out || format(E'\n[%s] 동의 확인 함수: 판 9001 동의 뒤 pledge_ok(9001) = true · 그 아래 판 true · 그 위 판(9002) false · 판 없음 false', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.staff_pledges (version, lang) values (9006, 'ko');
    out := out || E'\n[FAIL] 현재 판 + 2가 들어감'; fails := fails + 1;
  exception when check_violation then out := out || E'\n[PASS] 현재 판 + 2 이상은 거절(큰 판 번호를 직접 넣어 재서약을 건너뛰지 못함)'; end;
  select * into r from public.staff_pledges where version = 9001;
  ok := r.user_id = fo and r.agreed_at > t0 - interval '1 minute' and r.branch_id = 'SEOCHO' and r.lang = 'ko';
  out := out || format(E'\n[%s] 본인만 추가: 남의 계정 · 옛 시각 · 다른 지점을 보내도 서버가 본인 · 지금 · 본인 지점으로 채움', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin insert into public.staff_pledges (version, lang) values (9001, 'en');
    out := out || E'\n[FAIL] 같은 계정 · 같은 판이 두 줄 생김'; fails := fails + 1;
  exception when unique_violation then out := out || E'\n[PASS] 같은 계정 · 같은 판은 한 줄(다시 넣으면 "이미 있음" 23505)'; end;
  begin insert into public.staff_pledges (version, lang) values (9002, 'jp');
    out := out || E'\n[FAIL] 모르는 언어가 들어감'; fails := fails + 1;
  exception when check_violation then out := out || E'\n[PASS] 언어는 ko · en만'; end;
  begin insert into public.staff_pledges (version, lang) values (0, 'ko');
    out := out || E'\n[FAIL] 판 0이 들어감'; fails := fails + 1;
  exception when check_violation then out := out || E'\n[PASS] 판 번호는 1 이상'; end;
  begin update public.staff_pledges set lang = 'en' where version = 9001; get diagnostics n = row_count;
    out := out || format(E'\n[%s] 본인이 자기 기록 고치기 거절(바뀐 줄 %s)', case when n = 0 then 'PASS' else 'FAIL' end, n); if n > 0 then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[PASS] 본인이 자기 기록 고치기 거절(권한 없음)'; end;
  begin delete from public.staff_pledges where version = 9001; get diagnostics n = row_count;
    out := out || format(E'\n[%s] 본인이 자기 기록 지우기 거절(지운 줄 %s)', case when n = 0 then 'PASS' else 'FAIL' end, n); if n > 0 then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[PASS] 본인이 자기 기록 지우기 거절(권한 없음)'; end;
  begin execute 'truncate public.staff_pledges';
    out := out || E'\n[FAIL] 본인이 표를 비움'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 표 비우기 거절(권한 없음)'; end;
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 1; out := out || format(E'\n[%s] 본인은 자기 기록을 읽음(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;

  -- 키핑 일반 · 키핑 부서장: 남의 기록을 못 읽음 · 못 고침 · 못 지움
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hk, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 0; out := out || format(E'\n[%s] 키핑 일반: 남의 기록 읽기 거절(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  insert into public.staff_pledges (version, lang) values (9001, 'en');
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 1; out := out || format(E'\n[%s] 키핑 일반: 본인 동의는 따로 한 줄(언어 en) · 본인 것만 보임(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hkh, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 0; out := out || format(E'\n[%s] 키핑 부서장: 남의 기록 읽기 거절(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  ok := not private.pledge_ok(9001); out := out || format(E'\n[%s] 동의 확인 함수: 남의 동의 기록으로는 false(본인 기록만 봄)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  insert into public.staff_pledges (version, lang) values (9005, 'ko');
  ok := private.pledge_ok(9005); out := out || format(E'\n[%s] 현재 판 + 1까지는 받음(화면이 먼저 배포되고 DB가 뒤따르는 틈)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 관리 부서 부서장 · OWNER: 읽기만. 고치기 · 지우기는 거절
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', mn, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 2; out := out || format(E'\n[%s] 관리 부서 부서장: 전체 읽기(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.staff_pledges where version = 9001;
  ok := n = 2; out := out || format(E'\n[%s] OWNER: 전체 읽기(%s줄)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  begin update public.staff_pledges set version = 9003 where version = 9001; get diagnostics n = row_count;
    out := out || format(E'\n[%s] OWNER 고치기 거절(바뀐 줄 %s)', case when n = 0 then 'PASS' else 'FAIL' end, n); if n > 0 then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[PASS] OWNER 고치기 거절(권한 없음)'; end;
  begin delete from public.staff_pledges where version = 9001; get diagnostics n = row_count;
    out := out || format(E'\n[%s] OWNER 지우기 거절(지운 줄 %s)', case when n = 0 then 'PASS' else 'FAIL' end, n); if n > 0 then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[PASS] OWNER 지우기 거절(권한 없음)'; end;

  -- 로그인 없는 손(anon) · 서버 권한(관리 SQL): 넣기 · 고치기 · 지우기 · 비우기 모두 거절
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  begin select count(*) into n from public.staff_pledges;
    out := out || E'\n[FAIL] 로그인 없이 읽힘'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 로그인 없이 읽기 거절'; end;
  begin insert into public.staff_pledges (version, lang) values (9004, 'ko');
    out := out || E'\n[FAIL] 로그인 없이 들어감'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 로그인 없이 넣기 거절'; end;
  begin ok := private.pledge_ok(1);
    out := out || E'\n[FAIL] 로그인 없이 동의 확인 함수를 부름'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 로그인 없이 동의 확인 함수 부르기 거절'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  begin insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 9005, 'ko');
    out := out || E'\n[FAIL] 서버 권한으로 남의 동의를 대신 넣음'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 서버 권한(관리 SQL)으로도 남의 동의를 대신 넣지 못함'; end;
  begin update public.staff_pledges set lang = 'en' where version = 9001;
    out := out || E'\n[FAIL] 서버 권한으로 고쳐짐'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 서버 권한으로도 고치기 거절(트리거)'; end;
  begin delete from public.staff_pledges where version = 9001;
    out := out || E'\n[FAIL] 서버 권한으로 지워짐'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 서버 권한으로도 지우기 거절(트리거)'; end;
  begin truncate public.staff_pledges;
    out := out || E'\n[FAIL] 서버 권한으로 비워짐'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 서버 권한으로도 비우기 거절(트리거)'; end;

  out := out || format(E'\n(참고) 서버의 현재 판 = %s — 화면의 판(web/pledge.js)과 같은지는 tools/qa/ui-pledge.js 0-3이 대조', cur0);
  raise exception E'0034 시험 결과: %건 실패(시험 행 · 등급 변경 · 시험용 현재 판은 모두 되돌림)%', fails, out;
end $t$;
