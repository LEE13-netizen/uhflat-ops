-- 613 — **로컬 PostgreSQL 전용**. 옛 청소 기록을 was · prev로 옮기는 저장이 지금 서버 규칙(0012 · 0020 · 0021 · 0053 · 0057 · 0059 · 0061 · 0101)을 지나는지, 감사 기록(0039) · 채팅 자동 글(0075)에 헛것이 없는지. 가짜 자료, 끝에서 모두 되돌림
create or replace function private.legacy_on() returns boolean language sql stable security definer set search_path = '' as 'select true';
do $t$
declare j jsonb := '__STEPS__'::jsonb; s jsonb; out text := ''; f int := 0; n int := 0; r boolean; er text; ok boolean; a0 bigint; a1 bigint; m0 bigint; txt text; doc jsonb; bf jsonb; aid bigint; x int; rec record; d text := '__DAY__'; u uuid; ids jsonb; lab text;
begin
  ids := jsonb_build_object('own', gen_random_uuid(), 'fo', gen_random_uuid(), 'hk', gen_random_uuid(), 'hm', gen_random_uuid(), 'hkh', gen_random_uuid(), 'pin', gen_random_uuid());
  insert into auth.users (id) select value::uuid from jsonb_each_text(ids);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, title, active, home_b)
    select (ids ->> v.k)::uuid, 't.' || v.k, v.k || '@x', 't.' || v.k, dp.id, v.r::public.staff_role, false, v.ti, true, v.hb from (values ('own', 'FO', 'super_admin', '', null), ('fo', 'FO', 'staff', '', null), ('hk', 'HK', 'staff', '룸메이드', 'main'), ('hm', 'HK', 'staff', '하우스맨', 'main'), ('hkh', 'HK', 'dept_admin', '', 'main')) v(k, c, r, ti, hb)
      join public.departments dp on dp.code = v.c and dp.branch_id = 'SEOCHO';
  insert into public.ops_docs (col, id, data) values ('roomDays', d, jsonb_build_object('date', d, 'assign', jsonb_build_object('main-9701', 't.hk'), 'rooms', (select jsonb_object_agg('main-970' || g, '{"stay":"연박"}'::jsonb) from generate_series(1, 5) g))) on conflict (col, id) do update set data = excluded.data;
  select coalesce(max(id), 0) into a0 from private.biz_audit; select coalesce(max(id), 0) into m0 from public.chat_msgs;
  for s in select value from jsonb_array_elements(j) loop
    if s ->> 'who' = '' then perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true); update public.ops_docs set data = jsonb_set(data, array['rooms', s ->> 'k', 'stay'], '"퇴실"') where col = 'roomDays' and id = d; continue; end if;
    u := (ids ->> (s ->> 'who'))::uuid; s := replace(s::text, '"uid": "' || (s ->> 'who') || '"', '"uid": "' || u || '"')::jsonb;
    -- 앞 단계에서 다른 사람이 남긴 도장의 uid도 서버에 있는 값으로(비교 조건)
    select replace(replace(replace(replace(replace(s::text, '"uid": "fo"', '"uid": "' || (ids ->> 'fo') || '"'), '"uid": "hk"', '"uid": "' || (ids ->> 'hk') || '"'), '"uid": "hm"', '"uid": "' || (ids ->> 'hm') || '"'), '"uid": "hkh"', '"uid": "' || (ids ->> 'hkh') || '"'), '"uid": "pin"', '"uid": "' || (ids ->> 'pin') || '"')::jsonb into s;
    perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated') || case when s ->> 'who' = 'pin' then '{"app_metadata":{"dept":"HK"}}'::jsonb else '{}'::jsonb end)::text, true); perform set_config('request.jwt.claim.sub', u::text, true);
    er := ''; r := null; execute 'set local role authenticated';
    begin if s -> 'e' = 'null'::jsonb then perform public.ops_merge('roomSvc', s ->> 'k', s -> 'p', 20); r := true; else r := public.ops_merge_if('roomSvc', s ->> 'k', s -> 'p', s -> 'e', 20); end if; exception when others then er := sqlstate || ' ' || sqlerrm; end; execute 'reset role';
    ok := coalesce(r, false); if ok then n := n + 1; else f := f + 1; end if; if not ok or s ->> 'step' like '★%' then out := out || case when ok then '[PASS] ' else '[FAIL] ' end || (s ->> 'who') || ' ' || right(s ->> 'k', 4) || ' ' || (s ->> 'step') || case when ok then '' else ' — ' || coalesce(nullif(er, ''), '조건이 안 맞아 거절') end || E'\n'; end if;
  end loop;
  -- 결과: 세 청소가 모두 남음
  for x in 1..5 loop select data into doc from public.ops_docs where col = 'roomSvc' and id = d || '__main-970' || x;
    ok := (doc #>> '{was,prev,done,large}') = '2' and (doc #>> '{was,done,large}') = '5' and (doc #>> '{done,large}') = '3'; if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 서버 기록에 2 · 5 · 3 모두 남음 (970' || x || E')\n'; end loop;
  -- 감사 기록: 저장 한 번 = 한 줄, 옮긴 값이 전 · 후에 남음
  select count(*) into a1 from private.biz_audit where id > a0 and col = 'roomSvc'; ok := a1 = (select count(*) from jsonb_array_elements(j) q where q ->> 'who' <> ''); if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 감사 기록 ' || a1 || '줄 = 저장 횟수' || E'\n';
  select id, label, coalesce((before #>> '{done,large}'), '') || '→' || coalesce(after #>> '{was,done,large}', '') || ' ' || coalesce((select string_agg(pt.v, ' ') from jsonb_array_elements_text(to_jsonb(paths)) pt(v)), '') into aid, lab, txt from private.biz_audit where id > a0 and col = 'roomSvc' and room = 'main-9703' and label like '청소 시작%' order by id offset 1 limit 1;
  out := out || '   옮긴 저장의 감사 줄: ' || coalesce(lab, '?') || ' | ' || coalesce(txt, '?') || E'\n';
  -- 채팅 자동 글: 동작 이름 그대로만(옮김 때문에 늘거나 다른 글이 되지 않음)
  select string_agg(k || '=' || c, ' ' order by k) into txt from (select auto ->> 'key' k, sum((auto ->> 'n')::int) c from public.chat_msgs where id > m0 and kind = 'auto' group by 1) q; out := out || '   채팅 자동 글: ' || coalesce(txt, '없음') || E'\n';
  -- 개인 계정 저장만 글이 됨: 이력 이름으로 센 값과 같은가
  select (select sum((auto ->> 'n')::int) from public.chat_msgs where id > m0 and kind = 'auto') = (select count(*) from private.biz_audit b where b.id > a0 and b.col = 'roomSvc' and b.actor_kind = 'personal' and exists (select 1 from private.chat_auto_rules c where c.enabled and (c.col = 'roomSvc') and b.label ~ c.label_re)) into ok;
  if ok then n := n + 1; else f := f + 1; end if; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 자동 글 수 = 누른 단추 수(헛글 0)' || E'\n';
  -- 되돌리기(0039): 옮긴 시작을 되돌리면 재실 완료가 돌아옴 — 다른 방으로 새로
  perform set_config('request.jwt.claims', '', true); perform set_config('request.jwt.claim.sub', '', true); 
  delete from public.ops_docs where col = 'roomSvc' and id = d || '__main-9703';
  for s in select value from jsonb_array_elements(j) with ordinality q(value, o) where q.value ->> 'k' = d || '__main-9703' order by q.o limit 6 loop
    u := (ids ->> (s ->> 'who'))::uuid; select replace(replace(s::text, '"uid": "fo"', '"uid": "' || (ids ->> 'fo') || '"'), '"uid": "hkh"', '"uid": "' || (ids ->> 'hkh') || '"')::jsonb into s;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', u::text, true); select data into bf from public.ops_docs where col = 'roomSvc' and id = s ->> 'k'; execute 'set local role authenticated'; perform public.ops_merge_if('roomSvc', s ->> 'k', s -> 'p', case when s -> 'e' = 'null'::jsonb then null else s -> 'e' end, 20); execute 'reset role'; end loop;
  select max(id) into aid from private.biz_audit where col = 'roomSvc' and room = 'main-9703'; execute 'set local role authenticated'; er := ''; begin select public.audit_undo(aid, true) into j; exception when others then er := sqlstate || ' ' || sqlerrm; end; execute 'reset role';
  select data into doc from public.ops_docs where col = 'roomSvc' and id = d || '__main-9703'; ok := er = '' and doc #>> '{done,large}' = '2' and coalesce(doc -> 'was', 'null'::jsonb) = 'null'::jsonb and doc #> '{start}' = bf #> '{start}'; if ok then n := n + 1; else f := f + 1; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' [되돌리기] → 재실 완료가 제자리, was 없음 ' || er || case when ok then '' else left(j::text, 300) || ' ' || left((doc - 'log')::text, 700) end || E'\n';
  raise exception E'\n%결과: 통과 % · 실패 %(모두 되돌림)', out, n, f;
end $t$;
