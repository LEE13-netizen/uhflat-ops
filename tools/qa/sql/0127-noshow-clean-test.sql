-- 0127 노쇼 방을 청소표와 주고받기(642) — 로컬: bash tools/qa/sql/sql-run.sh 0127-noshow-clean-test.sql. 시험 DB에서도 그대로 돌릴 수 있다. 운영 DB에서는 돌리지 않는다.
-- 가짜 계정(t127.*) · 가짜 방(main-991x)만. 끝에서 일부러 오류를 내어 모두 되돌린다(결과 = 오류 글 "RESULT …").
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ begin execute q; return 'ok'; exception when others then return sqlstate; end $w$;
create or replace function pg_temp.put(p_set jsonb, p_del jsonb, p_f jsonb) returns jsonb language sql as $$
  select public.gsheet_apply_clean(jsonb_build_object('date', (now() at time zone 'Asia/Seoul')::date, 'set', p_set, 'del', p_del, 'revert', '[]'::jsonb, 'seen', '{}'::jsonb,
    'changes', (select jsonb_agg(jsonb_build_object('room', x, 'fields', '["noshow"]'::jsonb)) from jsonb_array_elements_text(p_f) x), 'file', '{"id":"T","name":"시험","modified":"m"}'::jsonb, 'ms', 1, 'why', 'button')) $$;
create or replace function pg_temp.day(d date, p jsonb) returns void language sql as $$
  insert into public.ops_docs (col, id, data) values ('roomDays', d::text, jsonb_build_object('date', d::text, 'rooms', p))
  on conflict (col, id) do update set data = public.ops_docs.data || jsonb_build_object('rooms', coalesce(public.ops_docs.data -> 'rooms', '{}'::jsonb) || p) $$;
create or replace function pg_temp.svc(d date, r text, p jsonb) returns void language sql as $$
  insert into public.ops_docs (col, id, data) values ('roomSvc', d::text || '__' || r, jsonb_build_object('date', d::text, 'roomId', r) || p) $$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; d date := (now() at time zone 'Asia/Seoul')::date; u uuid; r record; s text; ids jsonb := '{}'; j jsonb; w jsonb := '{"ns":{"at":1700000000000,"by":"가프론트"}}'; c jsonb := '{"ci":{"at":1700000000001,"by":"가프론트"}}';
