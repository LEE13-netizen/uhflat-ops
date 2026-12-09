set role authenticated;
-- ① 키핑 · 시설: 표 직접 · 함수 모두 거절
select pg_temp.who('11111111-0000-0000-0000-000000000002', 2);
select pg_temp.expect('① HK 표 직접 읽기', 'select * from public.guest_info', '42501');
select pg_temp.expect('① HK 조회 기록 직접 읽기', 'select * from public.guest_view_log', '42501');
select pg_temp.expect('① HK guest_get', $q$select public.guest_get('main-1201', current_date)$q$, '42501');
select pg_temp.expect('① HK guest_list', 'select public.guest_list(current_date)', '42501');
select pg_temp.expect('① HK guest_put', $q$select public.guest_put('{"room":"main-1201","ci":"2026-01-01","out":"2026-01-02"}')$q$, '42501');
select pg_temp.expect('① HK 내부 함수 직접(guest_upsert)', $q$select private.guest_upsert('{}', '{}', null)$q$, '42501');
select pg_temp.expect('① HK 내부 함수 직접(guest_purge)', 'select private.guest_purge()', '42501');
select pg_temp.who('11111111-0000-0000-0000-000000000003', 2);
select pg_temp.expect('① FM 부서장 guest_get', $q$select public.guest_get('main-1201', current_date)$q$, '42501');
select pg_temp.expect('① FM 표 직접 쓰기', $q$insert into public.guest_info(branch_id,room_id,ci_date,plan_out,src) values ('SEOCHO','x',current_date,current_date+1,'manual')$q$, '42501');
-- ② 프론트: 판 1 → 거절, 판 2 → 허용
select pg_temp.who('11111111-0000-0000-0000-000000000001', 1);
select pg_temp.expect('② FO 서약 판 1 guest_get 거절', $q$select public.guest_get('main-1201', current_date)$q$, '42501');
select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('② FO 서약 판 2 guest_get 허용', (public.guest_get('main-1201', current_date)) ? 'row');
select pg_temp.expect('② FO 판 2여도 표 직접 읽기 거절', 'select * from public.guest_info', '42501');
-- ③ 공용 PIN(부서 계정, profiles 없음 + jwt dept)
select pg_temp.who('22222222-0000-0000-0000-000000000009', 2, '{"app_metadata":{"dept":"FO"}}');
select pg_temp.expect('③ 공용 PIN FO guest_get 거절', $q$select public.guest_get('main-1201', current_date)$q$, '42501');
select pg_temp.who('22222222-0000-0000-0000-000000000009', 2, '{"app_metadata":{"dept":"MG","owner":"true"}}');
select pg_temp.expect('③ 공용 PIN OWNER guest_list 거절', 'select public.guest_list(current_date)', '42501');
-- 넣기: 예약표(연박 2, 퇴실 1) — 연락처 형식 섞어서
select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('넣기 예약표 3건', (public.guest_put_many(jsonb_build_array(
  jsonb_build_object('room','main-1201','ci',current_date-2,'out',current_date+1,'name','가짜손님A','resNo','TESTRES001','phones',jsonb_build_array('010-0000-1111')),
  jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'name','가짜손님B','phones',jsonb_build_array()),
  jsonb_build_object('room','main-1203','ci',current_date-3,'out',current_date,'name','가짜손님C','phones',jsonb_build_array('01000002222'))), 'resv')) ->> 'ok' = '3');
-- 청소표: 1201에 다른 번호(보조로), 1202에 번호(예약표에 없으니 주), 이름은 건드리지 않음
select pg_temp.ok('넣기 청소표 2건', (public.guest_put_many(jsonb_build_array(
  jsonb_build_object('room','main-1201','ci',current_date-2,'out',current_date+1,'name','청소표이름','phones',jsonb_build_array('010 0000 3333','01000001111')),
  jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'phones',jsonb_build_array('01000004444'))), 'clean')) ->> 'ok' = '2');
