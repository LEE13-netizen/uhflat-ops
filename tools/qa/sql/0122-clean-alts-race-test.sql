-- 0122 [맞음] · [아님]을 두 사람이 동시에(대표 결정 632 · 633) — 로컬 전용: bash tools/qa/sql/sql-run.sh 0122-clean-alts-race-test.sql
-- 접속 두 개(dblink)로 진짜 겹쳐 누른다. 이 시험용 복사본 DB에만 저장된다
create extension if not exists dblink;
do $t$
declare ci text := format('host=%s port=%s dbname=%s user=postgres', current_setting('unix_socket_directories'), current_setting('port'), current_database());
  u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); r text; busy1 int; out text := ''; np int := 0; nf int := 0; ok boolean; m text;
begin
  perform dblink_connect('c0', ci); perform dblink_connect('a', ci); perform dblink_connect('b', ci);
  perform dblink_exec('c0', format($q$insert into auth.users (id) values (%L), (%L);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, title, home_b, must_change_pin) select x.u, x.l, x.l, x.n, d.id, 'dept_admin', '팀장', 'main', false from (values (%L::uuid, 'r1', '부서장가'), (%L::uuid, 'r2', '부서장나')) x(u, l, n), public.departments d where d.code = 'HK' and d.branch_id = 'SEOCHO';
    insert into public.clean_alts (b, n, k, s) values ('main', '한나', '하나', 'ask'), ('main', '한나', '한너', 'no')$q$, u1, u2, u1, u2));
  perform * from dblink('a', format($q$select set_config('request.jwt.claims', '{"sub":"%s","role":"authenticated"}', false) || set_config('request.jwt.claim.sub', '%s', false)$q$, u1, u1)) z(x text);
  perform * from dblink('b', format($q$select set_config('request.jwt.claims', '{"sub":"%s","role":"authenticated"}', false) || set_config('request.jwt.claim.sub', '%s', false)$q$, u2, u2)) z(x text);
  perform dblink_exec('a', 'set role authenticated'); perform dblink_exec('b', 'set role authenticated');
  -- 1) 한 사람 [맞음] · 저장이 끝나기 전에 다른 사람 [아님] → 기다렸다가 차례로, 나중 것이 남음
  perform dblink_exec('a', 'begin'); perform * from dblink('a', $q$select public.clean_alt_set('main', '한나', '하나', 'ok')::text$q$) z(x text);
  perform dblink_send_query('b', $q$select public.clean_alt_set('main', '한나', '하나', 'no')::text$q$); perform pg_sleep(0.4); busy1 := dblink_is_busy('b');
  perform dblink_exec('a', 'commit'); perform * from dblink_get_result('b') z(x text); perform * from dblink_get_result('b') z(x text);
  select x into r from dblink('c0', $q$select string_agg(k || ':' || s, ' ' order by k) from public.clean_alts where n = '한나'$q$) z(x text);
  ok := busy1 = 1 and r = '하나:no 한너:no'; out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 같은 이름에 [맞음] · [아님]이 겹침 → 차례로, 나중 것 — 기다림 %s · %s', busy1, r) || E'\n'; if ok then np := np + 1; else nf := nf + 1; end if;
  -- 2) 두 사람이 같은 표기를 서로 다른 직원으로 [맞음] → 하나만
  perform dblink_exec('a', 'begin'); perform * from dblink('a', $q$select public.clean_alt_set('main', '한나', '하나', 'ok')::text$q$) z(x text);
  perform dblink_send_query('b', $q$select public.clean_alt_set('main', '한나', '한너', 'ok')::text$q$); perform pg_sleep(0.4);
  perform dblink_exec('a', 'commit'); begin perform * from dblink_get_result('b') z(x text); m := '오류 없음'; exception when others then m := sqlerrm; end;
  select x into r from dblink('c0', $q$select string_agg(k || ':' || s, ' ' order by k) from public.clean_alts where n = '한나'$q$) z(x text);
  ok := r = '하나:ok 한너:no' and m like '%이미 다른 직원%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 같은 표기를 두 직원으로 동시에 [맞음] → 먼저 것만, 나중은 까닭 안내 — %s · %s', r, m) || E'\n'; if ok then np := np + 1; else nf := nf + 1; end if;
  select x into r from dblink('c0', $q$select count(*) || ' ' || count(distinct actor_id) from public.audit_logs where action = 'clean_alt'$q$) z(x text);
  ok := r = '3 2'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 된 것 3번만 누른 사람과 함께 계정 기록에 — ' || r || E'\n'; if ok then np := np + 1; else nf := nf + 1; end if;
  raise notice E'통과 % · 실패 %\n%', np, nf, out;
end $t$;
