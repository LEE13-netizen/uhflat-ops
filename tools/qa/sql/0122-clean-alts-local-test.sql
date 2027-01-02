-- 0122 청소표 한 글자 다른 표기(대표 결정 632 · 633) — **로컬 PostgreSQL 전용**: bash tools/qa/sql/local-pg.sh tools/qa/sql/0122-clean-alts-local-test.sql
-- 가짜 계정 · 지어낸 이름. 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
-- roomSvc 문서 저장 = 화면이 실제로 쓰는 ops_merge(바뀐 칸만 + 이력 한 줄, 0020). 결과 = 성공 / 오류 문구
create or replace function pg_temp.svc(room text, extra jsonb) returns jsonb language plpgsql as $w$
begin
  perform public.ops_merge('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room) || extra
    || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20);
  return '{"_ok":true}';
exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm);
end $w$;
-- 화면이 실제로 쓰는 저장(ops_merge: 바뀐 칸만 + 이력 한 줄). 결과 = ok / 오류 문구
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-16__' || room, patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
create or replace function pg_temp.q(sql text) returns text language plpgsql as $w$
declare r text; begin execute sql into r; return coalesce(r, 'null'); exception when others then return 'ERR ' || sqlstate || ' ' || sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
do $t$
declare out text := ''; np int := 0; nf int := 0; j text; u uuid[]; dHK uuid; dFO uuid; i int;
  st jsonb := '{"start":{"at":1,"by":"시험"}}'; T record;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO'; select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select array_agg(gen_random_uuid()) into u from generate_series(1, 12); insert into auth.users (id) select unnest(u);
  insert into public.profiles (user_id, login_id, auth_email, name, clean_name, dept_id, role, title, home_b, active, lead, must_change_pin) values
    (u[1], 't1', 't1@x', '아르빈', null, dHK, 'staff', '룸메이드', 'main', true, false, false),
    (u[2], 't2', 't2@x', 'Arvin T', '아르빈', dHK, 'staff', '룸메이드', 'main', true, false, false),          -- 같은 사람의 두 번째 계정
    (u[3], 't3', 't3@x', '소피타', null, dHK, 'staff', '룸메이드', 'main', true, false, false),
    (u[4], 't4', 't4@x', '오본관', null, dHK, 'dept_admin', '팀장', 'main', true, false, false),
    (u[5], 't5', 't5@x', '육신관', null, dHK, 'dept_admin', '팀장', 'annex', true, false, false),
    (u[6], 't6', 't6@x', '이프론', null, dFO, 'dept_admin', '부서장', null, true, false, false),
    (u[7], 't7', 't7@x', '하나', null, dHK, 'staff', '룸메이드', 'main', true, false, false),
    (u[8], 't8', 't8@x', '고관리', null, dFO, 'super_admin', '관리자', null, true, false, false),
    (u[10], 't10', 't10@x', '시설장', null, (select id from public.departments where code = 'FM' and branch_id = 'SEOCHO'), 'dept_admin', '시설 팀장', null, true, false, false),
    (u[11], 't11', 't11@x', '하우스', null, dHK, 'staff', '하우스맨', 'main', true, true, false),                 -- 하우스맨 · 책임자
    (u[9], 't9', 't9@x', '아르분', null, dHK, 'staff', '룸메이드', 'main', false, false, false);             -- 비활성
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-16', '{"assign":{"main-9601":"아르번","main-9602":"아르 번/소피타","main-9603":"한나","main-9604":"아르번","main-9605":"아르번","main-9606":"아르번","annex-9601":"아르번","main-9607":"아르빈","main-9608":"아르번"}}');
  create temp table t(id text, want text, got text) on commit drop; grant all on t to authenticated, service_role;
  -- 읽기 · 채우기(서버 함수만)
  insert into t values ('1 입력: 동별 이름(공백 없이, 겹침 없음)', '^5$', pg_temp.q($q$select count(*) from jsonb_array_elements(public.clean_alt_input('2030-01-16') -> 'names')$q$));
  insert into t values ('1 입력: 비활성 계정 없음 · 계정 번호 없음', '^false false$', pg_temp.q($q$select (v like '%아르분%')::text || ' ' || (v like '%user_id%')::text from (select public.clean_alt_input('2030-01-16')::text v) z$q$));
  insert into t values ('1 입력: 그날 자료가 없으면 빈 목록', '^\[\]$', pg_temp.q($q$select public.clean_alt_input('2031-01-16') ->> 'names'$q$));
  perform pg_temp.who(u[1]); insert into t values ('2 채우기 전 오타 방 [시작] 거절', '담당 확인이 안 된 방', pg_temp.m('main-9601', st));
  insert into t values ('2 직원은 읽기 · 채우기 함수 · 표 쓰기 못 함', '^ERR 42501.*ERR 42501.*ERR 42501', pg_temp.q($q$select public.clean_alt_input('2030-01-16')$q$) || pg_temp.q($q$select public.clean_alt_fill('{"add":[]}')$q$) || pg_temp.q($q$insert into public.clean_alts (b, n, k, s) values ('main', '소피타', '아르빈', 'ok') returning n$q$));
  perform pg_temp.who(null); execute 'set local role service_role';
  insert into t values ('3 채우기: 자동 1 · 물음 1 · 꼴이 안 맞는 줄만 건너뜀', '^\{"ask": 1, "auto": 1\}$', pg_temp.q($q$select public.clean_alt_fill('{"add":[{"b":"main","n":"아르번","k":"아르빈","s":"auto"},{"b":"본관","n":"아르번","k":"아르빈","s":"auto"},{"b":"main","n":"가","k":"하나","s":"ask"},{"b":"main","k":"하나","s":"ask"},{"b":"main","n":"하나","k":"하나","s":"ask"},null,{"b":"main","n":"한나","k":"하나","s":"ask"},{"b":"main","n":"소피타","k":"하나","s":"auto"},{"b":"main","n":"가나다","k":"없는사람","s":"auto"}]}')$q$));
  insert into t values ('3 한 번 더 채워도 같음', '^\{"ask": 0, "auto": 0\}$', pg_temp.q($q$select public.clean_alt_fill('{"add":[{"b":"main","n":"아르번","k":"아르빈","s":"auto"},{"b":"main","n":"아르번","k":"소피타","s":"auto"},{"b":"main","n":"한나","k":"하나","s":"ask"}]}')$q$));
  execute 'reset role';
  perform pg_temp.who(u[1]); insert into t values ('4 오타 방 [시작] 됨', '^ok$', pg_temp.m('main-9601', st));
  insert into t values ('4 표 읽기 됨', '^2$', pg_temp.q('select count(*) from public.clean_alts'));
  perform pg_temp.who(u[2]); insert into t values ('4 같은 사람의 두 번째 계정도 됨', '^ok$', pg_temp.m('main-9602', st));
  perform pg_temp.who(u[3]); insert into t values ('5 다른 직원은 거절 · 누구 담당인지 나옴', '(아르빈|Arvin T)님 담당', pg_temp.m('main-9604', st));
  perform pg_temp.who(u[7]); insert into t values ('5 물음(ask)만 있는 방은 아직 거절', '담당 확인이 안 된 방', pg_temp.m('main-9603', st));
  insert into t values ('6 룸메이드는 [맞음] 못 누름', '^ERR 42501', pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(u[5]); insert into t values ('6 다른 동 부서장 못 누름', '^ERR 42501.*다른 동', pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(u[6]); insert into t values ('6 프론트 부서장 못 누름', '^ERR 42501', pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(u[10]); insert into t values ('6 시설 부서장 못 누름', '^ERR 42501', pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(u[11]); insert into t values ('6 하우스맨(책임자) 못 누름', '^ERR 42501', pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(null); update public.app_settings set legacy_dept_login = true;
  perform pg_temp.who(u[12], '{"dept":"HK","owner":"true"}'); insert into t values ('6 공용 PIN 계정 못 누름', '^legacy ERR 42501', (select private.ops_actor() ->> 'kind') || ' ' || pg_temp.q($q$select public.clean_alt_set('main', '한나', '하나', 'ok')$q$));
  perform pg_temp.who(u[4]); insert into t values ('6 없는 줄은 만들지 않음', '^ERR P0002', pg_temp.q($q$select public.clean_alt_set('main', '소피타', '하나', 'ok')$q$));
  insert into t values ('7 부서장 [맞음]', '^ERR|^$', case when pg_temp.q($q$select public.clean_alt_set('main', '한 나', '하나', 'ok')::text$q$) like 'ERR%' then '실패' else '' end);
  perform pg_temp.who(u[7]); insert into t values ('7 [맞음] 뒤 [시작] 됨', '^ok$', pg_temp.m('main-9603', st));
  perform pg_temp.who(u[8]); perform public.clean_alt_set('main', '아르번', '아르빈', 'no');
  perform pg_temp.who(u[1]); insert into t values ('8 OWNER [아님] 뒤 거절', '담당 확인이 안 된 방', pg_temp.m('main-9604', st));
  insert into t values ('8 이미 시작한 기록은 그대로', '^1$', pg_temp.q($q$select data -> 'start' ->> 'at' from public.ops_docs where col = 'roomSvc' and id = '2030-01-16__main-9601'$q$));
  perform pg_temp.who(null); execute 'set local role service_role';
  insert into t values ('8 [아님]은 자동이 다시 뒤집지 않음', '^\{"ask": 0, "auto": 0\}$', pg_temp.q($q$select public.clean_alt_fill('{"add":[{"b":"main","n":"아르번","k":"아르빈","s":"auto"}]}')$q$));
  execute 'reset role';
  perform pg_temp.who(u[4]); perform public.clean_alt_set('main', '아르번', '아르빈', 'ok');
  perform pg_temp.who(u[1]); insert into t values ('8 [되돌리기] 뒤 다시 됨', '^ok$', pg_temp.m('main-9604', st));
  insert into t values ('9 다른 동 같은 표기에는 먹지 않음', '다른 동 방', pg_temp.m('annex-9601', st));
  -- 정확한 이름이 먼저: 그 표기가 진짜 이름인 직원이 생기면 그 사람 방
  perform pg_temp.who(null); update public.profiles set name = '아르번', active = true where user_id = u[9];
  perform pg_temp.who(u[1]); insert into t values ('10 그 이름의 직원이 생기면 그 직원 방', '아르번님 담당', pg_temp.m('main-9605', st));
  perform pg_temp.who(u[9]); insert into t values ('10 새 직원은 됨', '^ok$', pg_temp.m('main-9605', st));
  perform pg_temp.who(null); update public.profiles set active = false where user_id = u[9]; update public.profiles set clean_name = '아르번' where user_id = u[1];
  perform pg_temp.who(u[1]); insert into t values ('11 임시로 「청소표 이름」에 그 표기를 적은 계정 됨', '^ok ok$', pg_temp.m('main-9606', st) || ' ' || pg_temp.m('main-9607', st));
  perform pg_temp.who(null); update public.profiles set clean_name = null where user_id = u[1];
  perform pg_temp.who(u[1]); insert into t values ('11 그 칸을 비워도 기억한 표기로 됨', '^ok$', pg_temp.m('main-9608', st));
  perform pg_temp.who(null);
  insert into t values ('12 계정 기록: 자동 1 · 사람 3(누른 사람 있음)', '^1 3$', pg_temp.q($q$select count(*) filter (where actor_id is null) || ' ' || count(*) filter (where actor_id is not null) from public.audit_logs where action = 'clean_alt'$q$));
  insert into t values ('12 청소표 원문 그대로', '^아르번$', pg_temp.q($q$select data -> 'assign' ->> 'main-9601' from public.ops_docs where col = 'roomDays' and id = '2030-01-16'$q$));
  for T in select * from t loop if T.got ~ T.want then np := np + 1; else nf := nf + 1; end if; out := out || case when T.got ~ T.want then '[PASS] ' else '[FAIL] ' end || T.id || ' — ' || T.got || E'\n'; end loop;
  raise exception E'결과 통과 % · 실패 %\n%', np, nf, out;
end $t$;
