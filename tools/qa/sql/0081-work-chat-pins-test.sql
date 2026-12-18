-- 0081 업무 채팅 「중요」 고정 — 시험 DB(uhc-ops-staging) 판 — 0081 적용 뒤. 로컬판 = 0081-work-chat-pins-local-test.sql
-- 가짜 계정 · 가짜 글로 시험하고 끝에서 일부러 오류를 내어 모두 되돌린다.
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
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; n int; m1 bigint; m2 bigint; pv int;
  fo uuid; head uuid; own uuid; dFO uuid; dHK uuid;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); head := gen_random_uuid();
  select user_id into own from public.profiles where login_id = 'boss.test';   -- 시험 DB의 OWNER는 하나만(profiles_one_super)
  if own is null then raise exception '시험 계정(boss.test)이 없음'; end if;
  update public.profiles set role = 'super_admin', active = true, name = '시험오너' where user_id = own;
  insert into auth.users (id) select unnest(array[fo, head]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin) values
    (fo, 't81.fo', 't81.fo@x.invalid', '시험프론트', dFO, 'staff', false), (head, 't81.hd', 't81.hd@x.invalid', '시험키핑장', dHK, 'dept_admin', false);
  perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= pv) then perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko'); end if;
  perform pg_temp.who(fo);
  m1 := (public.chat_send('1713 생수 3병 부탁해요', 'pinTest0001') ->> 'id')::bigint;
  m2 := (public.chat_send('오늘 VIP 1203 입실 15시', 'pinTest0002') ->> 'id')::bigint;
  perform pg_temp.who(null);

  -- 1 일반 직원은 고정 못 함
  perform pg_temp.who(fo); j := pg_temp.tryj(format('select public.chat_pin(%s, true)', m1)); perform pg_temp.who(null);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 일반 직원은 고정 못 함 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 부서장 고정 → 한 줄 · 다시 켜도 한 줄 · 같은 지점 직원이 읽음
  perform pg_temp.who(head); j := pg_temp.tryj(format('select public.chat_pin(%s, true)', m2)); j2 := pg_temp.tryj(format('select public.chat_pin(%s, true)', m2)); perform pg_temp.who(null);
  perform pg_temp.who(fo); select count(*) into n from public.chat_pins where msg_id = m2 and off_at is null; perform pg_temp.who(null);
  ok := (j ->> 'on')::boolean and (j2 ->> 'on')::boolean and n = 1 and (select by_name from public.chat_pins where msg_id = m2) = '시험키핑장';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 부서장 고정 · 다시 켜도 한 줄 · 직원이 읽음 — ' || n || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 OWNER가 내림 → off_at · off_by, 다시 켜면 다시 고정
  perform pg_temp.who(own); j := pg_temp.tryj(format('select public.chat_pin(%s, false)', m2)); perform pg_temp.who(null);
  ok := not (j ->> 'on')::boolean and (select off_by from public.chat_pins where msg_id = m2) = own;
  perform pg_temp.who(own); j2 := pg_temp.tryj(format('select public.chat_pin(%s, true)', m2)); perform pg_temp.who(null);
  ok := ok and (select off_at is null and by_uid = own from public.chat_pins where msg_id = m2);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 OWNER 내림 · 다시 고정 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 지운 글은 고정 못 함 · 표에 직접 넣기 못 함
  perform pg_temp.who(own); perform public.chat_delete(m1); j := pg_temp.tryj(format('select public.chat_pin(%s, true)', m1)); perform pg_temp.who(null);
  perform pg_temp.who(head);
  begin insert into public.chat_pins (msg_id, branch_id, by_uid) values (m1, 'SEOCHO', head); n := 1; exception when others then n := 0; end;
  perform pg_temp.who(null);
  ok := j ->> '_err' = '23514' and n = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 지운 글 고정 못 함 · 표 직접 넣기 못 함 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 감사 기록에 고정 · 내림이 남음 · 글이 지워지면(1년 삭제) 고정도 함께
  select count(*) into n from private.biz_audit where tbl = 'public.chat_pins';
  delete from public.chat_msgs where id = m2;
  ok := n >= 3 and not exists (select 1 from public.chat_pins where msg_id = m2);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 감사 기록 ' || n || '줄 · 글 지우면 고정도 지워짐' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK 0081 시험 끝(일부러 되돌림)\n%결과: % 통과 · % 실패', out, npass, fails;
end $t$;
