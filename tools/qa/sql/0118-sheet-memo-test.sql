-- 0118 청소표 메모 글(대표 결정 596) — 로컬: bash tools/qa/sql/0118-sheet-memo-local.sh. 시험 DB에서도 그대로 돌릴 수 있다. 운영 DB에서는 돌리지 않는다.
-- 가짜 계정(t118.*) · 가짜 방(main-9901 · 9902)만. 끝에서 일부러 오류를 내어 모두 되돌린다(결과 = 오류 글 "RESULT …").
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
    'changes', (select jsonb_agg(jsonb_build_object('room', x, 'fields', '["memoTxt"]'::jsonb)) from jsonb_array_elements_text(p_f) x), 'file', '{"id":"T","name":"시험","modified":"m"}'::jsonb, 'ms', 1, 'why', 'button')) $$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; d date := (now() at time zone 'Asia/Seoul')::date; u uuid; r record; s text; t1 timestamptz; ids jsonb := '{}'; a0 bigint;
begin
  select coalesce(max(id), 0) into a0 from private.biz_audit;
  for r in select * from (values ('fo', 'FO', true), ('hk', 'HK', true), ('fm', 'FM', true), ('off', 'HK', false)) v(k, dp, act) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active)
    values (u, 'SEOCHO', 't118.' || r.k, 't118.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.dp and branch_id = 'SEOCHO'), 'staff', false, r.act);
    ids := ids || jsonb_build_object(r.k, u);
  end loop;
  insert into public.clean_sheet_memo (date, room_id, txt) values (d - 400, 'main-9901', '오래된글'), (d - 300, 'main-9901', '남길글');
  perform pg_temp.put('{"memoTxt":{"main-9901":"가짜지시하나\n둘째 줄","main-9902":"가짜둘"}}', '{}', '["main-9901","main-9902"]');
  select at into t1 from public.clean_sheet_memo where date = d and room_id = 'main-9902';

  for r in select * from (values
    ('글이 줄바꿈 그대로 들어감', (select txt from public.clean_sheet_memo where date = d and room_id = 'main-9901') = E'가짜지시하나\n둘째 줄'),
    ('1년 지난 글은 지워지고 그 안은 남음', (select count(*) from public.clean_sheet_memo where room_id = 'main-9901' and date < d) = 1),
    ('그날 문서 · 연동 기록 · 감사 기록에 글 없음', not exists (select 1 from public.ops_docs where col = 'roomDays' and id = d::text and data::text like '%가짜지시%')
        and not exists (select 1 from public.sync_runs where changes::text like '%가짜지시%') and not exists (select 1 from private.biz_audit where id > a0 and (coalesce(before::text, '') || coalesce(after::text, '')) like '%가짜지시%')),
    ('연동 기록에 어느 방 메모인지 남음', exists (select 1 from public.sync_runs where changes::text like '%main-9901%' and changes::text like '%memoTxt%')),
    ('그날 문서의 반영 시각이 찍힘(화면이 다시 읽는 신호)', (select (data -> 'src' -> 'clean' ->> 'at') is not null from public.ops_docs where col = 'roomDays' and id = d::text)),
    ('1,000자는 받고 1,001자는 거절', private.clean_sheet_keys_ok(jsonb_build_object('set', jsonb_build_object('memoTxt', jsonb_build_object('main-9901', repeat('가', 1000))))) and not private.clean_sheet_keys_ok(jsonb_build_object('set', jsonb_build_object('memoTxt', jsonb_build_object('main-9901', repeat('가', 1001)))))),
    ('빈 글 · 숫자 · 이상한 방 번호 · 모르는 칸 거절', not private.clean_sheet_keys_ok('{"set":{"memoTxt":{"main-9901":""}}}') and not private.clean_sheet_keys_ok('{"set":{"memoTxt":{"main-9901":1}}}') and not private.clean_sheet_keys_ok('{"set":{"memoTxt":{"x":"a"}}}') and not private.clean_sheet_keys_ok('{"set":{"phone":{"main-9901":"a"}}}')),
    ('예전 서버 함수가 보내는 모양(메모 글 없음)도 그대로 받음', private.clean_sheet_keys_ok('{"set":{"memoFlag":{"main-9901":1},"requests":{}},"del":{"memoFlag":[]}}'))
  ) v(k, ok) loop n := n + 1; if r.ok is not true then f := f + 1; out := out || ' / 실패: ' || r.k; end if; end loop;

  perform pg_sleep(0.02); perform pg_temp.put('{"memoTxt":{"main-9902":"가짜둘"}}', '{"memoTxt":["main-9901"]}', '["main-9901"]');
  n := n + 1; if exists (select 1 from public.clean_sheet_memo where date = d and room_id = 'main-9901') or (select at from public.clean_sheet_memo where date = d and room_id = 'main-9902') <> t1 then f := f + 1; out := out || ' / 실패: 지우기 · 같은 글이면 시각 그대로'; end if;
  perform pg_temp.put('{"cleanSheet":{}}', '{}', '["main-9901"]');
  n := n + 1; if not exists (select 1 from public.clean_sheet_memo where date = d and room_id = 'main-9902') then f := f + 1; out := out || ' / 실패: 메모를 안 보내면 그대로'; end if;

  for r in select * from (values ('fo', 1), ('hk', 1), ('fm', 1), ('off', 0)) v(k, want) loop
    perform pg_temp.who((ids ->> r.k)::uuid); select count(*)::text into s from public.clean_sheet_memo where date = d and room_id = 'main-9902';
    n := n + 1; if s <> r.want::text then f := f + 1; out := out || ' / 실패: 읽기 ' || r.k || '=' || s; end if;
    s := pg_temp.try($q$insert into public.clean_sheet_memo (date, room_id, txt) values (current_date, 'main-9903', 'x')$q$) || pg_temp.try($q$update public.clean_sheet_memo set txt = 'x'$q$) || pg_temp.try($q$delete from public.clean_sheet_memo$q$) || pg_temp.try($q$select public.gsheet_apply_clean('{}')$q$);
    n := n + 1; if s <> '42501425014250142501' then f := f + 1; out := out || ' / 실패: 쓰기 ' || r.k || '=' || s; end if;
    perform pg_temp.who(null);
  end loop;
  execute 'set local role anon'; s := pg_temp.try('select 1 from public.clean_sheet_memo'); execute 'reset role';
  n := n + 1; if s <> '42501' then f := f + 1; out := out || ' / 실패: 로그인 전 읽기=' || s; end if;
  raise exception 'RESULT %/% 통과%', n - f, n, out;
end $t$;
