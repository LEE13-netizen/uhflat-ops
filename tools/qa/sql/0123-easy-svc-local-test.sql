-- 634 쉬운 화면이 쓰는 객실 기록이 서버 규칙(0021 · 0053 · 0059 · 0061 · 0101 · 0122)을 통과 · 거절하는지 — **로컬 PostgreSQL 전용**: bash tools/qa/sql/local-pg.sh tools/qa/sql/0123-easy-svc-local-test.sql
-- 화면이 실제로 부르는 ops_merge_if(내가 본 값 그대로일 때만). 가짜 계정. 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.m(room text, patch jsonb, expect jsonb default '{}') returns text language plpgsql as $w$
declare r jsonb; begin r := to_jsonb(public.ops_merge_if('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room) || patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), expect, 20)); return case when r = 'false'::jsonb then '충돌' else 'ok' end;
exception when others then return 'ERR ' || sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
do $t$
declare out text := ''; np int := 0; nf int := 0; u uuid[]; dHK uuid; T record; d jsonb;
  cl jsonb := '{"at":5,"by":"가메이드","uid":"x","role":"HK","ez":true,"large":2,"small":2,"ln":"std","rc":{"large":2,"m":"std"},"lnc":{"m":"std","dev":[],"cnt":[]}}';
  ask jsonb := '{"at":6,"by":"가메이드","uid":"x","role":"HK","text":"수건 2장 없음"}';
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO'; select array_agg(gen_random_uuid()) into u from generate_series(1, 4); insert into auth.users (id) select unnest(u);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, title, home_b, active, lead, must_change_pin, easy_ui) values
    (u[1], 'e1', 'e1@x', '가메이드', dHK, 'staff', '룸메이드', 'main', true, false, false, true), (u[2], 'e2', 'e2@x', '나메이드', dHK, 'staff', '룸메이드', 'main', true, false, false, true),
    (u[3], 'e3', 'e3@x', '오본관', dHK, 'dept_admin', '팀장', 'main', true, false, false, false), (u[4], 'e4', 'e4@x', '육신관', dHK, 'dept_admin', '팀장', 'annex', true, false, false, false);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-16', '{"rooms":{"main-9601":{"stay":"퇴실"},"main-9602":{"stay":"연박"}},"cleanSheet":{"main-9601":"객실청소","main-9602":"재실청소"},"assign":{"main-9601":"가메이드","main-9602":"가메이드"}}');
  create temp table t(id text, want text, got text) on commit drop; grant all on t to authenticated, service_role;
  perform pg_temp.who(u[2]); insert into t values ('1 남의 방 [청소 시작] 거절', '^ERR .*담당', pg_temp.m('main-9601', '{"start":{"at":1,"by":"나메이드"}}'));
  perform pg_temp.who(u[1]);
  insert into t values ('2 내 방 시작 · 청소 끝(ez) 됨', '^ok ok$', pg_temp.m('main-9601', '{"start":{"at":1,"by":"가메이드"}}', '{"start":null}') || ' ' || pg_temp.m('main-9601', jsonb_build_object('cleaned', cl), '{"cleaned":null}'));
  insert into t values ('3 메이드가 린넨 글(lnAsk)을 남김', '^ok$', pg_temp.m('main-9601', jsonb_build_object('lnAsk', ask)));
  insert into t values ('4 메이드의 퇴실 방 [입실 가능]은 거절(0101)', '^ERR ', pg_temp.m('main-9601', '{"done":{"at":7,"by":"가메이드"}}'));
  insert into t values ('5 재실 방 [청소 끝] = 완료 됨', '^ok ok$', pg_temp.m('main-9602', '{"start":{"at":1,"by":"가메이드"}}') || ' ' || pg_temp.m('main-9602', jsonb_build_object('done', cl)));
  insert into t values ('5 재실 방 "손님 있음" · 못 들어감 칸 됨', '^ok$', pg_temp.m('main-9602', '{"stillIn":{"at":8,"by":"가메이드","why":"dnd"}}'));
  perform pg_temp.who(u[2]); insert into t values ('6 다른 메이드가 남의 청소 끝 도장을 고치면 거절', '^ERR ', pg_temp.m('main-9601', jsonb_build_object('cleaned', cl || '{"large":1}')));
  perform pg_temp.who(u[4]); insert into t values ('7 다른 동 부서장의 도장 고침 거절(0061)', '^ERR .*동', pg_temp.m('main-9601', jsonb_build_object('cleaned', cl || '{"large":1}')));
  perform pg_temp.who(u[3]);
  insert into t values ('8 부서장 [기본 수량 맞음]: 글 확인만', '^ok$', pg_temp.m('main-9602', jsonb_build_object('lnAsk', ask || '{"ok":{"at":9,"by":"오본관"}}')));
  insert into t values ('9 부서장 [수 고치기]: 남이 끝낸 도장의 린넨 칸 + 확인', '^ok$', pg_temp.m('main-9601', jsonb_build_object('cleaned', cl || '{"large":1,"ln":"edit"}', 'lnAsk', ask || '{"ok":{"at":9,"by":"오본관"}}'), jsonb_build_object('cleaned', cl, 'lnAsk', ask)));
  insert into t values ('9 그사이 바뀐 도장이면 덮지 않음', '^충돌$', pg_temp.m('main-9601', jsonb_build_object('cleaned', cl), jsonb_build_object('cleaned', cl)));
  insert into t values ('10 재실 방 완료 도장도 고침', '^ok$', pg_temp.m('main-9602', jsonb_build_object('done', cl || '{"large":1,"ln":"edit"}'), jsonb_build_object('done', cl)));
  insert into t values ('11 부서장 [입실 가능] 됨', '^ok$', pg_temp.m('main-9601', jsonb_build_object('done', cl || '{"large":1,"at":10}')));
  perform pg_temp.who(null); select data into d from public.ops_docs where col = 'roomSvc' and id = '2030-01-16__main-9601';
  insert into t values ('12 남은 값: 끝낸 사람 · 시각 그대로, 바스 1', '^가메이드 5 1$', (d #>> '{cleaned,by}') || ' ' || (d #>> '{cleaned,at}') || ' ' || (d #>> '{cleaned,large}'));
  for T in select * from t loop if T.got ~ T.want then np := np + 1; else nf := nf + 1; end if; out := out || case when T.got ~ T.want then '[PASS] ' else '[FAIL] ' end || T.id || ' — ' || T.got || E'\n'; end loop;
  raise exception E'결과 통과 % · 실패 %\n%', np, nf, out;
end $t$;
