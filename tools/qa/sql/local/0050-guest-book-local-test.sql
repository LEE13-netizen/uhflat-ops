-- 0050 로컬 시험(가짜 자료 — 이름 · 번호는 지어낸 것). run-0050.sh가 부름. 운영 · 시험 DB에는 돌리지 않는다.
\set QUIET on
\pset tuples_only on
\pset format unaligned
create temp table r (k text primary key, v jsonb);
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if c then raise notice '[PASS] %', m; else raise exception '[FAIL] %', m; end if; end $$;
create or replace function pg_temp.d(n int) returns date language sql as $$ select (now() at time zone 'Asia/Seoul')::date + n $$;

-- 준비: 프론트 · 키핑 부서장 · OWNER
insert into public.departments (id, code) values ('00000000-0000-0000-0000-00000000f0f0', 'FO'), ('00000000-0000-0000-0000-00000000a0a0', 'HK');
insert into public.profiles (user_id, name, role, dept_id) values
  ('11111111-1111-1111-1111-111111111111', '가짜프론트', 'staff', '00000000-0000-0000-0000-00000000f0f0'),
  ('22222222-2222-2222-2222-222222222222', '가짜키핑장', 'dept_admin', '00000000-0000-0000-0000-00000000a0a0'),
  ('33333333-3333-3333-3333-333333333333', '가짜오너', 'super_admin', '00000000-0000-0000-0000-00000000f0f0');
select set_config('test.uid', '', false);

-- ① 연동: 새 줄 src = sheet · 플랫폼 · 시트 위치
insert into r values ('s1', public.guest_put_sync(jsonb_build_array(
  jsonb_build_object('room', 'main-201', 'ci', pg_temp.d(5), 'out', pg_temp.d(7), 'name', '가짜하나', 'resNo', 'AB-1234567', 'phones', jsonb_build_array('01011112222'), 'platform', '플랫폼가', 'sheetPos', '본관 12'),
  jsonb_build_object('room', 'main-202', 'ci', pg_temp.d(6), 'out', pg_temp.d(8), 'name', '가짜둘', 'resNo', 'CD-7654321', 'platform', '플랫폼나'),
  jsonb_build_object('room', 'main-203', 'ci', pg_temp.d(-3), 'out', pg_temp.d(1), 'name', '가짜셋', 'resNo', 'EF-1112223')), 'SEOCHO'));
select pg_temp.ok((select src = 'sheet' and platform = '플랫폼가' and sheet_pos = '본관 12' and gone_at is null from public.guest_info where room_id = 'main-201'), '연동 줄: src sheet · 플랫폼 · 시트 위치');

-- ② 기한: 연락처 90일 · 줄 1년
insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, phone1, phone1_src, src)
values ('SEOCHO', 'main-301', pg_temp.d(-100), pg_temp.d(-89), '가짜옛날', '01033334444', 'resv', 'upload'),
       ('SEOCHO', 'main-302', pg_temp.d(-100), pg_temp.d(-91), '가짜더옛날', '01055556666', 'resv', 'upload'),
       ('SEOCHO', 'main-303', pg_temp.d(-400), pg_temp.d(-364), '가짜일년안', null, null, 'upload'),
       ('SEOCHO', 'main-304', pg_temp.d(-400), pg_temp.d(-367), '가짜일년넘음', null, null, 'upload'),
       ('SEOCHO', 'main-305', pg_temp.d(-60), pg_temp.d(-40), '가짜이십구', null, null, 'upload');   -- 0028이면 지워졌을 줄(13번)
select private.guest_purge();
select pg_temp.ok((select phone1 is not null from public.guest_info where room_id = 'main-301')
  and (select phone1 is null and name is not null from public.guest_info where room_id = 'main-302'), '연락처: 퇴실 89일 남음 · 91일 지움(이름은 남음)');
select pg_temp.ok(exists (select 1 from public.guest_info where room_id = 'main-303') and not exists (select 1 from public.guest_info where room_id = 'main-304'), '줄: 퇴실 364일 남음 · 1년 넘음 지움');
select pg_temp.ok(exists (select 1 from public.guest_info where room_id = 'main-305'), '0028 기준(30일)이면 지워질 줄이 0050 뒤 남음');
update public.guest_info set co_at = now() - interval '91 days', phone1 = '01077778888', phone1_src = 'resv' where room_id = 'main-303';
select private.guest_purge();
select pg_temp.ok((select phone1 is null from public.guest_info where room_id = 'main-303'), '실제 퇴실 + 91일 → 연락처 지움');

