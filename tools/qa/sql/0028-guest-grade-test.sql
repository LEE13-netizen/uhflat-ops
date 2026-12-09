-- 0028 예약자 정보 등급별 시험 — 시험 DB(uhc-ops-staging)에서만, 0028 적용 뒤. 끝에서 일부러 오류를 내어 시험 행 · 서약 · 등급 변경을 모두 되돌린다(결과는 그 오류 글).
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반) · mn01(관리 부서 부서장으로 잠시 바꿈) · hk.admin(키핑 부서장) · hk02(키핑 일반)
-- 손님 값은 지어낸 값이다(시험손님 · T-0001 · 01000000000).
do $t$
declare
  out text := ''; fails int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; hk uuid; mgdept uuid;
  n int; ok boolean; j jsonb; e text; h text; d0 date := (now() at time zone 'Asia/Seoul')::date;
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select id into mgdept from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  if owner is null or fo is null or mn is null or hkh is null or hk is null then raise exception '시험 계정이 없습니다'; end if;
  update public.profiles set dept_id = mgdept, role = 'dept_admin' where user_id = mn;

  ok := private.pledge_cur() = 2; out := out || format(E'\n[%s] 서약 현재 판 = 2(0028이 판 2로 올림)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  select count(*) into n from cron.job where jobname = 'guest_purge' and schedule = '10 19 * * *';
  ok := n = 1; out := out || format(E'\n[%s] 매일 19:10 UTC 자동 삭제 예약 1개', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- 이전 실행의 판 2 동의가 남아 있으면 이 묶음 안에서만 지운다(끝의 오류로 되돌아감)
  delete from public.staff_pledges where user_id in (owner, fo, mn, hkh, hk) and version >= 2;

  -- 1) 프론트 일반, 판 2 동의 전: 읽기 거절(hint = pledge)
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.guest_get('main-9901', d0); e := 'none'; exception when others then e := sqlstate; h := sqlerrm; end;
  ok := e = '42501' and h like '%서약%'; out := out || format(E'\n[%s] 프론트 일반 · 판 2 동의 전: 읽기 거절(서약 안내) — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  -- 판 2 동의(본인)
  insert into public.staff_pledges (user_id, version, lang) values (fo, 2, 'ko');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', mn, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.staff_pledges (user_id, version, lang) values (mn, 2, 'ko'); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.staff_pledges (user_id, version, lang) values (owner, 2, 'ko'); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hkh, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.staff_pledges (user_id, version, lang) values (hkh, 2, 'ko'); execute 'reset role';

  -- 2) 프론트 일반, 동의 뒤: 적기 · 읽기
  perform set_config('request.jwt.claims', json_build_object('sub', fo, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  j := public.guest_put(jsonb_build_object('room', 'main-9901', 'ci', d0, 'out', d0 + 2, 'name', '시험손님', 'resNo', 'T-0001', 'phones', jsonb_build_array(jsonb_build_object('n', '010-0000-0000', 's', 'manual'))), null);
  ok := j ->> 'name' = '시험손님' and j ->> 'phone1' = '01000000000'; out := out || format(E'\n[%s] 프론트 일반 · 동의 뒤: 적기(연락처는 숫자만 저장)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  j := public.guest_get('main-9901', d0 + 1);
  ok := j -> 'row' ->> 'resNo' = 'T-0001'; out := out || format(E'\n[%s] 프론트 일반: 읽기(투숙 중 날짜)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  begin perform count(*) from public.guest_info; e := 'none'; exception when others then e := sqlstate; end;
  ok := e = '42501'; out := out || format(E'\n[%s] 표 직접 읽기 막힘(guest_info) — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  begin perform count(*) from public.guest_view_log; e := 'none'; exception when others then e := sqlstate; end;
  ok := e = '42501'; out := out || format(E'\n[%s] 표 직접 읽기 막힘(guest_view_log) — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  execute 'reset role';

  -- 3) 관리 부서장 · OWNER: 읽기 됨
  perform set_config('request.jwt.claims', json_build_object('sub', mn, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  j := public.guest_get('main-9901', d0); ok := j -> 'row' ->> 'name' = '시험손님';
  out := out || format(E'\n[%s] 관리 부서장: 읽기', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if; execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  j := public.guest_get('main-9901', d0); ok := j -> 'row' ->> 'name' = '시험손님';
  out := out || format(E'\n[%s] OWNER: 읽기', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if; execute 'reset role';

  -- 4) 키핑 부서장(서약 동의함) · 키핑 일반: 거절
  perform set_config('request.jwt.claims', json_build_object('sub', hkh, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.guest_get('main-9901', d0); e := 'none'; exception when others then e := sqlstate; end;
  ok := e = '42501'; out := out || format(E'\n[%s] 키핑 부서장: 읽기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  begin perform public.guest_put(jsonb_build_object('room', 'main-9901', 'ci', d0, 'out', d0 + 2, 'name', 'x'), null); e := 'none'; exception when others then e := sqlstate; end;
  ok := e = '42501'; out := out || format(E'\n[%s] 키핑 부서장: 적기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', hk, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.guest_list(d0); e := 'none'; exception when others then e := sqlstate; end;
  ok := e = '42501'; out := out || format(E'\n[%s] 키핑 일반: 목록 거절 — %s', case when ok then 'PASS' else 'FAIL' end, e); if not ok then fails := fails + 1; end if;
  execute 'reset role';

  -- 5) 조회 기록이 남음(관리자 권한으로 확인)
  select count(*) into n from public.guest_view_log where room_id = 'main-9901' and act in ('view', 'edit');
  ok := n >= 3; out := out || format(E'\n[%s] 조회 · 적기 기록 %s줄(프론트 · 관리 부서장 · OWNER)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;

  -- 6) 퇴실 시각 옮겨 적기(roomSvc co → co_at)
  insert into public.ops_docs (col, id, branch_id, data) values ('roomSvc', to_char(d0 + 2, 'YYYY-MM-DD') || '__main-9901', 'SEOCHO',
    jsonb_build_object('date', to_char(d0 + 2, 'YYYY-MM-DD'), 'roomId', 'main-9901', 'co', jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint)));
  select count(*) into n from public.guest_info where room_id = 'main-9901' and co_at is not null;
  ok := n = 1; out := out || format(E'\n[%s] 퇴실 완료 → 예약자 정보 퇴실 시각 옮겨 적힘', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 7) 자동 삭제: 퇴실 15일 지남 → 연락처만 지움 · 31일 지남 → 줄 삭제
  update public.guest_info set co_at = now() - interval '15 days', plan_out = d0 - 14, ci_date = d0 - 16 where room_id = 'main-9901';
  perform private.guest_purge();
  select count(*) into n from public.guest_info where room_id = 'main-9901' and phone1 is null and name = '시험손님';
  ok := n = 1; out := out || format(E'\n[%s] 퇴실 15일: 연락처만 지움(이름 · 예약번호는 남음)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  update public.guest_info set co_at = now() - interval '31 days', plan_out = d0 - 30, ci_date = d0 - 32 where room_id = 'main-9901';
  perform private.guest_purge();
  select count(*) into n from public.guest_info where room_id = 'main-9901';
  ok := n = 0; out := out || format(E'\n[%s] 퇴실 31일: 줄 삭제', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  raise exception '0028 시험 결과(모두 되돌림): 실패 %건%', fails, out;
end $t$;
