-- 0052 감사 기록 보는 사람 시험(책임 매니저 제외) — 시험 DB(uhc-ops-staging) · 로컬 임시 DB, 0039 · 0048 · 0052 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: boss.test · mn01 · fo01 · hk.admin · hk02 (부서 · 등급은 이 묶음 안에서만 바꿈). 값은 지어낸 것
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.tryj(q text) returns jsonb language plpgsql as $w$
declare j jsonb;
begin execute q into j; return coalesce(j, '{}'::jsonb) || '{"_ok":true}'; exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm); end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; xhk bigint;
  own uuid; mn uuid; fo uuid; hkh uuid; hk uuid; dFO uuid; dHK uuid; dFM uuid; dMG uuid;
  L constant text := 'select public.audit_list(''{"q":"T0052-","limit":50}''::jsonb)';
begin
  select user_id into own from public.profiles where login_id = 'boss.test'; select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO'; select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFM from public.departments where code = 'FM' and branch_id = 'SEOCHO'; select id into dMG from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  update public.profiles set role = 'super_admin', lead = false, active = true where user_id = own;
  update public.profiles set dept_id = dFO, role = 'dept_admin', lead = false, active = true where user_id = mn;    -- 프론트 부서장
  update public.profiles set dept_id = dFO, role = 'staff', lead = true, active = true where user_id = fo;          -- 책임 매니저
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;   -- 키핑 부서장
  update public.profiles set dept_id = dFM, role = 'dept_admin', lead = false, active = true where user_id = hk;    -- 시설 부서장(이 묶음 안에서만)
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true) on conflict (branch_id) do update set legacy_dept_login = true;
  -- 부서별 가짜 기록(값 없음)
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, tbl, col, doc_id, op, depts, label)
    values ('SEOCHO', hkh, '시험', 'personal', 'HK', 'public.ops_docs', 'roomSvc', 'T0052-HK', 'update', array['HK'], '청소 완료') returning id into xhk;
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, tbl, col, doc_id, op, depts, label) values
    ('SEOCHO', hk, '시험', 'personal', 'FM', 'public.ops_docs', 'tasks', 'T0052-FM', 'update', array['FM'], '수리 완료'),
    ('SEOCHO', fo, '시험', 'personal', 'FO', 'public.ops_docs', 'tasks', 'T0052-FO', 'update', array['FO'], '업무 등록'),
    ('SEOCHO', own, '시험', 'personal', 'MG', 'public.ops_docs', 'settings', 'T0052-MG', 'update', array['MG'], '설정'),
    ('SEOCHO', fo, '시험', 'personal', 'FO', 'public.ops_docs', 'deliveries', 'T0052-HKFO', 'update', array['HK','FO'], '불출 요청');

  -- 1 프론트 부서장 = 전체(5줄)
  perform pg_temp.who(mn); execute 'select pg_temp.tryj($1)' into j using L;
  ok := (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 5;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 프론트 부서장 = 이 지점 전체(키핑 · 시설 · 프론트 · 관리 5줄) — ' || coalesce(jsonb_array_length(j -> 'rows')::text, j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 2 프론트 부서장은 다른 부서 기록을 되돌리지 못함(결정 35 그대로)
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', xhk));
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 프론트 부서장: 키핑 기록 되돌리기는 거절(보기만) — ' || coalesce(j ->> 'msg', j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 3 키핑 부서장 = 키핑 줄만(HK · HK+FO 2줄)
  perform pg_temp.who(hkh); execute 'select pg_temp.tryj($1)' into j using L;
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 2
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') r where r ->> 'doc_id' in ('T0052-FM', 'T0052-FO', 'T0052-MG'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 키핑 부서장 = 키핑 기록만(2줄) — ' || coalesce((select string_agg(r ->> 'doc_id', ',') from jsonb_array_elements(j -> 'rows') r), j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 4 시설 부서장 = 시설 줄만
  perform pg_temp.who(hk); execute 'select pg_temp.tryj($1)' into j using L;
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 1 and j -> 'rows' -> 0 ->> 'doc_id' = 'T0052-FM';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 시설 부서장 = 시설 기록만(1줄) — ' || coalesce((select string_agg(r ->> 'doc_id', ',') from jsonb_array_elements(j -> 'rows') r), j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 5 책임 매니저(부서장 아님) = 거절(0052)
  perform pg_temp.who(fo); execute 'select pg_temp.tryj($1)' into j using L;
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 책임 매니저(부서장 아님) = 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 5-2 책임 매니저도 본인이 누른 것은 「내 최근 기록」(0047)으로 보고 되돌릴 수 있다(그대로)
  j := pg_temp.tryj('select jsonb_build_object(''n'', jsonb_array_length(coalesce(public.audit_mine(''{}''::jsonb) -> ''rows'', ''[]''::jsonb)))');
  ok := j ->> '_err' is null and (j ->> 'n')::int >= 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5-2 책임 매니저: 내 최근 기록(audit_mine)은 그대로 열림 — ' || j::text || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 5-3 책임 매니저이면서 프론트 부서장 = 부서장 범위(전체)
  perform pg_temp.who(null); update public.profiles set role = 'dept_admin' where user_id = fo;
  perform pg_temp.who(fo); execute 'select pg_temp.tryj($1)' into j using L;
  ok := (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 5;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5-3 책임 매니저 + 프론트 부서장 = 부서장 범위(전체 5줄) — ' || coalesce(jsonb_array_length(j -> 'rows')::text, j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 5-4 책임 매니저이면서 키핑 부서장 = 키핑 기록만(책임 매니저라고 넓어지지 않음)
  perform pg_temp.who(null); update public.profiles set dept_id = dHK where user_id = fo;
  perform pg_temp.who(fo); execute 'select pg_temp.tryj($1)' into j using L;
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5-4 책임 매니저 + 키핑 부서장 = 키핑 기록만(2줄) — ' || coalesce((select string_agg(r ->> 'doc_id', ',') from jsonb_array_elements(j -> 'rows') r), j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null); update public.profiles set dept_id = dFO, role = 'staff' where user_id = fo;
  -- 6 OWNER = 전체
  perform pg_temp.who(own); execute 'select pg_temp.tryj($1)' into j using L;
  ok := (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 5;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 OWNER = 전체(5줄) — ' || coalesce(jsonb_array_length(j -> 'rows')::text, j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 7 관리 부서장 = 자기 부서만(Ops 해석)
  perform pg_temp.who(null); update public.profiles set dept_id = dMG where user_id = mn;
  perform pg_temp.who(mn); execute 'select pg_temp.tryj($1)' into j using L;
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 2
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') r where r ->> 'doc_id' in ('T0052-HK', 'T0052-FM', 'T0052-MG'));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 관리 부서장 = 전체 아님, 지금(0039)과 같은 범위(서버 dept = FO 기록 2줄, 0025) — ' || coalesce((select string_agg(r ->> 'doc_id', ',') from jsonb_array_elements(j -> 'rows') r), j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 8 프론트 일반 직원 = 거절
  perform pg_temp.who(null); update public.profiles set lead = false, role = 'staff', dept_id = dFO where user_id = fo;
  perform pg_temp.who(fo); execute 'select pg_temp.tryj($1)' into j using L;
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 프론트 일반 직원 = 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 9 공용 PIN 계정(프론트) = 거절
  perform pg_temp.who(gen_random_uuid(), '{"dept":"FO"}'::jsonb); execute 'select pg_temp.tryj($1)' into j using L;
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 공용 PIN 계정(프론트) = 거절 — ' || coalesce(j ->> 'msg', j::text) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null);
  raise exception E'%\n0052 결과: % 통과 / % 실패 (모두 되돌림)', out, npass, fails;
end $t$;