-- ③ 권한: 키핑 부서장 · 로그인 없음 거절, 프론트(서약 판 3 흉내 true) 통과
select set_config('test.uid', '22222222-2222-2222-2222-222222222222', false);
do $$ begin perform public.guest_search(null, pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 키핑 부서장이 장부를 봄';
exception when sqlstate '42501' then raise notice '[PASS] 키핑 부서장: 장부 거절'; end $$;
do $$ begin perform public.guest_recon(pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 키핑 부서장이 대조를 봄';
exception when sqlstate '42501' then raise notice '[PASS] 키핑 부서장: 대조 거절(정산 등급 아님)'; end $$;
select set_config('test.uid', '', false);
do $$ begin perform public.guest_search('가짜', pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 로그인 없이 봄';
exception when sqlstate '42501' then raise notice '[PASS] 로그인 없음 거절'; end $$;

-- ④ 찾기 · 목록
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
insert into r values ('q1', public.guest_search('가짜하나', pg_temp.d(0), pg_temp.d(30)));
select pg_temp.ok((select jsonb_array_length(v -> 'rows') = 1 and v -> 'rows' -> 0 ->> 'resLast4' = '4567' and v -> 'rows' -> 0 ->> 'state' = 'future'
                      and not (v -> 'rows' -> 0 ? 'resNo') and v -> 'rows' -> 0 ->> 'platform' = '플랫폼가' and (v -> 'rows' -> 0 ->> 'nights')::int = 2 from r where k = 'q1'),
  '이름 찾기: 1줄 · 예약번호 뒤 4자리만 · 상태 예정 · 박수');
insert into r values ('q2', public.guest_search('7654', pg_temp.d(0), pg_temp.d(30)));
select pg_temp.ok((select jsonb_array_length(v -> 'rows') = 1 and v -> 'rows' -> 0 ->> 'room' = 'main-202' from r where k = 'q2'), '번호 4자리로 찾기');
insert into r values ('q3', public.guest_search('2222', pg_temp.d(0), pg_temp.d(30)));
select pg_temp.ok((select v -> 'rows' -> 0 ->> 'room' = 'main-201' from r where k = 'q3'), '연락처 숫자로 찾기');
insert into r values ('q4', public.guest_search(null, pg_temp.d(-5), pg_temp.d(10)));
select pg_temp.ok((select jsonb_array_length(v -> 'rows') = 3 and (v ->> 'more')::boolean = false from r where k = 'q4')
  and (select count(*) from public.guest_view_log where act = 'book') = 1 and (select count(*) from public.guest_view_log where act = 'search') = 3, '기간 목록(book) · 찾기(search) 기록');
select pg_temp.ok((select v -> 'rows' -> 0 ->> 'state' from r where k = 'q4') in ('future') and
  exists (select 1 from jsonb_array_elements((select v -> 'rows' from r where k = 'q4')) x where x ->> 'room' = 'main-203' and x ->> 'state' = 'stay'), '상태 계산: 투숙 중');
do $$ begin perform public.guest_search('가', pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 1글자 받음';
exception when sqlstate '22023' then raise notice '[PASS] 1글자 거절'; end $$;
do $$ begin perform public.guest_search('123', pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 숫자 3자리 받음';
exception when sqlstate '22023' then raise notice '[PASS] 숫자 3자리 거절'; end $$;
do $$ begin perform public.guest_search(null, pg_temp.d(0), pg_temp.d(32)); raise exception '[FAIL] 32일 받음';
exception when sqlstate '22023' then raise notice '[PASS] 기간 31일 넘음 거절'; end $$;
do $$ begin perform public.guest_search(null, null, pg_temp.d(3)); raise exception '[FAIL] 기간 없이 받음';
exception when sqlstate '22023' then raise notice '[PASS] 기간 없음 거절'; end $$;
-- 50줄 상한
insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src)
select 'SEOCHO', 'new-' || (400 + i), pg_temp.d(20), pg_temp.d(21), '가짜묶음' || i, 'upload' from generate_series(1, 60) i;
insert into r values ('q5', public.guest_search('가짜묶음', pg_temp.d(15), pg_temp.d(25)));
select pg_temp.ok((select jsonb_array_length(v -> 'rows') = 50 and (v ->> 'more')::boolean from r where k = 'q5'), '결과 50줄 상한 · more');
select pg_temp.ok(not exists (select 1 from information_schema.columns where table_name = 'guest_view_log' and column_name in ('q','query','text')), '조회 기록에 검색어 칸 없음');
delete from public.guest_info where room_id like 'new-%';

-- ⑤ 사람이 고친 이름은 연동이 덮지 않음
select public.guest_put(jsonb_build_object('room', 'main-202', 'ci', pg_temp.d(6), 'out', pg_temp.d(8), 'name', '가짜둘고침'),
                        (select version from public.guest_info where room_id = 'main-202'));
select set_config('test.uid', '', false);
select public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'main-202', 'ci', pg_temp.d(6), 'out', pg_temp.d(8), 'name', '가짜둘', 'resNo', 'CD-7654321')), 'SEOCHO');
select pg_temp.ok((select name = '가짜둘고침' and locked = array['name'] from public.guest_info where room_id = 'main-202'), '직접 고친 이름: 잠김 · 연동이 덮지 않음');

-- ⑥ 사라진 미래 줄 → 취소(확인 필요), 이미 입실한 줄은 건드리지 않음, 직접 넣은 줄 그대로
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
select public.guest_put(jsonb_build_object('room', 'main-204', 'ci', pg_temp.d(9), 'out', pg_temp.d(10), 'name', '가짜직접'), null);
select set_config('test.uid', '', false);
insert into r values ('s2', public.guest_put_sync('[]'::jsonb, 'SEOCHO', jsonb_build_object('from', pg_temp.d(-45), 'to', pg_temp.d(91),
  'keys', jsonb_build_array(jsonb_build_array('main-201', pg_temp.d(5))))));
select pg_temp.ok((select gone_at is not null from public.guest_info where room_id = 'main-202')
  and (select gone_at is null from public.guest_info where room_id = 'main-203')
  and (select gone_at is null from public.guest_info where room_id = 'main-204')
  and (select (v ->> 'gone')::int = 1 from r where k = 's2'), '사라진 미래 줄만 gone · 입실한 줄 · 직접 넣은 줄 그대로');
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.ok((select v -> 'rows' -> 0 ->> 'state' = 'gone' from (select public.guest_search('7654', pg_temp.d(0), pg_temp.d(30)) v) z), '찾기에서 상태 gone');
select set_config('test.uid', '', false);
-- 다시 나타나면 gone 지움
select public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'main-202', 'ci', pg_temp.d(6), 'out', pg_temp.d(8), 'resNo', 'CD-7654321')), 'SEOCHO');
select pg_temp.ok((select gone_at is null from public.guest_info where room_id = 'main-202'), '다시 나타나면 취소 표시 지움');
-- 옮김: 같은 예약번호가 다른 객실로
select public.guest_put_sync('[]'::jsonb, 'SEOCHO', jsonb_build_object('from', pg_temp.d(-45), 'to', pg_temp.d(91),
  'keys', jsonb_build_array(jsonb_build_array('main-201', pg_temp.d(5)), jsonb_build_array('main-202', pg_temp.d(6)))));
