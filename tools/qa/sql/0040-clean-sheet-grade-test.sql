-- 0040 청소표 올리기(키핑 부서장 허용) 등급별 시험 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 시험 문서 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반) · hk.admin(키핑 부서장) · hk02(키핑 일반 → 책임 매니저로 잠시 바꿈) · fm01(시설). 공용 PIN 계정은 로그인 정보(app_metadata)만 흉내 낸다
-- 시험 문서: roomDays 2099-12-31(프론트가 예약 칸을 먼저 만든 날) · 2099-12-30(문서가 없는 날) · 2099-12-29(문서가 없는 날에 예약 칸을 넣어 보는 경우)
-- 확인: 키핑 부서장 · 키핑 책임 매니저 = 청소표 칸(cleanSheet · assign · requests · src.clean · date)만 / 예약 칸 · property · stayIndex = 거절 / 키핑 일반 · 공용 PIN · 시설 = 거절 / 프론트 = 전처럼 전부
do $t$
declare
  out text := ''; fails int := 0;
  owner uuid; fo uuid; hkh uuid; hk uuid; fm uuid; pin uuid := gen_random_uuid();
  d jsonb; ok boolean; why text;
  D1 constant text := '2099-12-31'; D2 constant text := '2099-12-30'; D3 constant text := '2099-12-29';
  resv constant jsonb := '{"file":"r.xlsx","at":1}';
  base constant jsonb := '{"date":"2099-12-31","rooms":{"main-101":{"stay":"연박","clean":"재실청소"}},"src":{"reservation":{"file":"r.xlsx","at":1}},"fix:main-101":{"v":"stay","at":1}}';
  clean constant jsonb := '{"date":"2099-12-31","cleanSheet":{"main-101":"재실청소"},"assign":{"main-101":"시험A"},"requests":{"main-101":{"from":"11:00","to":"13:00"}},"src":{"reservation":{"file":"r.xlsx","at":1},"clean":{"file":"c.xlsx","at":2}}}';
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into fm from public.profiles where login_id = 'fm01';
  if owner is null or fo is null or hkh is null or hk is null or fm is null then raise exception '시험 계정이 없습니다'; end if;
  if exists (select 1 from public.ops_docs where col = 'roomDays' and id in (D1, D2, D3)) then raise exception '시험 날짜 문서가 이미 있습니다'; end if;
  update public.profiles set lead = false where user_id = hk;

  -- 프론트 일반: 예약 칸을 먼저 만든다(전처럼 전부 저장)
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, base, 20);
    select data into d from public.ops_docs where col = 'roomDays' and id = D1;
    ok := d -> 'rooms' ? 'main-101'; out := out || format(E'\n[%s] 프론트 일반: 예약 칸(rooms · fix · src.reservation) 저장 — 전과 같음', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[FAIL] 프론트가 예약 칸을 저장하지 못함: ' || sqlerrm; fails := fails + 1; end;

  -- 키핑 부서장: 청소표 칸만
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hkh, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, clean, 20);
    select data into d from public.ops_docs where col = 'roomDays' and id = D1;
    ok := d -> 'cleanSheet' ->> 'main-101' = '재실청소' and d -> 'assign' ->> 'main-101' = '시험A' and d -> 'src' -> 'clean' ->> 'file' = 'c.xlsx'
          and d -> 'rooms' = base -> 'rooms' and d -> 'fix:main-101' = base -> 'fix:main-101' and d -> 'src' -> 'reservation' = resv;
    out := out || format(E'\n[%s] 키핑 부서장: 청소표 칸(청소 종류 · 담당 · 요청 · 올린 기록) 저장 · 예약 칸은 그대로', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[FAIL] 키핑 부서장이 청소표 칸을 저장하지 못함: ' || sqlerrm; fails := fails + 1; end;
  begin perform public.ops_merge('roomDays', D1, clean || '{"assign":{"main-101":"시험B"},"src":{"reservation":{"file":"r.xlsx","at":1},"clean":{"file":"c2.xlsx","at":3}}}', 20);
    select data into d from public.ops_docs where col = 'roomDays' and id = D1;
    ok := d -> 'assign' ->> 'main-101' = '시험B' and d -> 'src' -> 'clean' ->> 'file' = 'c2.xlsx';
    out := out || format(E'\n[%s] 키핑 부서장: 청소표를 다시 올림(담당이 바뀐 표) 저장', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[FAIL] 키핑 부서장이 청소표를 다시 올리지 못함: ' || sqlerrm; fails := fails + 1; end;
  begin insert into public.ops_docs (col, id, data) values ('roomDays', D1, (select data from public.ops_docs where col = 'roomDays' and id = D1) || '{"requests":{}}')
          on conflict (col, id) do update set data = excluded.data;
    out := out || E'\n[PASS] 키핑 부서장: 문서 통째 저장(합치기가 없는 경우)도 예약 칸이 그대로면 통과';
  exception when insufficient_privilege then out := out || E'\n[FAIL] 통째 저장이 거절됨: ' || sqlerrm; fails := fails + 1; end;
  -- 거절되어야 하는 것(키핑 부서장)
  begin perform public.ops_merge('roomDays', D1, '{"rooms":{"main-101":{"stay":"퇴실"}}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 예약 칸(rooms)을 바꿈'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 예약 칸(rooms) 바꾸기 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"fix:main-101":{"v":"out","at":9}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 연박 확정(fix)을 바꿈'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 연박 확정(fix:*) 바꾸기 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"src":{"reservation":{"file":"x.xlsx","at":9},"clean":{"file":"c.xlsx","at":2}}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 예약표 올린 기록을 바꿈'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 예약표 올린 기록(src.reservation) 바꾸기 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"src":{"clean":{"file":"c.xlsx","at":2}}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 예약표 올린 기록을 지움'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 예약표 올린 기록을 빼고 저장하기 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"date":"2099-01-01"}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 날짜 칸을 다른 날로 바꿈'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 날짜 칸을 문서 날짜와 다르게 바꾸기 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"cleanSheet":"x"}', 20);
    out := out || E'\n[FAIL] 청소 종류 칸에 글자가 들어감'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 청소표 칸 형식이 틀리면 거절'; end;
  begin perform public.ops_merge('roomDays', D1, '{"memo":"x"}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 모르는 칸을 넣음'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 청소표 칸이 아닌 새 칸 넣기 거절'; end;
  begin perform public.ops_merge('property', 'main', '{"zz0040":1}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 객실 목록(property)을 저장함'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 객실 목록(property) 저장 거절 — 객실구분은 프론트만'; end;
  begin perform public.ops_merge('stayIndex', 'main', '{"zz0040":1}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 투숙 목록(stayIndex)을 저장함'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 투숙 목록(stayIndex) 저장 거절'; end;
  -- 문서가 없는 날(예약표보다 청소표가 먼저)
  begin perform public.ops_merge('roomDays', D2, '{"date":"2099-12-30","cleanSheet":{"main-101":"객실청소"},"requests":{},"src":{"clean":{"file":"c.xlsx","at":2}}}', 20);
    ok := exists (select 1 from public.ops_docs where col = 'roomDays' and id = D2 and data ? 'cleanSheet' and not data ? 'rooms');
    out := out || format(E'\n[%s] 키핑 부서장: 그날 문서가 없어도 청소표 칸만 든 새 문서를 만듦', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  exception when insufficient_privilege then out := out || E'\n[FAIL] 문서가 없는 날 청소표를 올리지 못함: ' || sqlerrm; fails := fails + 1; end;
  begin perform public.ops_merge('roomDays', D3, '{"date":"2099-12-29","cleanSheet":{},"rooms":{"main-101":{"stay":"연박"}}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 새 문서에 예약 칸을 넣음'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 새 문서에 예약 칸(rooms)을 넣기 거절'; end;
  begin perform public.ops_merge('roomDays', D3, '{"date":"2099-12-29","cleanSheet":{},"src":{"reservation":{"file":"x.xlsx","at":9},"clean":{"file":"c.xlsx","at":2}}}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 새 문서에 예약표 올린 기록을 넣음'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 부서장: 새 문서에 예약표 올린 기록 넣기 거절'; end;
  -- 다른 모음은 0040 전과 같다(몇 가지만 확인 — 함수 글자 대조는 tools/qa/guard-0040-diff-test.js)
  begin perform public.ops_merge('staff', 'zz0040', '{"name":"x"}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 직원 목록을 저장함'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 다른 모음은 전과 같음: 키핑 부서장의 직원 목록 저장 거절'; end;
  begin perform public.ops_merge('settings', 'main', '{"zz0040":1}', 20);
    out := out || E'\n[FAIL] 키핑 부서장이 설정의 다른 칸을 저장함'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 다른 모음은 전과 같음: 키핑 부서장의 설정(다른 칸) 저장 거절'; end;

  -- 키핑 일반: 거절 → 책임 매니저로 바꾸면 통과
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hk, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, clean, 20);
    out := out || E'\n[FAIL] 키핑 일반 직원이 청소표를 올림'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 일반 직원: 청소표 칸 저장 거절'; end;
  execute 'reset role';
  update public.profiles set lead = true where user_id = hk;
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, clean, 20);
    out := out || E'\n[PASS] 키핑 책임 매니저: 청소표 칸 저장';
  exception when insufficient_privilege then out := out || E'\n[FAIL] 키핑 책임 매니저가 청소표를 올리지 못함: ' || sqlerrm; fails := fails + 1; end;
  begin perform public.ops_merge('roomDays', D1, '{"rooms":{}}', 20);
    out := out || E'\n[FAIL] 키핑 책임 매니저가 예약 칸을 바꿈'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 책임 매니저: 예약 칸 바꾸기 거절'; end;

  -- 키핑 공용 PIN 계정(개인 계정 없음) · 시설: 거절
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', pin, 'role', 'authenticated', 'app_metadata', json_build_object('kind', 'legacy', 'dept', 'HK'))::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, clean, 20);
    out := out || E'\n[FAIL] 키핑 공용 PIN 계정이 청소표를 올림'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 키핑 공용 PIN 계정: 청소표 칸 저장 거절(누가 올렸는지 남지 않으므로)'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', fm, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, clean, 20);
    out := out || E'\n[FAIL] 시설 계정이 청소표를 올림'; fails := fails + 1;
  exception when insufficient_privilege then out := out || E'\n[PASS] 시설: 청소표 칸 저장 거절'; end;

  -- 프론트 일반 · OWNER: 전처럼(청소표 칸도, 예약 칸도)
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, '{"assign":{"main-101":"시험C"},"rooms":{"main-101":{"stay":"퇴실"}}}', 20);
    out := out || E'\n[PASS] 프론트 일반: 청소표 칸 · 예약 칸 모두 저장 — 전과 같음';
  exception when insufficient_privilege then out := out || E'\n[FAIL] 프론트 저장이 거절됨: ' || sqlerrm; fails := fails + 1; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.ops_merge('roomDays', D1, '{"rooms":{"main-101":{"stay":"연박"}}}', 20);
    out := out || E'\n[PASS] OWNER: 전부 저장 — 전과 같음';
  exception when insufficient_privilege then out := out || E'\n[FAIL] OWNER 저장이 거절됨: ' || sqlerrm; fails := fails + 1; end;

  execute 'reset role';
  raise exception E'0040 시험 결과: %건 실패(시험 문서 · 등급 변경은 모두 되돌림)%', fails, out;
end $t$;