begin
  for r in select * from (values ('fo', 'FO', true), ('hk', 'HK', true), ('fm', 'FM', true), ('off', 'HK', false)) v(k, dp, act) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active)
    values (u, 'SEOCHO', 't127.' || r.k, 't127.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.dp and branch_id = 'SEOCHO'), 'staff', false, r.act);
    ids := ids || jsonb_build_object(r.k, u);
  end loop;
  -- 9911 1박 · 9912 앞 손님이 나간 날 + 오늘 입실 있음 · 9913 3박(오늘 연박) · 9914 늦게 와서 입실 · 9915 그 밤 다른 손님에게 다시 팜 · 9916 노쇼 뒤 새 손님(이어지지 않음) · 9917 노쇼 아님
  perform pg_temp.day(d - 2, '{"main-9913":{"stay":"입실"},"main-9916":{"stay":"입실"}}');
  perform pg_temp.day(d - 1, '{"main-9911":{"stay":"입실"},"main-9912":{"stay":"퇴실·입실"},"main-9913":{"stay":"연박"},"main-9914":{"stay":"입실"},"main-9915":{"stay":"입실"},"main-9916":{"stay":"퇴실·입실"},"main-9917":{"stay":"입실"}}');
  perform pg_temp.day(d, '{"main-9911":{"stay":"퇴실"},"main-9912":{"stay":"퇴실·입실"},"main-9913":{"stay":"연박"},"main-9914":{"stay":"퇴실"},"main-9915":{"stay":"퇴실"},"main-9916":{"stay":"퇴실"},"main-9917":{"stay":"퇴실"}}');
  perform pg_temp.svc(d - 1, 'main-9911', w); perform pg_temp.svc(d - 1, 'main-9912', w); perform pg_temp.svc(d - 2, 'main-9913', w);
  perform pg_temp.svc(d - 1, 'main-9914', w || c); perform pg_temp.svc(d - 1, 'main-9915', w); perform pg_temp.svc(d - 2, 'main-9916', w);
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src, noshow_at) values ('SEOCHO', 'main-9911', d - 1, d, '가짜노쇼', 'sheet', now());
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src) values ('SEOCHO', 'main-9915', d - 1, d, '가짜새손님', 'sheet');
  perform pg_temp.put('{"noshow":{"main-9911":1,"main-9912":1}}', '{}', '["main-9911","main-9912"]');
  perform pg_temp.put('{}', '{"noshow":["main-9912"]}', '["main-9912"]');
  j := public.gsheet_make_input(d);
  for r in select * from (values
    ('완료 칸 「노쇼」가 그날 문서에 남고, 지우면 빠짐', (select data -> 'noshow' from public.ops_docs where col = 'roomDays' and id = d::text) = '{"main-9911":1}'),
    ('그날 예약표 상태는 그대로', (select data -> 'rooms' -> 'main-9911' ->> 'stay' from public.ops_docs where col = 'roomDays' and id = d::text) = '퇴실'),
    ('1만 받음 · 글 · 참 · 이상한 방 · 모르는 칸 거절', private.clean_sheet_keys_ok('{"set":{"noshow":{"main-9911":1}},"del":{"noshow":["main-9911"]}}') and not private.clean_sheet_keys_ok('{"set":{"noshow":{"main-9911":"노쇼"}}}')
       and not private.clean_sheet_keys_ok('{"set":{"noshow":{"main-9911":true}}}') and not private.clean_sheet_keys_ok('{"set":{"noshow":{"x":1}}}') and not private.clean_sheet_keys_ok('{"set":{"noshows":{}}}')),
    ('예전 서버 함수가 보내는 모양도 받음', private.clean_sheet_keys_ok('{"set":{"memoTxt":{"main-9911":"가"},"memoFlag":{}},"del":{"memoTxt":[]}}')),
    ('1박 노쇼', j -> 'ns' -> 'main-9911' = jsonb_build_object('d', (d - 1)::text, 'out', false)),
    ('앞 손님이 나간 날 = out', j -> 'ns' -> 'main-9912' = jsonb_build_object('d', (d - 1)::text, 'out', true)),
    ('3박은 입실일까지 거슬러 봄', j -> 'ns' -> 'main-9913' ->> 'd' = (d - 2)::text),
    ('늦게 와서 입실한 방 아님', not (j -> 'ns') ? 'main-9914'),
    ('그 밤 다시 판 방 아님', not (j -> 'ns') ? 'main-9915'),
    ('노쇼 뒤 새 손님 방 아님', not (j -> 'ns') ? 'main-9916'),
    ('노쇼 기록 없는 방 아님', not (j -> 'ns') ? 'main-9917'),
    ('어제 것(yns)', (j -> 'yns') ? 'main-9913' and (j -> 'yns') ? 'main-9916' and not (j -> 'yns') ? 'main-9911'),
    ('만들기 자료에 성함 없음', j::text not like '%가짜노쇼%' and j::text not like '%가짜새손님%' and j::text not like '%가프론트%'),
    ('예전 칸 그대로', (j -> 'rooms' -> 'main-9911' ->> 'stay') = '퇴실' and (j -> 'y') ? 'cleanSheet' and j ? 'y2' and j ? 'svc' and j ? 'prop')
  ) v(k, ok) loop n := n + 1; if r.ok is not true then f := f + 1; out := out || ' / 실패: ' || r.k; end if; end loop;
  for r in select * from (values ('fo', true), ('hk', true), ('fm', true), ('off', false)) v(k, want) loop
    perform pg_temp.who((ids ->> r.k)::uuid);
    begin s := public.noshow_resold(d)::text; exception when others then s := sqlstate; end;
    n := n + 1; if (r.want and not (s::jsonb ? 'main-9915' and not s::jsonb ? 'main-9911' and s not like '%가짜%')) or (not r.want and s <> '42501') then f := f + 1; out := out || ' / 실패: 다시 판 방 ' || r.k || '=' || s; end if;
    s := pg_temp.try(format('select public.gsheet_make_input(%L)', d)) || pg_temp.try(format('select private.noshow_rooms(%L)', d)) || pg_temp.try($q$select public.gsheet_apply_clean('{}')$q$);
    n := n + 1; if s <> '425014250142501' then f := f + 1; out := out || ' / 실패: 직원이 서버 함수 ' || r.k || '=' || s; end if;
    perform pg_temp.who(null);
  end loop;
  -- [정비 필요] 저장(roomSvc nsw): 프론트 · 키핑 개인 계정이 됨, 감사 기록에 남음
  for r in select * from (values ('fo', 'ok'), ('hk', 'ok'), ('off', 'x')) v(k, want) loop
    perform pg_temp.who((ids ->> r.k)::uuid);
    s := pg_temp.try(format('select public.ops_merge_if(%L, %L, %L, %L)', 'roomSvc', d::text || '__main-9911', jsonb_build_object('date', d::text, 'roomId', 'main-9911', 'nsw', jsonb_build_object('at', 1700000000002, 'uid', ids ->> r.k), 'log', jsonb_build_array(jsonb_build_object('at', 1700000000002, 'by', '시험' || r.k, 'uid', ids ->> r.k, 'role', upper(r.k), 'act', '정비 필요(노쇼 방)'))), '{"start":null,"cleaned":null,"done":null}'));
    perform pg_temp.who(null);
    n := n + 1; if (s = 'ok') <> (r.want = 'ok') then f := f + 1; out := out || ' / 실패: 정비 필요 저장 ' || r.k || '=' || s; end if;
  end loop;
  execute 'set local role anon'; s := pg_temp.try(format('select public.noshow_resold(%L)', d)); execute 'reset role';
  n := n + 1; if s <> '42501' then f := f + 1; out := out || ' / 실패: 로그인 전=' || s; end if;
  raise exception 'RESULT %/% 통과%', n - f, n, out;
end $t$;
