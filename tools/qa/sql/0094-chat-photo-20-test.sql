-- 0094 업무 채팅 사진 20장 시험 — 시험 DB(uhc-ops-staging), 0077 · 0094 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다(storage.objects 줄만 넣었다가 되돌림, 실제 파일 없음)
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
  fo uuid; hk uuid; own uuid; dFO uuid; dHK uuid; pv int; i int; BR text := 'SEOCHO'; TD text := 'szt94taskdone1';
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = BR;
  select id into dFO from public.departments where code = 'FO' and branch_id = BR;
  pv := private.pledge_cur();
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into own from public.profiles where login_id = 'boss.test';
  update public.profiles set role = 'super_admin', active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  hk := gen_random_uuid(); insert into auth.users (id) values (hk);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin) values (hk, 't94.hk', 't94.hk@x.invalid', '시험메이드', dHK, 'staff', false);
  if not exists (select 1 from public.staff_pledges where user_id = fo and version >= pv) then perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, fo, pv, 'ko'); end if;
  perform pg_temp.who(fo);
  mid := (public.chat_send('1405 사진 20장', 'cid-0094-0001') ->> 'id')::bigint;
  perform pg_temp.who(null);

  -- 1 경로 꼴: 1 · 9 · 10 · 19 · 20 됨, 0 · 01 · 21 · 99 · 100 거절(지점 맞음)
  perform pg_temp.who(fo);
  s := '';
  foreach n in array array[1, 9, 10, 19, 20] loop s := s || private.chat_photo_mine(BR || '/c/' || mid || '-' || n || '.jpg')::text || ','; end loop;
  s := s || private.chat_photo_mine(BR || '/c/' || mid || '-0.jpg')::text || ',' || private.chat_photo_mine(BR || '/c/' || mid || '-01.jpg')::text || ','
         || private.chat_photo_mine(BR || '/c/' || mid || '-21.jpg')::text || ',' || private.chat_photo_mine(BR || '/c/' || mid || '-99.jpg')::text || ','
         || private.chat_photo_mine(BR || '/c/' || mid || '-100.jpg')::text || ',' || coalesce(private.chat_photo_msg(BR || '/c/' || mid || '-20.jpg') = mid, false)::text
         || ',' || (private.chat_photo_msg(BR || '/c/' || mid || '-21.jpg') is null)::text;
  ok := s = 'true,true,true,true,true,false,false,false,false,false,true,true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 경로 꼴 1~20만 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 올리기(정책): 쓴 사람 1~20번 됨 · 21번 거절
  perform set_config('storage.operation', 'storage.object.upload', true);
  n := 0;
  for i in 1..20 loop
    if pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-' || i || '.jpg', fo)) = 'ok' then n := n + 1; end if;
  end loop;
  s := n::text || '|' || pg_temp.tryn(format($q$insert into storage.objects (bucket_id, name, owner_id) values ('work-photos', %L, %L) returning 'ok'$q$, BR || '/c/' || mid || '-21.jpg', fo));
  ok := s like '20|ERR %';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 올리기: 1~20 됨 · 21 거절 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 글에 붙이기: 20장 = 번호 순(1, 2, … 10 …) · 21개 보내면 23514 · 1장만
  s := pg_temp.tryn(format($q$select array_to_string(public.chat_photo_set(%s, (select array_agg(%L || g || '.jpg' order by g desc) from generate_series(1, 20) g)), ',')$q$, mid, BR || '/c/' || mid || '-'));
  ok := s = (select string_agg(BR || '/c/' || mid || '-' || g || '.jpg', ',' order by g) from generate_series(1, 20) g);
  j := to_jsonb(s);
  s := pg_temp.tryn(format($q$select array_to_string(public.chat_photo_set(%s, (select array_agg(%L || g || '.jpg') from generate_series(1, 21) g)), ',')$q$, mid, BR || '/c/' || mid || '-'));
  ok := ok and s = 'ERR 23514';
  s := s || '|' || pg_temp.tryn(format($q$select array_to_string(public.chat_photo_set(%s, array[%L]), ',')$q$, mid, BR || '/c/' || mid || '-1.jpg'));
  ok := ok and s like 'ERR 23514|' || BR || '/c/' || mid || '-1.jpg';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 붙이기: 20장 번호 순 · 21개 거절 · 1장 — ' || left(j #>> '{}', 60) || '… / ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 읽기: 키핑 20장 다 보임(받기) · 서명은 그대로 0
  perform set_config('storage.operation', 'storage.object.get_authenticated', true);
  perform pg_temp.who(hk); select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like BR || '/c/' || mid || '-%';
  s := n::text;
  perform set_config('storage.operation', 'storage.object.sign', true);
  select count(*) into n from storage.objects where bucket_id = 'work-photos' and name like BR || '/c/' || mid || '-%';
  s := s || '|' || n;
  perform pg_temp.who(null);
  ok := s = '20|0';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 읽기: 키핑 20 · 서명 0 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
