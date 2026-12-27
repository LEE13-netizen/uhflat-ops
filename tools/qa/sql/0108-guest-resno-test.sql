-- 0108 시험(결정 534 · 536) — 가짜 손님만, 끝에서 일부러 오류를 내어 모두 되돌린다. 운영 DB에서는 돌리지 않는다
--   로컬: bash tools/qa/sql/local-pg.sh tools/qa/sql/0108-guest-resno-test.sql
do $l$ begin if exists (select 1 from pg_attribute where attrelid = 'public.guest_view_log'::regclass and attname = 'uid' and attnotnull) then alter table public.guest_view_log alter column uid drop not null; end if; end $l$;
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin execute 'reset role'; perform set_config('request.jwt.claims', case when u is null then '' else (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is null then '{}'::jsonb else jsonb_build_object('app_metadata', meta) end)::text end, true); perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.s(q text) returns jsonb language plpgsql as $w$ declare t date := (now() at time zone 'Asia/Seoul')::date; begin return public.guest_search(q, t - 300, t + 30, 'T108-S'); exception when others then return jsonb_build_object('err', sqlstate); end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; ok boolean; j jsonb; t date := (now() at time zone 'Asia/Seoul')::date; k text; u uuid; dd uuid; us jsonb := '{}'; want_del int; want_ph int; got_del int; got_ph int; bad int; i int; ts timestamptz;
begin
  foreach k in array array['FO', 'HK'] loop
    u := gen_random_uuid(); select id into dd from public.departments where code = k and branch_id = 'SEOCHO';
    insert into auth.users (id) values (u); us := us || jsonb_build_object(k, u);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't108.' || lower(k), 't108' || lower(k) || '@x', '시험' || k, dd, 'staff', false, false, true);
    perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform pg_temp.who(null);
  end loop;
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src, version) values ('SEOCHO', 'T108-S', t - 20, t - 18, '가짜전체', 'ZZ-1080001-LONG', 'upload', 1), ('SEOCHO', 'T108-S', t - 10, t - 9, '가짜없음', null, 'upload', 1);

  perform pg_temp.who((us ->> 'FO')::uuid); j := pg_temp.s('가짜전체'); perform pg_temp.who(null);
  ok := j -> 'rows' -> 0 ->> 'resNo' = 'ZZ-1080001-LONG' and j -> 'rows' -> 0 ->> 'resLast4' = 'LONG';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 목록에 전체 예약번호 · 뒤 4자리 칸도 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  ok := (select count(*) from public.guest_view_log l where l.uid = (us ->> 'FO')::uuid and l.act = 'search') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 조회 기록 1줄 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  perform pg_temp.who((us ->> 'FO')::uuid); j := pg_temp.s('가짜없음'); perform pg_temp.who(null);
  ok := j -> 'rows' -> 0 ? 'resNo' and j -> 'rows' -> 0 ->> 'resNo' is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 예약번호가 없는 손님은 빈 값' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  perform pg_temp.who((us ->> 'HK')::uuid); j := pg_temp.s('가짜전체'); perform pg_temp.who(null); ok := j ->> 'err' = '42501';
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'); j := pg_temp.s('가짜전체'); perform pg_temp.who(null); ok := ok and j ->> 'err' = '42501';
  ok := ok and not has_function_privilege('anon', 'public.guest_search(text,date,date,text,text,integer)', 'execute');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 키핑 · 공용 PIN(프론트) · 로그인 전은 거절' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 기한 정리: 경계 날짜 앞뒤 모든 조합을 넣고, 기한 함수가 "지남"이라 한 것과 실제로 지워진 것이 똑같은지(늦지도 이르지도 않게)
  i := 0;
  for ts in select x from unnest(array[null, now() - interval '89 days 1 hour', now() - interval '90 days' + interval '1 hour', now() - interval '90 days 1 hour', now() - interval '364 days 1 hour', now() - interval '367 days']::timestamptz[]) x loop
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, phone1, phone1_src, src, version, co_at, noshow_at, gone_at)
    select 'SEOCHO', 'T108-' || i || '-' || c || '-' || o, t - o - 1, t - o, '가짜기한', '01000001080', 'resv', 'upload', 1, case when c = 1 then ts end, case when c = 2 then ts end, case when c = 3 then ts end
      from generate_series(1, 3) c, unnest(array[0, 1, 88, 89, 90, 91, 363, 364, 365, 366, 367, 400]) o;
    i := i + 1;
  end loop;
  create temp table w108 on commit drop as select g.id, private.guest_row_due(g) <= now() del, private.guest_phone_due(g) <= now() ph from public.guest_info g where g.room_id like 'T108-%' and g.name = '가짜기한';
  select count(*) filter (where del), count(*) filter (where ph and not del) into want_del, want_ph from w108;
  perform private.guest_purge_branch('SEOCHO');
  select count(*) filter (where g.id is null), count(*) filter (where g.id is not null and g.phone1 is null), count(*) filter (where (g.id is null) <> w.del or (g.id is not null and (g.phone1 is null) <> w.ph))
    into got_del, got_ph, bad from w108 w left join public.guest_info g on g.id = w.id;
  ok := bad = 0 and want_del > 0 and want_ph > 0 and got_del = want_del and got_ph = want_ph;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 5 기한 정리: 경계 %s줄 중 1년 지난 %s줄 지움 · 3개월 지난 연락처 %s줄 비움 · 기한 함수와 다른 줄 %s', (select count(*) from w108), got_del, got_ph, bad) || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  ok := (select indisvalid from pg_index where indexrelid = 'public.guest_info_reskey'::regclass);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 예약번호 색인 있음' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  raise exception E'\n%통과 % · 실패 % (모두 되돌림)', out, n, f;
end $t$;
