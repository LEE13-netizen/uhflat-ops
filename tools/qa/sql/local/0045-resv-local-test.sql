-- 0045 로컬 시험(가짜 자료). run-0045.sh가 부름. 운영 · 시험 DB에는 돌리지 않는다.
\set QUIET on
\pset tuples_only on
\pset format unaligned
create temp table r (k text primary key, v jsonb);
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if c then raise notice '[PASS] %', m; else raise exception '[FAIL] %', m; end if; end $$;

-- 준비: 프론트 개인 계정 1 · 키핑 1
insert into public.departments (id, code) values ('00000000-0000-0000-0000-00000000f0f0', 'FO'), ('00000000-0000-0000-0000-00000000a0a0', 'HK');
insert into public.profiles (user_id, name, role, dept_id) values
  ('11111111-1111-1111-1111-111111111111', '가짜프론트', 'staff', '00000000-0000-0000-0000-00000000f0f0'),
  ('22222222-2222-2222-2222-222222222222', '가짜키핑', 'staff', '00000000-0000-0000-0000-00000000a0a0');
insert into public.ops_docs (col, id, data) values ('property', 'main', '{"rooms":{"main-201":{"no":"201"},"main-202":{"no":"202"}}}'),
  ('roomDays', ((now() at time zone 'Asia/Seoul')::date)::text, '{"cleanSheet":{"main-201":"재실청소"},"fix:main-202":{"v":"out"}}');
select set_config('test.uid', '', false);

-- ① 정상 반영(서버 함수 = 로그인 없음)
select pg_temp.ok((public.gsheet_apply_resv(jsonb_build_object(
  'days', jsonb_build_object((now() at time zone 'Asia/Seoul')::date::text, '{"main-201":{"stay":"연박"}}'::jsonb, ((now() at time zone 'Asia/Seoul')::date + 1)::text, '{"main-201":{"stay":"퇴실"}}'::jsonb),
  'stayIndex', '{"from":"2026-11-09","to":"2027-03-09","rooms":{"main-201":[["2026-12-05","2026-12-12"]]}}'::jsonb,
  'property', '{"rooms":{"main-201":{"no":"201"},"main-202":{"no":"202"},"main-203":{"no":"203"}}}'::jsonb,
  'file', '{"id":"F","name":"01. 2026 가짜 예약표","modified":"m1"}'::jsonb, 'n', 1, 'changes', '[{"room":"main-201","fields":["stay"]}]'::jsonb, 'ms', 900)) ->> 'n')::int = 1, '반영: 바뀐 방 수 돌려줌');
select pg_temp.ok((select data -> 'rooms' -> 'main-201' ->> 'stay' = '연박' and data -> 'cleanSheet' ->> 'main-201' = '재실청소' and data ? 'fix:main-202'
                     and data -> 'src' -> 'reservation' ->> 'file' = '구글 연동' from public.ops_docs where col = 'roomDays' and id = ((now() at time zone 'Asia/Seoul')::date)::text),
  '오늘 객실 상태 = 새 값 · 같은 문서의 청소표 · 프론트 확정 칸은 그대로 · 출처 "구글 연동"');
select pg_temp.ok((select data ->> 'file' = '구글 연동' and data -> 'rooms' ? 'main-201' from public.ops_docs where col = 'stayIndex' and id = 'main'), '투숙 기간 저장');
select pg_temp.ok((select count(*) from jsonb_object_keys((select data -> 'rooms' from public.ops_docs where col = 'property' and id = 'main'))) = 3, '객실 목록: 늘어난 것은 반영');
select pg_temp.ok((select last_ok_at is not null and fail_streak = 0 and file_name like '%예약표' and pending is null from public.sync_state where source = 'resv')
  and (select count(*) from public.sync_runs where source = 'resv' and status = 'ok') = 1, '상태 · 기록(source resv)');

-- ② 객실 목록이 줄면 객실 목록만 건너뜀(ERR-001)
insert into r values ('p2', public.gsheet_apply_resv(jsonb_build_object('days', '{}'::jsonb, 'stayIndex', '{"rooms":{}}'::jsonb,
  'property', '{"rooms":{"main-201":{"no":"201"}}}'::jsonb, 'file', '{}'::jsonb, 'n', 0)));
select pg_temp.ok((select (v ->> 'propSkip')::boolean from r where k = 'p2')
  and (select count(*) from jsonb_object_keys((select data -> 'rooms' from public.ops_docs where col = 'property' and id = 'main'))) = 3
  and (select last_code from public.sync_state where source = 'resv') = 'roomsless', '객실 목록이 줄면 반영하지 않고 표시(roomsless)');

-- ③ 모레 · 이상한 객실 번호는 거절
do $$ begin
  perform public.gsheet_apply_resv(jsonb_build_object('days', jsonb_build_object(((now() at time zone 'Asia/Seoul')::date + 2)::text, '{}'::jsonb), 'stayIndex', '{"rooms":{}}'::jsonb));
  raise exception '[FAIL] 모레 날짜를 받음';
exception when sqlstate '22023' then raise notice '[PASS] 오늘 · 내일만 받음';
end $$;

