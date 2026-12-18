-- 0078 업무 채팅 5(대화 거르기 · 추가 사전 · 하루 끝 정리) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0078-work-chat-dict-local-test.sql)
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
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

  -- 1 AI 안 부름: 화면이 대화(chat)로 보낸 외국어 인사 · 아주 짧은 글 / 부름: 영어 요청
  delete from private.chat_out;
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('thank you', 'cid-0078-0001', '{}'::uuid[], null, '{"kind":"chat"}'::jsonb)$q$);
  j2 := pg_temp.tryj($q$select public.chat_send('ok', 'cid-0078-0002')$q$);
  perform pg_temp.tryj($q$select public.chat_send('please bring towels', 'cid-0078-0003')$q$);
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and (select parse ->> 'kind' from public.chat_msgs where client_id = 'cid-0078-0001') = 'chat'
        and not exists (select 1 from private.chat_out o join public.chat_msgs c on c.id = o.msg_id where o.fn = 'chat-ai' and c.client_id in ('cid-0078-0001', 'cid-0078-0002'))
        and exists (select 1 from private.chat_out o join public.chat_msgs c on c.id = o.msg_id where o.fn = 'chat-ai' and c.client_id = 'cid-0078-0003');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 대화(chat) · 아주 짧은 글은 AI 안 부름, 영어 요청은 부름' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 사전 더하기: 프론트 됨 · 키핑 · 공용 PIN 거절 · 모양 검사(짧음 · 숫자 · 전화 · 직원 이름 · 품목 없음 · 중복)
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_dict_add('마실 거', 'deliv', 'water')$q$);
  s := pg_temp.tryn($q$select public.chat_dict_add('a', 'chat')::text$q$) || '|' || pg_temp.tryn($q$select public.chat_dict_add('1713 물', 'deliv', 'water')::text$q$)
    || '|' || pg_temp.tryn($q$select public.chat_dict_add('010-1234 요청', 'chat')::text$q$) || '|' || pg_temp.tryn($q$select public.chat_dict_add('시험메이드 불러', 'hand')::text$q$)
    || '|' || pg_temp.tryn($q$select public.chat_dict_add('마실 것', 'deliv')::text$q$) || '|' || pg_temp.tryn($q$select public.chat_dict_add('마실 거', 'deliv', 'water')::text$q$);
  perform pg_temp.who(hk); s := s || '|' || pg_temp.tryn($q$select public.chat_dict_add('세면대 꽉', 'defect')::text$q$);
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'); s := s || '|' || pg_temp.tryn($q$select public.chat_dict_add('세면대 꽉', 'defect')::text$q$);
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and s = 'ERR 23514|ERR 23514|ERR 23514|ERR 23514|ERR 22023|ERR 23505|ERR 42501|ERR 42501'
        and exists (select 1 from private.biz_audit where tbl = 'public.chat_dict' and op = 'insert');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 사전 더하기: 프론트만 · 모양 검사 · 중복 · 감사 기록 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 미리보기 · 빼기 · 읽기(키핑도 읽음)
  perform pg_temp.who(fo); perform public.chat_send('1713 마실 거 좀', 'cid-0078-0004'); j := public.chat_dict_preview('마실 거'); perform pg_temp.who(null);
  ok := (j ->> 'n')::int = 1;
  perform pg_temp.who(hk); select count(*) into n from public.chat_dict where removed_at is null; s := pg_temp.tryn(format('select public.chat_dict_remove(%s)::text', (select id from public.chat_dict limit 1)));
  perform pg_temp.who(fo); perform public.chat_dict_remove((select id from public.chat_dict limit 1)); perform pg_temp.who(null);
  ok := ok and n = 1 and s = 'ERR 42501' and (select removed_at is not null from public.chat_dict limit 1) and exists (select 1 from private.biz_audit where tbl = 'public.chat_dict' and op = 'update');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 미리보기 1건 · 키핑 읽기 · 키핑 빼기 거절 · 프론트 빼기 · 감사 기록' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 하루 끝 정리 부르기: 어제 글 있는 지점만 · 이미 정리(ok)면 다시 안 부름
  update public.chat_msgs set at = now() - interval '1 day' where client_id = 'cid-0078-0004';
  delete from private.chat_out;
  n := private.chat_day_tick();
  ok := n = 1 and exists (select 1 from private.chat_out where fn = 'chat-ai' and body ->> 'act' = 'day' and body ->> 'shift' = 'day' and body ->> 'day' = to_char((now() at time zone 'Asia/Seoul')::date - 1, 'YYYY-MM-DD'));
  insert into public.chat_day (branch_id, day, shift, summary, status) values ('SEOCHO', (now() at time zone 'Asia/Seoul')::date - 1, 'day', '요약', 'ok');
  ok := ok and private.chat_day_tick() = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 하루 끝 정리 부르기(어제 · 한 번만)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
