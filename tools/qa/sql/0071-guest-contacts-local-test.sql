-- 0071 DB 명단 연락처(guest_contacts) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0071-guest-contacts-local-test.sql)
-- 시험 DB용(기존 시험 계정)은 0071-guest-contacts-test.sql. 가짜 계정 · 가짜 손님(이름 · 번호는 지어낸 것)을 만들고 끝에서 일부러 오류를 내어 모두 되돌린다.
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; t date := (now() at time zone 'Asia/Seoul')::date;
  fo uuid; fo2 uuid; hkh uuid; own uuid; pin uuid; dFO uuid; dHK uuid; nlog int; nlog2 int; Q text := 'contacts';
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  fo := gen_random_uuid(); fo2 := gen_random_uuid(); hkh := gen_random_uuid(); own := gen_random_uuid(); pin := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, fo2, hkh, own, pin]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, false), (fo2, 't.fo2', 't.fo2@x', '시험프론트둘', dFO, 'staff', false, false),
    (hkh, 't.hkh', 't.hkh@x', '시험키핑장', dHK, 'dept_admin', false, false), (own, 't.own', 't.own@x', '시험오너', dFO, 'super_admin', false, false);
  update public.profiles set active = true where user_id in (fo, fo2, hkh, own);
  -- 서약 판 3: fo · own · hkh만(fo2는 안 함 — 거절 확인)
  perform pg_temp.who(fo);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko');
  perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, 3, 'ko');
  perform pg_temp.who(hkh); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hkh, 3, 'ko');
  perform pg_temp.who(null);
  -- 가짜 예약: T71-1 연락처 둘 · T71-2 연락처 없음 · T71-3 사라짐 · T71-4 노쇼 · T71-5 기간 밖
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src) values
    ('SEOCHO', 'main-T71-1', t - 3, t - 1, '가짜칠일', 'ZZ-7100001', '01071000001', 'resv', '+8613000000071', 'clean', 'sheet'),
    ('SEOCHO', 'main-T71-2', t - 3, t - 2, '가짜칠이', 'ZZ-7100002', null, null, null, null, 'sheet'),
    ('SEOCHO', 'main-T71-3', t - 3, t - 2, '가짜칠삼', 'ZZ-7100003', '01071000003', 'resv', null, null, 'sheet'),
    ('SEOCHO', 'annex-T71-4', t - 2, t - 1, '가짜칠사', 'ZZ-7100004', '01071000004', 'resv', null, null, 'sheet'),
    ('SEOCHO', 'annex-T71-5', t - 40, t - 39, '가짜칠오', 'ZZ-7100005', '01071000005', 'resv', null, null, 'sheet');
  update public.guest_info set gone_at = now() where room_id = 'main-T71-3';
  update public.guest_info set noshow_at = now() where room_id = 'annex-T71-4';

  -- 1 프론트(개인 · 서약 3): 연락처 있는 줄만, 사라짐 · 노쇼 · 기간 밖 빠짐
  select count(*) into nlog from public.guest_view_log where uid = fo;
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  ok := j ->> '_ok' = 'true' and (j ->> 'n')::int = 1 and j -> 'rows' -> 0 ->> 'room' = 'main-T71-1' and j -> 'rows' -> 0 ->> 'phone1' = '01071000001'
        and j -> 'rows' -> 0 ->> 'phone2' = '+8613000000071' and j -> 'rows' -> 0 ->> 'resKey' = 'ZZ7100001';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 프론트: 연락처 있는 줄만(사라짐 · 노쇼 · 연락처 없음 · 기간 밖 빠짐) — n=' || coalesce(j ->> 'n', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 돌려주는 칸: 이름 · 플랫폼 · 예약번호 원문 없음
  ok := not (j -> 'rows' -> 0 ? 'name') and not (j -> 'rows' -> 0 ? 'resNo') and not (j -> 'rows' -> 0 ? 'platform') and position('가짜' in j::text) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 돌려주는 칸에 이름 · 예약번호 원문 · 플랫폼 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 조회 기록: 한 번 부르면 한 줄(contacts · 건수 · 칸 이름 phone, 값 없음)
  perform pg_temp.who(null);
  select count(*) into nlog2 from public.guest_view_log where uid = fo;
  ok := nlog2 = nlog + 1 and exists (select 1 from public.guest_view_log where uid = fo and act = 'contacts' and n = 1 and fields = array['phone'] and ref_date = t - 10);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 조회 기록 1줄(contacts · 건수 1 · 칸 이름만) — ' || nlog || '→' || nlog2 || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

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
  ok := j ->> '_ok' = 'true' and (j ->> 'n')::int = 1;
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

  -- 8 서약 판 3 안 한 프론트 거절 · 로그인 없음 거절
  perform pg_temp.who(fo2);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  perform pg_temp.who(null);
  execute 'set local role authenticated';
  j2 := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 10, t));
  execute 'reset role';
  ok := j ->> '_err' = '42501' and j2 ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 서약 안 한 프론트 · 로그인 없음 거절 — ' || coalesce(j ->> 'msg', '') || ' / ' || coalesce(j2 ->> 'msg', '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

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
  update public.guest_info set ci_date = t - 100, plan_out = t - 95, co_at = now() - interval '95 days' where room_id = 'main-T71-1';
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_contacts(%L::date, %L::date)', t - 120, t));
  ok := j ->> '_ok' = 'true' and (j ->> 'n')::int = 1 and j -> 'rows' -> 0 ->> 'room' = 'annex-T71-5';   -- T71-1은 빠지고 기간 안 T71-5만
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 퇴실 3개월 지난 연락처는 돌려주지 않음(먼저 지움) — n=' || coalesce(j ->> 'n', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'0071 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