-- ④ 큰 변화 → 대기, 키핑은 확인 못 함, 프론트가 확인하면 반영
insert into r values ('p4', public.gsheet_apply_resv(jsonb_build_object('hold', true, 'diff', '{"before":{"stay":10},"after":{"stay":2},"lost":0}'::jsonb,
  'days', jsonb_build_object((now() at time zone 'Asia/Seoul')::date::text, '{"main-201":{"stay":"공실"}}'::jsonb),
  'stayIndex', '{"rooms":{}}'::jsonb, 'file', '{"name":"가짜 예약표"}'::jsonb, 'n', 1, 'at', (extract(epoch from now()) * 1000)::bigint)));
select pg_temp.ok((select (v ->> 'hold')::boolean from r where k = 'p4')
  and (select data -> 'rooms' -> 'main-201' ->> 'stay' from public.ops_docs where col = 'roomDays' and id = ((now() at time zone 'Asia/Seoul')::date)::text) = '연박'
  and (select hold_at is not null and hold_diff -> 'after' ->> 'stay' = '2' and pending is not null from public.sync_state where source = 'resv'), '큰 변화: 저장하지 않고 대기(숫자만 보임)');
select set_config('test.uid', '22222222-2222-2222-2222-222222222222', false);
do $$ begin perform public.gsheet_resv_confirm(); raise exception '[FAIL] 키핑이 확인함';
exception when sqlstate '42501' then raise notice '[PASS] 키핑은 [확인하고 반영] 못 함'; end $$;
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
select public.gsheet_resv_confirm();
select pg_temp.ok((select data -> 'rooms' -> 'main-201' ->> 'stay' from public.ops_docs where col = 'roomDays' and id = ((now() at time zone 'Asia/Seoul')::date)::text) = '공실'
  and (select pending is null and hold_at is null from public.sync_state where source = 'resv')
  and (select why from public.sync_runs where source = 'resv' order by id desc limit 1) = 'button', '프론트 확인 → 반영 · 대기 지움 · 기록 why = button');

-- ⑤ 예약자 정보 서버 넣기: 로그인한 사람은 못 부름 · 서버는 지점 지정해 넣음 · 조회 기록 SYS
do $$ begin perform public.guest_put_sync('[]'::jsonb, 'SEOCHO'); raise exception '[FAIL] 로그인한 사람이 부름';
exception when sqlstate '42501' then raise notice '[PASS] guest_put_sync: 로그인한 사람은 못 부름'; end $$;
select set_config('test.uid', '', false);
insert into r values ('g' || (select count(*) from r), public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'main-201', 'ci', (now() at time zone 'Asia/Seoul')::date - 1,
  'out', (now() at time zone 'Asia/Seoul')::date + 2, 'name', '가짜손님', 'resNo', 'AG10001', 'phones', '["01011112222"]'::jsonb)), 'SEOCHO'));
select pg_temp.ok((select (v ->> 'changed')::int from r where k = 'g2') = 1
  and (select branch_id = 'SEOCHO' and phone1 = '01011112222' and phone1_src = 'resv' and src = 'upload' and updated_by is null from public.guest_info where room_id = 'main-201')
  and (select count(*) from public.guest_view_log where dept = 'SYS' and act = 'import' and uid is null) = 1, '예약자 정보: 지점 SEOCHO · 출처 resv · 조회 기록(SYS)');
insert into r values ('g' || (select count(*) from r), public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'main-201', 'ci', (now() at time zone 'Asia/Seoul')::date - 1,
  'out', (now() at time zone 'Asia/Seoul')::date + 2, 'name', '가짜손님', 'resNo', 'AG10001', 'phones', '["01011112222"]'::jsonb)), 'SEOCHO'));
select pg_temp.ok((select (v ->> 'changed')::int from r where k = 'g3') = 0
  and (select count(*) from public.guest_view_log where dept = 'SYS') = 1, '같은 값 다시: 바뀐 것 0 · 기록 줄 늘지 않음');
do $$ begin perform public.guest_put_sync('[]'::jsonb, 'NOPE'); raise exception '[FAIL] 없는 지점';
exception when sqlstate '22023' then raise notice '[PASS] 없는 지점은 거절'; end $$;
-- 로그인한 프론트는 지금처럼 자기 지점(guest_put_many 그대로)
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.ok((public.guest_put_many(jsonb_build_array(jsonb_build_object('room', 'main-202', 'ci', (now() at time zone 'Asia/Seoul')::date, 'out', (now() at time zone 'Asia/Seoul')::date + 1, 'name', '가짜둘')), 'resv') ->> 'ok')::int = 1, '파일 올리기 guest_put_many는 그대로 동작');
-- ⑥ 권한: 직원은 대기 내용(pending)을 못 읽음
select pg_temp.ok(not has_column_privilege('authenticated', 'public.sync_state', 'pending', 'select') and has_column_privilege('authenticated', 'public.sync_state', 'hold_diff', 'select')
  and not has_function_privilege('authenticated', 'public.gsheet_apply_resv(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.guest_put_sync(jsonb, text)', 'execute'),
  '권한: 직원은 대기 내용 · 서버 전용 함수 못 씀(숫자 hold_diff만 읽음)');
