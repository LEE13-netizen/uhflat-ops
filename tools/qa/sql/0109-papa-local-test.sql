-- 0109 시험 — 로컬 PostgreSQL 전용: bash tools/qa/sql/0109-papa-local.sh  (이름 · 번호 · 편명은 모두 지어낸 값)
\set ON_ERROR_STOP 1
\i supabase/migrations/0109_papa_rides.sql
\i supabase/migrations/0109_papa_rides.sql
create schema t;
create or replace function t.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text end, false);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is not null then execute 'set role authenticated'; end if; end $w$;
create or replace function t.x(q text) returns text language plpgsql as $w$ declare r text; begin execute q into r; return 'ok ' || coalesce(r, ''); exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create table t.r (n serial, ok boolean, what text, note text); create table t.u (k text primary key, id uuid); create table t.sheet (n int primary key, e jsonb);
create or replace function t.ck(ok boolean, what text, note text default '') returns void language sql security definer as $w$ insert into t.r (ok, what, note) values (coalesce(ok, false), what, note) $w$;
create or replace function t.d(n int) returns date language sql as $w$ select (now() at time zone 'Asia/Seoul')::date + n $w$;
create or replace function t.row(n int, x jsonb) returns void language sql as $w$   -- 시트 한 줄
  insert into t.sheet values (n, jsonb_build_object('n', n, 'booked', t.d(-3), 'lead', 3, 'bld', 'main', 'rooms', '[]'::jsonb, 'kind', 'send', 'airport', '인천 T1', 'date', t.d(1), 'time', '09:00', 'flight', 'ZZ1', 'people', 2, 'bags', '2', 'car', 'papa', 'name', '가짜' || n, 'phone', '010-0000-' || lpad(n::text, 4, '0'), 'amount', '90,000') || x)
  on conflict (n) do update set e = t.sheet.e || x $w$;
create or replace function t.put() returns jsonb language plpgsql as $w$ begin perform t.who(null); return public.papa_put(jsonb_build_object('branch', 'SEOCHO', 'rows', (select coalesce(jsonb_agg(e), '[]') from t.sheet))); end $w$;
create or replace function t.id(nm text) returns bigint language sql security definer as $w$ select ride_id from public.papa_pax where name = nm $w$;
create or replace function t.st(nm text) returns jsonb language sql security definer as $w$ select private.papa_state(r) from public.papa_rides r where id = t.id(nm) $w$;
create or replace function t.out() returns table (b jsonb) language sql security definer as $w$ select body from private.chat_out where body ->> 'kind' = 'papa' order by id $w$;
grant usage on schema t to authenticated; grant execute on all functions in schema t to authenticated; grant select on t.u to authenticated;
do $s$
declare k text; u uuid; dd uuid;
begin
  foreach k in array array['FO', 'FO2', 'MG', 'HK', 'FM', 'FO3'] loop
    u := gen_random_uuid(); select id into dd from public.departments where code = left(k, 2) and branch_id = 'SEOCHO';
    insert into auth.users (id) values (u); insert into t.u values (k, u);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't.' || lower(k), lower(k) || '@x', '시험' || k, dd, 'staff', false, false, true);
    if k <> 'FO3' then perform t.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform t.who(null); end if;
  end loop;
  insert into public.ops_docs (col, id, branch_id, data) values
    ('property', 'main', 'SEOCHO', jsonb_build_object('rooms', (select jsonb_object_agg(b || '-' || n, jsonb_build_object('no', n::text, 'b', b)) from generate_series(9701, 9720) n, unnest(array['main', 'annex']) b))),
    ('settings', 'main', 'SEOCHO', '{"excl":{"main-9720":{"b":"main","no":"9720"}}}') on conflict (col, id) do update set data = excluded.data;
  insert into public.ops_docs (col, id, branch_id, data) values ('duty', 'd1', 'SEOCHO', jsonb_build_object('type', 'start', 'personal', true, 'uid', (select id from t.u where t.u.k = 'FO'), 'dept', 'FO', 'date', t.d(0), 'at', (extract(epoch from now()) * 1000)::bigint)),
    ('duty', 'd2', 'SEOCHO', jsonb_build_object('type', 'start', 'personal', true, 'uid', (select id from t.u where t.u.k = 'HK'), 'dept', 'HK', 'date', t.d(0), 'at', (extract(epoch from now()) * 1000)::bigint));
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, phone1, phone1_src, src) values
    ('SEOCHO', 'main-9701', t.d(-2), t.d(1), '가짜나감', '01000000001', 'resv', 'sheet'), ('SEOCHO', 'main-9701', t.d(1), t.d(3), '가짜들어옴', '01000000002', 'resv', 'sheet'),
    ('SEOCHO', 'main-9702', t.d(1), t.d(2), 'SAMPLE ANN', '821011112222', 'resv', 'sheet'), ('SEOCHO', 'main-9703', t.d(1), t.d(2), '가짜쌍둥이', null, null, 'sheet'), ('SEOCHO', 'main-9704', t.d(1), t.d(2), '가짜쌍둥이', null, null, 'sheet'),
    ('SEOCHO', 'main-9705', t.d(-1), t.d(1), '가짜옛방', null, null, 'sheet'), ('SEOCHO', 'main-9706', t.d(-1), t.d(1), '가짜옮김', null, null, 'sheet'),
    ('SEOCHO', 'main-9707', t.d(1), t.d(2), 'KIM', null, null, 'sheet'), ('SEOCHO', 'annex-9701', t.d(-1), t.d(1), '가짜신관', null, null, 'sheet'), ('SEOCHO', 'main-9708', t.d(-1), t.d(1), '가짜알림', null, null, 'sheet');