insert into r values ('s3', public.guest_put_sync(jsonb_build_array(jsonb_build_object('room', 'main-209', 'ci', pg_temp.d(6), 'out', pg_temp.d(8), 'resNo', 'cd7654321')), 'SEOCHO',
  jsonb_build_object('from', pg_temp.d(-45), 'to', pg_temp.d(91), 'keys', jsonb_build_array(jsonb_build_array('main-201', pg_temp.d(5)), jsonb_build_array('main-209', pg_temp.d(6))))));
select pg_temp.ok(not exists (select 1 from public.guest_info where room_id = 'main-202') and exists (select 1 from public.guest_info where room_id = 'main-209' and gone_at is null)
  and (select (v ->> 'moved')::int = 1 from r where k = 's3'), '룸체인지(같은 예약번호 새 객실): 옛 줄 지움(moved)');
-- 많이 사라지면 적지 않음
insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src)
select 'SEOCHO', 'new-' || (500 + i), pg_temp.d(30), pg_temp.d(31), '가짜' || i, 'sheet' from generate_series(1, 10) i;
insert into r values ('s4', public.guest_put_sync('[]'::jsonb, 'SEOCHO', jsonb_build_object('from', pg_temp.d(-45), 'to', pg_temp.d(91), 'keys', '[]'::jsonb)));
select pg_temp.ok((select (v ->> 'goneHold')::int >= 10 and (v ->> 'gone')::int = 0 from r where k = 's4')
  and not exists (select 1 from public.guest_info where room_id like 'new-5%' and gone_at is not null), '한꺼번에 많이 사라지면 적지 않고 숫자만(goneHold)');
delete from public.guest_info where room_id like 'new-%';
-- p_seen 없이 부르면 0045처럼
select pg_temp.ok((select (public.guest_put_sync('[]'::jsonb, 'SEOCHO') ->> 'gone')::int = 0), 'p_seen 없으면 사라짐 판정 안 함(옛 스크립트 그대로)');

