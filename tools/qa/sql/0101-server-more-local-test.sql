-- 0101 — **로컬 PostgreSQL 전용**(auth.sessions 흉내를 만든다). 가짜 계정 · 가짜 값만 쓰고 끝에서 일부러 오류를 내어 모두 되돌린다.
create table if not exists auth.sessions (id uuid primary key, user_id uuid references auth.users(id) on delete cascade);
grant usage on schema auth to service_role;
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ declare r text; begin execute q into r; return 'ok ' || coalesce(r, ''); exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create or replace function pg_temp.svc(room text, p jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room, 'propertyId', 'SEOCHO') || p
    || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; ok boolean; r text; r2 text; j jsonb; x bigint; c0 int; c1 int; t date := (now() at time zone 'Asia/Seoul')::date; i int := 0; rec record;
  own uuid := gen_random_uuid(); fo uuid := gen_random_uuid(); hk uuid := gen_random_uuid(); hkl uuid := gen_random_uuid(); hkh uuid := gen_random_uuid(); hm uuid := gen_random_uuid();
  dn jsonb := '{"done":{"at":1,"by":"시험"}}'; cl jsonb := '{"cleaned":{"at":1,"by":"시험"}}'; lines jsonb := '[{"item":"large","qty":10},{"item":"small","qty":5}]';
