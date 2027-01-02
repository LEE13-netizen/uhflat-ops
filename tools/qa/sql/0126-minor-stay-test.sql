-- 0126 미성년 투숙 등록(대표 결정 641) — 로컬 PostgreSQL 전용. 지어낸 계정 · 예약. 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.q(u uuid, sql text) returns text language plpgsql as $w$
declare r text; begin perform pg_temp.who(u); begin execute sql into r; r := coalesce(r, 'null'); exception when others then r := 'ERR ' || sqlstate || ' ' || sqlerrm; end; perform pg_temp.who(null); return r; end $w$;
do $t$
declare t date := (now() at time zone 'Asia/Seoul')::date; u uuid; a jsonb := '{}'; r record; out text := ''; np int := 0; nf int := 0; fo uuid; fo2 uuid; own uuid; s text; s2 text; k text;
  act text := 'select public.minor_act(%L, %L::date, %L, %L)'; g text := 'select public.minor_get(%L, %L::date)';
begin
  create temp table t (id text, ok boolean, got text) on commit drop;
  for r in select * from (values ('fo','FO','staff'),('fo2','FO','staff'),('head','FO','dept_admin'),('mg','MG','staff'),('own','MG','super_admin'),('hk','HK','dept_admin'),('fm','FM','staff'),('off','FO','staff'),('nop','FO','staff'),('oth','FO','staff')) v(k, d, ro) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active)
      values (u, 'SEOCHO', 't126.' || r.k, 't126.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.d and branch_id = 'SEOCHO'), r.ro::public.staff_role, false, true);
    a := a || jsonb_build_object(r.k, u);
    if r.k <> 'nop' then perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform pg_temp.who(null); end if;
  end loop;
  update public.profiles set active = false where user_id = (a ->> 'off')::uuid;
  insert into public.branches (id, name) values ('T126', '시험지점') on conflict do nothing; update public.profiles set branch_id = 'T126' where user_id = (a ->> 'oth')::uuid;
  fo := (a ->> 'fo')::uuid; fo2 := (a ->> 'fo2')::uuid; own := (a ->> 'own')::uuid;
  insert into public.ops_docs (col, id, data) values ('property', 'main', '{"rooms":{}}') on conflict (col, id) do nothing;
  update public.ops_docs set data = jsonb_set(data, '{rooms}', '{"main-9601":{},"main-9602":{},"main-9603":{},"main-9604":{}}') where col = 'property' and id = 'main';
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values
    ('SEOCHO', 'main-9601', t, t + 2, '가짜일', 'ZZ-1260001', 'sheet'), ('SEOCHO', 'main-9602', t, t + 2, '가짜일', 'ZZ-1260001', 'sheet'), ('SEOCHO', 'main-9603', t, t + 1, '가짜삼', null, 'sheet');

  s := ''; foreach k in array array['fo','head','mg','own','hk','fm','off','nop'] loop s := s || k || '=' || left(pg_temp.q((a ->> k)::uuid, format(g, 'main-9601', t)), 9) || ' '; end loop;
  insert into t values ('01 볼 사람 = 프론트 · 관리 · OWNER(키핑 · 시설 · 비활성 · 서약 전 거절)', s ~ '^fo=\{"on": fa head=\{"on": fa mg=\{"on": fa own=\{"on": fa hk=ERR 42501 fm=ERR 42501 off=ERR 42501 nop=ERR 42501 $', s);
  s := pg_temp.q((a ->> 'hk')::uuid, format(act, 'main-9601', t, 'reg', null)) || pg_temp.q((a ->> 'hk')::uuid, 'select public.minor_form()') || pg_temp.q((a ->> 'fm')::uuid, format(act, 'main-9601', t, 'sent', 'ko'));
  insert into t values ('01 키핑 · 시설은 등록 · 파일 · 보냄도 거절', s ~ 'ERR 42501.*ERR 42501.*ERR 42501', s);
  s := pg_temp.q(fo, 'select count(*) from private.minor_stay') || pg_temp.q(fo, 'select count(*) from private.minor_form');
  insert into t values ('01 표를 직접 읽지 못함 · 로그인 전에는 함수도 없음', s ~ 'ERR 42501.*ERR 42501' and not has_function_privilege('anon', 'public.minor_get(text,date)', 'execute') and not has_function_privilege('anon', 'public.minor_act(text,date,text,text)', 'execute') and not has_function_privilege('anon', 'public.minor_form()', 'execute') and not has_function_privilege('authenticated', 'private.minor_purge()', 'execute'), s);
  create or replace function private.legacy_on() returns boolean language sql stable security definer set search_path = '' as 'select true';
  u := gen_random_uuid(); insert into auth.users (id) values (u); perform pg_temp.who(u); perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated', 'app_metadata', jsonb_build_object('dept', 'FO'))::text, true);
  s := private.ops_actor() ->> 'kind'; begin perform public.minor_get('main-9601', t); s2 := '열림'; exception when others then s2 := sqlstate; end; perform pg_temp.who(null);
  insert into t values ('01 프론트 공용 PIN 계정 거절', s = 'legacy' and s2 = '42501', s || ' ' || s2);

  s := pg_temp.q(fo, format(act, 'main-9601', t, 'sent', 'ko')); insert into t values ('02 등록 전에는 보냄을 적을 수 없음', s ~ '^ERR 22023', s);
  s := pg_temp.q(fo, format(act, 'main-9601', t, 'reg', null)); s2 := pg_temp.q(fo2, format(act, 'main-9601', t, 'reg', null));
  insert into t values ('02 등록 · 두 사람이 눌러도 한 줄(처음 사람)', s ~ '"on": true' and s2 ~ '시험fo"' and (select count(*) from private.minor_stay) = 1, s2);
  insert into t values ('02 돌려주는 값에 손님 이름 · 예약번호 없음', s !~ 'ZZ-|가짜', s);
  s := pg_temp.q(fo2, format(g, 'main-9602', t)); insert into t values ('03 예약 하나로 방 둘: 다른 방에는 안 붙음', s = '{"on": false}', s);
  s := pg_temp.q(fo2, format(act, 'main-9601', t, 'sent', 'en')); insert into t values ('04 안내 보냄: 누가 · 언어', s ~ '"lang": "en"' and s ~ '"sentBy": "시험fo2"' and s ~ '"by": "시험fo"', s);
  s := pg_temp.q(fo2, format(act, 'main-9601', t, 'sent', 'xx')) || pg_temp.q(fo, format(act, 'main-0000', t, 'reg', null)) || pg_temp.q(fo, format(act, 'main-9601', t + 999, 'reg', null)) || pg_temp.q(fo, format(act, 'main-9601', t, 'zap', null));
  insert into t values ('04 이상한 언어 · 없는 방 · 먼 날짜 · 모르는 동작 거절', (length(s) - length(replace(s, 'ERR 22023', ''))) / 9 = 4, s);
  s := pg_temp.q((a ->> 'oth')::uuid, format(g, 'main-9601', t)); insert into t values ('05 다른 지점에는 안 보임', s = '{"on": false}', s);

  -- 룸체인지: 9601 숙박이 내일 끝나고 같은 예약이 9604에서 이어짐
  update public.guest_info set plan_out = t + 1 where room_id = 'main-9601'; insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src) values ('SEOCHO', 'main-9604', t + 1, t + 3, '가짜일', 'ZZ-1260001', 'sheet');
  s := pg_temp.q(fo, format(g, 'main-9604', t + 1)); insert into t values ('06 방을 옮기면 등록이 따라감', s ~ '"on": true', s);
  update public.guest_info set res_no = 'ZZ-1260009', name = '가짜새' where room_id = 'main-9601';
  s := pg_temp.q(fo, format(g, 'main-9601', t)); insert into t values ('06 같은 방 · 같은 날 손님이 바뀌면 안 붙음', s = '{"on": false}', s);
  update public.guest_info set res_no = 'ZZ-1260001' where room_id = 'main-9601';
  s := pg_temp.q(fo, format(act, 'main-9603', t, 'reg', null)); update public.guest_info set res_no = 'ZZ-1260003' where room_id = 'main-9603'; s2 := pg_temp.q(fo, format(g, 'main-9603', t));
  insert into t values ('06 예약번호 없이 등록해도 같은 방 · 입실일이면 보임', s2 ~ '"on": true', s2);

  s := pg_temp.q(fo2, format(act, 'main-9601', t, 'off', null)); insert into t values ('07 남의 등록은 취소 못 함(이름을 알려 줌)', s ~ '^ERR 42501.*시험fo님', s);
  s := pg_temp.q((a ->> 'head')::uuid, format(act, 'main-9601', t, 'off', null)); s2 := pg_temp.q(fo, format(act, 'main-9601', t, 'reg', null));
  insert into t values ('07 부서장은 취소 · 다시 등록하면 보냄 기록은 처음부터', s = '{"on": false}' and s2 ~ '"on": true' and s2 ~ '"sentAt": null', s || s2);
  s := pg_temp.q(fo, format(act, 'main-9601', t, 'off', null)); insert into t values ('07 본인은 취소', s = '{"on": false}', s);

  s := pg_temp.q(fo, 'select public.minor_form()'); s2 := pg_temp.q((a ->> 'head')::uuid, format('select public.minor_form_put(%L, %L, %L)', 'a.png', 'image/png', repeat('QUJD', 9)));
  insert into t values ('08 파일이 없으면 빈 값 · 부서장도 바꾸지 못함', s = 'null' and s2 ~ '^ERR 42501', s || s2);
  s := pg_temp.q(own, format('select public.minor_form_put(%L, %L, %L)', '동의서.png', 'image/png', repeat('QUJD', 9))); s2 := pg_temp.q(fo, 'select public.minor_form()');
  insert into t values ('08 대표가 넣으면 프론트가 받음', s ~ '동의서.png' and s2 ~ 'QUJDQUJD', s2);
  s := pg_temp.q(own, format('select public.minor_form_put(%L, %L, %L)', 'a.html', 'text/html', repeat('QUJD', 9))) || pg_temp.q(own, format('select public.minor_form_put(%L, %L, %L)', 'a.png', 'image/png', '<script>alert(1)</script>'));
  insert into t values ('08 다른 종류 · 이상한 글자는 거절', s ~ 'ERR 23514.*ERR 23514', s);
  select string_agg(label || ':' || actor_name, ' / ' order by at, label) into s from private.biz_audit where tbl = 'minor';
  insert into t values ('09 감사 기록: 호수 · 동작 · 사람만', s ~ '9601호 미성년 손님 등록:시험fo' and s ~ '9601호 미성년 안내 보냄:시험fo2' and s ~ '등록 취소:시험head' and s ~ '동의서 파일 바꿈:시험own' and not exists (select 1 from private.biz_audit where tbl = 'minor' and (after::text || coalesce(before::text, '') || label) ~ 'ZZ-|가짜|QUJD'), s);
  update private.minor_stay set reg_at = now() - interval '13 months', off_at = case when off_at is null then null else now() - interval '2 months' end;
  s := private.minor_purge()::text; delete from public.guest_info where room_id = 'main-9603'; s2 := private.minor_purge()::text; update private.minor_stay set off_at = now() - interval '13 months' where off_at is not null;
  k := private.minor_purge()::text;
  insert into t values ('10 손님 정보가 있는 동안 남고, 지워지면 함께 · 취소한 것은 1년 뒤', s = '0' and s2 = '1' and k = '2' and (select count(*) from private.minor_stay) = 0, s || ' ' || s2 || ' ' || k);

  for r in select * from t order by id loop if r.ok then np := np + 1; out := out || E'\n[PASS] ' || r.id; else nf := nf + 1; out := out || E'\n[FAIL] ' || r.id || ' — ' || coalesce(r.got, 'null'); end if; end loop;
  raise exception E'%\n통과 % · 실패 % (모두 되돌림)', out, np, nf;
end $t$;
