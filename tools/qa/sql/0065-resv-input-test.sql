-- 0065 gsheet_resv_input 시험 — 로컬 PostgreSQL(tools/qa/sql/local-pg.sh) 또는 시험 DB(uhc-ops-staging, Ops "진행" 뒤). 끝에서 일부러 오류를 내어 모두 되돌린다
-- 날짜는 2030-03-10(실제 자료와 겹치지 않게), 객실은 시험용 T65-*. 손님 · 메모 칸을 일부러 넣고 돌려준 것에 없는지 본다
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; e text;
begin
  if exists (select 1 from public.ops_docs where (col = 'roomDays' and id between '2030-01-01' and '2030-03-11') or (col = 'roomSvc' and id like '2030-03-10__T65-%')) then
    raise exception '시험 날짜 · 객실에 이미 기록 있음'; end if;
  insert into public.ops_docs (col, id, data) values
    ('roomDays', '2030-03-10', jsonb_build_object(
        'rooms', jsonb_build_object('T65-1', jsonb_build_object('stay', '연박', 'clean', '재실청소', 'day', 2, 'guest', '가짜손님', 'phone', '010-0000-0000'), 'T65-bad', '"글자"'::jsonb),
        'cleanSheet', jsonb_build_object('T65-1', '재실청소'), 'assign', jsonb_build_object('T65-1', '가짜직원'),
        'fix:T65-2', jsonb_build_object('v', 'out', 'by', '가짜직원', 'uid', 'x'), 'fix:T65-3', jsonb_build_object('v', '이상한값'))),
    ('roomDays', '2030-03-09', jsonb_build_object('cleanSheet', jsonb_build_object('T65-1', '전체재실'), 'rooms', jsonb_build_object('T65-1', jsonb_build_object('stay', '연박')))),
    ('roomDays', '2030-03-11', jsonb_build_object('rooms', jsonb_build_object('T65-1', jsonb_build_object('stay', '퇴실')))),
    ('roomDays', '2030-01-07', jsonb_build_object('cleanSheet', jsonb_build_object('T65-1', '전체재실'))),   -- 62일 전 = 범위 안
    ('roomDays', '2030-01-06', jsonb_build_object('cleanSheet', jsonb_build_object('T65-1', '전체재실'))),   -- 63일 전 = 범위 밖
    ('roomSvc', '2030-03-10__T65-1', jsonb_build_object('start', jsonb_build_object('at', 1, 'by', '가짜직원'))),
    ('roomSvc', '2030-03-10__T65-2', jsonb_build_object('co', null, 'done', false, 'memo', '메모 글')),          -- 참 값 없음 = 빼기
    ('roomSvc', '2030-03-10__T65-4', jsonb_build_object('done', jsonb_build_object('kind', '객실청소')))
  on conflict (col, id) do update set data = excluded.data;
  insert into public.ops_docs (col, id, data) values ('property', 'main', jsonb_build_object(
    'buildings', jsonb_build_array(jsonb_build_object('id', 'main', 'name', '본관')),
    'rooms', jsonb_build_object('main-T65', jsonb_build_object('b', 'main', 'no', 'T65'))))
  on conflict (col, id) do nothing;
  insert into public.ops_docs (col, id, data) values ('settings', 'main', jsonb_build_object('stayCycle', 3, 'forceDays', 7, 'secretish', '가짜직원'))
  on conflict (col, id) do nothing;

  -- 1~6 service_role
  execute 'set local role service_role';
  j := public.gsheet_resv_input('2030-03-10');
  ok := j -> 'days' -> '2030-03-10' -> 'rooms' = '{"T65-1":{"stay":"연박","clean":"재실청소"}}'::jsonb
    and not (j -> 'days' -> '2030-03-09' ? 'rooms') and not (j -> 'days' -> '2030-03-11' ? 'rooms');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 rooms = 오늘만 · stay · clean만(손님 칸 · 객체 아닌 줄 빠짐) — ' || coalesce((j -> 'days' -> '2030-03-10' -> 'rooms')::text, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := j -> 'days' -> '2030-03-10' -> 'fix' = '{"T65-2":"out"}'::jsonb and j -> 'days' -> '2030-03-10' -> 'cleanSheet' = '{"T65-1":"재실청소"}'::jsonb
    and j -> 'days' -> '2030-03-09' -> 'cleanSheet' = '{"T65-1":"전체재실"}'::jsonb and not (j -> 'days' -> '2030-03-10' ? 'assign');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 days = cleanSheet · fix(out/stay 글자만) — 담당 · 누른 사람 빠짐' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (j -> 'days' ? '2030-01-07') and not (j -> 'days' ? '2030-01-06') and (j -> 'days' ? '2030-03-11');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 기간 = 오늘 − 62일 ~ 내일' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (j -> 'busy') @> '["T65-1","T65-4"]'::jsonb and not ((j -> 'busy') @> '["T65-2"]'::jsonb);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 busy = 오늘 시작 · 완료 · 퇴실 기록이 참인 방만 — ' || (j -> 'busy')::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (select count(*) from jsonb_object_keys(j -> 'settings') k where k not in ('stayCycle', 'forceDays')) = 0 and jsonb_typeof(j -> 'prop') = 'object' and (j -> 'prop' ? 'rooms');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 settings = stayCycle · forceDays만 · prop = 객실 정보 문서' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  ok := (j::text not like '%가짜손님%') and (j::text not like '%010-%') and (j::text not like '%가짜직원%') and (j::text not like '%메모 글%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 돌려준 것에 손님 이름 · 연락처 · 직원 이름 · 메모 글 0' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 · 8 다른 역할은 실행 못 함
  execute 'reset role'; execute 'set local role authenticated';
  begin perform public.gsheet_resv_input('2030-03-10'); e := 'ok'; exception when others then e := sqlstate; end;
  ok := e = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 authenticated 실행 거절 — ' || e || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  execute 'reset role'; execute 'set local role anon';
  begin perform public.gsheet_resv_input('2030-03-10'); e := 'ok'; exception when others then e := sqlstate; end;
  ok := e = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 anon 실행 거절 — ' || e || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 운영과 같은 권한(표 직접 읽기 403)에서도 동작 — 이 묶음 안에서만 빼고 본다(끝에서 되돌림)
  execute 'reset role';
  out := out || '(참고) 이 DB의 service_role ops_docs 표 SELECT = ' || has_table_privilege('service_role', 'public.ops_docs', 'select')::text || E'\n';
  revoke select, insert, update, delete on table public.ops_docs from service_role;
  execute 'set local role service_role';
  begin perform 1 from public.ops_docs limit 1; e := 'ok'; exception when others then e := sqlstate; end;
  j := public.gsheet_resv_input('2030-03-10');
  ok := e = '42501' and (j -> 'busy') @> '["T65-1"]'::jsonb and j -> 'days' -> '2030-03-10' -> 'rooms' ? 'T65-1';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 운영과 같은 권한(표 직접 읽기 ' || e || ')에서도 함수는 읽음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  execute 'reset role';

  raise exception E'\n%0065 시험: 통과 % · 실패 %  (시험 자료는 되돌림)', out, npass, fails;
end $t$;
