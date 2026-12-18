-- 0077 업무 채팅 사진 시험 — 시험 DB(uhc-ops-staging), 0077 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다(storage.objects 줄만 넣었다가 되돌림, 실제 파일 없음)
-- Storage 서버가 하는 일을 SQL로 흉내 낸다(0049 시험과 같은 방식): 로그인 = request.jwt.claims + role authenticated, 작업 종류 = storage.operation
-- 계정: fo01(글 쓴 사람) · boss.test(OWNER) + 이 묶음 안에서만 만드는 가짜 키핑 일반 직원
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.tryn(q text) returns text language plpgsql as $w$
declare v text;
begin execute q into v; return coalesce(v, 'null'); exception when others then return 'ERR ' || sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; s text; n int; mid bigint; old bigint; j jsonb;
  fo uuid; hk uuid; own uuid; dFO uuid; dHK uuid; pv int; BR text := 'SEOCHO'; TD text := 'szt77taskdone1';
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = BR;
  select id into dFO from public.departments where code = 'FO' and branch_id = BR;
  pv := private.pledge_cur();
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into own from public.profiles where login_id = 'boss.test';
  update public.profiles set role = 'super_admin', active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  hk := gen_random_uuid(); insert into auth.users (id) values (hk);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin) values (hk, 't77.hk', 't77.hk@x.invalid', '시험메이드', dHK, 'staff', false);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= pv) then perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, fo, pv, 'ko'); end if;
  perform pg_temp.who(fo);
  mid := (public.chat_send('1405 세면대 사진', 'cid-0077-0001') ->> 'id')::bigint;
  old := (public.chat_send('예전 글', 'cid-0077-0002') ->> 'id')::bigint;
  perform pg_temp.who(null);
  update public.chat_msgs set at = now() - interval '2 hours' where id = old;
  insert into public.ops_docs (col, id, data, branch_id) values ('tasks', TD, jsonb_build_object('title', 'zt', 'status', '완료 대기', 'toDept', 'FM', 'fromDept', 'FO'), BR);

  -- 1 올리기: 쓴 사람 1~5번 됨 · 6번 · 남(키핑) · 1시간 지난 글 · 이름 모양 다름 거절
  perform set_config('storage.operation', 'storage.object.upload', true);
  perform pg_temp.who(fo);
  s := pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-1.jpg', fo))
    || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-5.jpg', fo))
    || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-6.jpg', fo))
    || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || old || '-1.jpg', fo))
    || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/x' || mid || '-1.jpg', fo));
  perform pg_temp.who(hk);
  s := s || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-2.jpg', hk));
  -- 0049 업무 사진 올리기는 그대로(채팅 정책이 다른 경로에서 오류 내지 않음)
  perform pg_temp.who(fo);
  s := s || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/t/' || TD || '-1.jpg', fo));
  perform pg_temp.who(null);
  ok := s = 'ok|ok|ERR 42501|ERR 42501|ERR 42501|ERR 42501|ok';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 올리기: 쓴 사람 1~5 · 6번 · 1시간 지난 글 · 이름 모양 · 남 거절 · 업무 사진 그대로 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 글에 붙이기: 쓴 사람만 · 실제 있는 것만 · 다른 글 경로 버림
  perform pg_temp.who(hk); s := pg_temp.tryn(format($q$select array_to_string(public.chat_photo_set(%s, array[%L]), ',')$q$, mid, BR || '/c/' || mid || '-1.jpg'));
  perform pg_temp.who(fo); s := s || '|' || pg_temp.tryn(format($q$select array_to_string(public.chat_photo_set(%s, array[%L, %L, %L, %L]), ',')$q$, mid,
      BR || '/c/' || mid || '-1.jpg', BR || '/c/' || mid || '-5.jpg', BR || '/c/' || mid || '-3.jpg', BR || '/c/' || old || '-1.jpg'));
  perform pg_temp.who(null);
  ok := s = 'ERR 42501|' || BR || '/c/' || mid || '-1.jpg,' || BR || '/c/' || mid || '-5.jpg' and (select cardinality(photos) from public.chat_msgs where id = mid) = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 글에 붙이기: 쓴 사람만 · 있는 것만 · 다른 글 경로 버림 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 읽기: 같은 지점 직원(키핑 · 공용 PIN) 됨 · 서명 주소 0 · 로그인 안 함 0
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  perform pg_temp.who(hk); select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like BR || '/c/' || mid || '-%';
  s := n::text;
  perform pg_temp.who(gen_random_uuid(), '{"dept":"HK"}'); select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like BR || '/c/' || mid || '-%';
  s := s || '|' || n;
  perform set_config('storage.operation', 'storage.object.sign', true);
  perform pg_temp.who(hk); select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like BR || '/c/' || mid || '-%';
  s := s || '|' || n;
  perform pg_temp.who(null);
  ok := s = '2|2|0';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 읽기: 키핑 2 · 공용 PIN 2 · 서명 주소 0 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 지우기: 시험 DB는 표에서 직접 지우기를 막아(Storage API만) 지우기 정책의 판정 함수를 사람마다 본다 — 남(일반) 거절 · 쓴 사람 24시간 안 · OWNER 됨
  perform pg_temp.who(hk);  s := pg_temp.tryn(format($q$select private.work_photo_deleter(%L, now())::text$q$, fo::text));
  perform pg_temp.who(fo);  s := s || '|' || pg_temp.tryn(format($q$select private.work_photo_deleter(%L, now())::text$q$, fo::text));
  s := s || '|' || pg_temp.tryn(format($q$select private.work_photo_deleter(%L, now() - interval '2 days')::text$q$, fo::text));
  perform pg_temp.who(own); s := s || '|' || pg_temp.tryn(format($q$select private.work_photo_deleter(%L, now() - interval '2 days')::text$q$, fo::text));
  perform pg_temp.who(null);
  ok := s = 'false|true|false|true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 지우기 판정: 남 · 쓴 사람(24시간 안/뒤) · OWNER — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
