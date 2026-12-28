-- 0112(객실 구조) 직급별 허용 · 거절 — 로컬 PostgreSQL에서만: bash tools/qa/sql/local-pg.sh tools/qa/sql/0112-room-plan-local-test.sql
\set QUIET on
\pset tuples_only on
\pset format unaligned
create temp table u(k text, id uuid); grant all on u to authenticated;
create or replace function pg_temp.mk(k text, dept text, r text, own boolean) returns void language plpgsql as $f$
declare v uuid := gen_random_uuid(); d public.profiles.dept_id%type;
begin
  select id into d from public.departments where code = dept and branch_id = 'SEOCHO';
  insert into auth.users(id) values (v);
insert into public.profiles(user_id, login_id, auth_email, name, branch_id, dept_id, role, lead, must_change_pin, active) values (v, 'rp.' || k, k || '@x', '시험' || k, 'SEOCHO', d, (case when own then 'super_admin' when r = 'head' then 'dept_admin' else 'staff' end)::public.staff_role, false, false, true);
  insert into u values (k, v);
end $f$;
select pg_temp.mk('owner', 'MG', 'staff', true), pg_temp.mk('hkhead', 'HK', 'head', false), pg_temp.mk('hk', 'HK', 'staff', false), pg_temp.mk('fohead', 'FO', 'head', false), pg_temp.mk('fo', 'FO', 'staff', false), pg_temp.mk('fm', 'FM', 'staff', false);
create or replace function pg_temp.act(k text, op text, i text) returns text language plpgsql as $f$
declare v uuid; n int; begin
  select id into v from u where u.k = act.k;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', v::text, true);
  execute 'set local role authenticated';
  begin
    if op = 'ins' then insert into public.ops_docs(col, id, data) values ('roomPlan', i, '{"beds":[]}'); n := 1;
    elsif op = 'upd' then update public.ops_docs set data = data || '{"at":"x"}' where col = 'roomPlan' and id = i; get diagnostics n = row_count;
    else select count(*) into n from public.ops_docs where col = 'roomPlan' and id = i; end if;
    execute 'reset role'; return case when n > 0 then '됨' else '안 됨' end;
  exception when others then execute 'reset role'; return '안 됨'; end;
end $f$;
create temp table w(n int, what text, got text, want text);
insert into w values
 (1, 'OWNER 도면 자료 넣기', pg_temp.act('owner', 'ins', 'main'), '됨'), (2, 'OWNER 표식 넣기', pg_temp.act('owner', 'ins', 'on'), '됨'),
 (3, '키핑 부서장 도면 자료 고치기', pg_temp.act('hkhead', 'upd', 'main'), '안 됨'), (4, '키핑 부서장 호수 배치 넣기', pg_temp.act('hkhead', 'ins', 'annex-1318'), '됨'),
 (5, '키핑 부서장 호수 배치 고치기', pg_temp.act('hkhead', 'upd', 'annex-1318'), '됨'), (6, '룸메이드 넣기', pg_temp.act('hk', 'ins', 'annex-1317'), '안 됨'),
 (7, '룸메이드 고치기', pg_temp.act('hk', 'upd', 'annex-1318'), '안 됨'), (8, '프론트 부서장 고치기', pg_temp.act('fohead', 'upd', 'annex-1318'), '안 됨'),
 (9, '프론트 넣기', pg_temp.act('fo', 'ins', 'main-701'), '안 됨'), (10, '시설 고치기', pg_temp.act('fm', 'upd', 'annex-1318'), '안 됨'),
 (11, '키핑 부서장 이상한 id', pg_temp.act('hkhead', 'ins', 'annex-1318x'), '안 됨'), (12, 'OWNER 이상한 id', pg_temp.act('owner', 'ins', 'etc'), '안 됨'),
 (13, '룸메이드 읽기', pg_temp.act('hk', 'sel', 'main'), '됨'), (14, '시설 읽기', pg_temp.act('fm', 'sel', 'annex-1318'), '됨'), (15, '프론트 읽기', pg_temp.act('fo', 'sel', 'on'), '됨');
select case when got = want then '[PASS] ' else '[FAIL] ' end || n || ' ' || what || ' = ' || got from w order by n;
select case when exists (select 1 from private.biz_audit where col = 'roomPlan' and doc_id = 'annex-1318') then '[PASS] 16 감사 기록이 남음' else '[FAIL] 16 감사 기록 없음' end;
select case when name = '객실 구조' then '[PASS] 17 감사 등록 이름' else '[FAIL] 17' end from private.audit_cols where col = 'roomPlan';
\i supabase/rollback/0112_room_plan.down.sql
select case when not exists (select 1 from pg_policies where policyname like 'ops roomplan%') and exists (select 1 from public.ops_docs where col = 'roomPlan') then '[PASS] 18 되돌리기: 규칙만 빠지고 자료는 남음' else '[FAIL] 18 되돌리기' end;
\i supabase/migrations/0112_room_plan.sql
\i supabase/migrations/0112_room_plan.sql
select '[PASS] 19 다시 적용 · 두 번 적용해도 됨' where (select count(*) from pg_policies where policyname like 'ops roomplan%') = 2;
