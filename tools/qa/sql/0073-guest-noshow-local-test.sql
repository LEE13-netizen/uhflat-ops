-- 0073 [노쇼] — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0073-guest-noshow-local-test.sql)
-- 가짜 계정 · 가짜 손님(이름 · 번호는 지어낸 것)을 만들고 끝에서 일부러 오류를 내어 모두 되돌린다.
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
-- 화면이 실제로 쓰는 저장(ops_merge: 바뀐 칸만 + 이력 한 줄). 결과 = ok / 오류 문구
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room) || patch
  || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; r text; ns_at timestamptz; st text;
  hk uuid; fo uuid; own uuid; dHK uuid; dFO uuid;
  nsj jsonb := jsonb_build_object('ns', jsonb_build_object('at', 1893456000000, 'by', '시험프론트'));
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  hk := gen_random_uuid(); fo := gen_random_uuid(); own := gen_random_uuid();
  insert into auth.users (id) select unnest(array[hk, fo, own]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (hk, 't.hk', 't.hk@x', '시험키핑', dHK, 'dept_admin', false, false), (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, false),
    (own, 't.own', 't.own@x', '시험오너', dFO, 'super_admin', false, false);
  update public.profiles set active = true where user_id in (hk, fo, own);
  if exists (select 1 from public.ops_docs where col = 'roomSvc' and id like '2030-01-16__%-97%') then raise exception '시험 객실 *-97xx에 이미 기록 있음'; end if;
  perform pg_temp.who(null);
  -- 가짜 손님: 9701 오늘 입실 · 9701 다른 입실일 · 9702 사라진 줄 · 9703 다른 방
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values
    ('SEOCHO', 'main-9701', '2030-01-16', '2030-01-18', '가짜노쇼', 'ZZ-9701', 'sheet'),
    ('SEOCHO', 'main-9701', '2030-01-10', '2030-01-12', '가짜지난', 'ZZ-9711', 'sheet'),
    ('SEOCHO', 'main-9702', '2030-01-16', '2030-01-17', '가짜사라짐', 'ZZ-9702', 'sheet'),
    ('SEOCHO', 'main-9703', '2030-01-16', '2030-01-17', '가짜옆방', 'ZZ-9703', 'sheet');
  update public.guest_info set gone_at = now() where room_id = 'main-9702';

  -- 1 키핑 부서장 [노쇼] 거절(프론트만 쓰는 칸)
  perform pg_temp.who(hk); r := pg_temp.m('main-9701', nsj);
  ok := r like '42501%노쇼%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 키핑이 노쇼 칸 저장 → 거절 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 프론트 [노쇼] 허용 → 그 방 · 그 입실일 줄 noshow_at = ns.at
  perform pg_temp.who(fo); r := pg_temp.m('main-9701', nsj);
  perform pg_temp.who(null);
  select noshow_at, private.guest_state(g) into ns_at, st from public.guest_info g where room_id = 'main-9701' and ci_date = '2030-01-16';
  ok := r = 'ok' and ns_at = to_timestamp(1893456000) and st = 'noshow';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 프론트 노쇼 → noshow_at 옮겨 적음 · 상태 noshow — ' || r || ' ' || coalesce(ns_at::text, 'null') || ' ' || coalesce(st, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 같은 방 다른 입실일 줄 · 옆 방은 그대로
  ok := (select noshow_at is null from public.guest_info where room_id = 'main-9701' and ci_date = '2030-01-10')
    and (select noshow_at is null from public.guest_info where room_id = 'main-9703');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 다른 입실일 · 다른 방 줄은 바뀌지 않음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 사라진 줄(gone_at)은 노쇼를 붙이지 않음
  perform pg_temp.who(fo); r := pg_temp.m('main-9702', nsj); perform pg_temp.who(null);
  ok := r = 'ok' and (select noshow_at is null from public.guest_info where room_id = 'main-9702');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 예약표에서 사라진 줄에는 노쇼를 붙이지 않음 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 [노쇼 취소](ns = null) → noshow_at 지움(되돌리기)
  perform pg_temp.who(fo); r := pg_temp.m('main-9701', jsonb_build_object('ns', null)); perform pg_temp.who(null);
  ok := r = 'ok' and (select noshow_at is null from public.guest_info where room_id = 'main-9701' and ci_date = '2030-01-16');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 노쇼 취소 → noshow_at 지움 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 키핑이 노쇼 취소(ns 바꾸기)도 거절 · [입실](ci)도 그대로 프론트만(0054)
  perform pg_temp.who(fo); r := pg_temp.m('main-9703', nsj);
  perform pg_temp.who(hk); r := pg_temp.m('main-9703', jsonb_build_object('ns', null));
  ok := r like '42501%노쇼%';
  r := r || ' | ' || pg_temp.m('main-9703', jsonb_build_object('ci', jsonb_build_object('at', 1893456000000, 'by', '시험키핑')));
  ok := ok and r like '%42501%입실%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 키핑의 노쇼 취소 · 입실 저장 거절 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 OWNER는 노쇼 저장 허용
  perform pg_temp.who(own); r := pg_temp.m('main-9703', jsonb_build_object('ns', null)); perform pg_temp.who(null);
  ok := r = 'ok' and (select noshow_at is null from public.guest_info where room_id = 'main-9703');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 OWNER 노쇼 취소 허용 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'0073 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
