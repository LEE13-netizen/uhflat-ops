-- 0099 [확인하고 반영] 30분 기준 — 로컬 PostgreSQL(bash tools/qa/sql/local-pg.sh tools/qa/sql/0099-resv-confirm-test.sql) · 시험 DB 겸용
-- 시험 DB는 fo01(프론트) · hk.admin(키핑)을 쓰고, 로컬은 가짜 계정을 만든다. 끝에서 일부러 오류를 내어 모두 되돌린다. 운영 DB에서는 돌리지 않는다.
create or replace function pg_temp.who(u uuid) returns void language sql as $w$
  select set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true), set_config('request.jwt.claim.sub', coalesce(u::text, ''), true) $w$;
create or replace function pg_temp.hold(ago interval, has_at boolean default true) returns void language sql as $w$   -- 서버 함수가 큰 변화를 대기로 넣는 것과 같은 호출(객실 상태는 건드리지 않는 빈 날짜)
  select pg_temp.who(null);
  select public.gsheet_apply_resv(jsonb_build_object('hold', true, 'diff', '{"before":{"stay":9},"after":{"stay":1},"lost":0}'::jsonb, 'days', '{}'::jsonb,
    'stayIndex', '{"rooms":{}}'::jsonb, 'file', '{"id":"T99","name":"가짜 예약표","modified":"m"}'::jsonb, 'n', 3)
    || case when has_at then jsonb_build_object('at', (extract(epoch from now() - ago) * 1000)::bigint) else '{}'::jsonb end) $w$;
create or replace function pg_temp.conf(u uuid) returns text language plpgsql as $w$
begin perform pg_temp.who(u); perform public.gsheet_resv_confirm(); return 'ok'; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
do $t$
declare out text := ''; f int := 0; n int := 0; ok boolean; r text; fo uuid; hk uuid; h0 timestamptz;
begin
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hk from public.profiles where login_id = 'hk.admin';
  if fo is null then
    fo := gen_random_uuid(); hk := gen_random_uuid(); insert into auth.users (id) values (fo), (hk);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin)
      select v.u, v.l, v.l || '@x', v.l, d.id, 'staff', false, false from (values (fo, 't99.fo', 'FO'), (hk, 't99.hk', 'HK')) v(u, l, c)
        join public.departments d on d.code = v.c and d.branch_id = 'SEOCHO';
    update public.profiles set active = true where user_id in (fo, hk);
  end if;
  update public.sync_state set pending = null, hold_at = null, hold_diff = null where source = 'resv';

  -- 1 막 멈춘 대기: 키핑은 거절, 프론트는 반영
  perform pg_temp.hold('0 min'); r := pg_temp.conf(hk); ok := r like '42501%'; r := left(r, 5) || ' · ' || pg_temp.conf(fo);
  ok := ok and r like '% ok' and (select s.pending is null and s.hold_at is null from public.sync_state s where s.source = 'resv');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 새 대기: 키핑 거절 · 프론트 반영 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 2 다시 읽기가 멈춰 31분 지난 대기 → 거절, 대기 내용은 남음
  perform pg_temp.hold('31 min'); update public.sync_state set hold_at = now() - interval '31 min' where source = 'resv';
  r := pg_temp.conf(fo); ok := r like '22023%30분%' and (select s.pending is not null from public.sync_state s where s.source = 'resv');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 오래된 대기(다시 읽지 않음) → 거절 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 3 다시 읽음(여전히 큰 변화) → 처음 멈춘 시각은 그대로, 확인은 됨
  select s.hold_at into h0 from public.sync_state s where s.source = 'resv';
  perform pg_temp.hold('1 min');
  ok := (select s.hold_at = h0 from public.sync_state s where s.source = 'resv'); r := pg_temp.conf(fo); ok := ok and r = 'ok';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 31분 뒤 다시 읽음 → 확인됨 · 처음 멈춘 시각 그대로 — ' || r || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 4 다시 읽은 것도 31분이 지나면 다시 거절
  perform pg_temp.hold('31 min'); update public.sync_state set hold_at = now() - interval '3 hours' where source = 'resv'; r := pg_temp.conf(fo);
  ok := r like '22023%30분%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 다시 읽은 뒤 또 31분 → 거절' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 5 읽은 시각이 없는 대기는 처음 멈춘 시각으로(예전 그대로)
  perform pg_temp.hold('0 min', false); r := pg_temp.conf(fo); ok := r like '22023%30분%';
  update public.sync_state set hold_at = now() where source = 'resv'; ok := ok and pg_temp.conf(fo) = 'ok';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 읽은 시각 없음 → 멈춘 시각 기준' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 6 대기 없음
  r := pg_temp.conf(fo); ok := r like '22023%없습니다%'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 대기 없음 → 거절' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  raise exception E'0099 확인 시험 결과(되돌림): 통과 % / 실패 %\n%', n, f, out;
end $t$;
