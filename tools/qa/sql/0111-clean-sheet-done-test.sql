-- 0111 청소표 완료 읽기 — 보는 사람(키핑 · 시설 · 프론트 · 부서장 · 공용 PIN · 비활성 · 로그인 전) · 돌려주는 칸. 로컬 PG: bash tools/qa/sql/local-pg.sh 이 파일. 시험 DB에도 그대로 돌릴 수 있다.
-- OWNER는 지점에 한 명뿐이라(profiles_one_super) 가짜로 만들지 않는다 — 함수가 부서 · 직급을 보지 않아 같은 길이다.
-- 끝에서 일부러 오류를 내어 모두 되돌린다. 계정(t111.*) · 방 줄은 가짜(2025년 날짜). 운영 DB에서는 돌리지 않는다.
create or replace function pg_temp.who(c jsonb) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', coalesce(c::text, ''), true); perform set_config('request.jwt.claim.sub', coalesce(c ->> 'sub', ''), true);
  if c is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ declare r text; begin execute q into r; return 'ok ' || coalesce(r, ''); exception when others then return sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated, anon;
do $t$
declare out text := ''; f int := 0; n int := 0; r text; w text; rec record; ids jsonb := '{}'; u uuid; pin uuid := gen_random_uuid(); c0 bigint; c1 bigint; lg boolean;
  td date := (now() at time zone 'Asia/Seoul')::date; L jsonb := '[["201","A","청소",1,"",0,1,0,13],["202","A","재실",0,"neg",0,1,0,14],["203","B","전체",0,"time",0,1,2,15],["204","B","재실",1,"",0,0,0,16],["205","B","재실",1,"",0,9,0,17],["206","B","청소",0,"noshow",0,1,0,18],["207","B","정비X",0,"x",1,1,0,19],["208","","",2,"nokind",0,1,0,20],["1201","A","재실",1,"part",0,1,0,21]]';
  q text := $q$select public.clean_sheet_done('2025-01-16','2025-01-16')::text$q$; full_ text;
