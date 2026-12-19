-- 0086 감사 로그 「로그인 기록」(audit_logins · audit_logout) · audit_list 사람 줄만(p.human) 시험 — 시험 DB(uhc-ops-staging), 0086 적용 뒤.
-- 끝에서 일부러 오류를 내어 모두 되돌린다. 계정: fo01(프론트 일반) · hk.admin(키핑 부서장) · boss.test(OWNER) + 프로필 없는 가짜 uid(공용 PIN 흉내).
-- 등급은 이 묶음 안에서만 바꾼다. 기기 종류 · 동작은 지어낸 값.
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
  fo uuid; hkh uuid; own uuid; pin uuid; dFO uuid; dHK uuid; n1 int; n2 int; nsys int; mx bigint;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into own from public.profiles where login_id = 'boss.test'; pin := gen_random_uuid();
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  select coalesce(max(id), 0) into mx from public.audit_logs;
  -- 가짜 줄: 프론트 일반 로그인 · 로그아웃, 키핑 부서장 PIN 틀림 · 잠김, 로그인과 상관없는 직원 정보 수정
  insert into public.audit_logs (branch_id, actor_id, action, target_type, target_id, after) values
    ('SEOCHO', fo, 'login', 'profile', fo::text, '{"dev":"휴대폰 · iPhone"}'),
    ('SEOCHO', fo, 'logout', 'profile', fo::text, '{"dev":"휴대폰 · iPhone"}'),
    ('SEOCHO', hkh, 'login_fail', 'profile', hkh::text, '{"failed":3,"dev":"PC · Windows"}'),
    ('SEOCHO', hkh, 'login_locked', 'profile', hkh::text, '{"failed":10,"until":"2099-01-01T00:00:00Z","admin_lock":false,"dev":"PC · Windows"}'),
    ('SEOCHO', own, 'staff_update', 'profile', fo::text, '{"ipt":"zz86"}');

  -- 1 OWNER: 로그인 줄 4개 다 · 직원 정보 수정 줄 없음 · 부서 · 기기 · 틀린 횟수 · IP 칸 없음
  perform pg_temp.who(own);
  j := pg_temp.tryj(format('select public.audit_logins(%L::jsonb)', jsonb_build_object('from', t, 'to', t)));
  select jsonb_agg(e) into j2 from jsonb_array_elements(j -> 'rows') e where (e ->> 'id')::bigint > mx;
  ok := j ->> '_ok' = 'true' and (j ->> 'all')::boolean and jsonb_array_length(coalesce(j2, '[]')) = 4
        and not exists (select 1 from jsonb_array_elements(j2) e where e ->> 'action' = 'staff_update')
        and exists (select 1 from jsonb_array_elements(j2) e where e ->> 'action' = 'login_locked' and (e ->> 'failed')::int = 10 and e ->> 'dept' = 'HK' and e ->> 'dev' = 'PC · Windows')
        and exists (select 1 from jsonb_array_elements(j2) e where e ->> 'action' = 'logout' and e ->> 'dept' = 'FO')
        and position('ipt' in j::text) = 0 and position('login_id' in j::text) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 OWNER: 로그인 줄 4 · 다른 동작 없음 · 부서 · 기기 · 틀린 횟수 · IP 없음 — ' || left(coalesce(j2::text, j::text), 200) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 키핑 부서장: 키핑 계정 줄만(프론트 로그인 · 로그아웃 안 보임)
  perform pg_temp.who(hkh);
  j := pg_temp.tryj(format('select public.audit_logins(%L::jsonb)', jsonb_build_object('from', t, 'to', t)));
  select jsonb_agg(e) into j2 from jsonb_array_elements(j -> 'rows') e where (e ->> 'id')::bigint > mx;
  ok := j ->> '_ok' = 'true' and not (j ->> 'all')::boolean and jsonb_array_length(coalesce(j2, '[]')) = 2
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') e where e ->> 'dept' is distinct from 'HK');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 키핑 부서장: 키핑 계정 줄만(2) — ' || left(coalesce(j2::text, j::text), 160) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 프론트 일반 직원 · 4 공용 PIN 흉내: 거절
  perform pg_temp.who(fo);
  j := pg_temp.tryj('select public.audit_logins(''{}''::jsonb)');
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 프론트 일반 직원 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(pin, '{"dept":"FO"}'::jsonb);
  j := pg_temp.tryj('select public.audit_logins(''{}''::jsonb)');
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 공용 PIN 계정 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 audit_list: p.human 없으면 그대로, human = 사람 줄만(시스템 줄 수만큼 적음)
  perform pg_temp.who(null);
  select count(*) filter (where actor_kind = 'system') into nsys from (select actor_kind from private.biz_audit where branch_id = 'SEOCHO' order by id desc limit 500) q;
  perform pg_temp.who(own);
  j := pg_temp.tryj('select public.audit_list(''{"limit":500}''::jsonb)');
  j2 := pg_temp.tryj('select public.audit_list(''{"limit":500,"human":true}''::jsonb)');
  n1 := jsonb_array_length(j -> 'rows'); n2 := jsonb_array_length(j2 -> 'rows');
  ok := j ->> '_ok' = 'true' and j2 ->> '_ok' = 'true'
        and exists (select 1 from jsonb_array_elements(j -> 'rows') e where e ->> 'actor_kind' = 'system') = (nsys > 0)
        and not exists (select 1 from jsonb_array_elements(j2 -> 'rows') e where e ->> 'actor_kind' = 'system')
        and (nsys = 0 or n2 <= n1);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 audit_list: human 없음 = 그대로(시스템 줄 ' || nsys || ' 포함) · human = 사람 줄만 — ' || n1 || ' → ' || n2 || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 audit_logout: 개인 계정 1줄 · 기기 글자 거름 · 24자, 공용 PIN 흉내 = 남기지 않음
  perform pg_temp.who(fo);
  j := pg_temp.tryj('select jsonb_build_object(''r'', public.audit_logout(''휴대폰 · iPhone<script>alert(1)</script>aaaaaaaaaaaaaaaa''))');
  perform pg_temp.who(pin, '{"dept":"FO"}'::jsonb);
  j2 := pg_temp.tryj('select jsonb_build_object(''r'', public.audit_logout(''PC''))');
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and j2 ->> '_ok' = 'true'
        and (select count(*) from public.audit_logs where id > mx and action = 'logout' and actor_id = fo and after ->> 'dev' !~ '[<>()]' and length(after ->> 'dev') <= 24) = 2   -- 위 가짜 줄 1 + 방금 1
        and (select count(*) from public.audit_logs where id > mx and action = 'logout' and actor_id = pin) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 로그아웃: 개인 계정 1줄 · 기기 글자 거름(24자) · 공용 PIN 없음 — ' || coalesce((select after::text from public.audit_logs where id > mx and action = 'logout' and actor_id = fo and after ->> 'dev' not like '휴대폰 · iPhone' order by id desc limit 1), '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 로그인 없음(authenticated 역할 · uid 없음): audit_logins 거절, audit_logout 아무것도 안 남김
  execute 'set local role authenticated';
  j := pg_temp.tryj('select public.audit_logins(''{}''::jsonb)');
  j2 := pg_temp.tryj('select jsonb_build_object(''r'', public.audit_logout(''PC''))');
  execute 'reset role';
  ok := j ->> '_err' = '42501' and j2 ->> '_ok' = 'true' and (select count(*) from public.audit_logs where id > mx and action = 'logout') = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 로그인 없음: 읽기 거절 · 로그아웃 줄 안 남김' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 anon은 실행 권한 없음
  ok := not has_function_privilege('anon', 'public.audit_logins(jsonb)', 'execute') and not has_function_privilege('anon', 'public.audit_logout(text)', 'execute')
        and has_function_privilege('authenticated', 'public.audit_logins(jsonb)', 'execute');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 anon 실행 권한 없음 · authenticated만' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'0086 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
