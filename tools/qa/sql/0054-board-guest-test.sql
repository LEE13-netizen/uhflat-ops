-- 0054 판 성함 · [입실] · [노쇼] · 객실 변경 직급별 시험 — 시험 DB(uhc-ops-staging), 0028 · 0039 · 0045 · 0050 · 0054 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: boss.test · fo01 · hk.admin (등급은 이 묶음 안에서만 바꿈). 손님 이름 · 번호는 지어낸 것, 객실은 시험용 T54-*
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.tryj(q text) returns jsonb language plpgsql as $w$
declare j jsonb;
begin execute q into j; return coalesce(j, '{}'::jsonb) || '{"_ok":true}'; exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm); end $w$;
-- roomSvc 문서 저장(화면이 하는 것과 같은 ops_docs 쓰기). 결과 = 성공 / 오류 문구
create or replace function pg_temp.svc(d date, room text, extra jsonb) returns jsonb language plpgsql as $w$
begin
  insert into public.ops_docs (col, id, data) values ('roomSvc', to_char(d, 'YYYY-MM-DD') || '__' || room,
    jsonb_build_object('date', to_char(d, 'YYYY-MM-DD'), 'roomId', room) || extra)
  on conflict (col, id) do update set data = public.ops_docs.data || excluded.data;
  return '{"_ok":true}';
exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm);
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; own uuid; fo uuid; hkh uuid; dFO uuid; dHK uuid; t date := (now() at time zone 'Asia/Seoul')::date;
  B text; nlog int; ci jsonb := jsonb_build_object('ci', jsonb_build_object('at', 1, 'by', '시험'));