begin
  insert into auth.users (id) select unnest(array[own, fo, hk, hkl, hkh, hm]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, title)
    select v.u, v.l, v.l || '@x', v.l, dp.id, v.r::public.staff_role, v.ld, false, v.ti from (values (own, 't.own', 'FO', 'super_admin', false, ''), (fo, 't.fo', 'FO', 'staff', false, ''),
      (hk, 't.hka', 'HK', 'staff', false, ''), (hkl, 't.hkl', 'HK', 'staff', true, ''), (hkh, 't.hkh', 'HK', 'dept_admin', false, ''), (hm, 't.hm', 'HK', 'staff', false, '하우스맨')) v(u, l, c, r, ld, ti)
      join public.departments dp on dp.code = v.c and dp.branch_id = 'SEOCHO';
  update public.profiles set active = true where user_id in (own, fo, hk, hkl, hkh, hm);
  -- 방: 9701~ 퇴실 · 상태별
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-16', jsonb_build_object('date', '2030-01-16',
    'assign', (select jsonb_object_agg('main-97' || lpad(g::text, 2, '0'), 't.hka') from generate_series(1, 20) g),
    'rooms', '{"main-9701":{"stay":"퇴실"},"main-9702":{"stay":"퇴실·입실"},"main-9703":{"stay":"연박"},"main-9704":{"stay":"퇴실"},"main-9705":{"stay":"퇴실"},"main-9706":{"stay":"연박"},"main-9710":{"stay":"퇴실"},"main-9711":{"stay":"퇴실"},"main-9712":{"stay":"퇴실"},"main-9713":{"stay":"퇴실"},"main-9714":{"stay":"퇴실"},"main-9715":{"stay":"퇴실"}}'::jsonb,
    'cleanSheet', '{"main-9702":"객실청소","main-9703":"재실청소","main-9704":"재실청소","main-9706":"객실청소","main-9707":"객실청소"}'::jsonb))
    on conflict (col, id) do update set data = excluded.data;

  -- 1 퇴실 방: 룸메이드는 청소 끝까지, 입실 가능은 거절 · 부서장 · 하우스맨 · 책임자 · 프론트 · OWNER는 됨
  perform pg_temp.who(hk); r := pg_temp.svc('main-9701', cl) || ' · ' || pg_temp.svc('main-9701', dn) || ' · ' || pg_temp.svc('main-9702', dn) || ' · ' || pg_temp.svc('main-9707', dn);
  ok := r like 'ok · 42501 9701호 입실 가능은%· 42501%· 42501%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 룸메이드 퇴실 방 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  r := ''; for rec in select * from (values (hkh, 'main-9710'), (hm, 'main-9711'), (hkl, 'main-9712'), (fo, 'main-9713'), (own, 'main-9714')) v(u, rm) loop perform pg_temp.who(rec.u); r := r || pg_temp.svc(rec.rm, cl || dn) || ' '; end loop;
  ok := r = 'ok ok ok ok ok '; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 부서장 · 하우스맨 · 책임자 · 프론트 · OWNER — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 3 재실 · 애매한 방은 막지 않음: 연박 / 예약표 퇴실인데 청소표 재실 / 연장 / 예약표 연박인데 청소표 객실청소 / 자료 없음
  perform pg_temp.who(fo); r := pg_temp.svc('main-9705', '{"ext":{"at":1,"by":"시험"}}'); perform pg_temp.who(hk);
  r := r || ' ' || pg_temp.svc('main-9703', dn) || ' ' || pg_temp.svc('main-9704', dn) || ' ' || pg_temp.svc('main-9705', dn) || ' ' || pg_temp.svc('main-9706', dn) || ' ' || pg_temp.svc('main-9708', dn);
  ok := r = 'ok ok ok ok ok ok'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 재실 · 애매한 방은 그대로 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 4 이미 입실 가능인 방을 룸메이드가 고치기(더티룸 표시) · 다른 칸은 그대로 됨
  perform pg_temp.who(hkh); perform pg_temp.svc('main-9715', cl || dn); perform pg_temp.who(hk);
  r := pg_temp.svc('main-9715', '{"done":{"at":1,"by":"시험","dirty":true}}') || ' ' || pg_temp.svc('main-9715', '{"lnAdd":[{"at":2}]}') || ' ' || pg_temp.svc('main-9715', '{"done":null}') || ' ' || left(pg_temp.svc('main-9715', dn), 5);
  ok := r = 'ok ok ok 42501'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 고치기 · 지우기는 됨, 다시 넣기는 거절 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 5 재고: 같은 번호 두 번 = 한 번만 · 처음 결과
  perform pg_temp.who(hkh); select count(*) into c0 from public.stock_moves;
  j := public.stock_put('count', 'main', lines, 'req-0000-1'); r := (j ->> 'n'); j := public.stock_put('count', 'main', jsonb_set(lines, '{0,calc}', '7'), 'req-0000-1') || jsonb_build_object('a', j -> 'ids');
  select count(*) into c1 from public.stock_moves; ok := c1 - c0 = 2 and j -> 'ids' = j -> 'a' and (j ->> 'dup')::boolean and r = '2';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 같은 번호 다시 = 줄 ' || (c1 - c0) || ' · 처음 결과' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 6 번호 없음(옛 화면) = 예전 그대로 두 번 · 다른 번호 = 따로 · 같은 번호 다른 내용 = 거절 · 이상한 번호 = 거절
  perform public.stock_put('in', 'main', lines); perform public.stock_put('in', 'main', lines); perform public.stock_put('in', 'main', lines, 'req-0000-2'); select count(*) into c0 from public.stock_moves;
  r := pg_temp.try(format('select public.stock_put(''in'', ''main'', %L, ''req-0000-2'')', '[{"item":"large","qty":11}]')); r2 := pg_temp.try(format('select public.stock_put(''in'', ''main'', %L, ''x'')', lines));
  ok := c0 - c1 = 6 and r like '22023%' and r2 like '22023%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 옛 화면 · 다른 번호 · 다른 내용 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 7 실패한 저장은 번호를 쓰지 않은 것 → 고쳐서 같은 번호로 다시 됨
  r := pg_temp.try($q$select public.stock_put('in', 'main', '[{"item":"nope9","qty":1}]', 'req-0000-3')$q$); r2 := pg_temp.try(format('select public.stock_put(''in'', ''main'', %L, ''req-0000-3'')', lines));
  ok := r like '22023%' and r2 like 'ok%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 실패 뒤 같은 번호' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 8 고치기 · 취소도 같은 번호면 한 번 · 권한 · 번호 표는 직원이 못 봄
  select max(id) into x from public.stock_moves where kind = 'in'; select count(*) into c0 from public.stock_moves; perform public.stock_fix(x, 3, null, 'req-0000-4'); perform public.stock_fix(x, 3, null, 'req-0000-4');
  perform public.stock_fix(x, null, null, 'req-0000-5'); r := pg_temp.try(format('select public.stock_fix(%s, null, null, ''req-0000-5'')', x)); select count(*) into c1 from public.stock_moves; r2 := pg_temp.try(format('select public.stock_fix(%s, null)', x));
  ok := c1 - c0 = 2 and r like 'ok%dup%' and r2 like '23514%' and pg_temp.try('select count(*) from private.stock_req') like '42501%'; perform pg_temp.who(hk); ok := ok and pg_temp.try(format('select public.stock_put(''in'', ''main'', %L, ''req-0000-6'')', lines)) like '42501%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 고치기 · 취소 두 번 = 줄 ' || (c1 - c0) || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 9 로그인 끊기: 그 계정만 · 서버만
  execute 'reset role'; insert into auth.sessions (id, user_id) values (gen_random_uuid(), hk), (gen_random_uuid(), hk), (gen_random_uuid(), fo);
  perform pg_temp.who(own); r := pg_temp.try(format('select public.staff_sessions_end(%L)', hk)); execute 'reset role'; execute 'set local role service_role'; r2 := pg_temp.try(format('select public.staff_sessions_end(%L)', hk)); execute 'reset role';
  ok := r like '42501%' and r2 = 'ok 2' and (select count(*) from auth.sessions where user_id = hk) = 0 and (select count(*) from auth.sessions where user_id = fo) = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 로그인 끊기 — OWNER 직접 ' || left(r, 5) || ' · 서버 ' || r2 || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 10 [확인하고 반영]: 한 동을 통째로 못 읽었으면 그 동은 표시하지 않고 알림 · 읽은 동은 사라진 줄만 표시
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true);
  delete from public.guest_info;
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src) select 'SEOCHO', b || '-98' || lpad(g::text, 2, '0'), t - 1, t + 2, '가짜' || g, 'sheet' from unnest(array['main', 'annex']) b, generate_series(1, 8) g;
  insert into public.sync_state (source) values ('resv') on conflict do nothing;
  update public.sync_state set hold_at = now(), pending = jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint, 'n', 1, 'days', '{}'::jsonb, 'stayIndex', jsonb_build_object('rooms',
     (select jsonb_object_agg('main-98' || lpad(g::text, 2, '0'), jsonb_build_array(jsonb_build_array(t - 1, t + 2))) from generate_series(1, 6) g))) where source = 'resv';
  perform pg_temp.who(fo); begin j := public.gsheet_resv_confirm(); exception when others then j := jsonb_build_object('err', sqlerrm); end; execute 'reset role';
  select count(*) filter (where room_id like 'main%'), count(*) filter (where room_id like 'annex%') into c0, c1 from public.guest_info where gone_at is not null;
  ok := c0 = 2 and c1 = 0 and j -> 'skipB' = '["annex"]' and j ->> 'note' like '신관은 읽은 예약이 없어%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 신관을 못 읽음: 본관 표시 ' || c0 || ' · 신관 표시 ' || c1 || ' — ' || left(j::text, 160) || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  -- 11 두 동 모두 읽었으면 예전 그대로(건너뜀 없음)
  update public.guest_info set gone_at = null; update public.sync_state set hold_at = now(), pending = jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint, 'n', 1, 'days', '{}'::jsonb, 'stayIndex', jsonb_build_object('rooms', jsonb_build_object('main-9801', jsonb_build_array(jsonb_build_array(t - 1, t + 2)), 'annex-9801', jsonb_build_array(jsonb_build_array(t - 1, t + 2))))) where source = 'resv';
  perform pg_temp.who(fo); j := public.gsheet_resv_confirm(); execute 'reset role'; select count(*) into c0 from public.guest_info where gone_at is not null;
  ok := c0 = 14 and not j ? 'skipB'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 두 동 모두 읽음: 표시 ' || c0 || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  raise exception E'\n%\n결과: 통과 % · 실패 %(모두 되돌림)', out, n, f;
end $t$;
