-- 0082 업무 채팅 → 청소 요청 해석 칸 — 시험 DB(uhc-ops-staging) 판 — 0082 적용 뒤. 로컬판 = 0082-work-chat-clean-local-test.sql
-- 가짜 계정 하나로 실제 보내기까지 시험하고 끝에서 일부러 오류를 내어 모두 되돌린다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; fo uuid := gen_random_uuid(); dFO uuid; pv int; mid bigint; pz jsonb; src text;
begin
  j := private.chat_parse_ok('{"kind":"clean","room":"1203","rid":"main-1203","from":"11:00","to":"15:00","kinds":["정비","쓰레기 수거","정비"]}');
  ok := j ->> 'kind' = 'clean' and j ->> 'from' = '11:00' and j -> 'kinds' = '["정비","쓰레기 수거"]';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 clean 칸 · 순서 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := private.chat_parse_ok('{"kind":"clean","rid":"main-1203","from":"11시","kinds":["정비","손님 홍길동"],"only":"guest","text":"원문"}');
  ok := not j ? 'from' and j -> 'kinds' = '["정비"]' and not j ? 'only' and not j ? 'text';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 이상한 값 · 본문 지움 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  j := private.chat_parse_ok('{"kind":"deliv","rid":"main-1713","items":[{"id":"water","qty":3}],"from":"11:00"}');
  ok := j ->> 'kind' = 'deliv' and not j ? 'from' and private.chat_parse_ok('{"kind":"weird"}') is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 다른 종류 그대로' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  insert into auth.users (id) values (fo);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin) values (fo, 't82.fo', 't82.fo@x.invalid', '시험프론트', dFO, 'staff', false);
  perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  mid := (public.chat_send('1203 재실 11~15', 'cleanTest0001', '{}', null, '{"kind":"clean","room":"1203","rid":"main-1203","from":"11:00","to":"15:00","kinds":["정비"]}') ->> 'id')::bigint;
  perform pg_temp.who(null);
  select parse, parse_src into pz, src from public.chat_msgs where id = mid;
  ok := pz ->> 'kind' = 'clean' and pz ->> 'to' = '15:00' and src = 'rule';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 보낸 글에 청소 해석이 남음 — ' || coalesce(pz::text, 'null') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  raise exception E'ROLLBACK 0082 시험 끝(일부러 되돌림)\n%결과: % 통과 · % 실패', out, npass, fails;
end $t$;
