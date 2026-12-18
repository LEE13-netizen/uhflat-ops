-- 0079 업무 채팅 6(금일 입실 자동 글: 노쇼 · 윙스 대조 · 어제 입실 처리 안 된 방) — 시험 DB(uhc-ops-staging) 판 — 0079 적용 뒤. 로컬판 = 0079-work-chat-arrivals-local-test.sql
-- 가짜 계정 · 가짜 객실로 시험하고 끝에서 일부러 오류를 내어 모두 되돌린다. 로컬에는 Vault · pg_net이 없어 비밀은 chat_cfg 대신 · 보내기는 "nourl/err"로 남는 것까지 본다.
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.tryj(q text) returns jsonb language plpgsql as $w$
declare j jsonb;
begin execute q into j; return coalesce(j, '{}'::jsonb) || '{"_ok":true}'; exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm); end $w$;
create or replace function pg_temp.tryn(q text) returns text language plpgsql as $w$
declare v text;
begin execute q into v; return coalesce(v, 'null'); exception when others then return 'ERR ' || sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare y date := (now() at time zone 'Asia/Seoul')::date - 1; ys text; out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
  fo uuid; hk uuid; hk2 uuid; own uuid; dFO uuid; dHK uuid; pv int; d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); hk := gen_random_uuid(); hk2 := gen_random_uuid();
  select user_id into own from public.profiles where login_id = 'boss.test';   -- 시험 DB의 OWNER는 하나만(profiles_one_super)
  if own is null then raise exception '시험 계정(boss.test)이 없음'; end if;
  update public.profiles set role = 'super_admin', active = true, name = '시험오너' where user_id = own;
  insert into auth.users (id) select unnest(array[fo, hk, hk2]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (fo, 't79.fo', 't79.fo@x.invalid', '시험프론트', dFO, 'staff', false, null), (hk, 't79.hk', 't79.hk@x.invalid', '시험메이드', dHK, 'staff', false, 'main'),
    (hk2, 't79.hk2', 't79.hk2@x.invalid', '시험신관메이드', dHK, 'staff', false, 'annex');
  perform pg_temp.who(fo);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= pv) then perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko'); end if;
  perform pg_temp.who(null);
  delete from public.chat_msgs where kind = 'auto';   -- 이 묶음 안에서만(끝에서 되돌림)
  -- 근무 중: 메이드(본관) · 신관 메이드 시작, 프론트는 시작 뒤 끝
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'duty', 't79-q1', jsonb_build_object('uid', hk, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'main', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 't79-q2', jsonb_build_object('uid', hk2, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'annex', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 't79-q3', jsonb_build_object('uid', fo, 'personal', true, 'type', 'start', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 7200000)),
    ('SEOCHO', 'duty', 't79-q4', jsonb_build_object('uid', fo, 'personal', true, 'type', 'end', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 3600000));
  update public.ops_docs set data = jsonb_set(data, '{rooms}', coalesce(data -> 'rooms', '{}') || '{"main-1203":{},"main-1207":{},"main-1713":{},"main-913":{},"annex-1405":{}}')
   where col = 'property' and id = 'main' and branch_id = 'SEOCHO';
  delete from public.ops_docs where col = 'roomSvc' and (id like d || '__%' or id like to_char(y, 'YYYY-MM-DD') || '__%');
  ys := to_char(y, 'YYYY-MM-DD');

  -- 1 노쇼 · 노쇼 취소 자동 글(OWNER 개인 계정이 누름)
  perform pg_temp.who(own);
  perform public.ops_merge('roomSvc', d || '__main-1203', jsonb_build_object('ns', jsonb_build_object('at', nowms, 'by', '시험오너'), 'log', jsonb_build_array(jsonb_build_object('act', '노쇼', 'by', '시험오너'))));
  perform public.ops_merge('roomSvc', d || '__annex-1405', jsonb_build_object('ns', null, 'log', jsonb_build_array(jsonb_build_object('act', '노쇼 취소', 'by', '시험오너'))));
  perform pg_temp.who(null);
  ok := exists (select 1 from public.chat_msgs where kind = 'auto' and body = '✕ 노쇼 · 1203 · 시험오너' and bld = 'main' and auto ->> 'key' = 'svc_ns')
    and exists (select 1 from public.chat_msgs where kind = 'auto' and body = '↩ 취소 · 1405 · 시험오너' and bld = 'annex');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 노쇼 → "✕ 노쇼" · 노쇼 취소 → "↩ 취소" — ' || coalesce((select string_agg(body, ' / ' order by id) from public.chat_msgs where kind = 'auto'), '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 윙스 대조(audit_note) → 매번 한 줄(묶지 않음) · 숫자만 · 이상한 n은 안 씀
  perform pg_temp.who(fo);
  perform public.audit_note('wings_check', '{"kind":"arrivals-today","rows":40,"n":3}');
  perform public.audit_note('wings_check', '{"kind":"arrivals-today","rows":40,"n":0}');
  perform public.audit_note('wings_check', '{"kind":"arrivals-today","rows":40,"n":"x"}');
  perform public.audit_note('export', '{"kind":"lost","rows":4}');
  perform pg_temp.who(null);
  s := (select string_agg(body, ' / ' order by id) from public.chat_msgs where kind = 'auto' and auto ->> 'key' = 'wings');
  ok := s = '⚠ 윙스 대조 · 확인할 것 3건(다름 · 배정 안 된 오늘 입실) · 윙스 40줄 · 시험프론트 / ✓ 윙스 대조 · 모두 맞음 · 윙스 40줄 · 시험프론트'
    and (select count(*) from public.chat_msgs where kind = 'auto') = 4;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 윙스 대조 → 자동 글(묶지 않음 · 숫자만) · 다른 화면 동작은 안 올림 — ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 어제 입실 처리 안 된 방: 동마다 한 줄 · [입실] · [노쇼] · 연장 · 연박 빠짐 · 두 번 안 씀
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'roomDays', ys, jsonb_build_object('date', ys, 'rooms', jsonb_build_object(
       'main-1203', '{"stay":"입실"}'::jsonb, 'main-1207', '{"stay":"퇴실·입실"}'::jsonb, 'main-1713', '{"stay":"연박"}'::jsonb,
       'main-913', '{"stay":"입실"}'::jsonb, 'main-1001', '{"stay":"퇴실·입실"}'::jsonb, 'annex-1405', '{"stay":"입실"}'::jsonb, 'annex-1501', '{"stay":"입실"}'::jsonb))),
    ('SEOCHO', 'roomSvc', ys || '__main-1207', '{"ci":{"at":1,"by":"x"}}'),
    ('SEOCHO', 'roomSvc', ys || '__main-913', '{"ns":{"at":1,"by":"x"}}'),
    ('SEOCHO', 'roomSvc', ys || '__annex-1501', '{"ext":true}')
  on conflict (col, id) do update set data = excluded.data;
  n := private.chat_arr_miss_tick(y);
  s := (select string_agg(bld || ':' || body, ' / ' order by bld) from public.chat_msgs where kind = 'auto' and auto ->> 'key' = 'arr_miss');
  ok := n = 2 and private.chat_arr_miss_tick(y) = 0
    and s = 'annex:⚠ 어제(' || extract(month from y)::int || '/' || extract(day from y)::int || ') 입실 처리 안 된 방 1실 · 1405 — [입실] · [노쇼]는 06:00까지'
       || ' / main:⚠ 어제(' || extract(month from y)::int || '/' || extract(day from y)::int || ') 입실 처리 안 된 방 2실 · 1001 1203 — [입실] · [노쇼]는 06:00까지'
    and (select rooms from public.chat_msgs where kind = 'auto' and auto ->> 'key' = 'arr_miss' and bld = 'main') = array['main-1001', 'main-1203']
    and private.chat_arr_miss_cron() >= 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 어제 입실 처리 안 된 방(동마다 · 처리 · 연장 · 연박 빠짐 · 한 번만) — ' || n || ' ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 직원 · 공용 계정은 알림 함수를 못 부름
  perform pg_temp.who(fo); s := pg_temp.tryn($q$select private.chat_arr_miss_tick(null)::text$q$) || '|' || pg_temp.tryn($q$select private.chat_arr_miss_cron()::text$q$); perform pg_temp.who(null);
  ok := s like 'ERR 42%|ERR 42%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 직원은 알림 함수 못 부름(' || s || ')' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 윙스 대조할 시간(285): 기본 14:00 · 18:00 · 22:30, 15분 안 한 번, 앞 시각 뒤 대조했으면 안 씀, 설정(settings.main.wingsAt)이 있으면 그 시각
  delete from public.ops_docs where col = 'settings' and id = 'main' and branch_id = 'SEOCHO';
  n := private.chat_wings_tick(((y + 2) + time '14:05') at time zone 'Asia/Seoul');
  n := n * 10 + private.chat_wings_tick(((y + 2) + time '14:10') at time zone 'Asia/Seoul');
  n := n * 10 + private.chat_wings_tick(((y + 2) + time '14:20') at time zone 'Asia/Seoul');
  insert into private.biz_audit (branch_id, actor_kind, tbl, col, doc_id, op, at) values ('SEOCHO', 'system', 'screen', 'wings_check', 'note', 'note', ((y + 2) + time '19:00') at time zone 'Asia/Seoul');
  n := n * 10 + private.chat_wings_tick(((y + 2) + time '22:31') at time zone 'Asia/Seoul');
  insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'settings', 'main', '{"wingsAt":["09:30","bad"]}')
    on conflict (col, id) do update set data = public.ops_docs.data || excluded.data;
  n := n * 10 + private.chat_wings_tick(((y + 2) + time '09:31') at time zone 'Asia/Seoul');
  s := (select string_agg(auto ->> 'slot' || ':' || body, ' / ' order by id) from public.chat_msgs where kind = 'auto' and auto ->> 'key' = 'wings_due');
  ok := n = 10001 and s = '14:00:⏰ 윙스 대조할 시간입니다(14:00) — 「오늘 입실」에서 [윙스 파일 올리기] / 09:30:⏰ 윙스 대조할 시간입니다(09:30) — 「오늘 입실」에서 [윙스 파일 올리기]';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 윙스 대조할 시간: 15분 안 한 번 · 앞 시각 뒤 대조했으면 안 씀 · 설정 시각 — ' || n || ' ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 목록에 없는 손님(arrival_missing) → 자동 글(직원 이름만)
  perform pg_temp.who(fo); perform public.audit_note('arrival_missing', '{"kind":"arrivals","n":1}'); perform pg_temp.who(null);
  ok := exists (select 1 from public.chat_msgs where kind = 'auto' and auto ->> 'key' = 'arr_unlisted' and body = '⚠ 오늘 입실 목록에 없는 손님 도착 — 예약표 · 윙스 확인 · 시험프론트');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 목록에 없는 손님 → 자동 글(직원 이름만)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
