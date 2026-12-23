-- 0035 웹 푸시 — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0035-web-push-local-test.sql)
-- 가짜 계정 · 가짜 구독 주소로 허용/거절을 보고, 끝에서 일부러 오류를 내어 모두 되돌린다.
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
declare out text := ''; fails int := 0; npass int := 0; j jsonb; n int; lid bigint; sid bigint; dFO uuid; dHK uuid;
  fo uuid; hk uuid; pin uuid; E1 text := 'https://fcm.googleapis.com/fcm/send/a1'; E2 text := 'https://fcm.googleapis.com/fcm/send/b1';
  K text := repeat('B', 87); A text := repeat('a', 22);

begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  fo := gen_random_uuid(); hk := gen_random_uuid(); pin := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, hk, pin]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, false), (hk, 't.hk', 't.hk@x', '시험키핑', dHK, 'staff', false, false);
  update public.profiles set active = true where user_id in (fo, hk);

  -- 1) 개인 계정 구독 저장
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.push_subscribe(%L, %L, %L, %L)', E1, K, A, '시험 안드로이드'));
  if j ? '_ok' and (j ->> 'on')::int = 1 then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 1 개인 구독: ' || j::text; end if;
  -- 2) 같은 주소 다시 → 1개 그대로
  j := pg_temp.tryj(format('select public.push_subscribe(%L, %L, %L, %L)', E1, K, A, '시험 안드로이드'));
  if (j ->> 'on')::int = 1 then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 2 다시 저장: ' || j::text; end if;
  -- 3) 표 직접 읽기 막힘
  begin perform count(*) from public.push_subs; fails := fails + 1; out := out || E'\n실패 3 표 직접 읽기가 됨';
  exception when insufficient_privilege then npass := npass + 1; end;
  -- 4) 내 기기 목록에 키 · 주소 없음
  j := public.push_my_subs();
  if jsonb_array_length(j -> 'subs') = 1 and not (j::text like '%push.example%') then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 4 내 목록: ' || j::text; end if;
  -- 5) 서버용 함수는 직원이 못 부름
  j := pg_temp.tryj(format('select to_jsonb(count(*)) from public.push_targets(%L, array[%L]::uuid[])', 'SEOCHO', fo));
  if j ? '_err' then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 5 push_targets 직원 허용됨'; end if;
  -- 6) 공용 PIN(legacy) 계정 거절 — legacy가 꺼져 있으면 ops_actor null = 로그인 필요로 거절
  perform pg_temp.who(pin, '{"dept":"FO"}'::jsonb);
  j := pg_temp.tryj(format('select public.push_subscribe(%L, %L, %L)', E2, K, A));
  if j ? '_err' then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 6 공용 계정 허용됨'; end if;
  -- 7) 남의 구독 끄기 안 됨
  perform pg_temp.who(hk);
  perform public.push_unsubscribe(E1);
  execute 'reset role';
  select count(*) into n from public.push_subs where endpoint = E1 and off_at is null;
  if n = 1 then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 7 남의 구독이 꺼짐'; end if;
  -- 8) 서버(service_role): 대상 → 기록 시작 · 410이면 구독 끔
  select id into sid from public.push_subs where endpoint = E1;
  execute 'set local role service_role';
  select count(*) into n from public.push_targets('SEOCHO', array[fo]);
  if n = 1 then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 8 대상 ' || n; end if;
  lid := public.push_log_start('SEOCHO', fo, sid, 'test', null, '알림 시험');
  perform public.push_log_done(lid, 'sent', 201);
  execute 'reset role';
  if (select last_ok_at is not null from public.push_subs where endpoint = E1) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 9 성공 기록'; end if;
  -- 10) 연 기록: 본인만
  perform pg_temp.who(hk); perform public.push_opened(lid); execute 'reset role';
  if (select opened_at is null from public.push_log where id = lid) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 10 남이 연 기록'; end if;
  perform pg_temp.who(fo); perform public.push_opened(lid); execute 'reset role';
  if (select opened_at is not null from public.push_log where id = lid) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 11 본인 연 기록'; end if;
  -- 12) 410 → 구독 끔
  execute 'set local role service_role';
  lid := public.push_log_start('SEOCHO', fo, sid, 'test', null, '알림 시험');
  perform public.push_log_done(lid, 'gone', 410);
  execute 'reset role';
  if (select off_why = 'gone' from public.push_subs where endpoint = E1) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 12 410 끔'; end if;
  -- 13) 다시 구독하면 켜짐
  perform pg_temp.who(fo);
  perform public.push_subscribe(E1, K, A, '시험 안드로이드');
  execute 'reset role';
  if (select off_at is null and fail_n = 0 from public.push_subs where endpoint = E1) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 13 다시 켬'; end if;
  -- 14) 11번째 기기 → 가장 오래된 것 꺼짐
  perform pg_temp.who(fo);
  for n in 2..11 loop perform public.push_subscribe('https://fcm.googleapis.com/fcm/send/x' || n, K, A, 'x'); end loop;
  execute 'reset role';
  select count(*) into n from public.push_subs where uid = fo and off_at is null;
  if n = 10 then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 14 기기 수 ' || n; end if;
  -- 15) 자동 삭제 함수
  update public.push_log set at = now() - interval '91 days' where uid = fo;
  perform private.push_purge();
  if not exists (select 1 from public.push_log where uid = fo) then npass := npass + 1; else fails := fails + 1; out := out || E'\n실패 15 90일 삭제'; end if;

  raise exception '0035 웹 푸시 로컬 시험: 통과 % · 실패 % % (끝 — 되돌림)', npass, fails, out;
end $t$;