select pg_temp.ok('9-2 주=예약표 · 보조=청소표 · 같은 번호 하나',
  (select r->'row'->>'phone1' = '01000001111' and r->'row'->>'phone1Src' = 'resv' and r->'row'->>'phone2' = '01000003333' and r->'row'->>'phone2Src' = 'clean'
     from (select public.guest_get('main-1201', current_date) r) z));
select pg_temp.ok('9-2 예약표에 없으면 청소표 번호가 주', (select public.guest_get('main-1202', current_date)->'row'->>'phone1Src' = 'clean'));
select pg_temp.ok('청소표는 이름을 바꾸지 않음', (select public.guest_get('main-1201', current_date)->'row'->>'name' = '가짜손님A'));
-- 예약표를 다시 올려도 청소표 보조 번호는 남음
select public.guest_put_many(jsonb_build_array(jsonb_build_object('room','main-1201','ci',current_date-2,'out',current_date+1,'name','가짜손님A','phones',jsonb_build_array('01000001111'))), 'resv');
select pg_temp.ok('예약표 재업로드 후 보조 번호 유지', (select public.guest_get('main-1201', current_date)->'row'->>'phone2' = '01000003333'));
-- 목록: 그날 연박만(1203 퇴실은 빠짐)
select pg_temp.ok('guest_list = 연박 2건만', (select jsonb_array_length(public.guest_list(current_date)->'rows') = 2));
-- 직접 고치기 + 동시 수정
select pg_temp.ok('직접 고치기(version 1→2)', (select (public.guest_put(jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'name','가짜손님B2','phones',jsonb_build_array(jsonb_build_object('n','01000005555','s','manual'))), (select (public.guest_get('main-1202', current_date)->'row'->>'version')::int)) ->> 'version')::int >= 2));
select pg_temp.ok('직접 고치기 연락처 통째 바꿈(1칸)', (select r->'row'->>'phone1' = '01000005555' and r->'row'->>'phone2' is null from (select public.guest_get('main-1202', current_date) r) z));
select pg_temp.expect('동시 수정(옛 version) 거절', $q$select public.guest_put(jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'name','늦은수정'), 1)$q$, '40001');
select pg_temp.expect('연락처 형식 틀림 거절', $q$select public.guest_put(jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'phones',jsonb_build_array(jsonb_build_object('n','12','s','manual'))), (select (public.guest_get('main-1202', current_date)->'row'->>'version')::int))$q$, '22023');
-- ⑦ 연장: 예약표가 퇴실일을 늘림
select public.guest_put_many(jsonb_build_array(jsonb_build_object('room','main-1201','ci',current_date-2,'out',current_date+5)), 'resv');
select pg_temp.ok('⑦ 연장 → 퇴실 예정일 새 날짜', (select public.guest_get('main-1201', current_date)->'row'->>'out' = (current_date+5)::text));
-- ⑧ 기한 지난 예약 다시 올리기
select pg_temp.ok('⑧ 퇴실 30일 지난 예약 저장 안 함(건너뜀 1)', (public.guest_put_many(jsonb_build_array(jsonb_build_object('room','main-1301','ci',current_date-40,'out',current_date-31,'name','옛손님')), 'resv') ->> 'skipped') = '1');
select pg_temp.expect('⑧ 직접 넣기도 거절', $q$select public.guest_put(jsonb_build_object('room','main-1301','ci',current_date-40,'out',current_date-31,'name','옛손님'))$q$, '22023');
-- ⑨ 자동 삭제가 한 번도 안 돈 상태 = stale
select pg_temp.ok('⑨ 삭제 기록 없음 → stale = true', (public.guest_get('main-1201', current_date) ->> 'stale')::boolean);
reset role;
-- ④ 조회 기록: 값 없음 · 10분 안 반복은 1줄
select pg_temp.ok('④ 조회 기록에 값(이름 · 번호) 없음', not exists (select 1 from public.guest_view_log l where l::text ~ '가짜손님|0100000|TESTRES'));
select pg_temp.ok('④ 같은 객실 view 10분 안 반복 → 1줄', (select count(*) from public.guest_view_log where act='view' and room_id='main-1201') = 1);
select pg_temp.ok('④ 고친 칸 이름만 남김', exists (select 1 from public.guest_view_log where act='edit' and fields @> array['name','phone']));
select pg_temp.ok('④ 올리기 기록 남음', (select count(*) from public.guest_view_log where act='import') >= 3);
-- ⑤ 다른 표(ops_docs)에 손님 정보 없음
select pg_temp.ok('⑤ ops_docs에 가짜 이름 · 번호 없음', not exists (select 1 from public.ops_docs d where d.data::text ~ '가짜손님|0100000|TESTRES'));
-- 실제 퇴실 시각 옮겨 적기(roomSvc)
insert into public.ops_docs(col,id,data) values ('roomSvc', to_char(current_date,'YYYY-MM-DD')||'__main-1203',
  jsonb_build_object('date', to_char(current_date,'YYYY-MM-DD'), 'roomId','main-1203','co', jsonb_build_object('at', (extract(epoch from now() - interval '15 days')*1000)::bigint)));
