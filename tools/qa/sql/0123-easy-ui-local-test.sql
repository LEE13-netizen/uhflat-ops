-- 0123 쉬운 화면 칸(대표 결정 634) — **로컬 PostgreSQL 전용**: bash tools/qa/sql/local-pg.sh tools/qa/sql/0123-easy-ui-local-test.sql
-- 직원이 자기(또는 남의) 화면을 직접 바꾸지 못하는지, 읽는지, 처음 값이 「아니오」인지. 가짜 계정. 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.q(sql text) returns text language plpgsql as $w$
declare r text; begin execute sql into r; return coalesce(r, 'null'); exception when others then return 'ERR ' || sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
do $t$
declare out text := ''; np int := 0; nf int := 0; a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); d uuid; T record;
begin
  create temp table t (id text, want text, got text) on commit drop; grant all on t to authenticated, service_role;
  select id into d from public.departments where code = 'HK' limit 1;
  insert into auth.users (id, email) values (a, 'ez-a@x.test'), (b, 'ez-b@x.test');
  insert into public.profiles (user_id, login_id, name, title, dept_id, role, active, auth_email) values
    (a, 'ez-a', '쉬움가', '룸메이드', d, 'staff', true, 'ez-a@x.test'), (b, 'ez-b', '쉬움나', '부서장', d, 'dept_admin', true, 'ez-b@x.test');
  insert into t values ('1 처음 값 = 보통 화면', '^false$', pg_temp.q(format('select easy_ui::text from public.profiles where user_id = %L', a)));
  insert into t values ('2 빈 값은 못 넣음', '^ERR 23502$', pg_temp.q(format('update public.profiles set easy_ui = null where user_id = %L returning 1', a)));
  perform set_config('request.jwt.claims', jsonb_build_object('sub', a, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', a::text, true); execute 'set local role authenticated';
  insert into t values ('3 본인이 직접 켜기 거절', '^ERR 42501$', pg_temp.q(format('update public.profiles set easy_ui = true where user_id = %L returning 1', a)));
  insert into t values ('4 본인 화면 값 읽기', '^false$', pg_temp.q(format('select easy_ui::text from public.profiles where user_id = %L', a)));
  perform set_config('request.jwt.claims', jsonb_build_object('sub', b, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', b::text, true);
  insert into t values ('5 부서장도 표에 직접은 못 씀(서버 함수로만)', '^ERR 42501$', pg_temp.q(format('update public.profiles set easy_ui = true where user_id = %L returning 1', a)));
  execute 'reset role'; execute 'set local role service_role';
  insert into t values ('6 서버 함수 역할은 켬', '^true$', pg_temp.q(format('update public.profiles set easy_ui = true where user_id = %L returning easy_ui::text', a)));
  execute 'reset role';
  for T in select * from t loop if T.got ~ T.want then np := np + 1; else nf := nf + 1; end if; out := out || case when T.got ~ T.want then '[PASS] ' else '[FAIL] ' end || T.id || ' — ' || T.got || E'\n'; end loop;
  raise exception E'결과 통과 % · 실패 %\n%', np, nf, out;
end $t$;
