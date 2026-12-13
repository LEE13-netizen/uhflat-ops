-- 0066 판 성함(입실일이 지난 투숙객은 [입실] 없이도) 시험 — 시험 DB(uhc-ops-staging), 0028 · 0050 · 0054 · 0066 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: boss.test · fo01 · hk.admin (등급은 이 묶음 안에서만 바꿈). 손님 이름 · 번호는 지어낸 것, 객실은 시험용 T66-*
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
  R jsonb; f text;
begin
  select user_id into own from public.profiles where login_id = 'boss.test'; select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  if exists (select 1 from public.guest_info where room_id like 'T66-%') then raise exception '시험 객실 T66-*에 이미 줄이 있음'; end if;
  B := format('select public.guest_board(%L::date)', t);

  -- 0 함수 본문: 0066 조건이 들어감(적용 확인)
  f := pg_get_functiondef('public.guest_board(date)'::regprocedure);
  ok := f like '%g.ci_date < p_date or private.guest_ci_done(b, g)%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 0 guest_board에 0066 조건 있음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 1 연동(서버): 101 오늘 입실 · [입실] 함 / 102 연박(입실 2일 전) · [입실] 없음 / 103 오늘 퇴실(입실 3일 전) · [입실] 없음 · 퇴실 처리 전
  --   104 오늘 입실 · [입실] 안 함 / 105 미래 / 106 연박(입실 어제) · [입실] 함 / 107 오늘 퇴실 · 퇴실 처리 함
  perform pg_temp.who(null);
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'T66-101', 'ci', t,     'out', t + 2, 'name', '가짜하나', 'resNo', 'ZZ-6600001', 'phones', jsonb_build_array('01000006601')),
    jsonb_build_object('room', 'T66-102', 'ci', t - 2, 'out', t + 1, 'name', '가짜둘',   'resNo', 'ZZ-6600002'),
    jsonb_build_object('room', 'T66-103', 'ci', t - 3, 'out', t,     'name', 'FAKE LONGFAMILY, THREE', 'resNo', 'ZZ-6600003'),
    jsonb_build_object('room', 'T66-104', 'ci', t,     'out', t + 1, 'name', '가짜넷',   'resNo', 'ZZ-6600004'),
    jsonb_build_object('room', 'T66-105', 'ci', t + 5, 'out', t + 6, 'name', '가짜다섯', 'resNo', 'ZZ-6600005'),
    jsonb_build_object('room', 'T66-106', 'ci', t - 1, 'out', t + 3, 'name', '가짜여섯', 'resNo', 'ZZ-6600006'),
    jsonb_build_object('room', 'T66-107', 'ci', t - 1, 'out', t,     'name', '가짜일곱', 'resNo', 'ZZ-6600007')), 'SEOCHO');
  ok := (j ->> 'ok')::int = 7;
  update public.guest_info set co_at = now() where room_id = 'T66-107';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 연동 7건 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(fo);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= 3) then
    insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko');
  end if;
  j := pg_temp.svc(t, 'T66-101', ci); ok := j ->> '_ok' = 'true';
  j := pg_temp.svc(t - 1, 'T66-106', ci); ok := ok and j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 프론트 [입실] 저장: 101(오늘) · 106(어제) — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 판 성함(0066): 101 · 106 = [입실] 함 / 102 = 연박 · [입실] 없어도 투숙 중 / 103 = 오늘 퇴실(처리 전) · [입실] 없어도 퇴실 손님
  --   104(오늘 입실 · [입실] 전) · 105(미래) · 107(퇴실 처리 끝) 없음 · 번호 · 연락처 칸 없음
  j := pg_temp.tryj(B); R := coalesce(j -> 'rows', '[]');
  ok := (select count(*) from jsonb_array_elements(R) x where x ->> 'room' like 'T66-%') = 4
        and exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-101' and x ->> 'k' = 'in')
        and exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-102' and x ->> 'name' = '가짜둘' and x ->> 'k' = 'in')
        and exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-103' and x ->> 'k' = 'out')
        and exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-106' and x ->> 'k' = 'in')
        and not exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' in ('T66-104', 'T66-105', 'T66-107'))
        and not exists (select 1 from jsonb_array_elements(R) x where x ? 'resNo' or x ? 'phone1' or x ? 'resLast4');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 판 성함: 연박 · 오늘 퇴실은 [입실] 없이도, 오늘 입실은 [입실] 뒤에만 · 번호 없음 — ' || coalesce(j ->> 'msg', (select jsonb_agg(x) from jsonb_array_elements(R) x where x ->> 'room' like 'T66-%')::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 내일 날짜로 보면: 101 · 102 · 106 투숙 중(102는 내일 퇴실 = 퇴실 처리 전 out), 104(오늘 입실 · [입실] 안 함, 내일은 입실일 지남) = 투숙 중으로 보임(한계: 노쇼 처리 전)
  j := pg_temp.tryj(format('select public.guest_board(%L::date)', t + 1)); R := coalesce(j -> 'rows', '[]');
  ok := exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-102' and x ->> 'k' = 'out')
        and exists (select 1 from jsonb_array_elements(R) x where x ->> 'room' = 'T66-104' and x ->> 'k' = 'out');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 내일 판: 입실일이 지난 102 · 104 = 내일 퇴실 손님 성함 — ' || coalesce(j ->> 'msg', (select jsonb_agg(x) from jsonb_array_elements(R) x where x ->> 'room' like 'T66-%')::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 노쇼 처리된 줄은 입실일이 지나도 없음
  perform pg_temp.who(null); update public.guest_info set noshow_at = now() where room_id = 'T66-102'; perform pg_temp.who(fo);
  j := pg_temp.tryj(B);
  ok := not exists (select 1 from jsonb_array_elements(coalesce(j -> 'rows', '[]')) x where x ->> 'room' = 'T66-102');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 노쇼 처리한 연박 줄은 성함 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 조회 기록: 오늘 판을 3번 봄 → 30분 묶음 1줄
  perform pg_temp.who(null);
  select count(*) into nlog from public.guest_view_log where uid = fo and act = 'board' and ref_date = t and at > now() - interval '5 minutes';
  ok := nlog = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 판 조회 기록 30분 묶음 — ' || nlog || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 키핑 부서장 · 공용 PIN(프론트) = 거절(호수만) · 범위 밖 날짜 거절
  perform pg_temp.who(hkh); j := pg_temp.tryj(B); ok := j ->> '_err' = '42501';
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'::jsonb); j := pg_temp.tryj(B); ok := ok and j ->> '_err' = '42501';
  perform pg_temp.who(fo); j := pg_temp.tryj(format('select public.guest_board(%L::date)', t - 10)); ok := ok and j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 키핑 부서장 · 공용 PIN 거절 · 10일 전 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 권한: authenticated만 실행(anon · public 없음)
  perform pg_temp.who(null);
  ok := has_function_privilege('authenticated', 'public.guest_board(date)', 'execute') and not has_function_privilege('anon', 'public.guest_board(date)', 'execute');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 실행 권한 = authenticated만(anon 없음)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'%\n0066 결과: % 통과 / % 실패 (모두 되돌림)', out, npass, fails;
end $t$;
