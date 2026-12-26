-- 0106 택배 — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0106-parcel-local-test.sql)
-- 가짜 계정 · 가짜 손님. 끝에서 일부러 오류를 내어 모두 되돌린다. 저장 칸 파일은 storage.objects 줄로만 흉내낸다(실제 파일 삭제는 시험 DB에서 확인).
create schema if not exists net;
create table if not exists net.t_calls (url text, headers jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.t_calls values (url, headers); select 1::bigint $$;
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
-- u로 q를 돌리고 결과 글자(오류면 'ERR 코드')
create or replace function pg_temp.as(u uuid, q text) returns text language plpgsql as $w$
declare v text;
begin
  perform pg_temp.who(u);
  begin if q ~ '^(insert|delete)' and q !~ 'returning' then execute q; v := 'null'; else execute q into v; v := coalesce(v, 'null'); end if; exception when others then v := 'ERR ' || sqlstate; end;
  perform pg_temp.who(null); return v;
end $w$;
create temp table res (n serial, ok boolean, t text);
create or replace function pg_temp.chk(p boolean, t text) returns void language sql as $w$ insert into res (ok, t) values (coalesce(p, false), t) $w$;
do $t$
#variable_conflict use_column
declare t date := (now() at time zone 'Asia/Seoul')::date; k text; s text; s2 text; j jsonb; q text; nm text; nm2 text; u uuid; r record; pr private.parcel;
  a jsonb := '{}'; i uuid[]; ok2 boolean; fo uuid; own uuid;
begin
  for r in select * from (values ('fo','FO','staff'),('fo2','FO','staff'),('head','FO','dept_admin'),('mg','MG','staff'),('own','MG','super_admin'),('hk','HK','dept_admin'),('fm','FM','staff'),('off','FO','staff'),('nop','FO','staff'),('oth','FO','staff')) v(k, d, ro) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active)
    values (u, 'SEOCHO', 't106.' || r.k, 't106.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.d and branch_id = 'SEOCHO'), r.ro::public.staff_role, false, true);
    a := a || jsonb_build_object(r.k, u);
    if r.k <> 'nop' then perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform pg_temp.who(null); end if;
  end loop;
  update public.profiles set active = false where user_id = (a ->> 'off')::uuid;
  insert into public.branches (id, name) values ('T106', '시험지점') on conflict do nothing;
  update public.profiles set branch_id = 'T106' where user_id = (a ->> 'oth')::uuid;
  fo := (a ->> 'fo')::uuid; own := (a ->> 'own')::uuid;
  insert into public.ops_docs (col, id, data) values ('property', 'main', '{"rooms":{}}') on conflict (col, id) do nothing;
  update public.ops_docs set data = jsonb_set(data, '{rooms}', coalesce(data -> 'rooms', '{}') || '{"main-9601":{},"main-9602":{},"main-9603":{},"main-9604":{},"main-9605":{},"main-9606":{}}') where col = 'property' and id = 'main';
  -- 9601 묵는 중(오늘 룸체인지 예정) · 9602 오늘 나감 + 오늘 들어옴 · 9603 오늘 이미 퇴실 + 들어옴 · 9604 빈방 · 9605 5일 뒤 입실
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values
    ('SEOCHO', 'main-9601', t - 2, t + 2, '가짜일', 'ZZ-1060001', 'sheet'), ('SEOCHO', 'main-9602', t - 2, t, '가짜나감', 'ZZ-1060002', 'sheet'),
    ('SEOCHO', 'main-9602', t, t + 2, '가짜들어옴', 'ZZ-1060003', 'sheet'), ('SEOCHO', 'main-9603', t - 1, t, '가짜퇴실', 'ZZ-1060004', 'sheet'),
    ('SEOCHO', 'main-9603', t, t + 1, '가짜새손님', 'ZZ-1060005', 'sheet'), ('SEOCHO', 'main-9605', t + 5, t + 6, '가짜다음', 'ZZ-1060006', 'sheet');
  update public.guest_info set co_at = now() where res_no = 'ZZ-1060004';
  i := array(select gen_random_uuid() from generate_series(1, 9));
  q := 'select public.parcel_add(jsonb_build_object(''id'', %L, ''room'', %L, ''place'', ''프론트'', ''k'', %L::text))';

  -- 1 볼 사람
  s := ''; foreach k in array array['fo','head','mg','own','hk','fm','off','nop'] loop s := s || k || '=' || case when pg_temp.as((a ->> k)::uuid, 'select public.parcel_list()') like '{%' then 'o' else 'x' end || ' '; end loop;
  perform pg_temp.chk(s = 'fo=o head=o mg=o own=o hk=x fm=x off=x nop=x ', '볼 사람: 프론트 · 관리 · OWNER만(키핑 · 시설 · 비활성 · 서약 전 거절) ' || s);
  s := ''; foreach k in array array['parcel_room(''main-9601'')', format('parcel_add(jsonb_build_object(''id'', %L, ''room'', ''main-9601'', ''place'', ''프론트''))', i[1]), format('parcel_shot(%L)', i[1]), format('parcel_photo(%L)', i[1]), format('parcel_end(array[%L]::uuid[])', i[1]), format('parcel_undo(%L)', i[1])] loop s := s || pg_temp.as((a ->> 'hk')::uuid, 'select public.' || k); end loop;
  perform pg_temp.chk(s = repeat('ERR 42501', 6), '키핑 부서장이 함수를 직접 불러도 모두 거절 ' || s);
  perform pg_temp.chk(pg_temp.as(null, 'select 1') = '1' and not has_function_privilege('anon', 'public.parcel_list()', 'execute') and not has_function_privilege('authenticated', 'public.parcel_purge_take()', 'execute') and not has_table_privilege('authenticated', 'private.parcel', 'select'), '로그인 없음 · 표 직접 읽기 · 삭제 함수는 권한 없음');

  -- 공용 PIN(부서 계정): profiles 줄 없이 토큰의 부서만
  create or replace function private.legacy_on() returns boolean language sql stable security definer set search_path = '' as 'select true';
  u := gen_random_uuid(); insert into auth.users (id) values (u); perform pg_temp.who(u);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'app_metadata', jsonb_build_object('dept', 'FO'))::text, true);
  s := private.ops_actor() ->> 'kind';
  begin perform public.parcel_list(); s2 := '열림'; exception when others then s2 := sqlstate; end;
  ok2 := private.parcel_ok();
  perform pg_temp.who(null);
  perform pg_temp.chk(s = 'legacy' and s2 = '42501' and not ok2, '프론트 공용 PIN 계정: 목록 · 사진 정책 모두 거절 ' || coalesce(s, '없음') || ' ' || s2);

  -- 2 받기
  s := pg_temp.as(fo, format(q, i[1], 'main-9601', null)); s2 := pg_temp.as(fo, format(q, i[1], 'main-9601', null));
  perform pg_temp.chk(s like '{%' and s2 like '{%' and (select count(*) from private.parcel where room_id = 'main-9601') = 1 and (select res_no from private.parcel where id = i[1]) = 'ZZ-1060001', '받기 · 두 번 눌러도 1줄 · 예약 연결');
  perform pg_temp.chk(s !~ 'ZZ-|가짜' and pg_temp.as(fo, 'select public.parcel_list()') !~ 'ZZ-|가짜', '돌려주는 값에 이름 · 예약번호 없음');
  s := pg_temp.as(fo, format(q, i[2], 'main-9602', null)); s2 := pg_temp.as(fo, format(q, i[2], 'main-9602', 'out'));
  perform pg_temp.chk(s = 'ERR 22023' and s2 like '%"today"%' and (select res_no from private.parcel where id = i[2]) = 'ZZ-1060002', '나가는 손님 · 들어올 손님이 있으면 골라야 저장');
  perform pg_temp.chk(pg_temp.as(fo, format(q, i[3], 'main-9603', null)) = 'ERR 22023' and pg_temp.as(fo, format(q, i[3], 'main-9603', 'left')) like '%"left"%', '오늘 퇴실한 손님 택배가 새 손님에게 저절로 붙지 않음');
  perform pg_temp.chk(pg_temp.as(fo, format(q, i[4], 'main-9604', null)) like '{%' and pg_temp.as(fo, format(q, i[5], 'main-9605', null)) like '%"coming"%', '빈방(연결 없음) · 미리 온 택배(다음 손님)');
  perform pg_temp.chk(pg_temp.as(fo, format(q, gen_random_uuid(), 'main-0000', null)) = 'ERR 22023' and pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''room'', ''main-9604'', ''place'', ''010-0000-0000''))', gen_random_uuid())) = 'ERR 22023', '없는 방 · 목록에 없는 위치 거절');
  perform pg_temp.chk(pg_temp.as((a ->> 'oth')::uuid, 'select public.parcel_list() -> ''held''') = '[]' and pg_temp.as((a ->> 'oth')::uuid, format('select public.parcel_end(array[%L]::uuid[])', i[1])) = 'ERR 22023', '다른 지점은 안 보이고 못 바꿈');

  -- 2-2 호수 없이
  s := pg_temp.as(fo, 'select jsonb_agg(x ->> ''room'') from jsonb_array_elements(public.parcel_find(''가짜다'')) x');
  perform pg_temp.chk(s = '["main-9605"]' and pg_temp.as(fo, 'select public.parcel_find(''가'')') = 'ERR 22023' and pg_temp.as((a ->> 'hk')::uuid, 'select public.parcel_find(''가짜다'')') = 'ERR 42501' and exists (select 1 from public.guest_view_log where uid = fo and act = 'search'), '이름으로 앞으로 올 예약 찾기 · 한 글자 거절 · 키핑 거절 · 찾은 기록 ' || s);
  s := pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''place'', ''프론트'', ''gid'', %L))', i[6], (select id from public.guest_info where res_no = 'ZZ-1060006')));
  perform pg_temp.chk(s like '%main-9605%' and s !~ '가짜', '찾은 예약으로 등록하면 그 방에 붙음(이름 저장 안 함)');
  perform pg_temp.chk(pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''place'', ''프론트''))', i[7])) = 'ERR 22023'
    and pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''place'', ''프론트'', ''name'', ''가짜직접'', ''phone'', ''010-0106-0007''))', i[7])) like '%01001060007%'
    and pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''place'', ''프론트'', ''name'', ''가짜 이름만''))', i[8])) like '%가짜 이름만%', '예약에 없는 손님: 이름 · 연락처 직접 등록, 아무것도 없으면 거절');
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, src) values
    ('SEOCHO', 'main-9604', t + 1, t + 3, '가짜직접', 'ZZ-1060007', '+821001060007', 'resv', 'sheet'), ('SEOCHO', 'main-9606', t + 4, t + 6, '가짜이름만', 'ZZ-1060008', null, null, 'sheet');
  perform private.parcel_tick();
  select * into pr from private.parcel where id = i[7]; j := private.parcel_row(pr);
  perform pg_temp.chk(pr.res_no = 'ZZ-1060007' and j ->> 'now' = 'main-9604' and j ->> 'guest' = 'coming', '방이 배정되면(번호 같음) 저절로 그 호수에 붙음');
  select * into pr from private.parcel where id = i[8]; j := private.parcel_row(pr);
  perform pg_temp.chk(pr.ci_date is null and j #>> '{maybe,room}' = 'main-9606', '이름만 같으면 저절로 잇지 않고 후보로만 보임');
  s := pg_temp.as(fo, format('select public.parcel_link(%L, jsonb_build_object(''gid'', %L))', i[8], j #>> '{maybe,gid}'));
  perform pg_temp.chk(s like '%main-9606%' and s like '%"guest"%', '후보 [맞음]으로 이음');
  -- 잘못 이은 것 풀기
  s := pg_temp.as(fo, format('select public.parcel_link(%L, ''{"unlink":true}'')', i[7])); perform private.parcel_tick();
  select * into pr from private.parcel where id = i[7]; j := private.parcel_row(pr);
  perform pg_temp.chk(s like '%가짜직접%01001060007%' and pr.ci_date is null and not j ? 'now' and not j ? 'maybe', '풀면 적은 이름 · 연락처로 돌아오고, 같은 예약에 다시 저절로 안 이어짐');
  s := pg_temp.as(fo, format('select public.parcel_link(%L, ''{"unlink":true}'')', i[6])); s2 := pg_temp.as(fo, format('select public.parcel_link(%L, ''{"unlink":true,"name":"가짜여섯"}'')', i[6]));
  perform pg_temp.chk(s = 'ERR 22023' and s2 like '%가짜여섯%', '목록에서 골라 등록한 것은 이름을 적어야 풀림(누구 것인지 모르는 택배 0)');
  s := pg_temp.as(fo, format('select public.parcel_link(%L, jsonb_build_object(''gid'', %L))', i[7], (select id from public.guest_info where res_no = 'ZZ-1060007')));
  perform pg_temp.chk(s like '%main-9604%', '푼 예약도 사람이 고르면 다시 이어짐');
  update public.guest_info set room_id = 'main-9601' where res_no = 'ZZ-1060007';   -- 예약표에서 방을 바꿈(옛 줄이 새 방 줄로 바뀐 것과 같음)
  select * into pr from private.parcel where id = i[7]; perform pg_temp.chk(private.parcel_row(pr) ->> 'now' = 'main-9601', '입실 전에 예약표에서 방이 바뀌어도 따라감');
  perform pg_temp.as(fo, format('select public.parcel_end(array[%L, %L]::uuid[])', i[7], i[8]));
  perform pg_temp.chk((select room_id from private.parcel where id = i[7]) = 'main-9601', '끝난 기록에는 그때 호수가 남음');
  s := pg_temp.as(fo, format('select public.parcel_add(jsonb_build_object(''id'', %L, ''place'', ''프론트'', ''name'', ''가짜아홉'', ''phone'', ''0106''))', i[9]));
  perform pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[])', i[9])); update private.parcel set wipe_at = now() where id = i[9]; perform private.parcel_tick();
  perform pg_temp.chk((select who_name is null and who_phone is null and not_res = '{}' and wiped_at is not null from private.parcel where id = i[9]), '직접 적은 이름 · 연락처도 10분 뒤 지워짐');
  perform pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[])', i[6]));

  -- 3 사진
  nm := pg_temp.as(fo, format('select public.parcel_shot(%L)', i[1]));
  perform pg_temp.chk(pg_temp.as(fo, format('select public.parcel_shot_done(%L)', i[1])) = 'ERR 22023', '파일이 없으면 사진 확인 거절');
  execute 'grant insert, select, delete on storage.objects to authenticated';
  s := pg_temp.as((a ->> 'hk')::uuid, format('insert into storage.objects (bucket_id, name) values (''parcel-photos'', %L) returning 1', nm)) || pg_temp.as(fo, 'insert into storage.objects (bucket_id, name) values (''parcel-photos'', ''SEOCHO/x.jpg'')');
  perform pg_temp.chk(s = 'ERR 42501ERR 42501', '키핑 올리기 · 정하지 않은 이름 올리기 거절 ' || s);
  perform pg_temp.chk(pg_temp.as(fo, format('insert into storage.objects (bucket_id, name) values (''parcel-photos'', %L)', nm)) = 'null' and pg_temp.as(fo, format('select public.parcel_shot_done(%L) ->> ''photo''', i[1])) = 'ok' and pg_temp.as(fo, format('select public.parcel_photo(%L)', i[1])) = nm, '프론트 올리기 → 확인 → 보기');
  q := format('select count(*) from storage.objects where bucket_id = ''parcel-photos'' and name = %L', nm);
  s := ''; foreach k in array array['fo','mg','own','hk','fm','nop','oth'] loop s := s || pg_temp.as((a ->> k)::uuid, q); end loop;
  perform pg_temp.chk(s = '1110000', '사진 읽기: 프론트 · 관리 · OWNER만 ' || s);
  perform pg_temp.as(fo, format('delete from storage.objects where name = %L', nm));
  perform pg_temp.chk(exists (select 1 from storage.objects where name = nm), '직원은 사진 파일을 직접 못 지움');
  perform pg_temp.chk((select count(*) from public.guest_view_log where uid = fo and fields = array['parcel_photo']) = 1, '사진을 연 기록이 남음');

  -- 4 룸체인지 따라가기
  update public.guest_info set plan_out = t where res_no = 'ZZ-1060001';
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values ('SEOCHO', 'main-9606', t, t + 3, '가짜일', 'ZZ-1060001', 'sheet');
  select * into pr from private.parcel where id = i[1]; j := private.parcel_row(pr);
  perform pg_temp.chk(j ->> 'now' = 'main-9606' and j ->> 'out' = (t + 3)::text, '방을 옮긴 손님을 따라감 ' || coalesce(j ->> 'now', '없음'));

  -- 5 찾아감 → 바로 안 보임 → 10분 안 되돌리기 → 사진 돌아옴
  s := pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[]) ->> ''n''', i[1]));
  s2 := pg_temp.as((a ->> 'fo2')::uuid, format('select public.parcel_end(array[%L]::uuid[]) #>> ''{rows,0,endBy}''', i[1]));
  perform pg_temp.chk(s = '1' and s2 = '시험fo' and pg_temp.as(fo, q) = '0' and pg_temp.as(fo, format('select public.parcel_photo(%L)', i[1])) = 'ERR 22023', '찾아감 뒤 사진 막힘 · 두 번째 사람에게 먼저 한 사람 이름');
  perform pg_temp.chk((select wipe_at - end_at from private.parcel where id = i[1]) = interval '10 minutes' and cardinality(public.parcel_purge_take()) = 0, '지울 시각 = 10분 뒤, 그 전에는 지울 것 없음');
  s := pg_temp.as((a ->> 'fo2')::uuid, format('select public.parcel_undo(%L)', i[1]));
  s2 := pg_temp.as(fo, format('select public.parcel_undo(%L) ->> ''photo''', i[1]));
  perform pg_temp.chk(s = 'ERR 42501' and s2 = 'ok' and pg_temp.as(fo, q) = '1' and (select wipe_at from private.parcel where id = i[1]) is null, '되돌리기: 다른 직원 거절 · 본인은 사진까지 돌아옴');

  -- 6 10분 뒤 실제 삭제
  perform pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[])', i[1]));
  update private.parcel set wipe_at = now() - interval '1 second' where id = i[1];
  insert into private.chat_cfg (k, v) values ('fn_base', 'http://x') on conflict (k) do update set v = excluded.v;
  perform private.parcel_tick();
  perform pg_temp.chk((select count(*) from net.t_calls where url = 'http://x/functions/v1/parcel-purge') = 1, '때가 되면 예약 작업이 서버 함수를 부름');
  perform pg_temp.chk(public.parcel_purge_take() = array[nm] and public.parcel_purge_done() = 0 and (select res_no from private.parcel where id = i[1]) is not null, '파일이 남아 있으면 "지움"으로 적지 않음');
  update private.parcel set wipe_at = now() - interval '2 hours' where id = i[1]; perform private.parcel_tick();
  perform pg_temp.chk(public.parcel_purge_take() = array[nm] and (select count(*) from net.t_calls) = 2 and pg_temp.as(own, 'select public.parcel_list() ->> ''late''') = '1' and pg_temp.as(fo, 'select public.parcel_list() ->> ''late''') = 'null', '삭제가 실패하면 다음 1분에 다시 부르고, 1시간 넘게 밀리면 OWNER 화면에 숫자');
  s := pg_temp.as((a ->> 'head')::uuid, format('select public.parcel_undo(%L) ->> ''photo''', i[1]));
  perform pg_temp.chk(s = 'gone' and pg_temp.as(fo, q) = '0', '지우는 중에 되돌리면 상태만 돌아오고 사진은 막힘(부서장)');
  delete from storage.objects where name = nm;
  s := public.parcel_purge_done()::text;
  perform pg_temp.chk(s = '1' and (select res_no is null and ci_date is null and photo_path is null and wiped_at is not null and st = 'held' from private.parcel where id = i[1]), '파일이 없어진 뒤 사진 이름 · 예약번호 · 입실일이 지워짐');
  s := pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[]) #>> ''{rows,0,photo}''', i[1]));
  perform pg_temp.chk(s = 'gone' and pg_temp.as(own, format('select public.parcel_undo(%L) ->> ''st''', i[1])) = 'held', '지운 뒤에도 상태는 되돌림(OWNER)');

  -- 7 안전 삭제 기한
  select * into pr from private.parcel where id = i[3]; perform pg_temp.chk(private.parcel_due(pr) = (select co_at from public.guest_info where res_no = 'ZZ-1060004') + interval '30 days', '퇴실 + 30일');
  pr.got_at := now() - interval '89 days'; perform pg_temp.chk(private.parcel_due(pr) = pr.got_at + interval '90 days', '받은 날 + 90일이 먼저면 그날');
  select * into pr from private.parcel where id = i[4]; perform pg_temp.chk(private.parcel_due(pr) = pr.got_at + interval '30 days', '연결 없는 택배 = 받은 날 + 30일');
  update private.parcel set got_at = now() - interval '91 days' where id = i[5]; perform private.parcel_tick();
  perform pg_temp.chk((select st = 'held' and res_no is null and wiped_at is not null from private.parcel where id = i[5]), '기한 지난 사진 없는 택배: 보관 중 그대로, 손님 연결만 지움');
  -- 다시 찍기: 앞 사진은 1시간 뒤 주인 없는 파일로
  for k in select unnest(array['a', 'b']) loop
    nm := pg_temp.as(fo, format('select public.parcel_shot(%L)', i[2])); insert into storage.objects (bucket_id, name, created_at) values ('parcel-photos', nm, now() - interval '2 hours'); perform pg_temp.as(fo, format('select public.parcel_shot_done(%L)', i[2]));
    if k = 'a' then nm2 := nm; end if;
  end loop;
  perform pg_temp.chk(public.parcel_purge_take() = array[nm2], '다시 찍으면 앞 사진만 지울 목록에');
  -- 1년
  perform pg_temp.as(fo, format('select public.parcel_end(array[%L]::uuid[], ''disposed'')', i[4]));
  update private.parcel set wipe_at = now(), end_at = now() - interval '366 days' where id = i[4]; perform private.parcel_tick();
  perform pg_temp.chk(not exists (select 1 from private.parcel where id = i[4]) and exists (select 1 from private.parcel where id = i[1]), '끝난 지 1년 지난 줄만 지움');

  -- 8 감사 기록 · 채팅
  perform pg_temp.chk((select count(*) > 5 and bool_and(b::text !~ 'ZZ-|가짜|parcel-photos|\.jpg') and bool_and(depts = array['FO','MG']) from private.biz_audit b where tbl = 'parcel'), '감사 기록: 받음 · 찾아감 · 되돌림이 남고 손님 값 · 사진 이름 0');
  perform pg_temp.chk(not exists (select 1 from public.chat_msgs m where m::text ~ '택배'), '채팅에 자동 글 없음');
end $t$;
select case when ok then '[PASS] ' else '[FAIL] ' end || n || ' ' || t from res order by n;
select '합계 PASS ' || count(*) filter (where ok) || ' · FAIL ' || count(*) filter (where not ok) from res;
