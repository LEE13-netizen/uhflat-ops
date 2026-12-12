-- 0058 손님 찾기 1년 · 100줄 쪽 넘기기 시험 — 시험 DB(uhc-ops-staging), 0050 · 0058 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: boss.test · fo01 · hk.admin (등급 · 서약은 이 묶음 안에서만 바꿈). 손님 이름 · 번호는 지어낸 것, 객실은 시험용 T58-*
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; j3 jsonb; own uuid; fo uuid; hkh uuid; dFO uuid; dHK uuid;
  t date := (now() at time zone 'Asia/Seoul')::date; arr jsonb := '[]'; i int; nlog int;
  Q text := '가짜오팔'; F date; T2 date;
begin
  select user_id into own from public.profiles where login_id = 'boss.test'; select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= 3) then
    perform pg_temp.who(fo);   -- 0034 규칙: 동의는 본인만
    insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko');
    perform pg_temp.who(null);
  end if;
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= 3) then
    perform pg_temp.who(own);
    insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, 3, 'ko');
    perform pg_temp.who(null);
  end if;
  F := t - 301; T2 := t + 65;   -- 366일

  -- 1 연동(서버): 가짜 예약 230건(지난 300일 ~ 앞으로 60일, 방 5개 돌림)
  for i in 0..229 loop
    arr := arr || jsonb_build_array(jsonb_build_object('room', 'T58-' || (i % 5), 'ci', t - 300 + i, 'out', t - 299 + i,
      'name', Q || i, 'resNo', 'ZZ-58' || lpad(i::text, 5, '0'), 'platform', '플랫폼가'));
  end loop;
  perform pg_temp.who(null);
  j := public.guest_put_sync(arr, 'SEOCHO');
  ok := (select count(*) from public.guest_info where room_id like 'T58-%' and branch_id = 'SEOCHO') = 230;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 연동 230건 — ' || left(j::text, 120) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 프론트: 366일 받음 · 367일 거절
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date)', Q, F, T2));
  j2 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date)', Q, F - 1, T2));
  ok := j ->> '_ok' = 'true' and j2 ->> '_err' = '22023' and j2 ->> 'msg' like '%1년%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 기간 366일 받음 · 367일 거절 — ' || coalesce(j2 ->> 'msg', j2::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 첫 쪽(인자 3개 = 옛 화면 호출) = 100줄 · total 230 · more
  ok := jsonb_array_length(j -> 'rows') = 100 and (j ->> 'total')::int = 230 and (j ->> 'more')::boolean and (j ->> 'offset')::int = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 첫 쪽 100줄 · 전체 230 · 다음 있음(옛 호출 모양) — rows=' || coalesce(jsonb_array_length(j -> 'rows')::text, '?') || ' total=' || coalesce(j ->> 'total', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 둘째 쪽 100줄, 첫 쪽과 겹치지 않음 · 셋째 쪽 30줄, 다음 없음
  j2 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date, null, null, 100)', Q, F, T2));
  j3 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date, null, null, 200)', Q, F, T2));
  ok := jsonb_array_length(j2 -> 'rows') = 100 and (j2 ->> 'more')::boolean
        and jsonb_array_length(j3 -> 'rows') = 30 and not (j3 ->> 'more')::boolean
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') a, jsonb_array_elements(j2 -> 'rows') b where a ->> 'name' = b ->> 'name')
        and (select count(distinct x ->> 'name') from (select jsonb_array_elements(j -> 'rows') x union all select jsonb_array_elements(j2 -> 'rows') union all select jsonb_array_elements(j3 -> 'rows')) z) = 230;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 쪽 넘기기 100 · 100 · 30(겹침 없이 230건 모두) — ' || coalesce(jsonb_array_length(j3 -> 'rows')::text, j3::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 정렬 = 입실 늦은 것부터
  ok := (j -> 'rows' -> 0 ->> 'ci')::date >= (j -> 'rows' -> 99 ->> 'ci')::date and (j -> 'rows' -> 99 ->> 'ci')::date >= (j2 -> 'rows' -> 0 ->> 'ci')::date;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 정렬 입실일 내림차순(쪽 사이도)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 잘못된 쪽 값 거절(50 · -100) · 마지막 뒤 = 빈 목록
  j2 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date, null, null, 50)', Q, F, T2));
  j3 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date, null, null, -100)', Q, F, T2));
  ok := j2 ->> '_err' = '22023' and j3 ->> '_err' = '22023';
  j2 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date, null, null, 300)', Q, F, T2));
  ok := ok and jsonb_array_length(j2 -> 'rows') = 0 and not (j2 ->> 'more')::boolean;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 쪽 값 50 · -100 거절, 마지막 뒤 = 빈 목록' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 돌려주는 칸 그대로: 예약번호 전체 · 연락처 없음, 뒤 4자리 · 플랫폼 있음, 국적 칸 없음(184 = 가)
  ok := not exists (select 1 from jsonb_array_elements(j -> 'rows') x where x ? 'resNo' or x ? 'phone1' or x ? 'phone2' or x ? 'nation')
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') x where length(x ->> 'resLast4') <> 4 or x ->> 'platform' is distinct from '플랫폼가');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 목록 칸 = 뒤 4자리 · 플랫폼, 전체 번호 · 연락처 · 국적 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 키핑 부서장 · 공용 아닌 다른 부서 = 거절(볼 사람 그대로)
  perform pg_temp.who(hkh); j2 := pg_temp.tryj(format('select public.guest_search(%L, %L::date, %L::date)', Q, F, T2));
  ok := j2 ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 키핑 부서장 거절 — ' || coalesce(j2 ->> 'msg', j2::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 OWNER 봄 · 찾기어 없는 1년 목록(book)
  perform pg_temp.who(own); j2 := pg_temp.tryj(format('select public.guest_search(null, %L::date, %L::date)', F, T2));
  ok := j2 ->> '_ok' = 'true' and jsonb_array_length(j2 -> 'rows') = 100 and (j2 ->> 'total')::int >= 230;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 OWNER 1년 목록 100줄 · 전체 ' || coalesce(j2 ->> 'total', j2::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 조회 기록: 프론트 쪽마다 한 줄(search — 받은 4번: 첫 쪽 · 100 · 200 · 300, 거절된 3번은 기록 없음), 건수 = 그 쪽 줄 수, 찾기어 칸 없음
  perform pg_temp.who(null);
  select count(*) into nlog from public.guest_view_log where uid = fo and act = 'search' and at > now() - interval '5 minutes';
  ok := nlog = 4 and exists (select 1 from public.guest_view_log where uid = fo and act = 'search' and n = 30 and at > now() - interval '5 minutes')
        and not exists (select 1 from information_schema.columns where table_name = 'guest_view_log' and column_name in ('q', 'query'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 조회 기록 쪽마다(search ' || nlog || '줄) · 찾기어 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 권한: anon 못 부름 · authenticated 부름 · 옛 5인자 함수 없음
  ok := not has_function_privilege('anon', 'public.guest_search(text, date, date, text, text, integer)', 'execute')
        and has_function_privilege('authenticated', 'public.guest_search(text, date, date, text, text, integer)', 'execute')
        and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'guest_search') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 anon 못 부름 · 함수 하나(6인자)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'%\n0058 결과: % 통과 / % 실패 (모두 되돌림)', out, npass, fails;
end $t$;
