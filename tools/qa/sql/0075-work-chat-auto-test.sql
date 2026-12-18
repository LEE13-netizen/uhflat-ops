-- 0075 업무 채팅 2 시험 — 시험 DB(uhc-ops-staging), 0075 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다(pg_net 요청도 커밋 전이라 나가지 않음)
-- 계정: fo01(프론트) · boss.test(OWNER) + 이 묶음 안에서만 만드는 가짜 메이드 2(본관 · 신관). 로컬판 = 0075-work-chat-auto-local-test.sql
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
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
  delete from public.ops_docs where col = 'duty' and data ->> 'uid' = fo::text and data ->> 'date' >= to_char((now() at time zone 'Asia/Seoul')::date - 1, 'YYYY-MM-DD');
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

  -- 1 답장 · 해석 결과 거르기 · 옛 3인자 호출
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1713 생수 3병 키핑 부탁', 'cid-0075-0001')$q$);
  mid := (j ->> 'id')::bigint;
  j2 := pg_temp.tryj(format($q$select public.chat_send('완료', 'cid-0075-0002', '{}'::uuid[], %s, '{"kind":"deliv","room":"1713","items":[{"id":"water","qty":3},{"id":"BAD!","qty":2}],"how":"hang","evil":"x"}'::jsonb)$q$, mid));
  perform pg_temp.who(null);
  select * into r from public.chat_msgs where id = (j2 ->> 'id')::bigint;
  ok := j ->> '_ok' = 'true' and r.reply_to = mid and r.parse_src = 'rule' and r.parse -> 'items' = '[{"id":"water","qty":3}]' and not (r.parse ? 'evil') and r.parse ->> 'how' = 'hang';
  perform pg_temp.who(fo);
  ok := ok and pg_temp.tryj($q$select public.chat_send('x', 'cid-0075-0003', '{}'::uuid[], 999999999)$q$) ->> '_err' = '23514';
  perform pg_temp.who(null);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 답장(같은 지점 글만) · 해석 결과 거르기(이상한 칸 · 품목 버림) · 옛 3인자 호출 — ' || coalesce(r.parse::text, j2::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 푸시 줄: "키핑" 부른 글 → 본관 글이라 본관 메이드만(신관 메이드 · 근무 끝난 프론트 · 쓴 사람 없음)
  select body into j from private.chat_out where msg_id = mid and fn = 'push-send';
  ok := j is not null and j -> 'uids' @> to_jsonb(array[hk]) and not (j -> 'uids' @> to_jsonb(array[hk2])) and not (j -> 'uids' @> to_jsonb(array[fo]))
        and j ->> 'url' = '?chat=' || mid and j ->> 'act' = 'send';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 푸시: 부른 부서 근무 중 · 같은 동만(본관 메이드), 쓴 사람 · 근무 끝 · 다른 동 빠짐' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 담당 방: 오늘 1405 담당 = 신관 메이드 → 1405 글은 그 메이드에게
  insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'roomSvc', d || '__annex-1405', jsonb_build_object('asg', jsonb_build_object('to', hk2, 'name', '시험신관메이드')));
  perform pg_temp.who(fo); j := pg_temp.tryj($q$select public.chat_send('1405 손님 외출하셨어요', 'cid-0075-0004')$q$); perform pg_temp.who(null);
  select body into j2 from private.chat_out where msg_id = (j ->> 'id')::bigint and fn = 'push-send';
  ok := j2 is not null and j2 -> 'uids' = to_jsonb(array[hk2]);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 푸시: 글 안 호수의 오늘 담당' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 AI 부르기 조건: 영어 글 · 호수 있는데 해석 없음 = 부름, 해석 결과를 실은 글 · 그냥 대화 = 안 부름
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('please bring towels to the lobby', 'cid-0075-0005')$q$);
  j2 := pg_temp.tryj($q$select public.chat_send('점심 먹고 올게요', 'cid-0075-0006')$q$);
  perform pg_temp.who(null);
  ok := exists (select 1 from private.chat_out where fn = 'chat-ai' and msg_id = (j ->> 'id')::bigint and body ->> 'act' = 'parse' and body ->> 'text' = 'please bring towels to the lobby')
    and exists (select 1 from private.chat_out where fn = 'chat-ai' and msg_id = mid)
    and not exists (select 1 from private.chat_out where fn = 'chat-ai' and msg_id in ((j2 ->> 'id')::bigint, (select id from public.chat_msgs where client_id = 'cid-0075-0002')));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 AI 부르기: 영어 · 해석 못 한 호수 글만' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 보낼 곳 주소 없으면 nourl로 남음 → chat_cfg_init(service_role만 · 모양 검사) 뒤 1분 다시 보내기(로컬엔 pg_net 없음 → err)
  ok := exists (select 1 from private.chat_out where code = 'nourl' and sent_at is null);
  perform pg_temp.who(fo); s := pg_temp.tryn($q$select public.chat_cfg_init('https://abcdefghijklmnopqrst.supabase.co')$q$); perform pg_temp.who(null);
  s := s || '|' || (not public.chat_cfg_init('https://evil.example.com'))::text || '|' || public.chat_cfg_init('https://abcdefghijklmnopqrst.supabase.co')::text;
  perform public.chat_cfg_init('https://zzzzzzzzzzzzzzzzzzzz.supabase.co');
  s := s || '|' || coalesce((select v from private.chat_cfg where k = 'fn_base'), 'null');
  ok := ok and s = 'ERR 42501|true|true|https://abcdefghijklmnopqrst.supabase.co';
  perform private.chat_out_tick();
  ok := ok and not exists (select 1 from private.chat_out where code = 'nourl' and sent_at is null);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' [' || s || ' ' || coalesce((select string_agg(coalesce(code,'-')||':'||coalesce(sent_at::text,'-'),',') from private.chat_out), '') || '] 5 주소: 직원 못 씀 · 모양 검사 · 처음 값 유지 · 1분 다시 보내기' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 비밀 비교: 맞음 / 틀림, 직원은 부를 수 없음
  ok := public.chat_fn_secret_ok(private.chat_secret()) and not public.chat_fn_secret_ok(repeat('0', 64)) and not coalesce(public.chat_fn_secret_ok(null), false);
  perform pg_temp.who(fo); s := pg_temp.tryn($q$select public.chat_fn_secret_ok('x')$q$) || '|' || pg_temp.tryn($q$select public.chat_ai_today('SEOCHO')$q$); perform pg_temp.who(null);
  ok := ok and s = 'ERR 42501|ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 비밀 비교 · 직원은 비밀 · AI 기록 함수 못 부름(' || s || ')' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 버튼 자동 글: OWNER(개인)가 청소 시작 2방 → "▶ 청소 시작 2실 · 1203 1207 · 시험오너" 한 줄, 감사 기록에 자동 글 없음
  perform pg_temp.who(own);
  perform public.ops_merge('roomSvc', d || '__main-1203', jsonb_build_object('start', jsonb_build_object('at', nowms, 'by', '시험오너'), 'log', jsonb_build_array(jsonb_build_object('act', '청소 시작', 'by', '시험오너'))));
  perform public.ops_merge('roomSvc', d || '__main-1207', jsonb_build_object('start', jsonb_build_object('at', nowms, 'by', '시험오너'), 'log', jsonb_build_array(jsonb_build_object('act', '청소 시작', 'by', '시험오너'))));
  perform public.ops_merge('roomSvc', d || '__annex-1405', jsonb_build_object('done', jsonb_build_object('at', nowms, 'by', '시험오너'), 'log', jsonb_build_array(jsonb_build_object('act', '청소 완료 (린넨 바스2)', 'by', '시험오너'))));
  perform pg_temp.who(null);
  select count(*) into n from public.chat_msgs where kind = 'auto' and at > now() - interval '10 minutes';
  ok := n = 2 and exists (select 1 from public.chat_msgs where kind = 'auto' and body = '▶ 청소 시작 2실 · 1203 1207 · 시험오너' and rooms = array['main-1203', 'main-1207'] and bld = 'main' and ref_col = 'roomSvc')
    and exists (select 1 from public.chat_msgs where kind = 'auto' and body = '✓ 청소 완료 · 1405 · 시험오너' and bld = 'annex')
    and not exists (select 1 from private.biz_audit b join public.chat_msgs c on c.id::text = b.doc_id where b.tbl = 'public.chat_msgs' and c.kind = 'auto')
    and not exists (select 1 from private.chat_out o join public.chat_msgs c on c.id = o.msg_id where c.kind = 'auto');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 자동 글: 5분 안 같은 동작 묶음(2실) · 동 따로 · 감사 기록 · 푸시 없음 — ' || n || '줄: ' || coalesce((select string_agg(body, ' / ') from public.chat_msgs where kind = 'auto' and at > now() - interval '10 minutes'), '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 서버(시스템)가 쓴 저장은 자동 글 없음(연동 등)
  perform pg_temp.who(null);
  update public.ops_docs set data = data || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('act', '청소 시작'))) where col = 'roomSvc' and id = d || '__annex-1405';
  select count(*) into n from public.chat_msgs where kind = 'auto' and at > now() - interval '10 minutes';
  ok := n = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 서버(시스템) 저장 = 자동 글 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 AI 기록: 본문 없이 · 하루 수
  delete from private.chat_ai_calls where branch_id = 'SEOCHO' and at >= ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul');
  perform public.chat_ai_log('SEOCHO', mid, 'parse', 'claude-sonnet-5-5', 120, 40, true);
  perform public.chat_ai_log('SEOCHO', mid, 'tr', 'claude-sonnet-5-5', 50, 20, false, 'timeout');
  j := public.chat_ai_today('SEOCHO');
  ok := (j ->> 'n')::int = 2 and (j ->> 'ok')::int = 1 and (j ->> 'tok_in')::int = 170
    and pg_temp.tryn($q$select public.chat_ai_log('SEOCHO', 1, 'evil', 'm', 1, 1, true)$q$) like 'ERR%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 AI 기록 · 하루 수 ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 AI 제한(보안 점검 B1 · B2): 사람당 1분 상한 · 지점 하루 상한 · 진행 중 줄 → 결과 채움 · 직원 거절
  update private.chat_cfg set v = '2' where k = 'ai_per_min';
  j := public.chat_ai_take('SEOCHO', fo, 'parse', mid); j2 := public.chat_ai_take('SEOCHO', fo, 'parse', mid);
  s := (public.chat_ai_take('SEOCHO', fo, 'parse', mid)) ->> 'code';
  ok := (j ->> 'ok')::boolean and (j2 ->> 'ok')::boolean and s = 'rate_user' and (public.chat_ai_take('SEOCHO', hk, 'parse', mid) ->> 'ok')::boolean;
  update private.chat_cfg set v = (select count(*)::text from private.chat_ai_calls where branch_id = 'SEOCHO' and at >= ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul')) where k = 'ai_day';
  ok := ok and (public.chat_ai_take('SEOCHO', null, 'day', null) ->> 'code') = 'limit';
  ok := ok and public.chat_ai_done((j ->> 'id')::bigint, 'claude-sonnet-5-5', 10, 5, true);
  ok := ok and not public.chat_ai_done((j ->> 'id')::bigint, 'x', 1, 1, true);
  ok := ok and (select x.ok from private.chat_ai_calls x where x.id = (j ->> 'id')::bigint) and (select x.ok is null from private.chat_ai_calls x where x.id = (j2 ->> 'id')::bigint);
  perform pg_temp.who(fo); s := pg_temp.tryn($q$select public.chat_ai_take('SEOCHO', null, 'day', null)::text$q$); perform pg_temp.who(null);
  ok := ok and s = 'ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 AI 제한: 사람당 1분 · 지점 하루 · 진행 중 → 결과 한 번만 · 직원 거절' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
