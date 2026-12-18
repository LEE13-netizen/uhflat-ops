-- 0083 DB 명단 연락처 + 메신저(guest_contacts) 시험 — 시험 DB(uhc-ops-staging), 0062 · 0071 · 0083 적용 뒤. 0071 시험을 그대로 옮기고 메신저 줄(T83-6)을 더함. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: fo01(프론트) · hk.admin(키핑 부서장) · boss.test(OWNER) + 프로필 없는 가짜 uid(공용 PIN 흉내, app_metadata 부서 FO).
-- 등급 · 서약은 이 묶음 안에서만 바꿈. 손님 이름 · 번호는 지어낸 것, 객실은 시험용 *-T83-*. 로컬판 없음(0071 로컬판이 권한 · 서약 갈래를 봄)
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
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare tr jsonb; out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; t date := (now() at time zone 'Asia/Seoul')::date;
  fo uuid; fo2 uuid; hkh uuid; own uuid; pin uuid; dFO uuid; dHK uuid; nlog int; nlog2 int; Q text := 'contacts';
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into own from public.profiles where login_id = 'boss.test'; pin := gen_random_uuid();
  if exists (select 1 from public.guest_info where room_id like '%-T83-%') then raise exception '시험 객실 *-T83-*에 이미 기록 있음'; end if;
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  foreach fo2 in array array[fo, own, hkh] loop
    if not exists (select 1 from public.staff_pledges where user_id = fo2 and version >= 3) then
      perform pg_temp.who(fo2); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo2, 3, 'ko');
    end if;
  end loop;
  fo2 := null;
  perform pg_temp.who(null);
  -- 가짜 예약: T83-1 연락처 둘 · T83-2 연락처 없음 · T83-3 사라짐 · T83-4 노쇼 · T83-5 기간 밖
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src) values
    ('SEOCHO', 'main-T83-1', t - 3, t - 1, '가짜팔일', 'ZZ-8300001', '01083000001', 'resv', '+8613000000083', 'clean', 'sheet'),
    ('SEOCHO', 'main-T83-2', t - 3, t - 2, '가짜팔이', 'ZZ-8300002', null, null, null, null, 'sheet'),
    ('SEOCHO', 'main-T83-3', t - 3, t - 2, '가짜팔삼', 'ZZ-8300003', '01083000003', 'resv', null, null, 'sheet'),
    ('SEOCHO', 'annex-T83-4', t - 2, t - 1, '가짜팔사', 'ZZ-8300004', '01083000004', 'resv', null, null, 'sheet'),
    ('SEOCHO', 'annex-T83-5', t - 40, t - 39, '가짜팔오', 'ZZ-8300005', '01083000005', 'resv', null, null, 'sheet'),
    ('SEOCHO', 'annex-T83-6', t - 3, t - 1, '가짜팔육', 'ZZ-8300006', null, null, null, null, 'sheet');
  update public.guest_info set msg_id = 'fakewhats83', msg_kind = '왓츠앱' where room_id = 'annex-T83-6';   -- 0083: 번호 없이 메신저만
  update public.guest_info set gone_at = now() where room_id = 'main-T83-3';
  update public.guest_info set noshow_at = now() where room_id = 'annex-T83-4';

  -- 1 프론트(개인 · 서약 3): 연락처 있는 줄만, 사라짐 · 노쇼 · 기간 밖 빠짐
  select count(*) into nlog from public.guest_view_log where uid = fo;
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  -- 시험 DB에는 다른 가짜 손님도 있으므로 *-T83-* 줄만 본다
  select coalesce(jsonb_agg(e), '[]') into tr from jsonb_array_elements(j -> 'rows') e where e ->> 'room' like '%-T83-%';
  ok := j ->> '_ok' = 'true' and jsonb_array_length(tr) = 2
        and exists (select 1 from jsonb_array_elements(tr) e where e ->> 'room' = 'main-T83-1' and e ->> 'phone1' = '01083000001' and e ->> 'phone2' = '+8613000000083' and e ->> 'resKey' = 'ZZ8300001' and e -> 'msgId' = 'null'::jsonb)
        and exists (select 1 from jsonb_array_elements(tr) e where e ->> 'room' = 'annex-T83-6' and e -> 'phone1' = 'null'::jsonb and e ->> 'msgId' = 'fakewhats83' and e ->> 'msgKind' = '왓츠앱');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 프론트: 번호 있는 줄 + 메신저만 있는 줄(0083), 사라짐 · 노쇼 · 연락처 없음 · 기간 밖 빠짐 — n=' || coalesce(j ->> 'n', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 돌려주는 칸: 이름 · 플랫폼 · 예약번호 원문 없음
  ok := not exists (select 1 from jsonb_array_elements(j -> 'rows') e where e ? 'name' or e ? 'resNo' or e ? 'platform') and position('가짜' in j::text) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 돌려주는 칸에 이름 · 예약번호 원문 · 플랫폼 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 조회 기록: 한 번 부르면 한 줄(contacts · 건수 · 칸 이름 phone, 값 없음)
  perform pg_temp.who(null);
  select count(*) into nlog2 from public.guest_view_log where uid = fo;
  ok := nlog2 = nlog + 1 and exists (select 1 from public.guest_view_log where uid = fo and act = 'contacts' and n = (j ->> 'n')::int and fields = array['phone','msg'] and ref_date = t - 10);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 조회 기록 1줄(contacts · 건수 · 칸 이름 phone · msg만) — ' || nlog || '→' || nlog2 || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 기간: 366일 받음 · 367일 거절 · 거꾸로 거절
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 366, t));
  j2 := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 367, t));
  ok := j ->> '_ok' = 'true' and j2 ->> '_err' = '22023';
  j2 := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t, t - 1));
  ok := ok and j2 ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 기간 366일 받음 · 367일 · 거꾸로 거절' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 OWNER 통과
  perform pg_temp.who(own);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  ok := j ->> '_ok' = 'true' and exists (select 1 from jsonb_array_elements(j -> 'rows') e where e ->> 'room' = 'main-T83-1');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 OWNER 통과 — ' || coalesce(j ->> 'n', j ->> 'msg', '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 키핑 부서장 거절(서약 했어도)
  perform pg_temp.who(hkh);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 키핑 부서장 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 공용 PIN(프로필 없음 · app_metadata 부서 FO) 거절
  perform pg_temp.who(pin, '{"dept":"FO"}'::jsonb);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%공용%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 공용 PIN 계정 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 로그인 없음 거절(서약 안 한 계정 거절은 로컬판에서 봄)
  perform pg_temp.who(null);
  execute 'set local role authenticated';
  j2 := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  execute 'reset role';
  ok := j2 ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 로그인 없음 거절 — ' || coalesce(j2 ->> 'msg', '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 표 직접 읽기는 여전히 막힘(함수로만)
  perform pg_temp.who(fo);
  j := pg_temp.tryj('select jsonb_build_object(''n'', count(*)) from public.guest_info');
  ok := j ->> '_err' is not null or (j ->> 'n')::int = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 프론트도 guest_info 표 직접 읽기 막힘 — ' || coalesce(j ->> 'msg', j ->> 'n', '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 결정 135: contacts도 하루 100번 셈에 들어감(OWNER guest_heavy)
  perform pg_temp.who(null);
  insert into public.guest_view_log (branch_id, uid, dept, act, ref_date, n, fields)
    select 'SEOCHO', fo, 'FO', 'contacts', t, 1, array['phone'] from generate_series(1, 101);
  perform pg_temp.who(own);
  j := pg_temp.tryj('select jsonb_build_object(''h'', public.guest_heavy())');
  ok := j ->> '_ok' = 'true' and exists (select 1 from jsonb_array_elements(j -> 'h') e where e ->> 'uid' = fo::text);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 하루 100번 알림(135)에 contacts 셈 — ' || left(coalesce(j::text, ''), 80) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 기한 지난 연락처는 부르기 전에 지움(0050 3개월 그대로)
  perform pg_temp.who(null);
  update public.guest_info set ci_date = t - 100, plan_out = t - 95, co_at = now() - interval '95 days' where room_id in ('main-T83-1', 'annex-T83-6');
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 120, t));
  select coalesce(jsonb_agg(e), '[]') into tr from jsonb_array_elements(j -> 'rows') e where e ->> 'room' like '%-T83-%';
  ok := j ->> '_ok' = 'true' and jsonb_array_length(tr) = 1 and tr -> 0 ->> 'room' = 'annex-T83-5';   -- T83-1은 빠지고 기간 안 T83-5만
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 퇴실 3개월 지난 연락처 · 메신저는 돌려주지 않음(먼저 지움) — n=' || coalesce(j ->> 'n', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'0083 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
