-- 618 — **로컬 PostgreSQL 전용**. 끝난 재실 청소에 [다시 청소 요청]을 저장할 때(끝난 도장을 was로 옮김) · 요청 지우기로 되돌릴 때 지금 서버 규칙을 지나는지, 늦은 화면의 저장이 거절되는지. 가짜 자료, 끝에서 모두 되돌림
do $t$
declare j jsonb := '__STEPS__'::jsonb; s jsonb; out text := ''; f int := 0; n int := 0; r boolean; er text; ok boolean; doc jsonb; d text := '__DAY__'; u uuid; ids jsonb; a0 bigint; m0 bigint; a1 bigint; t0 text; txt text; q record;
begin
  ids := jsonb_build_object('fo', gen_random_uuid(), 'hkh', gen_random_uuid()); insert into auth.users (id) select value::uuid from jsonb_each_text(ids);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, title, active, home_b)
    select (ids ->> v.k)::uuid, 't.' || v.k, v.k || '@x', 't.' || v.k, dp.id, v.r::public.staff_role, false, '', true, v.hb from (values ('fo', 'FO', 'staff', null), ('hkh', 'HK', 'dept_admin', 'main')) v(k, c, r, hb) join public.departments dp on dp.code = v.c and dp.branch_id = 'SEOCHO';
  insert into public.ops_docs (col, id, data) values ('roomDays', d, jsonb_build_object('date', d, 'rooms', '{"main-9701":{"stay":"연박"}}'::jsonb)) on conflict (col, id) do update set data = excluded.data;
  select coalesce(max(id), 0) into a0 from private.biz_audit; select coalesce(max(id), 0) into m0 from public.chat_msgs;
  for s in select value from jsonb_array_elements(j) loop
    t0 := s ->> 'who'; u := (ids ->> t0)::uuid; for q in select * from jsonb_each_text(ids) loop s := replace(s::text, '"uid": "' || q.key || '"', '"uid": "' || q.value || '"')::jsonb; end loop;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true); er := ''; r := null; execute 'set local role authenticated';
    begin r := public.ops_merge_if('roomSvc', s ->> 'k', s -> 'p', coalesce(nullif(s -> 'e', 'null'::jsonb), '{}'::jsonb), 20); exception when others then er := sqlstate || ' ' || sqlerrm; end; execute 'reset role';
    ok := er = '' and case when s ? 'no' then r = false else r = true end; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS] ' else '[FAIL] ' end || t0 || ' ' || (s ->> 'step') || case when ok then '' else ' — ' || coalesce(nullif(er, ''), '돌려준 값 ' || coalesce(r::text, '없음')) end || E'\n';
    if s ->> 'step' like '요청 지우기%' then select data into doc from public.ops_docs where col = 'roomSvc' and id = d || '__main-9701'; ok := (doc #>> '{done,large}') = '2' and (doc #>> '{done,by}') = 't.hkh' and coalesce(doc -> 'was', 'null'::jsonb) = 'null'::jsonb and coalesce(doc -> 'reply', 'null'::jsonb) = 'null'::jsonb; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || E' 서버 기록: 앞 완료(누가 · 린넨 2)가 제자리\n'; end if;
  end loop;
  select data into doc from public.ops_docs where col = 'roomSvc' and id = d || '__main-9701'; ok := (doc #>> '{was,prev,done,large}') = '2' and (doc #>> '{was,done,large}') = '5' and (doc #>> '{done,large}') = '3'; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || E' 서버 기록에 2 · 5 · 3 모두 남음\n';
  select count(*) into a1 from private.biz_audit where id > a0 and col = 'roomSvc'; ok := a1 = jsonb_array_length(j) - 1; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 감사 기록 ' || a1 || E'줄 = 저장된 횟수\n';
  -- 요청 지우기로 되돌린 것도 감사 기록 한 줄: 누가 · 옮겨 둔 완료가 전(was)에서 후(done)로
  select count(*) into a1 from private.biz_audit where id > a0 and col = 'roomSvc' and label like '회신 지움 · 앞 완료로 되돌림%' and actor_uid = (ids ->> 'fo')::uuid and before #>> '{was,done,large}' = '2' and after #>> '{done,large}' = '2'; ok := a1 = 1; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || E' 되돌린 것도 감사 기록에 남음(누가 · 전 · 후)\n';
  select string_agg((auto ->> 'key') || '=' || (auto ->> 'n'), ' ') into txt from public.chat_msgs where id > m0 and kind = 'auto'; out := out || '   채팅 자동 글: ' || coalesce(txt, '없음') || E'\n';
  raise exception E'\n%결과: 통과 % · 실패 %(모두 되돌림)', out, n, f;
end $t$;
