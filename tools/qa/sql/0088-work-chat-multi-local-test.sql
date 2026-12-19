-- 0088 업무 채팅 한 글 여러 건(결정 350) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0088-work-chat-multi-local-test.sql)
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
declare hkh uuid; dl text; tk text; c int; out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
  fo uuid; hk uuid; hk2 uuid; own uuid; dFO uuid; dHK uuid; pv int; d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); hk := gen_random_uuid(); hk2 := gen_random_uuid(); own := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, hk, hk2, own]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, null), (hk, 't.hk', 't.hk@x', '시험메이드', dHK, 'staff', false, 'main'),
    (hk2, 't.hk2', 't.hk2@x', '시험신관메이드', dHK, 'staff', false, 'annex'), (own, 't.own', 't.own@x', '시험오너', dFO, 'super_admin', false, null);
  perform pg_temp.who(fo);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko');
  perform pg_temp.who(null);
  insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'property', 'main', '{"rooms":{"main-1203":{},"main-1207":{},"main-1713":{},"annex-1405":{}}}')
    on conflict (col, id) do update set data = excluded.data;
  -- 근무 중: 메이드(본관) · 신관 메이드 시작, 프론트는 시작 뒤 끝
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'duty', 'q1', jsonb_build_object('uid', hk, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'main', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 'q2', jsonb_build_object('uid', hk2, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'annex', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 'q3', jsonb_build_object('uid', fo, 'personal', true, 'type', 'start', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 7200000)),
    ('SEOCHO', 'duty', 'q4', jsonb_build_object('uid', fo, 'personal', true, 'type', 'end', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 3600000));

  -- 키핑 본관 부서장
  hkh := gen_random_uuid(); insert into auth.users (id) values (hkh);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values (hkh, 't.hkh', 't.hkh@x', '시험키핑장', dHK, 'dept_admin', false, 'main');
  -- 프론트가 다시 근무 시작(연결 푸시 받을 사람 아님 확인용)
  delete from private.chat_out;
  -- 0 해석 모양: 여러 건(불출 · 하자 · 분실물) 통과 · 나쁜 건은 빠짐 · 11번째 이후 버림 · 한 건 모양은 그대로
  j := private.chat_parse_ok('{"kind":"multi","urgent":true,"list":[{"kind":"deliv","room":"1203","rid":"main-1203","items":[{"id":"water","qty":2}]},{"kind":"evil"},{"kind":"defect","room":"1207","rid":"main-1207"},{"kind":"multi","list":[]}]}');
  j2 := private.chat_parse_ok('{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}');
  ok := jsonb_array_length(j -> 'list') = 2 and j ->> 'urgent' = 'true' and j -> 'list' -> 1 ->> 'kind' = 'defect'
        and j2 = '{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}'::jsonb
        and private.chat_parse_ok('{"kind":"multi","list":[{"kind":"evil"}]}') is null
        and jsonb_array_length(private.chat_parse_ok(jsonb_build_object('kind', 'multi', 'list', (select jsonb_agg(jsonb_build_object('kind', 'defect', 'room', '1203')) from generate_series(1, 14)))) -> 'list') = 10;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 0 해석 모양(여러 건 · 나쁜 건 빠짐 · 10건까지 · 한 건 그대로) — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 글 1개 = 1203 생수(불출) · 1207 하자 · 1713 수건(불출)
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1203 생수 2병, 1207 에어컨 안 돼요, 1713 수건 3장 급해요', 'cid-0088-0001', '{}', null,
        '{"kind":"multi","urgent":true,"list":[{"kind":"deliv","room":"1203","rid":"main-1203","items":[{"id":"water","qty":2}]},{"kind":"defect","room":"1207","rid":"main-1207"},{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"big","qty":3}]}]}'::jsonb)$q$);
  mid := (j ->> 'id')::bigint;
  perform pg_temp.who(null);
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'deliveries', 'dl88a', jsonb_build_object('roomId', 'main-1203', 'b', 'main', 'items', '{"water":2}'::jsonb, 'uid', fo, 'at', nowms)),
    ('SEOCHO', 'tasks', 'tk88a', jsonb_build_object('roomId', 'main-1207', 'building', 'main', 'toDept', 'FM', 'status', '접수', 'priority', '일반')),
    ('SEOCHO', 'deliveries', 'dl88b', jsonb_build_object('roomId', 'main-1713', 'b', 'main', 'items', '{"big":3}'::jsonb, 'uid', fo, 'at', nowms));
  delete from private.chat_out;

  -- 1 연결: 건 번호 없이 거절 · 종류 안 맞음 거절 · 남 거절 · 건마다 1번 · 같은 건 다른 기록 거절 → 건마다 푸시(호수 = 그 건)
  perform pg_temp.who(fo);
  s := pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'dl88a')$q$, mid));
  s := s || '|' || pg_temp.tryn(format($q$select public.chat_link(%s, 'tasks', 'tk88a', 0::smallint)$q$, mid));
  perform pg_temp.who(hk); s := s || '|' || pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'dl88a', 0::smallint)$q$, mid));
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format($q$select public.chat_link(%s, 'deliveries', 'dl88a', 0::smallint)$q$, mid));
  j2 := pg_temp.tryj(format($q$select public.chat_link(%s, 'deliveries', 'dl88a', 0::smallint)$q$, mid));
  s := s || '|' || pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'dl88b', 0::smallint)$q$, mid));
  perform pg_temp.who(null);
  select body into r from private.chat_out where msg_id = mid and fn = 'push-send' order by id desc limit 1;
  ok := s = 'ERR 22023|ERR 22023|ERR 42501|ERR 23505' and j ->> 'already' = 'false' and j2 ->> 'already' = 'true'
        and (select ref_id from public.chat_msgs where id = mid) is null
        and (select count(*) from private.chat_out where msg_id = mid and fn = 'push-send') = 1
        and (r.body -> 'uids') = to_jsonb(array[hk]) and r.body ->> 'title' like '%1203' and r.body ->> 'title' not like '%1207%' and (r.body ->> 'urgent')::boolean
        and exists (select 1 from private.biz_audit where tbl = 'public.chat_links' and op = 'insert');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 건 연결: 번호 없음 · 종류 · 남 · 다른 기록 거절, 한 번만, 그 건 몫 푸시(호수 · 글 긴급) · 감사 기록 — ' || s || ' ' || coalesce(r.body::text, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 「확인 필요」: 3분 지나면 연결 안 된 건(1 · 2)만 건마다 · 연결된 0번은 없음
  update public.chat_msgs set at = now() - interval '4 minutes' where id = mid;
  perform pg_temp.who(fo); j := public.chat_need(); perform pg_temp.who(null);
  s := (select string_agg((x ->> 'idx') || ':' || (x ->> 'kind') || ':' || (x ->> 'why'), ',' order by x ->> 'idx') from jsonb_array_elements(j) x where (x ->> 'id')::bigint = mid);
  ok := s = '1:defect:unlinked,2:deliv:unlinked';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 확인 필요 = 연결 안 된 건마다 — ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 나머지 연결 → 상태(건마다 idx) · 확인 필요에서 빠짐
  perform pg_temp.who(fo);
  perform public.chat_link(mid, 'tasks', 'tk88a', 1::smallint); perform public.chat_link(mid, 'deliveries', 'dl88b', 2::smallint);
  update public.ops_docs set data = data || jsonb_build_object('done', jsonb_build_object('at', nowms)) where col = 'deliveries' and id = 'dl88b';
  j := public.chat_ref_status(array[mid]); j2 := public.chat_need();
  perform pg_temp.who(null);
  s := (select string_agg((x ->> 'idx') || ':' || (x ->> 'col') || ':' || (x ->> 'state'), ',' order by x ->> 'idx') from jsonb_array_elements(j) x);
  ok := s = '0:deliveries:open,1:tasks:open,2:deliveries:done' and not exists (select 1 from jsonb_array_elements(j2) x where (x ->> 'id')::bigint = mid);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 상태 건마다 · 다 연결되면 확인 필요에서 빠짐 — ' || coalesce(s, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 다시 울림 건마다: 4분 지난 긴급 글 → 열린 건(0 불출 · 1 시설)만 1단계, 끝난 2번은 멈춤(2)
  delete from private.chat_out;
  update public.chat_links set at = now() - interval '4 minutes' where msg_id = mid;
  n := private.chat_ring_tick();
  s := (select string_agg(idx || ':' || ring, ',' order by idx) from public.chat_links where msg_id = mid);
  ok := n = 2 and s = '0:1,1:1,2:2' and (select count(*) from private.chat_out where msg_id = mid and body ->> 'title' like '다시 알림 · 불출 · 1203') = 1   -- 시설 건은 근무 중 시설이 없어 푸시 0(정상)
        and not exists (select 1 from private.biz_audit where tbl = 'public.chat_links' and op = 'update');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 다시 울림 건마다(긴급 3분) · 끝난 건 멈춤 · ring은 감사 기록 없음 — ' || coalesce(s, 'null') || ' n=' || n || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 한 건 글은 그대로(0076 길): 연결 · ref_id
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1713 생수 1병', 'cid-0088-0002', '{}', null, '{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":1}]}'::jsonb)$q$);
  insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'deliveries', 'dl88c', jsonb_build_object('roomId', 'main-1713', 'b', 'main', 'items', '{"water":1}'::jsonb, 'uid', fo, 'at', nowms));
  s := pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'dl88c')$q$, (j ->> 'id')::bigint));
  s := s || '|' || pg_temp.tryn(format($q$select public.chat_link(%s, 'deliveries', 'dl88c', 0::smallint)$q$, (j ->> 'id')::bigint));
  j2 := public.chat_ref_status(array[(j ->> 'id')::bigint]);
  perform pg_temp.who(null);
  ok := s like '{"id"%|ERR 22023' and (select ref_id from public.chat_msgs where id = (j ->> 'id')::bigint) = 'dl88c' and j2 -> 0 ->> 'idx' is null and j2 -> 0 ->> 'state' = 'open';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 한 건 글은 0076 그대로(건 번호 주면 거절) — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 읽기 범위: 같은 지점 로그인만 chat_links 읽음, anon 못 읽음 · 직접 쓰기 막힘
  perform pg_temp.who(hk); n := (select count(*) from public.chat_links where msg_id = mid);
  s := pg_temp.tryn(format($q$insert into public.chat_links (msg_id, idx, branch_id, col, ref) values (%s, 5, 'SEOCHO', 'tasks', 'x') returning 'ok'$q$, mid));
  perform pg_temp.who(null);
  execute 'set local role anon'; s := s || '|' || pg_temp.tryn('select count(*) from public.chat_links'); execute 'reset role';
  ok := n = 3 and s = 'ERR 42501|ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 읽기 = 같은 지점 로그인 · 직접 쓰기 · anon 막힘 — ' || n || ' ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