begin
  for rec in select * from (values ('foh', 'FO', 'dept_admin', true), ('fo', 'FO', 'staff', true), ('hk', 'HK', 'staff', true), ('hkh', 'HK', 'dept_admin', true), ('fm', 'FM', 'staff', true), ('off', 'HK', 'staff', false)) v(k, d, g, a) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active)
      values (u, 'SEOCHO', 't111.' || rec.k, 't111.' || rec.k || '@x.invalid', '시험' || rec.k, (select id from public.departments where code = rec.d and branch_id = 'SEOCHO'), rec.g::public.staff_role, false, rec.a);
    ids := ids || jsonb_build_object(rec.k, u);
  end loop;
  insert into public.settle_clean_day (branch_id, date, bld, payload, rows, mark, updated_at) values
    ('SEOCHO', '2025-01-16', 'main', jsonb_build_object('v', 2, 'list', L, 'dsum', 7, 'tab', '{"2025-01-16":{"배달":9}}'::jsonb), 9, 'c1|x', '2025-01-17T00:10:00Z'),
    ('SEOCHO', '2025-01-16', 'annex', '{"v":2,"list":[["201","FS","재실",1,"",0,1,0,13]]}', 1, 'c1|x', '2025-01-16T01:00:00Z'),
    ('SEOCHO', td, 'main', jsonb_build_object('v', 2, 'list', L), 9, 'c1|x', now()) on conflict (branch_id, date, bld) do update set payload = excluded.payload;
  full_ := 'ok ' || '{"days": [["2025-01-16", "annex", 0], ["2025-01-16", "main", 1]], "rows": [["2025-01-16", "annex", "201", "재실청소", 1], ["2025-01-16", "main", "1201", "재실청소", 1], ["2025-01-16", "main", "201", "객실청소", 1], ["2025-01-16", "main", "202", "재실청소", 0], ["2025-01-16", "main", "203", "전체재실", 1]]}';
  -- 1~6 사람마다: 같은 값 · 표 직접 읽기는 거절
  for rec in select * from (values ('foh', true), ('fo', true), ('hk', true), ('hkh', true), ('fm', true), ('off', false)) v(k, ok) loop
    perform pg_temp.who(jsonb_build_object('sub', ids ->> rec.k, 'role', 'authenticated')); r := pg_temp.try(q); w := pg_temp.try('select count(*)::text from public.settle_clean_day'); perform pg_temp.who(null);
    n := n + 1; if r <> (case when rec.ok then full_ else '42501' end) or w <> '42501' then f := f + 1; out := out || '[FAIL] '; else out := out || '[PASS] '; end if; out := out || n || ' ' || rec.k || ' = ' || left(r, 60) || E'\n';
  end loop;
  -- 7~8 공용 PIN: 스위치 켬 = 됨, 끔 = 거절
  select legacy_dept_login into lg from public.app_settings where branch_id = 'SEOCHO';
  foreach lg in array array[true, false] loop
    update public.app_settings set legacy_dept_login = lg where branch_id = 'SEOCHO';
    perform pg_temp.who(jsonb_build_object('sub', pin, 'role', 'authenticated', 'app_metadata', jsonb_build_object('dept', 'HK'))); r := pg_temp.try(q); perform pg_temp.who(null);
    n := n + 1; if r <> (case when lg then full_ else '42501' end) then f := f + 1; out := out || '[FAIL] '; else out := out || '[PASS] '; end if; out := out || n || ' 공용 PIN 스위치 ' || lg || ' = ' || left(r, 40) || E'\n';
  end loop;
  -- 9 로그인 전
  execute 'set local role anon'; r := pg_temp.try(q); execute 'reset role'; n := n + 1; if r <> '42501' then f := f + 1; out := out || '[FAIL] '; else out := out || '[PASS] '; end if; out := out || n || ' 로그인 전 = ' || r || E'\n';
  -- 10~ 고르기 · 오늘 제외 · 잘못된 값 · 읽기만(감사 기록 · 정산 볼 사람 그대로)
  select count(*) into c0 from private.biz_audit;
  perform pg_temp.who(jsonb_build_object('sub', ids ->> 'hk', 'role', 'authenticated'));
  for rec in select * from (values
      ('한 방', $q$select (public.clean_sheet_done('2025-01-01','2025-12-31','main','201') -> 'rows')::text$q$, 'ok [["2025-01-16", "main", "201", "객실청소", 1]]'),
      ('오늘은 없음', format($q$select public.clean_sheet_done('%s','%s','main') ->> 'rows'$q$, td, td), 'ok []'),
      ('호수 없이 32일', $q$select public.clean_sheet_done('2025-01-01','2025-02-01')::text$q$, '22023'), ('402일', $q$select public.clean_sheet_done('2025-01-01','2026-02-07','main','201')::text$q$, '22023'),
      ('거꾸로', $q$select public.clean_sheet_done('2025-01-02','2025-01-01')::text$q$, '22023'), ('모르는 동', $q$select public.clean_sheet_done('2025-01-01','2025-01-02','x')::text$q$, '22023'),
      ('모르는 호수', $q$select public.clean_sheet_done('2025-01-01','2025-01-02','main','2 or 1')::text$q$, '22023'), ('자료 없는 날', $q$select public.clean_sheet_done('2025-02-01','2025-02-02')::text$q$, 'ok {"days": [], "rows": []}'),
      ('정산 읽기는 그대로 거절', $q$select public.settle_clean_read('2025-01')::text$q$, '42501')) v(k, q, w) loop
    r := pg_temp.try(rec.q); n := n + 1; if r <> rec.w then f := f + 1; out := out || '[FAIL] '; else out := out || '[PASS] '; end if; out := out || n || ' ' || rec.k || ' = ' || left(r, 70) || E'\n';
  end loop;
  perform pg_temp.who(null); select count(*) into c1 from private.biz_audit;
  n := n + 1; if c0 <> c1 then f := f + 1; out := out || '[FAIL] '; else out := out || '[PASS] '; end if; out := out || n || ' 읽기만 — 감사 기록 늘지 않음' || E'\n';
  raise exception E'시험 끝(되돌림)\n%실패 %', out, f;
end $t$;