select pg_temp.ok('퇴실 시각 옮겨 적음(co_at)', (select co_at is not null from public.guest_info where room_id='main-1203'));
select pg_temp.ok('옮겨 적을 때 이름 · 번호는 ops_docs로 안 감', not exists (select 1 from public.ops_docs d where d.data::text ~ '가짜손님|0100000'));
-- ⑥ 자동 삭제: co_at이 15일 전이면 연락처만 지움 · 30일 지난 줄은 지움
insert into public.guest_info(branch_id,room_id,ci_date,plan_out,name,phone1,phone1_src,src) values
 ('SEOCHO','main-1401',current_date-35,current_date-31,'지난손님','01000009999','resv','upload'),
 ('SEOCHO','main-1402',current_date-20,current_date-15,'안전삭제손님','01000008888','resv','upload'),
 ('SEOCHO','main-1403',current_date-3,current_date+3,'노쇼손님','01000007777','resv','upload');
update public.guest_info set noshow_at = now() - interval '15 days' where room_id='main-1403';
select pg_temp.ok('⑥ 자동 삭제 결과(연락처 4 · 줄 1, 줄 삭제 전 연락처 먼저)', (select r->>'phones' = '4' and r->>'rows' = '1' from (select private.guest_purge() r) z));
select pg_temp.ok('⑥ 퇴실 처리 +14일 → 연락처만 비움, 이름 남음', (select phone1 is null and name is not null from public.guest_info where room_id='main-1203'));
select pg_temp.ok('⑥ 예정일 +14일 안전 삭제', (select phone1 is null from public.guest_info where room_id='main-1402'));
select pg_temp.ok('⑥ 노쇼 +14일 연락처 삭제', (select phone1 is null from public.guest_info where room_id='main-1403'));
select pg_temp.ok('⑥ 예정일 +30일 줄 삭제', not exists (select 1 from public.guest_info where room_id='main-1401'));
select pg_temp.ok('⑥ 삭제 기록에 건수만', (select count(*) = 1 from public.guest_purge_log where phones = 4 and rows_del = 1));
select pg_temp.ok('⑨ 삭제 뒤 stale = false', not private.guest_stale());
-- 읽을 때 지우기: 예약 작업 없이도 지난 번호가 안 보임
update public.guest_info set phone1='01000006666', phone1_src='resv', co_at = now() - interval '20 days' where room_id='main-1202';
set role authenticated; select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('⑨ 읽을 때 지움(퇴실 20일 → 번호 안 보임)', (select public.guest_get('main-1202', current_date)->'row'->>'phone1' is null));
select pg_temp.ok('퇴실 14일 지난 뒤 올리기로 번호 다시 안 들어감', (select (public.guest_put_many(jsonb_build_array(jsonb_build_object('room','main-1202','ci',current_date-1,'out',current_date+2,'phones',jsonb_build_array('01000006666'))), 'resv') is not null) and (select public.guest_get('main-1202', current_date)->'row'->>'phone1' is null)));
-- 조회 기록 보기: FO 거절 · MG 부서장 · OWNER 허용
select pg_temp.expect('기록 보기 FO 거절', 'select public.guest_log_list(current_date-1, current_date)', '42501');
select pg_temp.who('11111111-0000-0000-0000-000000000004', 0);
select pg_temp.ok('기록 보기 MG 부서장 허용', jsonb_array_length(public.guest_log_list(current_date-1, current_date)) > 0);
select pg_temp.who('11111111-0000-0000-0000-000000000005', 0);
select pg_temp.ok('기록 보기 OWNER 허용', jsonb_array_length(public.guest_log_list(current_date-1, current_date)) > 0);
select pg_temp.who('11111111-0000-0000-0000-000000000004', 2);
select pg_temp.ok('MG 부서장 판 2 → 읽기 허용', (public.guest_get('main-1201', current_date)) ? 'row');
select pg_temp.who('11111111-0000-0000-0000-000000000005', 2);
select pg_temp.ok('OWNER 판 2 → 목록 허용', (public.guest_list(current_date)) ? 'rows');
select pg_temp.who('11111111-0000-0000-0000-000000000005', 1);
select pg_temp.expect('OWNER도 판 1이면 거절', 'select public.guest_list(current_date)', '42501');
reset role;
-- 내부 함수는 로그인한 누구도 직접 부르지 못함(프론트 포함)
set role authenticated; select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('내부 함수 중 authenticated가 실행 가능한 것 = guest_actor 하나뿐',
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.proname like 'guest%' and has_function_privilege(p.oid, 'execute')) = array['guest_actor']);
select pg_temp.ok('anon은 public.guest_* 실행 불가', not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'guest%' and has_function_privilege('anon', p.oid, 'execute')));
reset role;
-- pg_cron이 없을 때(예약 작업 0회): 읽기 · 목록만으로 지난 번호가 나오지 않고 stale로 알린다
reset role; delete from public.guest_purge_log;
update public.guest_info set phone1='01000006666', phone1_src='resv', co_at = now() - interval '20 days' where room_id='main-1201';
set role authenticated; select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('pg_cron 없음: 목록에서도 지난 번호 안 나옴 + stale = true',
  (select not (r->'rows')::text ~ '01000006666' and (r->>'stale')::boolean from (select public.guest_list(current_date) r) z));
