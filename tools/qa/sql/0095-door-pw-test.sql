-- 0095 객실 도어락 비번 시험 — 시험 DB(uhc-ops-staging) 또는 로컬 PG(local-pg.sh). 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 계정은 이 묶음 안에서만 만드는 가짜(t95.*). 비번은 가짜 값(0000 · 0001 …). 지점 = SEOCHO, 객실 = 그 지점 property.main에 있는 방 2개(없으면 묶음 안에서 만듦)
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$
declare v text;
begin execute q into v; return coalesce(v, 'null'); exception when others then return 'ERR ' || sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; s text; j jsonb; BR text := 'SEOCHO';
  rm text; ra text; own uuid; u uuid; dd record; nb0 bigint; nb1 bigint;
  acc jsonb := '{}'::jsonb; k text;
begin
  -- 부서 · 객실 준비
  for k in select unnest(array['FO','HK','FM','MG']) loop
    if not exists (select 1 from public.departments where code = k and branch_id = BR) then
      insert into public.departments (branch_id, code, name, en) values (BR, k, k, k);
    end if;
  end loop;
  insert into public.ops_docs (col, id, data) values ('property', 'main', '{"rooms":{}}') on conflict (col, id) do nothing;
  select min(r) filter (where r like 'main-%'), min(r) filter (where r like 'annex-%') into rm, ra
    from public.ops_docs o, jsonb_object_keys(o.data -> 'rooms') r where o.col = 'property' and o.id = 'main' and o.branch_id = BR;
  if rm is null then rm := 'main-9951'; update public.ops_docs set data = jsonb_set(data, array['rooms', rm], '{"b":"main","no":"9951"}') where col = 'property' and id = 'main'; end if;
  if ra is null then ra := 'annex-9952'; update public.ops_docs set data = jsonb_set(data, array['rooms', ra], '{"b":"annex","no":"9952"}') where col = 'property' and id = 'main'; end if;
  select user_id into own from public.profiles where branch_id = BR and role = 'super_admin' and active limit 1;
  -- 가짜 계정: 키 = 로그인 이름 끝
  for dd in select * from (values ('fo','FO','staff',''), ('fm','FM','staff',''), ('mg','MG','staff',''), ('hkh','HK','dept_admin',''), ('hkm','HK','staff','하우스맨'),
                                  ('maid','HK','staff',''), ('hka','HK','dept_admin',''), ('off','FO','staff',''), ('own','MG','super_admin','')) v(k, d, r, t) loop
    if dd.k = 'own' and own is not null then acc := acc || jsonb_build_object('own', own); continue; end if;
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, title, dept_id, role, must_change_pin, active)
    values (u, BR, 't95.' || dd.k, 't95.' || dd.k || '@x.invalid', '시험' || dd.k, dd.t,
            (select id from public.departments where code = dd.d and branch_id = BR), dd.r::public.staff_role, false, dd.k <> 'off');
    acc := acc || jsonb_build_object(dd.k, u);
  end loop;
  update public.profiles set home_b = 'annex' where user_id = (acc ->> 'hka')::uuid;
  perform pg_temp.who(null);

  -- 1 볼 수 있는가(can): 프론트 · 시설 · 관리 · 키핑 부서장 · 하우스맨 · OWNER = 봄, 룸메이드 · 비활성 · 로그인 없음 = 못 봄 / 고침: 관리만 못 고침
  s := '';
  foreach k in array array['fo','fm','mg','hkh','hkm','own','maid','off'] loop
    perform pg_temp.who((acc ->> k)::uuid); j := public.door_pw_can(); perform pg_temp.who(null);
    s := s || k || '=' || (j ->> 'view') || '/' || (j ->> 'edit') || ',';
  end loop;
  ok := s = 'fo=true/true,fm=true/true,mg=true/false,hkh=true/true,hkm=true/true,own=true/true,maid=false/false,off=false/false,';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 볼 사람 · 고칠 사람 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 표는 앱이 직접 못 읽음
  perform pg_temp.who((acc ->> 'fo')::uuid); s := pg_temp.try('select count(*)::text from private.door_pw'); perform pg_temp.who(null);
  ok := s like 'ERR%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 표 직접 읽기 거절 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 한 방 저장: 프론트 새로 → 시설 바꿈 → 같은 값 = same, 관리 · 룸메이드 거절, 모양 틀림 · 우리 방 아님 거절
  select count(*) into nb0 from private.biz_audit where tbl = 'door_pw';
  perform pg_temp.who((acc ->> 'fo')::uuid);   s := public.door_pw_set(rm, '0000#') ->> 'kind'; perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'fm')::uuid);   s := s || ',' || (public.door_pw_set(rm, ' 0001 ') ->> 'kind') || ',' || (public.door_pw_set(rm, '0001') ->> 'kind'); perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'mg')::uuid);   s := s || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '0002')); perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'maid')::uuid); s := s || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '0002')); perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'fo')::uuid);
  s := s || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '12a4')) || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', 'main-0000x', '0003'))
         || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '00000000000000001'));
  perform pg_temp.who(null);
  ok := s = 'new,changed,same,ERR 42501,ERR 42501,ERR 22023,ERR 22023,ERR 22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 한 방 저장 · 거절 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 감사 기록: 바뀐 2건만(new · changed), 라벨에 호수, 비번 값은 어느 칸에도 없음
  select count(*) into nb1 from private.biz_audit where tbl = 'door_pw';
  select count(*) filter (where (coalesce(before::text, '') || coalesce(after::text, '') || coalesce(label, '') || array_to_string(paths, ',')) ~ '000[01]') into nb0
    from private.biz_audit where tbl = 'door_pw' and doc_id = rm;
  s := (nb1 - (select count(*) from private.biz_audit where tbl = 'door_pw' and doc_id <> rm))::text || '|' || nb0::text || '|'
       || coalesce((select string_agg(after ->> 'kind', ',' order by id) from private.biz_audit where tbl = 'door_pw' and doc_id = rm), '');
  ok := s = '2|0|new,changed';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 감사 기록 2건 · 번호 값 0 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 목록: 관리(보기만)도 봄, 키핑 신관 부서장(home_b = annex)은 본관 방 안 보임 · 본관 방 고치기 거절 · 신관 방은 됨, 룸메이드 목록 거절
  perform pg_temp.who((acc ->> 'mg')::uuid); s := coalesce((select x ->> 'pw' from jsonb_array_elements(public.door_pw_list()) x where x ->> 'room' = rm), 'none'); perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'hka')::uuid);
  s := s || ',' || coalesce((select x ->> 'pw' from jsonb_array_elements(public.door_pw_list()) x where x ->> 'room' = rm), 'none')
         || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '0009')) || ',' || (public.door_pw_set(ra, '0010') ->> 'kind');
  perform pg_temp.who(null);
  perform pg_temp.who((acc ->> 'maid')::uuid); s := s || ',' || pg_temp.try('select public.door_pw_list()::text'); perform pg_temp.who(null);
  ok := s = '0001,none,ERR 22023,new,ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 목록 · 담당 동 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 붙여 넣기: 새로 1 · 바뀜 1 · 같음 0 → 다시 같은 것 = 같음 2. 빈 비번 줄은 건너뜀. 같은 호수 두 번 · 우리 방 아님 = 모두 거절(저장 0)
  perform pg_temp.who((acc ->> 'hkh')::uuid);
  j := public.door_pw_bulk(jsonb_build_array(jsonb_build_object('room', rm, 'pw', '0020'), jsonb_build_object('room', ra, 'pw', '0011')));
  s := (j ->> 'new') || (j ->> 'changed') || (j ->> 'same');
  j := public.door_pw_bulk(jsonb_build_array(jsonb_build_object('room', rm, 'pw', '0020'), jsonb_build_object('room', ra, 'pw', '')));
  s := s || ',' || (j ->> 'new') || (j ->> 'changed') || (j ->> 'same');
  s := s || ',' || pg_temp.try(format('select public.door_pw_bulk(%L)::text', jsonb_build_array(jsonb_build_object('room', rm, 'pw', '0030'), jsonb_build_object('room', rm, 'pw', '0031'))))
         || ',' || pg_temp.try(format('select public.door_pw_bulk(%L)::text', jsonb_build_array(jsonb_build_object('room', rm, 'pw', '0030'), jsonb_build_object('room', 'main-0000x', 'pw', '0031'))));
  perform pg_temp.who(null);
  s := regexp_replace(s, '^([^,]*,[^,]*)', '\1,' || (select pw from private.door_pw where branch_id = BR and room_id = ra));
  -- 첫 묶음: 새로 0(rm은 이미 있음) · 바뀜 2 · 같음 0 → 둘째(빈 비번 줄 건너뜀): 같음 1, 신관 방은 그대로 0011
  ok := s = '020,001,0011,ERR 22023,ERR 22023' and (select pw from private.door_pw where branch_id = BR and room_id = rm) = '0020';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 붙여 넣기 · 거절이면 저장 0 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6-2 붙여 넣기 감사(Ops 11기 답 (b)): 첫 묶음만 한 줄(kind bulk · 호수 2개 · 2실 바뀜), 둘째(바뀐 것 없음) · 거절 = 줄 없음, 방마다 줄 없음, 비번 값 없음
  s := (select count(*) from private.biz_audit where tbl = 'door_pw' and doc_id = 'bulk')::text || '|'
       || coalesce((select (after ->> 'kind') || ',' || jsonb_array_length(after -> 'rooms') || ',' || (label like '도어락 비번 2실 바뀜(붙여 넣기)%')::text
                      from private.biz_audit where tbl = 'door_pw' and doc_id = 'bulk' order by id desc limit 1), '') || '|'
       || (select count(*) from private.biz_audit where tbl = 'door_pw' and doc_id = 'bulk' and (coalesce(after::text, '') || coalesce(label, '')) ~ '00(20|11|30|31)\y')::text || '|'
       || (select count(*) from private.biz_audit where tbl = 'door_pw' and doc_id = ra)::text;
  ok := s = '1|bulk,2,true|0|1';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6-2 붙여 넣기 감사 한 줄 · 호수 목록 · 값 없음 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 지우기(빈 값) = cleared, 감사 라벨 "지움"
  perform pg_temp.who((acc ->> 'fo')::uuid); s := public.door_pw_set(ra, '') ->> 'kind'; perform pg_temp.who(null);
  s := s || ',' || (not exists (select 1 from private.door_pw where branch_id = BR and room_id = ra))::text || ','
       || ((select label from private.biz_audit where tbl = 'door_pw' and doc_id = ra order by id desc limit 1) like '%지움')::text;
  ok := s = 'cleared,true,true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 지우기 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 공용 PIN(부서 계정 — profiles 줄 없음, app_metadata만) = 못 봄 · 다른 지점 직원 = SEOCHO 방 안 보임 · 못 고침
  u := gen_random_uuid(); insert into auth.users (id, raw_app_meta_data) values (u, '{"dept":"FO"}');
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'app_metadata', jsonb_build_object('dept', 'FO'))::text, true);
  perform set_config('request.jwt.claim.sub', u::text, true); execute 'set local role authenticated';
  s := (public.door_pw_can() ->> 'view') || ',' || pg_temp.try('select public.door_pw_list()::text');
  perform pg_temp.who(null);
  insert into public.branches (id, name) values ('T95X', '시험지점') on conflict do nothing;
  insert into public.departments (branch_id, code, name, en) select 'T95X', 'FO', 'FO', 'FO' where not exists (select 1 from public.departments where branch_id = 'T95X' and code = 'FO');
  u := gen_random_uuid(); insert into auth.users (id) values (u);
  insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin)
  values (u, 'T95X', 't95.xfo', 't95.xfo@x.invalid', '시험다른지점', (select id from public.departments where code = 'FO' and branch_id = 'T95X'), 'staff', false);
  perform pg_temp.who(u);
  s := s || ',' || jsonb_array_length(public.door_pw_list())::text || ',' || pg_temp.try(format('select public.door_pw_set(%L, %L)::text', rm, '0040'));
  perform pg_temp.who(null);
  ok := s = 'false,ERR 42501,0,ERR 22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 공용 PIN · 다른 지점 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
