-- 0050 손님 장부 직급별 시험 — 시험 DB(uhc-ops-staging), 0028 · 0039 · 0045 · 0050 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: boss.test · fo01 · hk.admin (등급은 이 묶음 안에서만 바꿈). 손님 이름 · 번호는 지어낸 것, 객실은 시험용 T50-*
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; own uuid; fo uuid; hkh uuid; dFO uuid; dHK uuid; t date := (now() at time zone 'Asia/Seoul')::date;
  S text; R text; vv int;
begin
  select user_id into own from public.profiles where login_id = 'boss.test'; select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  if exists (select 1 from public.staff_pledges where user_id = fo and version >= 3) then raise exception 'fo01에 이미 판 3 동의가 있어 2번 시험을 할 수 없음'; end if;
  S := format('select public.guest_search(%L, %L::date, %L::date)', '가짜손님', t, t + 30);
  R := format('select public.guest_recon(%L::date, %L::date)', t - 5, t + 40);

  -- 연동(서버, 로그인 없음): 가짜 예약 3건
  perform pg_temp.who(null);
  j := public.guest_put_sync(jsonb_build_array(
    jsonb_build_object('room', 'T50-101', 'ci', t + 5, 'out', t + 7, 'name', '가짜손님하나', 'resNo', 'ZZ-5000001', 'phones', jsonb_build_array('01000005001'), 'platform', '플랫폼가', 'sheetPos', '본관 1'),
    jsonb_build_object('room', 'T50-102', 'ci', t + 6, 'out', t + 8, 'name', '가짜손님둘', 'resNo', 'ZZ-5000002'),
    jsonb_build_object('room', 'T50-103', 'ci', t - 1, 'out', t + 1, 'name', '가짜손님셋', 'resNo', 'ZZ-5000003')), 'SEOCHO');
  ok := (j ->> 'ok')::int = 3 and (select count(*) from public.guest_info where room_id like 'T50-%' and src = 'sheet' and branch_id = 'SEOCHO') = 3;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 연동 3건 · src sheet — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 서약 판 3에 동의하지 않은 프론트: 장부 거절(문구 판 3) · 대조는 이름 없이
  perform pg_temp.who(fo); j := pg_temp.tryj(S);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%판 3%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 판 3에 동의하지 않은 프론트 = 장부 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.tryj(R);
  ok := j ->> '_ok' = 'true' and not (j ->> 'full')::boolean and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ? 'name' or x ? 'resKey')
        and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'room' = 'T50-101' and x ->> 'resLast4' = '0001');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 판 3 미동의 프론트 대조 = 이름 · 예약번호 전체 없이 뒤 4자리 — full=' || coalesce(j ->> 'full', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 판 3 동의 뒤: 찾기 · 대조(이름 포함)
  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko');   -- 본인(fo01)으로 동의(0034 규칙: 본인만)
  j := pg_temp.tryj(S);
  ok := jsonb_array_length(j -> 'rows') = 3 and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ? 'resNo' or x ? 'phone1');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 판 3 프론트 찾기 = 3줄(오늘~30일과 겹치는 예정 2 · 투숙 중 1, 뒤 4자리만, 연락처 없음) — ' || coalesce(jsonb_array_length(j -> 'rows')::text, j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.tryj(R);
  ok := (j ->> 'full')::boolean and exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ->> 'name' = '가짜손님하나');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 판 3 프론트 대조 = 이름 포함 — full=' || coalesce(j ->> 'full', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date)', '가', t, t + 30));
  ok := j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 1글자 찾기 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 직접 고친 이름은 연동이 덮지 않음
  perform pg_temp.who(null); select version into vv from public.guest_info where room_id = 'T50-102'; perform pg_temp.who(fo);   -- 표 직접 읽기는 막혀 있어 판 번호는 시험 쪽에서 읽음
  j := pg_temp.tryj(format('select public.guest_put(%L::jsonb, %s)', jsonb_build_object('room', 'T50-102', 'ci', t + 6, 'out', t + 8, 'name', '가짜손님둘고침'), vv));
  perform pg_temp.who(null);
  perform public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'T50-102', 'ci', t + 6, 'out', t + 8, 'name', '가짜손님둘', 'resNo', 'ZZ-5000002')), 'SEOCHO');
  ok := (select name = '가짜손님둘고침' and locked = array['name'] from public.guest_info where room_id = 'T50-102');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 직접 고친 이름 잠김 · 연동이 덮지 않음 — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 사라진 미래 줄 = gone(입실한 줄 그대로). 시험 범위만(T50-* 밖 줄이 없도록 범위를 좁힘: 시험 DB 기존 guest_info 0줄 확인 뒤)
  j := public.guest_put_sync('[]'::jsonb, 'SEOCHO', jsonb_build_object('from', t - 45, 'to', t + 91,
         'keys', jsonb_build_array(jsonb_build_array('T50-101', t + 5))));
  ok := (select gone_at is not null from public.guest_info where room_id = 'T50-102') and (select gone_at is null from public.guest_info where room_id = 'T50-103')
        and (j ->> 'gone')::int = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 예약표에서 사라진 미래 줄만 취소 표시 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 감사 기록(0039)에 이름 · 예약번호 · 연락처 값 없음, 플랫폼 값은 있음
  ok := not exists (select 1 from private.biz_audit a where a.tbl = 'public.guest_info' and a.room like 'T50-%'
                     and (coalesce(a.before::text, '') || coalesce(a.after::text, '')) ~ '(가짜손님|ZZ-5000|01000005001)')
        and exists (select 1 from private.biz_audit a where a.tbl = 'public.guest_info' and a.room like 'T50-%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 감사 기록: 손님 값 없음(칸 이름만) — ' || (select count(*) from private.biz_audit a where a.tbl = 'public.guest_info' and a.room like 'T50-%')::text || '줄' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 키핑 부서장 = 장부 · 대조 모두 거절
  perform pg_temp.who(hkh); j := pg_temp.tryj(S);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 키핑 부서장 장부 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.tryj(R);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 키핑 부서장 대조 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 12 공용 PIN 계정(프론트) = 장부 거절, 대조는 이름 없이(정산 결과 등급이면)
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'::jsonb); j := pg_temp.tryj(S);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 공용 PIN(프론트) 장부 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := pg_temp.tryj(R);
  ok := j ->> '_err' = '42501' or (not (j ->> 'full')::boolean and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ? 'name'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 공용 PIN(프론트) 대조 = 거절 또는 이름 없음 — ' || coalesce(j ->> 'msg', 'full=' || (j ->> 'full')) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 14 많이 찾은 계정: 프론트 거절 · OWNER 봄
  perform pg_temp.who(fo); j := pg_temp.tryj('select public.guest_heavy()');
  ok := j ->> '_err' = '42501';
  perform pg_temp.who(own); j := pg_temp.tryj('select jsonb_build_object(''a'', public.guest_heavy())');
  ok := ok and j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 guest_heavy: 프론트 거절 · OWNER 봄 — ' || coalesce(j ->> 'msg', 'ok') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 15 조회 기록 = search · recon 남음, 검색어 없음
  perform pg_temp.who(null);
  ok := (select count(*) from public.guest_view_log where uid = fo and act = 'search' and at > now() - interval '5 minutes') >= 1
        and (select count(*) from public.guest_view_log where uid = fo and act = 'recon' and at > now() - interval '5 minutes') >= 2
        and not exists (select 1 from information_schema.columns where table_name = 'guest_view_log' and column_name in ('q', 'query'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 조회 기록 search · recon(검색어 칸 없음)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'%\n0050 결과: % 통과 / % 실패 (모두 되돌림)', out, npass, fails;
end $t$;