end $s$;
select t.row(1, '{"rooms":["main-9701"],"name":"가짜나감"}'), t.row(2, '{"rooms":["main-9701"],"kind":"pickup","name":"가짜들어옴"}'), t.row(3, '{"rcode":"blank","kind":"pickup","name":"Ann Sample","phone":"x"}'),
  t.row(4, '{"rcode":"blank","kind":"pickup","name":"딴이름","phone":"+82 10-1111-2222 / line abc"}'), t.row(5, '{"kind":"pickup","name":"가짜쌍둥이"}'), t.row(6, '{"rooms":["main-9705"],"name":"가짜옮김"}'),
  t.row(7, '{"kind":"pickup","name":"KIM"}'), t.row(8, '{"rooms":["main-9799"],"name":"가짜타사"}'), t.row(9, '{"rooms":["main-9710"],"name":"가짜안맞음"}'), t.row(10, '{"rooms":["main-9720"],"name":"가짜제외"}'),
  t.row(11, '{"date":null,"flag":["date"],"name":"가짜날짜"}'), t.row(12, '{"bld":"annex","rooms":["annex-9701"],"name":"가짜신관"}'), t.row(13, jsonb_build_object('date', t.d(-100), 'booked', t.d(-101), 'rooms', '["main-9702"]'::jsonb, 'name', '가짜지남')),
  t.row(14, jsonb_build_object('date', t.d(-400), 'booked', t.d(-401), 'name', '가짜옛날')), t.row(15, '{"kind":"이상","name":"가짜꼴"}') \gset