-- ⑦ 대조: 프론트 = 이름 포함, 서약 안 한(흉내: pledge_ok false) 프론트 = 이름 없이 뒤 4자리
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
insert into r values ('c1', public.guest_recon(pg_temp.d(-10), pg_temp.d(40)));
select pg_temp.ok((select (v ->> 'full')::boolean and (v -> 'rows' -> 0 ? 'name') and (select count(*) from public.guest_view_log where act = 'recon') >= 1 from r where k = 'c1'), '대조(장부 볼 사람): 이름 포함 · recon 기록');
create or replace function private.pledge_ok(v int) returns boolean language sql stable as $$ select false $$;
insert into r values ('c2', public.guest_recon(pg_temp.d(-10), pg_temp.d(40)));
select pg_temp.ok((select not (v ->> 'full')::boolean and not exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ? 'name' or x ? 'resKey' or x ? 'phone1')
                      and exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ? 'resLast4') from r where k = 'c2'), '대조(정산만 볼 사람): 이름 · 예약번호 전체 없음, 뒤 4자리만');
do $$ begin perform public.guest_search('가짜하나', pg_temp.d(0), pg_temp.d(30)); raise exception '[FAIL] 서약 안 한 사람이 봄';
exception when sqlstate '42501' then
  if sqlerrm like '%판 3%' then raise notice '[PASS] 서약 판 3 안 하면 거절(문구에 판 3)'; else raise exception '[FAIL] 문구: %', sqlerrm; end if; end $$;
create or replace function private.pledge_ok(v int) returns boolean language sql stable as $$ select true $$;
do $$ begin perform public.guest_recon(pg_temp.d(0), pg_temp.d(63)); raise exception '[FAIL] 63일 받음';
exception when sqlstate '22023' then raise notice '[PASS] 대조 기간 62일 넘음 거절'; end $$;

-- ⑧ 많이 찾은 계정(OWNER만)
insert into public.guest_view_log (branch_id, uid, dept, act, n) select 'SEOCHO', '11111111-1111-1111-1111-111111111111', 'FO', 'search', 1 from generate_series(1, 101);
do $$ begin perform public.guest_heavy(); raise exception '[FAIL] 프론트가 봄';
exception when sqlstate '42501' then raise notice '[PASS] guest_heavy: 프론트 거절'; end $$;
select set_config('test.uid', '33333333-3333-3333-3333-333333333333', false);
select pg_temp.ok((select jsonb_array_length(public.guest_heavy()) = 1 and public.guest_heavy() -> 0 ->> 'who' = '가짜프론트'), 'OWNER: 하루 100번 넘은 계정 · 횟수만');

-- ⑨ 거절 문구 · 서약 판 · 권한
select set_config('test.uid', '11111111-1111-1111-1111-111111111111', false);
do $$ begin perform public.guest_put(jsonb_build_object('room', 'main-399', 'ci', pg_temp.d(-500), 'out', pg_temp.d(-400), 'name', '가짜'), null); raise exception '[FAIL] 1년 넘은 줄 저장';
exception when sqlstate '22023' then if sqlerrm like '%1년%' then raise notice '[PASS] 퇴실 1년 넘은 줄 저장 거절(문구 1년)'; else raise exception '[FAIL] 문구: %', sqlerrm; end if; end $$;
do $$ begin perform public.guest_put(jsonb_build_object('room', 'main-302', 'ci', pg_temp.d(-100), 'out', pg_temp.d(-91), 'phones', jsonb_build_array(jsonb_build_object('n', '01099998888', 's', 'manual'))),
                          (select version from public.guest_info where room_id = 'main-302')); raise exception '[FAIL] 3개월 지난 연락처 저장';
exception when sqlstate '22023' then if sqlerrm like '%3개월%' then raise notice '[PASS] 퇴실 3개월 지난 연락처 거절(문구 3개월)'; else raise exception '[FAIL] 문구: %', sqlerrm; end if; end $$;
select pg_temp.ok(private.pledge_cur() = 3, '서약 판 3');
select pg_temp.ok(not has_function_privilege('authenticated', 'public.guest_put_sync(jsonb, text, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.guest_put_sync(jsonb, text, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.guest_search(text, date, date, text, text)', 'execute')
  and not exists (select 1 from pg_proc where proname = 'guest_put_sync' and pg_get_function_identity_arguments(oid) = 'p_rows jsonb, p_branch text'), '권한: 연동 = 서버만 · anon 막힘 · 옛 모양 없음');
select pg_temp.ok((select count(*) from pg_policies where tablename = 'guest_info') = 0 and not has_table_privilege('authenticated', 'public.guest_info', 'select'), '표 직접 읽기 없음 그대로');
