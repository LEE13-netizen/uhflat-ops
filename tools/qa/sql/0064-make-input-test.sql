-- 0064 gsheet_make_input 시험 — 로컬 PostgreSQL(tools/qa/sql/local-pg.sh) 또는 시험 DB(uhc-ops-staging, Ops "진행" 뒤). 끝에서 일부러 오류를 내어 모두 되돌린다
-- 날짜는 2030-02-10(실제 자료와 겹치지 않게), 객실은 시험용 T64-*. 손님 칸(guest · name · phone · memo)을 일부러 넣고 돌려준 것에 없는지 본다
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; e text;
begin
  if exists (select 1 from public.ops_docs where (col = 'roomDays' and id between '2030-02-07' and '2030-02-10') or (col = 'roomSvc' and id like '2030-0%__T64-%')) then
    raise exception '시험 날짜 · 객실에 이미 기록 있음'; end if;
  insert into public.ops_docs (col, id, data) values
    ('roomDays', '2030-02-10', jsonb_build_object('rooms', jsonb_build_object(
        'T64-1', jsonb_build_object('stay', '연박', 'clean', '재실청소', 'day', 2, 'guest', '가짜손님', 'phone', '010-0000-0000'),
        'T64-2', jsonb_build_object('stay', '입실', 'clean', ''),
        'T64-bad', '"글자"'::jsonb))),
    ('roomDays', '2030-02-09', jsonb_build_object('cleanSheet', jsonb_build_object('T64-1', '전체재실'), 'cleanType', jsonb_build_object('T64-1', '1CT'), 'assign', jsonb_build_object('T64-1', '가짜직원'))),
    ('roomDays', '2030-02-08', jsonb_build_object('cleanType', jsonb_build_object('T64-2', '2BT'))),
    ('roomSvc', '2030-02-09__T64-2', jsonb_build_object('done', jsonb_build_object('kind', '객실청소', 'by', '가짜직원'), 'memo', '메모 글')),
    ('roomSvc', '2030-02-01__T64-1', jsonb_build_object('done', jsonb_build_object('kind', '전체재실'))),
    ('roomSvc', '2030-01-26__T64-1', jsonb_build_object('done', jsonb_build_object('kind', '전체재실'))),   -- 15일 전 = 범위 밖
    ('roomSvc', '2030-02-10__T64-1', jsonb_build_object('done', jsonb_build_object('kind', '재실청소'))),   -- 대상 날 = 범위 밖
    ('roomSvc', '2030-02-05__T64-2', jsonb_build_object('start', jsonb_build_object('at', 1)))             -- 완료 없음 = 빼기
  on conflict (col, id) do update set data = excluded.data;
  -- 객실 정보가 없는 DB(로컬)는 가짜 하나를 넣어 칸 고르기를 실제로 본다(다른 칸 'x'는 빠져야 함)
  insert into public.ops_docs (col, id, data) values ('property', 'main', jsonb_build_object(
    'buildings', jsonb_build_array(jsonb_build_object('id', 'main', 'name', '본관', 'x', 1)),
    'rooms', jsonb_build_object('main-T64', jsonb_build_object('b', 'main', 'no', 'T64', 'type', '가짜타입', 'x', '가짜손님'))))
  on conflict (col, id) do nothing;

  -- 1 service_role: 모양 · 고른 칸만
  execute 'set local role service_role';
  j := public.gsheet_make_input('2030-02-10');
  ok := j -> 'rooms' -> 'T64-1' = '{"stay":"연박","clean":"재실청소","day":2}'::jsonb
    and j -> 'rooms' -> 'T64-2' = '{"stay":"입실","clean":""}'::jsonb and not (j -> 'rooms' ? 'T64-bad');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 rooms = stay · clean · day만(손님 칸 빠짐, 객체 아닌 줄 빼기) — ' || (j -> 'rooms')::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := j -> 'y' = '{"cleanSheet":{"T64-1":"전체재실"},"cleanType":{"T64-1":"1CT"},"noshow":{}}'::jsonb
    and j -> 'y2' = '{"cleanSheet":{},"cleanType":{"T64-2":"2BT"}}'::jsonb;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 y · y2 = cleanSheet · cleanType(y는 0127의 noshow도)만(담당 이름 빠짐) — ' || (j -> 'y')::text || ' / ' || (j -> 'y2')::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (select count(*) from jsonb_object_keys(j -> 'svc') k where k like '%__T64-%') = 2
    and j -> 'svc' ->> '2030-02-09__T64-2' = '객실청소' and j -> 'svc' ->> '2030-02-01__T64-1' = '전체재실';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 svc = 최근 14일(대상 날 제외) 완료 종류만 — ' || (j -> 'svc')::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := jsonb_array_length(j -> 'prop' -> 'buildings') > 0 and (select count(*) from jsonb_object_keys(j -> 'prop' -> 'rooms')) > 0
    and not exists (select 1 from jsonb_each(j -> 'prop' -> 'rooms') r, jsonb_object_keys(r.value) k where k not in ('b', 'no', 'dong', 'type', 'hid'))
    and not exists (select 1 from jsonb_array_elements(j -> 'prop' -> 'buildings') b, jsonb_object_keys(b) k where k not in ('id', 'name'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 prop = buildings(id · name) · rooms(b · no · dong · type · hid)만' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (j::text not like '%가짜손님%') and (j::text not like '%010-%') and (j::text not like '%가짜직원%') and (j::text not like '%메모 글%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 돌려준 것에 손님 이름 · 연락처 · 직원 이름 · 메모 글 0' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  j := public.gsheet_make_input('2031-01-01');
  ok := j -> 'rooms' = '{}'::jsonb and j -> 'y' -> 'cleanSheet' = '{}'::jsonb and j -> 'svc' = '{}'::jsonb;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 자료 없는 날 = 빈 모양(오류 없음)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 · 8 다른 역할은 실행 못 함
  execute 'reset role'; execute 'set local role authenticated';
  begin perform public.gsheet_make_input('2030-02-10'); e := 'ok'; exception when others then e := sqlstate; end;
  ok := e = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 authenticated 실행 거절 — ' || e || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  execute 'reset role'; execute 'set local role anon';
  begin perform public.gsheet_make_input('2030-02-10'); e := 'ok'; exception when others then e := sqlstate; end;
  ok := e = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 anon 실행 거절 — ' || e || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 운영과 같은 권한에서도 동작: 운영 service_role에는 ops_docs 표 SELECT가 없다(12/13 사고 원인). 시험 DB는 있어서(2026-12-13 확인) 이 묶음 안에서만 빼고 본다(끝에서 되돌림)
  execute 'reset role';
  out := out || '(참고) 이 DB의 service_role ops_docs 표 SELECT = ' || has_table_privilege('service_role', 'public.ops_docs', 'select')::text || E'\n';
  revoke select, insert, update, delete on table public.ops_docs from service_role;
  execute 'set local role service_role';
  begin perform 1 from public.ops_docs limit 1; e := 'ok'; exception when others then e := sqlstate; end;
  j := public.gsheet_make_input('2030-02-10');
  ok := e = '42501' and j -> 'rooms' ? 'T64-1' and j -> 'svc' ? '2030-02-09__T64-2';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 운영과 같은 권한(표 직접 읽기 ' || e || ')에서도 함수는 읽음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  execute 'reset role';

  raise exception E'\n%0064 시험: 통과 % · 실패 %  (시험 자료는 되돌림)', out, npass, fails;
end $t$;
