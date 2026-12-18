-- 0074 업무 채팅 시험 — 시험 DB(uhc-ops-staging), 0074 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다(채팅 글 · 계정 · 객실 목록 모두)
-- 계정: fo01(프론트) · hk.admin(키핑 부서장) · boss.test(OWNER) + 이 묶음 안에서만 만드는 가짜 계정 2개(메이드 · 서약 안 함).
-- 객실 목록에 시험 호수 키를 더하는 것도 이 묶음 안에서만. 로컬판 = 0074-work-chat-local-test.sql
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint;
  fo uuid; hk uuid; hkh uuid; own uuid; nop uuid; dFO uuid; dHK uuid; pv int;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into own from public.profiles where login_id = 'boss.test';
  if fo is null or hkh is null or own is null then raise exception '시험 계정(fo01 · hk.admin · boss.test)이 없음'; end if;
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true, name = '시험프론트' where user_id = fo;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true, name = '시험키핑장', home_b = 'main' where user_id = hkh;
  hk := gen_random_uuid(); nop := gen_random_uuid();
  insert into auth.users (id) select unnest(array[hk, nop]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (hk, 't74.hk', 't74.hk@x.invalid', '시험메이드', dHK, 'staff', false, 'annex'), (nop, 't74.nop', 't74.nop@x.invalid', '시험미동의', dFO, 'staff', false, null);
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= pv) then perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko'); end if;
  perform pg_temp.who(hk); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hk, pv, 'ko');
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = hkh and version >= pv) then perform pg_temp.who(hkh); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hkh, pv, 'ko'); end if;
  perform pg_temp.who(null);
  if not exists (select 1 from public.staff_pledges where user_id = own and version >= pv) then perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko'); end if;
  perform pg_temp.who(null);
  update public.ops_docs set data = jsonb_set(data, '{rooms}', coalesce(data -> 'rooms', '{}') - 'main-913' - 'annex-913' - 'main-914' - 'annex-914' - 'main-1405'
      || '{"main-913":{},"main-1713":{},"annex-914":{},"annex-1405":{}}') where col = 'property' and id = 'main' and branch_id = 'SEOCHO';
  if not found then raise exception '객실 목록(property main)이 없음'; end if;
  delete from public.chat_msgs where client_id like 'cid-%';   -- 이 묶음 안(되돌림)

  -- 1 보내기: 호수 → 객실 · 동, 시각 · 수량은 호수 아님, 부른 부서
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1713 생수 3병 14시까지 키핑 부탁해요 (2,000원)', 'cid-aaaa-0001')$q$);
  ok := j ->> '_ok' = 'true' and j -> 'rooms' = '["main-1713"]' and j ->> 'bld' = 'main' and (j ->> 'dup')::boolean = false;
  mid := (j ->> 'id')::bigint;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 보내기: 1713 → main-1713 · 동 main · 14 · 3 · 2,000은 호수 아님 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null);
  ok := exists (select 1 from public.chat_msgs where id = mid and name = '시험프론트' and dept = 'FO' and kind = 'user' and mention_depts = array['HK']);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 이름 · 부서 · 부른 부서(HK)는 서버가 채움' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 같은 client_id 다시 보내기 = 같은 줄
  perform pg_temp.who(fo);
  j2 := pg_temp.tryj($q$select public.chat_send('1713 생수 3병 14시까지 키핑 부탁해요 (2,000원)', 'cid-aaaa-0001')$q$);
  perform pg_temp.who(null);
  select count(*) into n from public.chat_msgs where client_id = 'cid-aaaa-0001';
  ok := (j2 ->> 'dup')::boolean and (j2 ->> 'id')::bigint = mid and n = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 다시 보내기 → 1줄(dup)' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 두 동 호수 = common, 호수 없으면 쓴 사람 담당 동, @이름
  perform pg_temp.who(hk);
  j := pg_temp.tryj($q$select public.chat_send('913 1405 수건 확인', 'cid-hk-0001')$q$);
  j2 := pg_temp.tryj($q$select public.chat_send('@시험키핑장 점심 뒤 린넨실 갑니다', 'cid-hk-0002')$q$);
  perform pg_temp.who(null);
  ok := j ->> 'bld' = 'common' and j2 ->> 'bld' = 'annex'
        and exists (select 1 from public.chat_msgs where id = (j2 ->> 'id')::bigint and mention_uids = array[hkh]);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 두 동 = common · 호수 없음 = 담당 동(annex) · @이름 → 부른 사람 — ' || coalesce(j ->> 'bld', j::text) || '/' || coalesce(j2 ->> 'bld', j2::text) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 거절: 공용 계정 · 서약 안 함 · 빈 글 · 2,001자 · 나쁜 client_id
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}');
  j := pg_temp.tryj($q$select public.chat_send('공용 계정 글', 'cid-pin-0001')$q$);
  perform pg_temp.who(nop);
  j2 := pg_temp.tryj($q$select public.chat_send('서약 안 함', 'cid-nop-0001')$q$);
  perform pg_temp.who(fo);
  ok := j ->> '_err' = '42501' and j2 ->> '_err' = '42501'
        and pg_temp.tryj($q$select public.chat_send('   ', 'cid-aaaa-0002')$q$) ->> '_err' = '23514'
        and pg_temp.tryj(format('select public.chat_send(%L, %L)', repeat('가', 2001), 'cid-aaaa-0003')) ->> '_err' = '23514'
        and pg_temp.tryj($q$select public.chat_send('글', 'x')$q$) ->> '_err' = '23514';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 거절: 공용 계정 · 서약 안 함 · 빈 글 · 2,001자 · 나쁜 번호' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 표에 직접 넣기 · 고치기 · 지우기 거절, 읽기는 됨(공용 계정 포함)
  s := pg_temp.tryn($q$insert into public.chat_msgs (branch_id, body) values ('SEOCHO', '직접') returning id$q$)
    || '|' || pg_temp.tryn(format('update public.chat_msgs set body = %L where id = %s returning id', 'x', mid))
    || '|' || pg_temp.tryn(format('delete from public.chat_msgs where id = %s returning id', mid));
  ok := s = 'ERR 42501|ERR 42501|ERR 42501';
  perform pg_temp.who(gen_random_uuid(), '{"dept":"HK"}');
  select count(*) into n from public.chat_msgs where branch_id = 'SEOCHO' and client_id like 'cid-%';
  ok := ok and n >= 3;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 직접 쓰기 거절(' || s || ') · 공용 계정 읽기 ' || n || '줄' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 읽음: 앞으로만, 본인 줄만 보임
  perform pg_temp.who(hk);
  s := pg_temp.tryn(format('select public.chat_read(%s)', mid + 1)) || '|' || pg_temp.tryn(format('select public.chat_read(%s)', mid));
  select count(*) into n from public.chat_reads where uid <> hk;
  n := case when n = 0 then 1 else 99 end;
  ok := split_part(s, '|', 1) = split_part(s, '|', 2) and split_part(s, '|', 1) = (mid + 1)::text and n = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 읽음 앞으로만(' || s || ') · 본인 줄만 보임(' || n || ')' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 지우기: 남의 글 거절 · 본인 5분 안 됨 · 5분 지나면 거절 · 부서장은 됨
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.chat_delete(%s)', mid));                       -- 남의 글
  perform pg_temp.who(fo);
  j2 := pg_temp.tryj(format('select public.chat_delete(%s)', mid));                      -- 본인 방금
  ok := j ->> '_err' = '42501' and j2 ->> '_ok' = 'true';
  perform pg_temp.who(null);
  ok := ok and exists (select 1 from public.chat_msgs where id = mid and body = '' and deleted_by = fo and deleted_at is not null);
  update public.chat_msgs set at = now() - interval '10 minutes' where client_id = 'cid-hk-0001';
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.chat_delete(%s)', (select id from public.chat_msgs where client_id = 'cid-hk-0001')));
  perform pg_temp.who(hkh);
  j2 := pg_temp.tryj(format('select public.chat_delete(%s)', (select id from public.chat_msgs where client_id = 'cid-hk-0001')));
  ok := ok and j ->> '_err' = '42501' and j2 ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 지우기: 남의 글 거절 · 본인 5분 안 됨 · 5분 뒤 거절 · 부서장 됨' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 감사 기록: 보내기 · 지움이 남고 본문의 전화 꼴 숫자는 가림
  perform pg_temp.who(fo);
  perform public.chat_send('손님이 010-1234-5678 로 연락 달래요 913', 'cid-aaaa-0009');
  perform pg_temp.who(null);
  ok := exists (select 1 from private.biz_audit where tbl = 'public.chat_msgs' and op = 'insert' and after::text like '%[번호]%' and after::text not like '%5678%')
    and exists (select 1 from private.biz_audit where tbl = 'public.chat_msgs' and op = 'update' and doc_id = mid::text
                and before::text like '%1713 생수 3병%' and after -> 'body' ->> 'n' = '0' and after ? 'deleted_at');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 감사 기록: 보내기 · 지움 남음(지운 글의 이전 본문이 감사 기록 "전"에 남음), 본문 전화 꼴 가림' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 1년 삭제: 지난 줄만, 감사 기록에 지움 줄 없음
  update public.chat_msgs set at = now() - interval '400 days' where client_id = 'cid-hk-0002';
  select count(*) into n from private.biz_audit where tbl = 'public.chat_msgs' and op = 'delete';
  perform private.chat_purge();
  ok := not exists (select 1 from public.chat_msgs where client_id = 'cid-hk-0002')
    and exists (select 1 from public.chat_msgs where client_id = 'cid-aaaa-0009')
    and (select count(*) from private.biz_audit where tbl = 'public.chat_msgs' and op = 'delete') = n;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 1년 지난 줄만 지움 · 감사 기록 지움 줄 없음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 anon 거절
  execute 'reset role'; execute 'set local role anon';
  s := pg_temp.tryn($q$select count(*) from public.chat_msgs$q$);
  execute 'reset role';
  ok := s like 'ERR%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 로그인 안 함(anon) 읽기 거절 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 결과를 오류 글에 실어 돌려줌(SQL 창 · MCP에서 NOTICE가 안 보일 때) — 이 오류로 모두 되돌린다
  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
