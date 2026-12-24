-- 모음 한 번에 읽기(web/store-supabase.js fetchCols) = 모음마다 읽기 — 직급별로 보이는 줄이 똑같은가. **로컬 PostgreSQL 전용**
--   bash tools/qa/sql/local-pg.sh tools/qa/sql/hub-one-read-local-test.sql
--   가짜 계정 · 가짜 줄(모음마다 본인 것 · 남의 것 · 다른 지점 것)을 만들고 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; g record; c text; u uuid; d uuid; one text[]; each text[]; part text[]; kinds text[] := '{}'; ok boolean; me uuid;
  -- 화면이 지켜보는 모음 전부 + 읽기 제한이 있는 모음(naIssue · naImport · naErr · salesMonth · salesClose · tpl · tplVar)
  cols text[] := array['tasks','events','settings','manualStays','stayIndex','deliveries','linenCfg','stock','handoffs','handovers','lostFound','roomNotes','staff','property','roomDays','roomSvc','ooo','snaps','naIssue','naImport','naErr','salesMonth','salesClose','tpl','tplVar'];
  ids uuid[] := '{}'; nms text[] := '{}';
begin
  alter table public.ops_docs disable trigger user;
  for g in select * from (values ('프론트 직원','FO','staff',false), ('프론트 책임','FO','staff',true), ('프론트 부서장','FO','dept_admin',false), ('키핑 직원','HK','staff',false), ('키핑 부서장','HK','dept_admin',false),
      ('시설 직원','FM','staff',false), ('시설 부서장','FM','dept_admin',false), ('관리 직원','MG','staff',false), ('관리 부서장','MG','dept_admin',false), ('OWNER','MG','super_admin',false)) v(n, dep, r, ld) loop
    u := gen_random_uuid(); select id into d from public.departments where code = g.dep and branch_id = 'SEOCHO';
    if d is null then raise exception '부서 없음 %', g.dep; end if;
    insert into auth.users (id) values (u);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't.' || left(u::text, 8), left(u::text, 8) || '@x', '시험' || g.n, d, g.r::public.staff_role, g.ld, false, true);
    ids := ids || u; nms := nms || g.n;
  end loop;
  -- 공용 PIN(부서) 계정 = 직원 줄 없이 토큰의 부서만 있는 로그인(0015). 부서마다 1줄
  foreach c in array array['FO','HK','FM','MG'] loop ids := ids || gen_random_uuid(); nms := nms || ('공용 PIN ' || c); end loop;
  insert into public.branches (id, name) values ('QAOTHER', '다른 지점') on conflict do nothing;
  foreach c in array cols loop
    for i in 1..array_length(ids, 1) loop insert into public.ops_docs (col, id, data, branch_id) values (c, 'qa1-' || i, jsonb_build_object('uid', ids[i]::text, 'date', '2030-01-16'), 'SEOCHO') on conflict do nothing; end loop;
    insert into public.ops_docs (col, id, data, branch_id) values (c, 'qa1-other', '{}', 'QAOTHER') on conflict do nothing;
  end loop;
  for i in 1..array_length(ids, 1) loop
    perform pg_temp.who(ids[i], case when nms[i] like '공용 PIN %' then jsonb_build_object('dept', right(nms[i], 2)) end);
    select coalesce(array_agg(x.col || '|' || x.id order by x.col, x.id), '{}') into one from public.ops_docs x where x.col = any (cols);
    each := '{}';
    foreach c in array cols loop select coalesce(array_agg(x.col || '|' || x.id), '{}') into part from public.ops_docs x where x.col = c; each := each || part; end loop;
    select coalesce(array_agg(v order by split_part(v, '|', 1), split_part(v, '|', 2)), '{}') into each from unnest(each) v;
    ok := (select array_agg(v order by v) from unnest(one) v) is not distinct from (select array_agg(v order by v) from unnest(each) v)
      and coalesce(array_length(one, 1), 0) > 0 and (nms[i] like '공용 PIN %' or not exists (select 1 from unnest(one) v where v like '%|qa1-other'));   -- 공용 PIN 읽기 규칙(0015)에는 지점 조건이 원래 없음(지금 지점 하나)
    if not ok then fails := fails + 1; end if;
    if not (coalesce(array_length(one, 1), 0)::text = any (kinds)) then kinds := kinds || coalesce(array_length(one, 1), 0)::text; end if;
    out := out || case when ok then '[PASS] ' else '[FAIL] ' end || nms[i] || ' — 한 번에 ' || coalesce(array_length(one, 1), 0) || '줄 · 모음마다 ' || coalesce(array_length(each, 1), 0) || E'줄\n';
  end loop;
  perform pg_temp.who(null);
  -- 직급마다 보이는 줄 수가 실제로 다른지(권한 제한이 걸린 상태에서 비교했다는 확인)
  ok := array_length(kinds, 1) >= 3; if not ok then fails := fails + 1; end if;
  out := out || case when ok then '[PASS] ' else '[FAIL] ' end || '직급에 따라 보이는 줄 수가 다름(제한이 실제로 걸림) — ' || array_to_string(kinds, ' · ') || E'\n';
  raise exception E'\n%결과: % (모두 되돌림)', out, case when fails = 0 then '통과' else '실패 ' || fails end;
end $t$;
