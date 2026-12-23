-- 0102 청소 정산 자동 자료 — **로컬 PostgreSQL 전용**(tools/qa/sql/local-pg.sh). 지어낸 값만, 끝에서 일부러 오류를 내어 모두 되돌린다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ declare r text; begin execute q into r; return 'ok ' || coalesce(r, ''); exception when others then return sqlstate; end $w$;
create or replace function pg_temp.row(b text, n int, m text, cd text default null) returns jsonb language sql as $w$
  select jsonb_build_object('bld', b, 'date', '2030-01-16', 'mark', 'c1|' || m, 'modified', m) || case when cd is null then
    jsonb_build_object('payload', jsonb_build_object('v', 1, 'rows', n, 'list', '[["201","A","청소",1,"",0,1,0,13]]'::jsonb), 'rows', n, 'counted', n, 'skipped', 0, 'deliv', 0, 'checks', 0) else jsonb_build_object('code', cd) end $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
do $t$
declare out text := ''; f int := 0; ok boolean; r text; j jsonb; c0 int; c1 int; i int; rec record;
  own uuid := gen_random_uuid(); fo uuid := gen_random_uuid(); hk uuid := gen_random_uuid(); hkh uuid := gen_random_uuid(); fm uuid := gen_random_uuid();
  m1 text := '2030-01-16T10:00:00.000Z'; m2 text := '2030-01-16T12:00:00.000Z';
begin
  insert into auth.users (id) select unnest(array[own, fo, hk, hkh, fm]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin)
    select v.u, v.l, v.l || '@x', v.l, dp.id, v.r::public.staff_role, false from (values (own, 't.own', 'FO', 'super_admin'), (fo, 't.fo', 'FO', 'staff'), (hk, 't.hk', 'HK', 'staff'), (hkh, 't.hkh', 'HK', 'dept_admin'), (fm, 't.fm', 'FM', 'staff')) v(u, l, c, r)
      join public.departments dp on dp.code = v.c and dp.branch_id = 'SEOCHO';
  update public.profiles set active = true where user_id in (own, fo, hk, hkh, fm);
  -- 1 서버 함수만 쓴다
  execute 'set local role service_role';
  j := public.settle_clean_list_put('{"branch":"SEOCHO","ym":"2030-01","days":["2030-01-16","2030-01-17"],"dup":[]}');
  r := j::text || ' ' || public.settle_clean_put(jsonb_build_object('branch', 'SEOCHO', 'rows', jsonb_build_array(pg_temp.row('main', 95, m1), pg_temp.row('annex', 137, m1))))::text;
  ok := r = '{} {"main": "ok", "annex": "ok"}'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 넣기 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  r := public.settle_clean_list_put('{"branch":"SEOCHO","ym":"2030-01","days":["2030-01-16"],"dup":[]}')::text;
  ok := r = '{"2030-01-16": "c1|' || m1 || '"}'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 가진 판을 돌려줌 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  r := pg_temp.try('select count(*)::text from public.settle_clean_day') || pg_temp.try('select count(*)::text from public.settle_clean_list');
  ok := r = '4250142501'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 service_role도 표는 직접 못 봄 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  -- 4 읽기 실패 · 갑자기 줄어듦: 옛 자료 유지 + 다음에 다시 읽게(known에서 빠짐)
  perform public.settle_clean_put(jsonb_build_object('branch', 'SEOCHO', 'rows', jsonb_build_array(pg_temp.row('main', 0, m2, 'header'), pg_temp.row('annex', 20, m2))));
  r := public.settle_clean_list_put('{"branch":"SEOCHO","ym":"2030-01","days":["2030-01-16"],"dup":[]}')::text; execute 'reset role';
  select r || ' ' || string_agg(bld || rows || code || to_char(src_modified at time zone 'UTC', 'HH24'), ' ' order by bld) into r from public.settle_clean_day where date = '2030-01-16';
  ok := r = '{} annex137shrink10 main95header10'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 실패 · 급감은 옛 자료 유지 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  -- 5 감사 기록: 누가 = 구글 연동, 방 줄은 지문으로
  select count(*) into c0 from private.biz_audit where tbl = 'public.settle_clean_day';
  select count(*) into c1 from private.biz_audit where tbl = 'public.settle_clean_day' and actor_name = '구글 연동' and (after -> 'payload' is null or after -> 'payload' = 'null' or after -> 'payload' ->> '_m' = '1') and coalesce(length(after::text), 0) < 700;
  ok := c0 = 4 and c1 = 4; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 감사 기록 ' || c0 || '줄 · 방 줄은 지문으로 ' || c1 || E'\n'; if not ok then f := f + 1; end if;
  -- 6 보는 사람(0043 · 0046): 프론트 · OWNER · 키핑 부서장 = 됨, 키핑 직원 · 시설 = 거절. 표 · 넣기 함수는 모두 거절
  i := 0; for rec in select * from (values (own, 'ok 2'), (fo, 'ok 2'), (hkh, 'ok 2'), (hk, '42501'), (fm, '42501')) v(u, w) loop i := i + 1; perform pg_temp.who(rec.u);
    r := pg_temp.try($q$select jsonb_array_length(public.settle_clean_read('2030-01') -> 'rows')::text$q$); ok := r = rec.w and pg_temp.try('select count(*)::text from public.settle_clean_day') = '42501' and pg_temp.try($q$select public.settle_clean_put('{"branch":"SEOCHO","rows":[]}')::text$q$) = '42501' and pg_temp.try($q$select public.settle_clean_list_put('{"branch":"SEOCHO","ym":"2030-01","days":[],"dup":[]}')::text$q$) = '42501';
    out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6-' || i || ' 읽기 ' || r || ' · 직접 읽기 · 쓰기 거절' || E'\n'; if not ok then f := f + 1; end if; end loop;
  perform pg_temp.who(fo); r := pg_temp.try($q$select public.settle_clean_read('2030-1')::text$q$) || ' ' || pg_temp.try($q$select public.settle_clean_read('2030-02')::text$q$);
  ok := r = '22023 ok {"list": null, "rows": []}'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 달 형식 · 자료 없는 달 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  perform pg_temp.who(null); execute 'set local role anon'; r := pg_temp.try($q$select public.settle_clean_read('2030-01')::text$q$); execute 'reset role';
  ok := r = '42501'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 로그인 전 거절 — ' || r || E'\n'; if not ok then f := f + 1; end if;
  raise exception E'시험 끝(되돌림)\n%실패 %', out, f;
end $t$;
