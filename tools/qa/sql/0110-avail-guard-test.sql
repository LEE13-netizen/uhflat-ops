-- 0110 「오늘 가능」 적는 사람 — 직급별 허용/거절 · 예전 stock 문서 그대로. 로컬 PG: bash tools/qa/sql/local-pg.sh 이 파일. 시험 DB에도 그대로 돌릴 수 있다.
-- 끝에서 일부러 오류를 내어 모두 되돌린다. 계정(t110.*) · 숫자는 가짜. 운영 DB에서는 돌리지 않는다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.put(p_id text, p jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('stock', p_id, p); return 'ok'; exception when others then return sqlstate; end $w$;
create or replace function pg_temp.raw(p_id text) returns text language plpgsql as $w$
declare n int; begin update public.ops_docs set data = data || '{"x":1}' where col = 'stock' and id = p_id; get diagnostics n = row_count; return n::text; exception when others then return sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; r record; u uuid; s text; BR text := 'SEOCHO'; ids jsonb := '{}'; pv int := private.pledge_cur(); m text; k text;
begin
  for r in select * from (values ('hkhead', 'HK', 'dept_admin', false, '부서장', 'main'), ('hman', 'HK', 'staff', false, '하우스맨', 'annex'), ('hman0', 'HK', 'staff', false, '하우스맨', ''),
      ('maid', 'HK', 'staff', false, '', 'main'), ('hklead', 'HK', 'staff', true, '', 'main'), ('folead', 'FO', 'staff', true, '', ''), ('fohead', 'FO', 'dept_admin', false, '', ''), ('fo', 'FO', 'staff', false, '하우스맨', ''), ('fm', 'FM', 'dept_admin', false, '', '')) v(k, d, g, l, t, b) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, lead, title, must_change_pin, active, home_b)
    values (u, BR, 't110.' || r.k, 't110.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.d and branch_id = BR), r.g::public.staff_role, r.l, r.t, false, true, nullif(r.b, ''));
    perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, u, pv, 'ko'); perform pg_temp.who(null);
    ids := ids || jsonb_build_object(r.k, u);
  end loop;
  -- [누가, 문서, 바라는 값]
  for r in select * from (values
      ('hkhead', 'avc__main__2026-12-28', 'ok'), ('hkhead', 'avc__annex__2026-12-28', '42501'), ('hman', 'avc__annex__2026-12-28', 'ok'), ('hman', 'avc__main__2026-12-28', '42501'),
      ('hman0', 'avc__main__2026-12-28', 'ok'), ('maid', 'avc__main__2026-12-28', '42501'), ('maid', 'avr__main__new1', '42501'), ('hklead', 'avr__main__d1', 'ok'), ('hklead', 'avr__annex__d1', '42501'),
      ('folead', 'avx__annex__a1', 'ok'), ('fohead', 'avc__main__2026-12-28', '42501'), ('fo', 'avc__main__2026-12-29', '42501'), ('fm', 'avg__main', '42501'), ('hkhead', 'avg__main', 'ok'),
      ('hkhead', 'av-main', '42501'), ('hkhead', 'avc__main__x', '42501'), ('maid', '2026-12-28__main', 'ok'), ('fo', '2026-12-28__annex', 'ok')) v(k, i, w) loop
    perform pg_temp.who((ids ->> r.k)::uuid); s := pg_temp.put(r.i, '{"n_topper":{"n":4}}'); perform pg_temp.who(null);
    n := n + 1; if s <> r.w then f := f + 1; end if;
    out := out || case when s = r.w then '[PASS] ' else '[FAIL] ' end || n || ' ' || r.k || ' → ' || r.i || ' = ' || s || E'\n';
  end loop;
  -- 있는 문서를 표에서 바로 고치기: 메이드 0줄 · 읽기는 됨 / 예전 문서를 av로 이름 바꾸기 막힘
  perform pg_temp.who((ids ->> 'maid')::uuid); s := pg_temp.raw('avc__main__2026-12-28'); select count(*)::text into m from public.ops_docs where col = 'stock' and id = 'avc__main__2026-12-28';
  begin update public.ops_docs set id = 'avc__main__2026-12-30' where col = 'stock' and id = '2026-12-28__main'; get diagnostics k = row_count; exception when others then k := sqlstate; end;
  perform pg_temp.who(null);
  n := n + 1; if not (s = '0' and m = '1' and k in ('0', '42501')) then f := f + 1; end if;
  out := out || case when s = '0' and m = '1' and k in ('0', '42501') then '[PASS] ' else '[FAIL] ' end || n || format(' 메이드: 고친 줄 %s · 읽은 줄 %s · 이름 바꾸기 %s', s, m, k) || E'\n';
  -- 감사 기록에 남는지
  if to_regclass('private.biz_audit') is not null or to_regclass('public.biz_audit') is not null then
    execute format('select count(*)::text from %s where doc_id like %L', coalesce(to_regclass('private.biz_audit'), to_regclass('public.biz_audit')), 'avc__%') into s;
    n := n + 1; if s::int < 1 then f := f + 1; end if; out := out || case when s::int > 0 then '[PASS] ' else '[FAIL] ' end || n || ' 감사 기록 ' || s || E'줄\n';
  end if;
  raise exception E'\n%결과: % / % 통과 (되돌림)', out, n - f, n;
end $t$;
