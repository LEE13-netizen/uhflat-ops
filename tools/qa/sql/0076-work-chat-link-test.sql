-- 0076 업무 채팅 3 시험 — 시험 DB(uhc-ops-staging), 0076 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다(pg_net 요청도 커밋 전이라 나가지 않음)
-- 계정: fo01(프론트) · boss.test(OWNER) + 이 묶음 안에서만 만드는 가짜 메이드 2(본관 · 신관). 로컬판 = 0076-work-chat-link-local-test.sql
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
declare hkh uuid; dl text; tk text; c int; out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
  fo uuid; hk uuid; hk2 uuid; own uuid; dFO uuid; dHK uuid; pv int; d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into own from public.profiles where login_id = 'boss.test';
  if fo is null or own is null then raise exception '시험 계정(fo01 · boss.test)이 없음'; end if;
  update public.profiles set role = 'super_admin', lead = false, active = true, name = '시험오너' where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true, name = '시험프론트' where user_id = fo;
  hk := gen_random_uuid(); hk2 := gen_random_uuid();
  insert into auth.users (id) select unnest(array[hk, hk2]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (hk, 't75.hk', 't75.hk@x.invalid', '시험메이드', dHK, 'staff', false, 'main'), (hk2, 't75.hk2', 't75.hk2@x.invalid', '시험신관메이드', dHK, 'staff', false, 'annex');
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= pv) then perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko'); end if;
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= pv) then perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko'); end if;
  perform pg_temp.who(null);
  delete from private.chat_cfg where k = 'fn_base';
  delete from public.ops_docs where col = 'duty' and data ->> 'date' >= to_char((now() at time zone 'Asia/Seoul')::date - 1, 'YYYY-MM-DD');
  delete from public.ops_docs where col = 'roomSvc' and id in (d || '__main-1203', d || '__main-1207', d || '__annex-1405');
  delete from public.chat_msgs where kind = 'auto' and at > now() - interval '10 minutes';
  perform pg_temp.who(null);
  update public.ops_docs set data = jsonb_set(data, '{rooms}', coalesce(data -> 'rooms', '{}') || '{"main-1203":{},"main-1207":{},"main-1713":{},"annex-1405":{}}')
   where col = 'property' and id = 'main' and branch_id = 'SEOCHO';
  -- 근무 중: 메이드(본관) · 신관 메이드 시작, 프론트는 시작 뒤 끝
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'duty', 't75-q1', jsonb_build_object('uid', hk, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'main', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 't75-q2', jsonb_build_object('uid', hk2, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'annex', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 't75-q3', jsonb_build_object('uid', fo, 'personal', true, 'type', 'start', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 7200000)),
    ('SEOCHO', 'duty', 't75-q4', jsonb_build_object('uid', fo, 'personal', true, 'type', 'end', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 3600000));

  -- 키핑 본관 부서장
  hkh := gen_random_uuid(); insert into auth.users (id) values (hkh);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values (hkh, 't76.hkh', 't76.hkh@x.invalid', '시험키핑장', dHK, 'dept_admin', false, 'main');
  update public.profiles set active = false where role = 'dept_admin' and dept_id = dHK and user_id <> hkh;   -- 이 묶음 안에서만(되돌림): 20분 단계 받을 부서장을 하나로
  -- 프론트가 다시 근무 시작(연결 푸시 받을 사람 아님 확인용)
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1713 생수 3병', 'cid-0076-0001')$q$); mid := (j ->> 'id')::bigint;
  perform pg_temp.who(null);
  -- 불출 기록(화면이 만든 것처럼)
  dl := 'dl0076a'; insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'deliveries', dl, jsonb_build_object('roomId', 'main-1713', 'b', 'main', 'items', '{"water":3}'::jsonb, 'uid', fo, 'at', nowms));
  delete from private.chat_out where at > now() - interval '1 hour';

  -- 1 연결: 남(본관 메이드)은 거절 · 쓴 사람 됨 · 한 번만 · 없는 기록 거절 → 해석 몫 푸시 = 본관 키핑 근무 중(신관 메이드 · 쓴 사람 빼고)
  perform pg_temp.who(hk); s := pg_temp.tryn(format('select public.chat_link(%s, %L, %L)', mid, 'deliveries', dl));
  perform pg_temp.who(fo); s := s || '|' || pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'nope')$q$, mid));
  j := pg_temp.tryj(format('select public.chat_link(%s, %L, %L)', mid, 'deliveries', dl));
  j2 := pg_temp.tryj(format('select public.chat_link(%s, %L, %L)', mid, 'tasks', 'x'));
  perform pg_temp.who(null);
  select body into j2 from private.chat_out where msg_id = mid and fn = 'push-send' order by id desc limit 1;
  ok := s = 'ERR 42501|ERR P0002' and j ->> '_ok' = 'true' and (select ref_id from public.chat_msgs where id = mid) = dl
        and j2 -> 'uids' = to_jsonb(array[hk]) and j2 ->> 'kind' = 'chat-deliveries'
        and exists (select 1 from private.biz_audit where tbl = 'public.chat_msgs' and doc_id = mid::text and op = 'update');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 연결: 남 거절 · 없는 기록 거절 · 한 번만 · 해석 몫 푸시 = 그 동 키핑 근무 중 · 감사 기록 — ' || s || ' ' || coalesce(j2::text, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 결과 고치기: 누구나(개인) · 모양 검사 · 감사 기록
  perform pg_temp.who(hk); j := pg_temp.tryj(format($q$select public.chat_parse_edit(%s, '{"kind":"deliv","room":"1713","items":[{"id":"water","qty":2}]}'::jsonb)$q$, mid));
  s := pg_temp.tryn(format($q$select public.chat_parse_edit(%s, '{"kind":"evil"}'::jsonb)$q$, mid));
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and s = 'ERR 22023' and (select parse_src from public.chat_msgs where id = mid) = 'edit'
        and (select parse -> 'items' -> 0 ->> 'qty' from public.chat_msgs where id = mid) = '2';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 결과 고치기 · 모양 검사' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 다시 울림: 10분 → 근무 중 · 20분 → 부서장 · 감사 기록에 ring만 바뀐 줄 없음 · 출발하면 멈춤
  delete from private.chat_out where at > now() - interval '1 hour';
  select count(*) into c from private.biz_audit where tbl = 'public.chat_msgs' and doc_id = mid::text;
  update public.chat_msgs set at = now() - interval '11 minutes' where id = mid;
  n := private.chat_ring_tick();
  select body into j from private.chat_out where msg_id = mid order by id desc limit 1;
  ok := n = 1 and (select ring from public.chat_msgs where id = mid) = 1 and j -> 'uids' = to_jsonb(array[hk]) and j ->> 'title' like '다시 알림%';
  update public.chat_msgs set at = now() - interval '21 minutes' where id = mid;
  n := private.chat_ring_tick();
  select body into j from private.chat_out where msg_id = mid order by id desc limit 1;
  ok := ok and n = 1 and (select ring from public.chat_msgs where id = mid) = 2 and j -> 'uids' = to_jsonb(array[hkh]) and j ->> 'title' like '응답 없음%';
  ok := ok and private.chat_ring_tick() = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 다시 울림: 10분 근무 중 → 20분 부서장 → 끝 — ' || coalesce(j::text, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 긴급 3분 · 출발하면 울리지 않음 · 시설 업무(접수)
  perform pg_temp.who(fo); j := pg_temp.tryj($q$select public.chat_send('1405 물 새요 긴급', 'cid-0076-0002')$q$); perform pg_temp.who(null);
  tk := 'tk0076a'; insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'tasks', tk, jsonb_build_object('toDept', 'FM', 'fromDept', 'FO', 'status', '접수', 'priority', '긴급', 'building', 'annex'));
  perform pg_temp.who(fo); perform public.chat_link((j ->> 'id')::bigint, 'tasks', tk); perform pg_temp.who(null);
  update public.chat_msgs set at = now() - interval '4 minutes' where id = (j ->> 'id')::bigint;
  delete from private.chat_out where at > now() - interval '1 hour';
  n := private.chat_ring_tick();
  ok := n = 1 and (select ring from public.chat_msgs where id = (j ->> 'id')::bigint) = 1;
  update public.ops_docs set data = data || '{"status":"진행 중"}' where col = 'tasks' and id = tk;
  update public.chat_msgs set at = now() - interval '30 minutes' where id = (j ->> 'id')::bigint;
  n := private.chat_ring_tick();
  ok := ok and n = 0 and (select ring from public.chat_msgs where id = (j ->> 'id')::bigint) = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 긴급 3분 · 손대면(진행 중) 더 안 울림' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 ring만 바뀐 것은 감사 기록 없음
  ok := (select count(*) from private.biz_audit where tbl = 'public.chat_msgs' and doc_id = mid::text) = c + 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 다시 울림 단계 · 시각 시험 변경 외 감사 기록 늘지 않음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 「확인 필요」: 해석됐는데 연결 없음 3분 · 호수 없음 · AI 모르겠음(호수 있음) / 연결된 글 · 고친 글 · 그냥 대화는 없음
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1207 충전기 두고 감', 'cid-0076-0101', '{}'::uuid[], null, '{"kind":"lost","room":"1207"}'::jsonb)$q$);
  j2 := pg_temp.tryj($q$select public.chat_send('생수 2병 부탁', 'cid-0076-0102', '{}'::uuid[], null, '{"kind":"none","need":"room"}'::jsonb)$q$);
  perform pg_temp.tryj($q$select public.chat_send('1203 그거 좀', 'cid-0076-0103')$q$);
  perform pg_temp.tryj($q$select public.chat_send('점심 먹고 올게요', 'cid-0076-0104', '{}'::uuid[], null, '{"kind":"none"}'::jsonb)$q$);
  perform pg_temp.tryj($q$select public.chat_send('1207 수건 2장', 'cid-0076-0105', '{}'::uuid[], null, '{"kind":"deliv","room":"1207","items":[{"id":"towel","qty":2}],"need":"bld"}'::jsonb)$q$);
  perform pg_temp.tryj($q$select public.chat_send('1203 that thing', 'cid-0076-0106', '{}'::uuid[], null, '{"kind":"none","need":"check","evil":"x"}'::jsonb)$q$);
  perform pg_temp.who(null);
  update public.chat_msgs set at = now() - interval '4 minutes' where client_id in ('cid-0076-0101', 'cid-0076-0102', 'cid-0076-0103', 'cid-0076-0104', 'cid-0076-0105', 'cid-0076-0106');
  update public.chat_msgs set parse = '{"kind":"none"}', parse_src = 'ai' where client_id = 'cid-0076-0103';
  perform pg_temp.who(hk); j := public.chat_need(); perform pg_temp.who(null);
  s := (select string_agg(coalesce(x ->> 'why', '') || ':' || coalesce(x ->> 'dept', '-'), ',' order by x ->> 'why') from jsonb_array_elements(j) x
         where (x ->> 'id')::bigint in (select id from public.chat_msgs where client_id like 'cid-0076-01%' or id = mid));
  ok := s = 'bld:HK,check:-,noroom:-,unknown:-,unlinked:FO' and (select parse ->> 'need' = 'check' and not (parse ? 'evil') from public.chat_msgs where client_id = 'cid-0076-0106');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 확인 필요: 연결 없음(분실물 → 프론트) · 호수 없음 · 동 고르기 · AI 확실하지 않음 · AI 모르겠음 / 연결된 글 · 대화 없음 — ' || coalesce(s, 'null') || ' ' || coalesce((select parse::text from public.chat_msgs where client_id = 'cid-0076-0106'), 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 연결 기록 상태: 불출 open → 출발 doing → 완료 done · 시설 업무 진행 중 doing · 남의 지점 글 없음 · 로그인 안 함 거절
  perform pg_temp.who(hk); j := public.chat_ref_status(array[mid, (select id from public.chat_msgs where client_id = 'cid-0076-0002')]); perform pg_temp.who(null);
  s := (select string_agg(x ->> 'col' || ':' || (x ->> 'state'), ',' order by x ->> 'col') from jsonb_array_elements(j) x);
  update public.ops_docs set data = data || jsonb_build_object('go', jsonb_build_object('at', nowms)) where col = 'deliveries' and id = dl;
  perform pg_temp.who(hk); s := s || '|' || (public.chat_ref_status(array[mid]) -> 0 ->> 'state'); perform pg_temp.who(null);
  update public.ops_docs set data = data || jsonb_build_object('done', jsonb_build_object('at', nowms)) where col = 'deliveries' and id = dl;
  perform pg_temp.who(hk); s := s || '|' || (public.chat_ref_status(array[mid]) -> 0 ->> 'state'); perform pg_temp.who(null);
  execute 'set local role anon'; s := s || '|' || pg_temp.tryn(format('select public.chat_ref_status(array[%s])::text', mid)); execute 'reset role';
  ok := s = 'deliveries:open,tasks:doing|doing|done|ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 연결 기록 상태(업무별 모아 보기) — ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