do $t$
declare j jsonb; r text; fo uuid := (select id from t.u where k = 'FO'); i bigint; n int; c int;
begin
  j := t.put(); perform t.ck((j ->> 'new')::int = 13 and (j ->> 'skipped')::int = 1, '처음 넣기: 1년 지난 줄 빼고, 꼴이 틀린 한 줄만 건너뜀', j::text);
  select count(*) into c from private.biz_audit; j := t.put(); perform t.ck((j ->> 'new')::int = 0 and (j ->> 'changed')::int = 0 and (select count(*) from private.biz_audit) = c, '같은 시트를 다시 받아도 바뀜 · 감사 기록 없음', j::text);
  perform t.ck(not exists (select 1 from private.biz_audit where tbl like '%papa%' and (coalesce(before::text, '') || coalesce(after::text, '')) ~ '가짜|010-|Ann|90,000'), '감사 기록에 성함 · 연락처 · 금액 없음');
  perform t.ck((select phone is null from public.papa_pax where name = '가짜지남'), '탑승일 3개월 지난 줄은 연락처를 넣지 않음');
  -- 권한
  foreach r in array array['HK', 'FM', 'FO3'] loop perform t.who((select id from t.u where k = r)); perform t.ck(not public.papa_can() and t.x('select public.papa_list()') like '42501%' and t.x('select public.papa_get(1)') like '42501%' and t.x('select public.papa_act(1,''other'')') like '42501%', case r when 'FO3' then '서약 안 한 프론트' when 'HK' then '키핑' else '시설' end || ': 목록 · 성함 · 누르기 거절'); end loop;
  perform t.who(gen_random_uuid(), '{"dept":"FO"}'); perform t.ck(not public.papa_can() and t.x('select public.papa_list()') like '42501%', '공용 PIN 거절');
  perform t.who((select id from t.u where k = 'MG')); perform t.ck(public.papa_can(), '관리 개인 계정은 봄');
  perform t.who(fo); perform t.ck(t.x('select count(*) from public.papa_pax') like '42501%' and t.x('select count(*) from public.papa_rides') like '42501%' and t.x('select public.papa_put(''{}'')') like '42501%', '표 직접 읽기 · 넣기 함수 거절');
  -- 연결
  j := public.papa_list(); perform t.ck(jsonb_array_length(j -> 'rows') = 12 and j::text !~ '가짜나감|010-|90,000', '목록: 오늘부터 + 날짜 모름, 성함 · 연락처 · 금액 없음', (jsonb_array_length(j -> 'rows'))::text);
  perform t.ck((select x -> 'gci' ->> 'main-9701' from jsonb_array_elements(j -> 'rows') x where x ->> 'n' = '1') = t.d(-2)::text and (select x -> 'gci' ->> 'main-9701' from jsonb_array_elements(j -> 'rows') x where x ->> 'n' = '2') = t.d(1)::text, '같은 날 나가고 들어오는 방: 샌딩 = 나가는 손님, 픽업 = 들어올 손님');
  j := t.st('Ann Sample'); perform t.ck(j ->> 'why' = 'noroom' and j ->> 'may' = 'main-9702' and j -> 'mayBy' = '["name"]', '성함 순서가 달라도 "혹시"', j::text);
  j := t.st('딴이름'); perform t.ck(j ->> 'may' = 'main-9702' and j -> 'mayBy' = '["phone"]', '연락처 끝 8자리만 같아도 "혹시"', j::text);
  j := t.st('가짜쌍둥이'); perform t.ck(j ->> 'st' = 'check' and j ->> 'may' is null, '같은 이름이 두 방이면 "혹시" 안 보임', j::text);
  j := t.st('KIM'); perform t.ck(j ->> 'may' is null, '영문 한 낱말만 같으면 "혹시" 안 보임', j::text);
  j := t.st('가짜옮김'); perform t.ck(j ->> 'why' = 'moved' and j ->> 'may' = 'main-9706', '룸체인지: 시트는 옛 방, 같은 손님이 다른 방', j::text);
  perform t.ck(t.st('가짜타사') ->> 'why' = 'notlist' and t.st('가짜제외') ->> 'st' = 'other', '목록에 없는 방 · 운영 제외 객실 = 우리 객실 아님');
  perform t.ck(t.st('가짜안맞음') ->> 'why' = 'stay' and t.st('가짜날짜') ->> 'why' = 'date' and t.st('가짜신관') ->> 'st' = 'our' and t.st('가짜지남') ->> 'st' = 'our', '투숙 기간 아님 · 날짜 모름 · 신관 · 지난 예약');
  -- 성함 읽기 · 조회 기록
  j := public.papa_get(t.id('가짜나감')); perform t.ck(j ->> 'name' = '가짜나감' and j ->> 'amount' = '90,000', '줄을 펼치면 성함 · 연락처 · 금액');
  j := public.papa_pick_list(t.id('Ann Sample')); perform t.ck(j -> 'rows' -> 0 ->> 'room' = 'main-9702' and j -> 'rows' -> 0 -> 'by' = '["name"]' and jsonb_array_length(j -> 'rows') >= 5 and j::text not like '%annex%', '방 고르기: 맞는 손님이 맨 위, 같은 동만', left(j::text, 160));
  perform t.who(null); perform t.ck((select count(*) from public.guest_view_log where 'papa' = any (fields) and uid = fo) = 2, '읽을 때마다 조회 기록');
  -- 누르기
  perform t.who(fo); i := t.id('Ann Sample');
  perform t.ck(t.x(format('select public.papa_act(%s, ''pick'', ''main-9799'')', i)) like '22023%' and t.x(format('select public.papa_act(%s, ''pick'', ''main-9711'')', i)) like '22023%', '없는 방 · 그날 손님 없는 방은 고를 수 없음');
  j := public.papa_act(i, 'pick', 'main-9702'); perform t.ck(j ->> 'st' = 'our' and j -> 'rooms' = '["main-9702"]' and j ->> 'markBy' = '시험FO', '방 고르기: 누가 · 언제', j::text);
  perform t.ck(t.x(format('select public.papa_act(%s, ''pick'', ''main-9702'')', i)) like 'ok%', '연타해도 오류 없음');
  perform t.who((select id from t.u where k = 'FO2')); perform t.ck(t.x(format('select public.papa_act(%s, ''other'')', i)) like '40001%', '다른 직원이 먼저 누른 것은 덮지 않음');
  j := public.papa_act(i, 'undo'); perform t.ck(j ->> 'st' = 'check' and j ->> 'markBy' is null, '되돌리기');
  j := public.papa_act(t.id('가짜안맞음'), 'other'); perform t.ck(j ->> 'st' = 'other' and j ->> 'why' = 'hand', '우리 객실 아님');
  perform public.papa_act(i, 'pick', 'main-9702');
  perform t.who(null); perform t.ck((select count(*) from private.biz_audit where tbl = 'public.papa_rides' and actor_uid is not null) = 4, '누른 것 · 되돌린 것 모두 감사 기록', (select count(*)::text from private.biz_audit where tbl = 'public.papa_rides' and actor_uid is not null));
  -- 시트가 바뀜
  perform t.row(3, '{"rooms":["main-9702"]}'); perform t.put(); perform t.ck(t.st('Ann Sample') ->> 'st' = 'our', '고른 방과 같은 호수가 시트에 적히면 그대로');
  perform t.row(3, '{"rooms":["main-9701"]}'); perform t.put(); perform t.ck(t.st('Ann Sample') ->> 'why' = 'changed', '다른 호수가 적히면 다시 「호수 확인」', t.st('Ann Sample')::text);
  perform t.row(9, '{"rooms":["main-9702"]}'); perform t.put(); perform t.ck(t.st('가짜안맞음') ->> 'st' = 'check', '「우리 객실 아님」 뒤 우리 방이 적히면 다시 열림');
  perform t.row(12, '{"car":"fail"}'); perform t.put(); perform t.who(fo); j := public.papa_list(); select x into j from jsonb_array_elements(j -> 'rows') x where x ->> 'n' = '12';
  perform t.ck(j ->> 'st' = 'fail' and j -> 'rooms' = '["annex-9701"]' and j -> 'gci' ->> 'annex-9701' is not null, '배차 실패 = 이용 불가(방 · 어느 손님인지는 그대로)', j::text);
  perform t.ck(t.x(format('select public.papa_act(%s, ''done'')', t.id('가짜신관'))) like '22023%', '[처리함]은 없음'); perform t.who(null);
  perform t.row(12, '{"car":"papa"}'); perform t.put(); perform t.ck(t.st('가짜신관') ->> 'st' = 'our', 'X → PAPA로 바뀌면 저절로 되살아남');
  perform t.who(fo); perform public.papa_act(t.id('가짜안맞음'), 'other'); perform t.who(null); i := t.id('가짜안맞음');
  -- 시트 위쪽 줄이 지워져 번호가 하나씩 밀림(모두 같은 예약일)
  delete from t.sheet s where s.n in (1, 15); update t.sheet s set n = -s.n; update t.sheet s set n = -s.n - 1, e = s.e || jsonb_build_object('n', -s.n - 1);
  j := t.put(); perform t.ck((j ->> 'new')::int = 0 and (j ->> 'gone')::int = 1 and t.id('가짜안맞음') = i and t.st('가짜안맞음') ->> 'why' = 'hand' and t.st('가짜나감') ->> 'st' = 'gone', '줄이 지워져 번호가 밀려도 같은 손님 · 누른 것 그대로, 지워진 줄은 「시트에서 없어짐」', j::text);
  select count(*) into n from t.sheet; create temp table keep as select * from t.sheet; delete from t.sheet where t.sheet.n > 3; j := t.put(); perform t.ck((j ->> 'gone')::int = 0 and (j ->> 'held')::int > 3, '한꺼번에 많이 사라지면 적지 않음', j::text);
  insert into t.sheet select * from keep on conflict do nothing; perform t.put();
  perform t.row(50, '{"kind":"이상"}'); delete from t.sheet where t.sheet.n = 4; j := t.put(); perform t.ck((j ->> 'gone')::int = 0 and (j ->> 'held')::int = 1, '못 읽은 줄이 있는 날에는 「없어짐」을 적지 않음', j::text); delete from t.sheet where t.sheet.n = 50;
  -- 하루 1번 확인(2026-12-28): 07시 뒤 직원이 시트에 손으로 적은 당일 예약은 다음 날 한 줄로만 들어오고, 다시 읽거나 고쳐도 늘지 않음
  perform t.row(51, jsonb_build_object('name', '가짜당일수기', 'booked', (now() at time zone 'Asia/Seoul')::date, 'date', (now() at time zone 'Asia/Seoul')::date, 'car', 'wait')); j := t.put(); perform t.put(); perform t.row(51, '{"car":"papa","time":"23:50"}'); perform t.put();
  select count(*) into n from public.papa_rides r join public.papa_pax q on q.ride_id = r.id where q.name = '가짜당일수기'; perform t.ck((j ->> 'new')::int = 1 and n = 1, '손으로 적은 당일 예약: 다음 날 읽어도 한 줄, 다시 읽어도 겹치지 않음', n::text); delete from t.sheet where t.sheet.n = 51; perform t.put();
  -- 확인 시각
  j := public.papa_put('{"branch":"SEOCHO","code":"header"}'); j := public.papa_put('{"branch":"SEOCHO","same":true}'); perform t.ck((select code = 'header' from public.papa_sync), '머리글이 다르면 멈춤 표시, "그대로"로는 풀리지 않음'); perform t.put(); perform t.ck((select code is null from public.papa_sync), '다시 읽으면 풀림');
