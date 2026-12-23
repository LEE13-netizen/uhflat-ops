-- 0100 서버 규칙 보강 묶음 — **로컬 PostgreSQL 전용**. 가짜 계정 · 가짜 값만 쓰고 끝에서 일부러 오류를 내어 모두 되돌린다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ begin execute q; return 'ok'; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create or replace function pg_temp.svc(room text, p jsonb) returns text language plpgsql as $w$   -- 화면이 쓰는 저장(ops_merge)
begin perform public.ops_merge('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room, 'propertyId', 'SEOCHO') || p
    || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create or replace function pg_temp.lastid(room text) returns bigint language sql security definer as $w$ select max(id) from private.biz_audit where col = 'roomSvc' and doc_id = '2030-01-16__' || room $w$;
create or replace function pg_temp.doc(room text) returns jsonb language sql security definer as $w$ select data from public.ops_docs where col = 'roomSvc' and id = '2030-01-16__' || room $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; ok boolean; r text; j jsonb; x bigint; y bigint; d jsonb; t date := (now() at time zone 'Asia/Seoul')::date;
  own uuid := gen_random_uuid(); fo uuid := gen_random_uuid(); foh uuid := gen_random_uuid(); hk uuid := gen_random_uuid(); hk2 uuid := gen_random_uuid(); hkh uuid := gen_random_uuid(); hm uuid := gen_random_uuid(); fm uuid := gen_random_uuid(); fmh uuid := gen_random_uuid();
  st jsonb := '{"start":{"at":1,"by":"시험"}}'; k text; g public.auth_guard;
begin
  insert into auth.users (id) select unnest(array[own, fo, foh, hk, hk2, hkh, hm, fm, fmh]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, title)
    select v.u, v.l, v.l || '@x', v.l, dp.id, v.r::public.staff_role, false, false, v.ti from (values (own, 't.own', 'FO', 'super_admin', ''), (fo, 't.fo', 'FO', 'staff', ''), (foh, 't.foh', 'FO', 'dept_admin', ''),
      (hk, 't.hka', 'HK', 'staff', ''), (hk2, 't.hkb', 'HK', 'staff', ''), (hkh, 't.hkh', 'HK', 'dept_admin', ''), (hm, 't.hm', 'HK', 'staff', '하우스맨'), (fm, 't.fm', 'FM', 'staff', ''), (fmh, 't.fmh', 'FM', 'dept_admin', '')) v(u, l, c, r, ti)
      join public.departments dp on dp.code = v.c and dp.branch_id = 'SEOCHO';
  update public.profiles set active = true where user_id in (own, fo, foh, hk, hk2, hkh, hm, fm, fmh);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-16', jsonb_build_object('date', '2030-01-16', 'assign', (select jsonb_object_agg('main-97' || lpad(i::text, 2, '0'), 't.hka') from generate_series(1, 20) i)));

  -- 1 첫 기록: 누른 본인이 되돌림 → 칸만 비고 문서 · 이력은 남음, 다시 누를 수 있음
  perform pg_temp.who(hk); r := pg_temp.svc('main-9701', st || '{"memo":{"text":"가짜메모"}}'); x := pg_temp.lastid('main-9701');
  j := public.audit_undo(x, false); r := r || ' · ' || (j ->> 'method') || ' · ' || pg_temp.try(format('select public.audit_undo(%s, true)', x)); d := pg_temp.doc('main-9701');
  ok := r = 'ok · R · ok' and not d ? 'start' and coalesce(d #>> '{memo,text}', '') = '' and d ->> 'roomId' = 'main-9701' and jsonb_array_length(d -> 'log') = 2 and pg_temp.svc('main-9701', st) = 'ok';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 첫 기록 되돌리기(본인) — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 2 두 번 되돌리기 · 다른 직원은 거절
  r := pg_temp.try(format('select public.audit_undo(%s, true)', x)); perform pg_temp.svc('main-9702', st); y := pg_temp.lastid('main-9702');
  perform pg_temp.who(hk2); ok := r like '22023%' and pg_temp.try(format('select public.audit_undo(%s, true)', y)) like '42501%' and pg_temp.doc('main-9702') ? 'start';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 이미 되돌림 · 다른 직원 거절' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 3 그 부서 부서장은 됨 / 다른 부서 부서장은 거절
  perform pg_temp.who(foh); r := left(pg_temp.try(format('select public.audit_undo(%s, true)', y)), 5); perform pg_temp.who(hkh); r := r || ' · ' || pg_temp.try(format('select public.audit_undo(%s, true)', y));
  ok := r = '42501 · ok' and not pg_temp.doc('main-9702') ? 'start'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 부서장(다른 부서 · 같은 부서) — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 4 그 뒤 다른 사람 기록이 있으면 거절(이름), 기록은 그대로
  perform pg_temp.who(hk); perform pg_temp.svc('main-9703', st); x := pg_temp.lastid('main-9703'); perform pg_temp.who(fo); perform pg_temp.svc('main-9703', '{"prio":{"time":"15:00"}}');
  perform pg_temp.who(hk); r := pg_temp.try(format('select public.audit_undo(%s, true)', x)); ok := r like '40001%t.fo님%' and pg_temp.doc('main-9703') ?& array['start', 'prio'];
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 뒤에 다른 사람 기록 → 거절 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 5 두 번째부터의 기록 되돌리기는 예전 그대로(메모 = 바로 전 글로)
  perform pg_temp.svc('main-9704', '{"memo":{"text":"첫글"}}'); perform pg_temp.svc('main-9704', '{"memo":{"text":"둘째글"}}'); x := pg_temp.lastid('main-9704');
  r := pg_temp.try(format('select public.audit_undo(%s, true)', x)); ok := r = 'ok' and pg_temp.doc('main-9704') #>> '{memo,text}' = '첫글';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 메모 되돌리기 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 6 적용 전에 남은 기록(8자리 비교 값)도 되돌아감: 비교 값만 옛 방식으로 바꿔 같은 일
  perform pg_temp.svc('main-9705', '{"memo":{"text":"첫글"}}'); perform pg_temp.svc('main-9705', '{"memo":{"text":"둘째글"}}'); x := pg_temp.lastid('main-9705');
  execute 'reset role'; alter table private.biz_audit disable trigger user;
  update private.biz_audit set before = jsonb_set(before, '{memo,text,h}', to_jsonb(left(md5(to_jsonb('첫글'::text)::text), 8))), after = jsonb_set(after, '{memo,text,h}', to_jsonb(left(md5(to_jsonb('둘째글'::text)::text), 8))) where id = x;
  alter table private.biz_audit enable trigger user;
  perform pg_temp.who(hk); r := pg_temp.try(format('select public.audit_undo(%s, true)', x)); ok := r = 'ok' and pg_temp.doc('main-9705') #>> '{memo,text}' = '첫글';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 옛 기록 되돌리기 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 7 가린 칸의 비교 값: 16자리 · 예전 방식과 다름 · 같은 값은 같음 / 열쇠 표는 직원이 못 읽음
  execute 'reset role'; j := private.audit_mark('"01000000000"'); perform pg_temp.who(own); r := pg_temp.try('select k from private.audit_key');
  ok := length(j ->> 'h') = 16 and left(j ->> 'h', 8) <> left(md5('"01000000000"'), 8) and j = private.audit_mark('"01000000000"') and r like '42501%' and pg_temp.try($q$select private.audit_h('"x"')$q$) like '42501%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 비교 값 · 열쇠' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 8 채팅 번역 칸도 본문처럼 번호 가림
  execute 'reset role'; ok := (select masks @> array['body', 'tr'] from private.audit_tables where tbl = 'public.chat_msgs');
  j := private.audit_diff('{}', '{"tr":{"ko":"번호 010-0000-0000 입니다"}}', (select masks from private.audit_tables where tbl = 'public.chat_msgs'), '{}', '{}', false);
  ok := ok and j::text not like '%010-0000%' and j::text like '%[번호]%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 번역 칸 가림' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 9 시설: 퇴실 · 단계 · 담당 거절(일반 · 부서장), 다른 칸은 예전 그대로
  r := ''; ok := true;
  foreach k in array array['co', 'start', 'cleaned', 'done', 'stillIn', 'hkAck', 'asg'] loop
    perform pg_temp.who(fm); if pg_temp.svc('main-9706', jsonb_build_object(k, '{"at":1}'::jsonb)) not like '42501%' then ok := false; r := r || ' fm:' || k; end if;
    perform pg_temp.who(fmh); if pg_temp.svc('main-9703', jsonb_build_object(k, '{"at":2}'::jsonb)) not like '42501%' then ok := false; r := r || ' fmh:' || k; end if;
  end loop;
  if pg_temp.svc('main-9706', '{"pwTask":"가짜"}') <> 'ok' then ok := false; r := r || ' pwTask'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 시설 저장 —' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 10 정상 길: 키핑 퇴실 확인(메이드 자기 방 · 하우스맨 · 부서장) · 배정 · 프론트 퇴실 · 프론트 처리
  perform pg_temp.who(hk); r := pg_temp.svc('main-9707', '{"co":{"at":1},"start":{"at":1}}'); perform pg_temp.who(hm); r := r || pg_temp.svc('main-9708', '{"co":{"at":1}}'); perform pg_temp.who(hkh);
  r := r || pg_temp.svc('main-9709', '{"co":{"at":1}}') || pg_temp.svc('main-9710', jsonb_build_object('asg', jsonb_build_object('to', hk2, 'name', 't.hkb'))); perform pg_temp.who(fo); r := r || pg_temp.svc('main-9711', '{"co":{"at":1}}') || pg_temp.svc('main-9711', st);
  ok := r = 'okokokokokok'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 키핑 · 프론트 정상 길 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 11 실패 세기: 9번까지 잠금 없음 · 10번째 30분 · 11~14 그대로 · 15번째 다시, 직원은 못 부름
  execute 'reset role'; for i in 1..9 loop j := public.login_fail_add(hk2); end loop; ok := (j ->> 'failed')::int = 9 and j ->> 'until' is null;
  j := public.login_fail_add(hk2); ok := ok and (j ->> 'locked')::boolean and (j ->> 'until')::timestamptz = now() + interval '30 min';
  update public.auth_guard set locked_until = now() - interval '1 min' where user_id = hk2; for i in 1..4 loop j := public.login_fail_add(hk2); ok := ok and not (j ->> 'locked')::boolean and (j ->> 'until')::timestamptz < now(); end loop;
  j := public.login_fail_add(hk2); ok := ok and (j ->> 'failed')::int = 15 and (j ->> 'locked')::boolean and (j ->> 'until')::timestamptz > now();
  perform pg_temp.who(hk); ok := ok and pg_temp.try(format('select public.login_fail_add(%L)', hk)) like '42501%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 실패 세기 · 잠금 기준' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 12 밤 자동 삭제: 기한 지난 메신저 아이디만 비움
  execute 'reset role'; insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src, msg_id, msg_kind) values ('SEOCHO', 'main-T00-1', t - 130, t - 120, '가짜백', 'ZZ-1000001', 'sheet', 'fakeid01', '라인'), ('SEOCHO', 'main-T00-2', t - 1, t + 2, '가짜백둘', 'ZZ-1000002', 'sheet', 'fakeid02', '라인');
  perform private.guest_purge(); ok := (select msg_id is null and msg_kind is null and name is not null from public.guest_info where room_id = 'main-T00-1') and (select msg_id = 'fakeid02' from public.guest_info where room_id = 'main-T00-2');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 메신저 아이디 자동 삭제' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 13 객실 창 읽기에 메신저 아이디
  perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, 3, 'ko'); j := public.guest_get('main-T00-2', t); ok := j -> 'row' ->> 'msgId' = 'fakeid02';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 객실 창 메신저 아이디' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 14 연동 「변경 없음」: 객실 수 표시는 남고, 실패 표시는 풀림
  perform pg_temp.who(null); update public.sync_state set last_code = 'roomsless', last_msg = '객실 수', fail_streak = 0 where source = 'resv'; perform public.gsheet_resv_mark('{"status":"nochange"}'); ok := (select last_code = 'roomsless' and last_msg = '객실 수' from public.sync_state where source = 'resv');
  perform public.gsheet_resv_mark('{"status":"fail","code":"x","msg":"m"}'); perform public.gsheet_resv_mark('{"status":"nochange"}'); ok := ok and (select last_code is null and fail_streak = 0 from public.sync_state where source = 'resv');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 연동 표시' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 15 [확인하고 반영]: 대기 내용에 없는 투숙 중 · 7일 안 줄은 사라짐 표시(투숙 중은 많이 줄어도), 있는 줄 · 8일 뒤 · 퇴실한 줄은 그대로, 표기 칸은 예약으로 세지 않음
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src, note) select 'SEOCHO', 'main-T01-' || i, t - 1, t + 2, '가짜백하나', 'sheet', null from generate_series(1, 10) i;
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src, note) values ('SEOCHO', 'main-T02-1', t + 3, t + 4, '가짜백둘', 'ZZ-1000021', 'sheet', '늦은 도착'), ('SEOCHO', 'main-T02-2', t + 3, t + 4, '가짜백둘', 'ZZ-1000021', 'sheet', null), ('SEOCHO', 'main-T02-3', t + 8, t + 9, '가짜백셋', null, 'sheet', null), ('SEOCHO', 'main-T02-4', t - 5, t, '가짜백넷', null, 'sheet', null);
  update public.guest_info set co_at = now() where room_id = 'main-T02-4';
  perform public.gsheet_apply_resv(jsonb_build_object('hold', true, 'days', '{}'::jsonb, 'n', 1, 'at', (extract(epoch from now()) * 1000)::bigint, 'file', '{}'::jsonb, 'stayIndex', jsonb_build_object('rooms', jsonb_build_object(
    'main-T01-1', jsonb_build_array(jsonb_build_array(t - 1, t + 2)), 'main-T01-2', jsonb_build_array(jsonb_build_array(t - 1, t + 2, 1)), 'main-T02-2', jsonb_build_array(jsonb_build_array(t + 3, t + 4)), 'main-T00-2', jsonb_build_array(jsonb_build_array(t - 1, t + 2))))));
  perform pg_temp.who(fo); r := pg_temp.try('select public.gsheet_resv_confirm()'); execute 'reset role';
  ok := r = 'ok' and (select count(*) from public.guest_info where room_id like 'main-T01-%' and gone_at is not null) = 9 and (select gone_at is null from public.guest_info where room_id = 'main-T01-1')
    and not exists (select 1 from public.guest_info where room_id = 'main-T02-1') and (select note = '늦은 도착' and gone_at is null from public.guest_info where room_id = 'main-T02-2')
    and (select count(*) from public.guest_info where room_id in ('main-T02-3', 'main-T02-4', 'main-T00-2') and gone_at is null) = 3 and exists (select 1 from public.guest_view_log where uid = fo and act = 'import');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 확인 반영 뒤 사라진 예약 표시 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 16 알림: 알림 회사 주소만 등록 · 끈 계정에는 보내지 않음
  perform pg_temp.who(hk); r := '';
  foreach k in array array['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/Qa', 'https://sg2p.notify.windows.com/w/?token=a'] loop
    r := r || left(pg_temp.try(format('select public.push_subscribe(%L, %L, %L)', k, rpad('B', 87, 'A'), rpad('A', 22, 'A'))), 5); end loop;
  foreach k in array array['https://example.com/a', 'https://fcm.googleapis.com.example.com/a', 'https://example.com/fcm.googleapis.com/', 'https://a@example.com/push.apple.com/', 'https://xpush.apple.com/a'] loop
    r := r || left(pg_temp.try(format('select public.push_subscribe(%L, %L, %L)', k, rpad('B', 87, 'A'), rpad('A', 22, 'A'))), 5); end loop;
  execute 'reset role'; ok := r = 'okokokok' || repeat('22023', 5) and (select count(*) from public.push_targets('SEOCHO', array[hk])) = 4; update public.profiles set active = false where user_id = hk; ok := ok and (select count(*) from public.push_targets('SEOCHO', array[hk])) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 16 알림 주소 · 끈 계정 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  raise exception E'0100 시험 결과(되돌림): 통과 % / 실패 %\n%', n, f, out;
end $t$;
