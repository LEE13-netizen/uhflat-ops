-- 0063 인스펙 항목(linenCfg/insp) OWNER만 쓰기 — 직급별 허용 · 거절 시험
-- **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0063-insp-owner-test.sql). 가짜 계정을 만들고 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 확인: OWNER = insp · main 쓰기 / 키핑 부서장 = main 쓰기(0031 그대로) · insp 새로 넣기 거절 · insp 고치기 0행 / 키핑 책임 · 프론트 = 둘 다 못 씀 / 모두 insp 읽기
do $t$
declare
  out text := ''; fails int := 0; n int; ok boolean; v text;
  hk uuid := (select id from public.departments where code = 'HK' and branch_id = 'SEOCHO');
  fo uuid := (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO');
  u_owner uuid := gen_random_uuid(); u_hkh uuid := gen_random_uuid(); u_hkl uuid := gen_random_uuid(); u_fo uuid := gen_random_uuid();
begin
  insert into auth.users (id) select unnest(array[u_owner, u_hkh, u_hkl, u_fo]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin) values
    (u_owner, 't.owner', 't.owner@x', '시험오너', fo, 'super_admin', false, false),
    (u_hkh, 't.hkh', 't.hkh@x', '키핑부서장', hk, 'dept_admin', false, false),
    (u_hkl, 't.hkl', 't.hkl@x', '키핑책임', hk, 'staff', true, false),
    (u_fo, 't.fo', 't.fo@x', '프론트일반', fo, 'staff', false, false);
  delete from public.ops_docs where col = 'linenCfg' and id in ('main', 'insp', 'zz');

  -- ① 키핑 부서장: 인스펙 항목이 없을 때 새로 넣기 거절
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  begin insert into public.ops_docs (col, id, data) values ('linenCfg', 'insp', '{"items":[]}'); out := out || E'\n[FAIL] ① 키핑 부서장이 인스펙 항목을 새로 넣음'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] ① 키핑 부서장: 인스펙 항목 새로 넣기 거절'; end;
  -- ② 키핑 부서장: 린넨 기준표(main) 넣기 허용(0031 그대로)
  begin insert into public.ops_docs (col, id, data) values ('linenCfg', 'main', '{"v":1}'); out := out || E'\n[PASS] ② 키핑 부서장: 린넨 기준표(main) 넣기 허용(0031 그대로)';
  exception when others then out := out || E'\n[FAIL] ② 키핑 부서장 린넨 기준표 넣기 거절: ' || sqlerrm; fails := fails + 1; end;
  execute 'reset role';

  -- ③ OWNER: 인스펙 항목 넣기 · 고치기 허용
  perform set_config('request.jwt.claim.sub', u_owner::text, true); execute 'set local role authenticated';
  begin insert into public.ops_docs (col, id, data) values ('linenCfg', 'insp', '{"items":[],"v":1}');
    update public.ops_docs set data = '{"items":[],"v":2}' where col = 'linenCfg' and id = 'insp'; get diagnostics n = row_count;
    ok := n = 1; out := out || format(E'\n[%s] ③ OWNER: 인스펙 항목 넣기 · 고치기(%s행)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  exception when others then out := out || E'\n[FAIL] ③ OWNER 인스펙 항목 쓰기 거절: ' || sqlerrm; fails := fails + 1; end;
  execute 'reset role';

  -- ④ 키핑 부서장 · 키핑 책임 · 프론트: 인스펙 항목 고치기 = 0행 또는 거절, 읽기는 됨
  foreach v in array array[u_hkh::text, u_hkl::text, u_fo::text] loop
    perform set_config('request.jwt.claim.sub', v, true); execute 'set local role authenticated';
    begin update public.ops_docs set data = '{"items":[],"v":9}' where col = 'linenCfg' and id = 'insp'; get diagnostics n = row_count;
    exception when others then n := -1; end;
    ok := n <= 0 and exists (select 1 from public.ops_docs where col = 'linenCfg' and id = 'insp');
    out := out || format(E'\n[%s] ④ %s: 인스펙 항목 고치기 막힘(%s) · 읽기 됨', case when ok then 'PASS' else 'FAIL' end,
      case v when u_hkh::text then '키핑 부서장' when u_hkl::text then '키핑 책임' else '프론트' end, case when n < 0 then '거절' else n || '행' end);
    if not ok then fails := fails + 1; end if;
    execute 'reset role';
  end loop;
  ok := (select data ->> 'v' from public.ops_docs where col = 'linenCfg' and id = 'insp') = '2';
  out := out || format(E'\n[%s] ⑤ 인스펙 항목은 OWNER가 고친 값 그대로', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- ⑥ 키핑 부서장: 린넨 기준표(main) 고치기 허용
  perform set_config('request.jwt.claim.sub', u_hkh::text, true); execute 'set local role authenticated';
  begin update public.ops_docs set data = '{"v":3}' where col = 'linenCfg' and id = 'main'; get diagnostics n = row_count;
  exception when others then n := -1; end;
  ok := n = 1; out := out || format(E'\n[%s] ⑥ 키핑 부서장: 린넨 기준표(main) 고치기 허용(%s)', case when ok then 'PASS' else 'FAIL' end, n); if not ok then fails := fails + 1; end if;
  execute 'reset role';

  raise exception E'0063 시험 결과(되돌림): 실패 %\n%', fails, out;
end $t$;