begin
  select user_id into own from public.profiles where login_id = 'boss.test'; select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  if exists (select 1 from public.guest_info where room_id like 'T54-%') then raise exception '시험 객실 T54-*에 이미 줄이 있음'; end if;
  B := format('select public.guest_board(%L::date)', t);

  -- 1 연동(서버): 오늘 입실 101 · 투숙 중 102 · 오늘 퇴실 103 · 오늘 입실(노쇼 될) 104 · 미래 105 · 투숙 중 106
  perform pg_temp.who(null);
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'T54-101', 'ci', t,     'out', t + 2, 'name', '가짜하나', 'resNo', 'ZZ-5400001', 'phones', jsonb_build_array('01000005401')),
    jsonb_build_object('room', 'T54-102', 'ci', t - 2, 'out', t + 1, 'name', '가짜둘',   'resNo', 'ZZ-5400002'),
    jsonb_build_object('room', 'T54-103', 'ci', t - 3, 'out', t,     'name', '가짜셋',   'resNo', 'ZZ-5400003'),
    jsonb_build_object('room', 'T54-104', 'ci', t,     'out', t + 1, 'name', '가짜넷',   'resNo', 'ZZ-5400004'),
    jsonb_build_object('room', 'T54-105', 'ci', t + 5, 'out', t + 6, 'name', '가짜다섯', 'resNo', 'ZZ-5400005'),
    jsonb_build_object('room', 'T54-106', 'ci', t - 1, 'out', t + 3, 'name', '가짜여섯', 'resNo', 'ZZ-5400006'),
    jsonb_build_object('room', 'T54-107', 'ci', t + 5, 'out', t + 6, 'name', '가짜일곱', 'resNo', 'ZZ-5400007')), 'SEOCHO');
  ok := (j ->> 'ok')::int = 7;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 연동 7건 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 [입실] 전: 판 성함 0줄(157: 실제 입실 뒤에만)
  perform pg_temp.who(fo);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= 3) then
    insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko');
  end if;
  j := pg_temp.tryj(B);
  ok := j ->> '_ok' = 'true' and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' like 'T54-%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 [입실] 전 판 성함 없음 — ' || coalesce(j ->> 'msg', (j -> 'rows')::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 프론트가 [입실](roomSvc ci) 저장: 101(오늘) · 102(입실일 t-2) · 103(입실일 t-3) · 106(입실일 t-1)
  j := pg_temp.svc(t, 'T54-101', ci); ok := j ->> '_ok' = 'true';
  j := pg_temp.svc(t - 2, 'T54-102', ci); ok := ok and j ->> '_ok' = 'true';
  j := pg_temp.svc(t - 3, 'T54-103', ci); ok := ok and j ->> '_ok' = 'true';
  j := pg_temp.svc(t - 1, 'T54-106', ci); ok := ok and j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 프론트 [입실] 저장(roomSvc ci) — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 판 성함: 101 · 102 · 106 = 투숙 중(in), 103 = 오늘 퇴실 · 퇴실 처리 전(out), 104(입실 안 함) 없음, 예약번호 · 연락처 없음
  j := pg_temp.tryj(B);
  ok := (select count(*) from jsonb_array_elements(j -> 'rows') x where x ->> 'room' like 'T54-%') = 4
        and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-101' and x ->> 'name' = '가짜하나' and x ->> 'k' = 'in')
        and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-103' and x ->> 'k' = 'out')
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-104')
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ? 'resNo' or x ? 'phone1' or x ? 'resLast4');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 판 성함 = [입실]된 4실(퇴실 처리 전 1 포함) · 번호 없음 — ' || coalesce(j ->> 'msg', (j -> 'rows')::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 같은 날짜 판을 30분 안에 다시 봐도 조회 기록 1줄
  j := pg_temp.tryj(B);
  perform pg_temp.who(null);
  select count(*) into nlog from public.guest_view_log where uid = fo and act = 'board' and ref_date = t and at > now() - interval '5 minutes';
  ok := nlog = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 판 조회 기록 30분 묶음(3번 봄 → 1줄) — ' || nlog || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 범위 밖 날짜 거절
  perform pg_temp.who(fo); j := pg_temp.tryj(format('select public.guest_board(%L::date)', t - 10));
  ok := j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 판 성함 10일 전 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 키핑 부서장: [입실] 저장 거절 · 판 성함 거절 · 노쇼 · 옮기기 거절
  perform pg_temp.who(hkh);
  j := pg_temp.svc(t, 'T54-104', ci);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%입실%';
  j := pg_temp.tryj(B); ok := ok and j ->> '_err' = '42501';
  j := pg_temp.tryj(format('select public.guest_noshow(%L, %L::date, true)', 'T54-104', t)); ok := ok and j ->> '_err' = '42501';
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-101', t, 'T54-201')); ok := ok and j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 키핑 부서장: [입실] 저장 · 판 성함 · 노쇼 · 옮기기 모두 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.svc(t, 'T54-104', jsonb_build_object('noshow', jsonb_build_object('at', 1)));
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%노쇼%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 키핑 부서장: roomSvc 노쇼 칸 저장 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 공용 PIN 계정(프론트) = 판 성함 거절
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'::jsonb); j := pg_temp.tryj(B);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 공용 PIN(프론트) 판 성함 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 노쇼: 프론트 켬 → 줄 noshow · 미래 예약은 거절 · 끔(되돌리기)
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_noshow(%L, %L::date, true)', 'T54-104', t));
  ok := (j -> 'row' ->> 'noshow')::boolean and j -> 'row' ->> 'state' = 'noshow';
  j := pg_temp.tryj(format('select public.guest_noshow(%L, %L::date, true)', 'T54-105', t + 5)); ok := ok and j ->> '_err' = '22023';
  j := pg_temp.tryj(format('select public.guest_noshow(%L, %L::date, false)', 'T54-104', t)); ok := ok and not (j -> 'row' ->> 'noshow')::boolean;
  j := pg_temp.tryj(format('select public.guest_noshow(%L, %L::date, true)', 'T54-104', t)); ok := ok and (j -> 'row' ->> 'noshow')::boolean;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 노쇼 켬 · 미래 거절 · 끔(되돌리기) · 다시 켬 — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 옮기기: 101 → 201(빈방) = 됨 · movedFrom 101 · 판 성함이 새 방으로(ci는 화면이 옮김 — 여기서는 새 방 문서에 ci를 넣음)
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-101', t, 'T54-201'));
  ok := j -> 'row' ->> 'room' = 'T54-201' and j -> 'row' ->> 'movedFrom' = 'T54-101';
  perform pg_temp.svc(t, 'T54-201', ci);
  j := pg_temp.tryj(B);
  ok := ok and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-201' and x ->> 'name' = '가짜하나')
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-101');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 빈방으로 옮김 · 판 성함 새 방 — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 12 투숙 중인 방으로는 거절 · 같은 방 거절
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-102', t - 2, 'T54-106'));
  ok := j ->> '_err' = '22023' and j ->> 'msg' like '%빈방%';
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-102', t - 2, 'T54-102')); ok := ok and j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 투숙 중인 방 · 같은 방으로 옮기기 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 13 158 = 가: 예약표가 아직 옛 방(101)이면 옛 방에 줄을 되살리지 않고 옮긴 줄을 고침 · 예약표가 새 방을 가리키면 "다름" 풀림
  perform pg_temp.who(null);
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'T54-101', 'ci', t, 'out', t + 3, 'name', '가짜하나', 'resNo', 'ZZ-5400001')), 'SEOCHO');
  ok := not exists (select 1 from public.guest_info where room_id = 'T54-101')
        and (select plan_out = t + 3 and moved_from = 'T54-101' from public.guest_info where room_id = 'T54-201');
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'T54-201', 'ci', t, 'out', t + 3, 'name', '가짜하나', 'resNo', 'ZZ-5400001')), 'SEOCHO');
  ok := ok and (select moved_from is null from public.guest_info where room_id = 'T54-201');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 연동: 옛 방에 되살리지 않음 · 예약표가 새 방이면 다름 풀림 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 14 옮긴 미래 예약은 "사라진 줄"로 적지 않음(예약표에는 옛 방 105로 있음). 대조: 옮기지 않은 107은 예약표에서 빠지면 취소 표시
  --    시험 DB의 다른 미래 줄은 읽은 목록에 넣어 둔다(그래야 한꺼번에 사라짐 보류가 걸리지 않고 실제 판정이 돈다)
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-105', t + 5, 'T54-205'));
  perform pg_temp.who(null);
  j := public.guest_put_sync('[]'::jsonb, 'SEOCHO', jsonb_build_object('from', t + 4, 'to', t + 6, 'keys',
         coalesce((select jsonb_agg(jsonb_build_array(g.room_id, g.ci_date)) from public.guest_info g
                    where g.branch_id = 'SEOCHO' and g.ci_date between t + 4 and t + 6 and g.room_id not like 'T54-%'), '[]'::jsonb)
         || jsonb_build_array(jsonb_build_array('T54-105', t + 5))));
  ok := (select gone_at is null and moved_from = 'T54-105' from public.guest_info where room_id = 'T54-205')
        and (select gone_at is not null from public.guest_info where room_id = 'T54-107') and (j ->> 'gone')::int = 1 and j ->> 'goneHold' is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 옮긴 미래 예약은 취소 표시 안 함 · 옮기지 않은 107은 취소 표시(대조) — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 15 퇴실 처리(roomSvc co) 뒤: 판에서 빠짐 · 옮기기 거절
  perform pg_temp.who(fo);
  perform pg_temp.svc(t, 'T54-103', jsonb_build_object('co', jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint, 'by', '시험')));
  j := pg_temp.tryj(B);
  ok := not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-103');
  j := pg_temp.tryj(format('select public.guest_move(%L, %L::date, %L)', 'T54-103', t - 3, 'T54-203')); ok := ok and j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 퇴실 처리 뒤 판에서 빠짐 · 옮기기 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 16 OWNER도 판 성함 · 옮기기 됨
  perform pg_temp.who(own);
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= 3) then
    insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, 3, 'ko');
  end if;
  j := pg_temp.tryj(B);
  ok := j ->> '_ok' = 'true' and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T54-201');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 16 OWNER 판 성함 — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 17 감사 기록(0039)에 이름 · 예약번호 · 연락처 값 없음, 옮긴 방 번호는 남음 · 조회 기록 move · noshow
  perform pg_temp.who(null);
  ok := not exists (select 1 from private.biz_audit a where a.tbl = 'public.guest_info' and a.room like 'T54-%'
                     and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '(가짜|ZZ-5400|01000005401)')
        and exists (select 1 from private.biz_audit a where a.tbl = 'public.guest_info' and a.room like 'T54-%' and coalesce(a.after::text, '') like '%moved_from%')
        and (select count(*) from public.guest_view_log where uid = fo and act = 'move' and at > now() - interval '5 minutes') = 2
        and (select count(*) from public.guest_view_log where uid = fo and act = 'noshow' and at > now() - interval '5 minutes') = 3;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 17 감사 기록 손님 값 없음 · 옮김 기록 · 조회 기록 move 2 · noshow 3' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'%\n0054 결과: % 통과 / % 실패 (모두 되돌림)', out, npass, fails;
end $t$;