reset role;
select pg_temp.ok('pg_cron 없음: 읽기 뒤 표에도 번호 남지 않음', (select phone1 is null from public.guest_info where room_id='main-1201'));
-- 서약 판: 0028이 pledge_cur를 2로 올림
select pg_temp.ok('0028 적용 뒤 pledge_cur() = 2', private.pledge_cur() = 2);
-- 퇴실 시각 옮겨 적기 실패: 저장은 막지 않고 실패 시각만 남김 → 읽기 결과에 coFail 건수
reset role;
alter table public.guest_info add constraint t_force_fail check (co_at is null or co_at > '2100-01-01') not valid;
insert into public.ops_docs(col,id,data) values ('roomSvc', to_char(current_date,'YYYY-MM-DD')||'__main-1201',
  jsonb_build_object('date', to_char(current_date + 5,'YYYY-MM-DD'), 'roomId','main-1201','co', jsonb_build_object('at', (extract(epoch from now())*1000)::bigint)));
select pg_temp.ok('옮겨 적기 실패해도 객실 기록 저장은 됨', exists (select 1 from public.ops_docs where id = to_char(current_date,'YYYY-MM-DD')||'__main-1201'));
select pg_temp.ok('실패 시각 1건 남음(값 · 객실 없음)', (select count(*) from public.guest_sync_fail) = 1);
alter table public.guest_info drop constraint t_force_fail;
set role authenticated; select pg_temp.who('11111111-0000-0000-0000-000000000001', 2);
select pg_temp.ok('읽기 결과 coFail = 1', (public.guest_get('main-1201', current_date) ->> 'coFail')::int = 1);
reset role;