end $t$;
-- 알림: 자정을 넘기지 않게 지금 + 30분의 날짜 · 시각을 그대로
do $t$
declare l timestamp := date_trunc('minute', now() at time zone 'Asia/Seoul') + interval '30 minutes'; w jsonb := jsonb_build_object('date', l::date, 'time', to_char(l, 'HH24:MI')); b jsonb; n int;
begin
  perform t.who(null); delete from private.chat_out;
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src) values ('SEOCHO', 'main-9712', l::date - 1, l::date, '가짜알림둘', 'sheet');
  perform t.row(60, w || '{"rooms":["main-9712"],"name":"가짜알림둘"}'), t.row(61, w || '{"name":"가짜호수없음","car":null}'), t.row(62, w || '{"rooms":["main-9799"],"name":"가짜남"}'), t.row(63, jsonb_build_object('date', (l + interval '2 hours')::date, 'time', to_char(l + interval '2 hours', 'HH24:MI'), 'name', '가짜아직')); perform t.put();
  n := private.papa_tick(); select count(*) into n from t.out(); select x.b into b from t.out() x limit 1;
  perform t.ck(n = 2 and b ->> 'title' like 'PAPA 샌딩 % · 본 9712' and b -> 'uids' = jsonb_build_array((select id from t.u where k = 'FO')), '1시간 전: 근무 중 프론트에게만(키핑 아님)', b::text);
  perform t.ck((select x.b ->> 'title' like '%본관 호수 확인' and x.b ->> 'body' like '배차 확인 안 됨%' from t.out() x offset 1), '호수 확인 · 배차 빈칸도 알림');
  perform t.ck(not exists (select 1 from t.out() x where x.b::text ~ '가짜|010-|90,000'), '알림 글에 성함 · 연락처 · 금액 없음');
  perform t.ck(private.papa_tick() = 0, '알림은 한 번만');
  perform t.row(61, jsonb_build_object('time', to_char(l + interval '5 minutes', 'HH24:MI'), 'date', (l + interval '5 minutes')::date)); perform t.put(); perform t.ck(private.papa_tick() = 1, '시각이 바뀌면 다시 한 번');
  -- 배차 실패: 낮(오늘 12:00) · 밤(23:00 · 07:00)을 정해 놓고 봄
  delete from private.chat_out;
  perform t.row(70, jsonb_build_object('date', t.d(3), 'time', '09:00', 'rooms', '["main-9712"]'::jsonb, 'name', '가짜실패A', 'car', 'wait')), t.row(71, jsonb_build_object('date', t.d(3), 'name', '가짜처음부터X', 'car', 'fail')),
    t.row(72, jsonb_build_object('date', t.d(1), 'time', '05:00', 'name', '가짜새벽', 'car', 'papa')), t.row(73, jsonb_build_object('date', t.d(3), 'rooms', '["main-9799"]'::jsonb, 'name', '가짜남실패', 'car', 'wait')); perform t.put();
  update public.papa_rides set alerted_at = now() where ride_date = t.d(0);   -- 위에서 넣은 오늘 예약이 12:00 · 23:00 시험과 겹치지 않게(돌리는 시각과 상관없이 같은 결과)
  perform t.ck(private.papa_tick((t.d(0) + time '12:00') at time zone 'Asia/Seoul') = 0, '처음 넣을 때 이미 X인 줄은 알리지 않음');
  perform t.row(70, '{"car":"fail"}'), t.row(72, '{"car":"fail"}'), t.row(73, '{"car":"fail"}'); perform t.put();
  update public.papa_rides set alerted_at = now() where ride_date = t.d(1);   -- 내일 09:00 예약의 1시간 전 알림이 08:00과 겹치지 않게
  n := private.papa_tick((t.d(0) + time '23:00') at time zone 'Asia/Seoul'); perform t.ck(n = 1 and (select x.b ->> 'title' like 'PAPA 이용 불가(배차 실패) · 샌딩 % 05:00 · 본관%' from t.out() x), '밤에 읽은 배차 실패: 08시 전에 타는 것만 바로', (select string_agg(x.b ->> 'title', ' / ') from t.out() x));
  perform t.ck(private.papa_tick((t.d(1) + time '07:30') at time zone 'Asia/Seoul') = 0 and private.papa_tick((t.d(1) + time '08:00') at time zone 'Asia/Seoul') = 1 and private.papa_tick((t.d(1) + time '08:05') at time zone 'Asia/Seoul') = 0
    and (select x.b ->> 'title' = 'PAPA 이용 불가(배차 실패) · 샌딩 ' || to_char(t.d(3), 'FMMM/FMDD') || ' 09:00 · 본 9712' and x.b ->> 'body' not like '%배차%' from t.out() x offset 1), '나머지는 08:00에 한 번만, 우리 객실 아닌 것은 안 알림', (select string_agg(x.b::text, ' / ') from t.out() x));
  perform t.put(); perform t.ck(private.papa_tick((t.d(1) + time '12:00') at time zone 'Asia/Seoul') = 0 and private.papa_tick((t.d(3) + time '08:30') at time zone 'Asia/Seoul') = 0, '배차 실패는 1시간 전 알림 없음 · 다시 읽어도 안 울림');
  perform t.row(70, '{"car":"papa"}'); perform t.put(); perform t.ck(private.papa_tick((t.d(3) + time '08:30') at time zone 'Asia/Seoul') = 1, 'X가 PAPA로 바뀌면 1시간 전 알림도 되살아남');
  -- 받을 사람: 근무 중 프론트가 없으면 부서장, 부서장도 없으면 보내지 않음(받는 사람이 빈 알림이 나가지 않음)
  delete from private.chat_out; delete from public.ops_docs where col = 'duty' and id = 'd1'; update public.papa_rides set alerted_at = null where id = t.id('가짜실패A');
  perform t.ck(private.papa_tick((t.d(3) + time '08:30') at time zone 'Asia/Seoul') = 1 and not exists (select 1 from t.out()), '근무 중 프론트 0명 · 부서장 0명: 오류 없이 알림을 만들지 않음');
  update public.profiles set role = 'dept_admin' where user_id = (select id from t.u where k = 'FO2'); update public.papa_rides set alerted_at = null where id = t.id('가짜실패A');
  perform t.ck(private.papa_tick((t.d(3) + time '08:30') at time zone 'Asia/Seoul') = 1 and (select x.b -> 'uids' = jsonb_build_array((select id from t.u where k = 'FO2')) from t.out() x), '근무 중 프론트 0명이면 프론트 부서장에게');
  -- 기한
  update public.papa_rides set ride_date = t.d(-95) where id = t.id('가짜아직'); update public.papa_rides set ride_date = t.d(-370) where id = t.id('가짜남'); perform private.papa_purge();
  perform t.ck((select phone is null and amount is not null from public.papa_pax where name = '가짜아직') and t.id('가짜남') is null, '연락처 3개월 · 줄 1년 자동 삭제');
end $t$;
select t.who(null) \gset
\i supabase/rollback/0109_papa_rides.down.sql
select t.ck(to_regclass('public.papa_rides') is null and to_regprocedure('public.papa_put(jsonb)') is null and not exists (select 1 from pg_proc where proname like 'papa\_%') and not exists (select 1 from cron.job where jobname like 'papa%'), '되돌림: 표 · 함수 · 예약 작업 남지 않음') \gset
\i supabase/migrations/0109_papa_rides.sql
select t.ck(to_regprocedure('public.papa_put(jsonb)') is not null, '되돌린 뒤 다시 적용됨') \gset
\pset tuples_only on
\pset format unaligned
select case when ok then '[PASS] ' else '[FAIL] ' end || what || case when not ok then ' — ' || left(note, 300) else '' end from t.r order by n;
select '결과: ' || case when bool_and(ok) then '통과 ' else '실패 ' end || count(*) filter (where ok) || '/' || count(*) from t.r;
