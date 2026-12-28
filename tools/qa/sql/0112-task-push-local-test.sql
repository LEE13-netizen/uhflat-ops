-- 0112 맡긴 일 휴대폰 알림(대표 결정 572 = 가) — 로컬: bash tools/qa/sql/0112-task-push-local.sh. 시험 DB에서도 그대로 돌릴 수 있다. 운영 DB에서는 돌리지 않는다.
-- 가짜 계정(t112.*) · 가짜 객실. 보낼 줄(private.chat_out)까지만 본다. 끝에서 일부러 오류를 내어 모두 되돌리므로 알림도 나가지 않는다.
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else (jsonb_build_object('sub', u, 'role', 'authenticated') || coalesce(jsonb_build_object('app_metadata', meta), '{}'))::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.ms(p_min int default 0) returns bigint language sql as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint - p_min * 60000 $$;
create or replace function pg_temp.task(p_id text, p_from text, p_to text, p jsonb default '{}') returns void language sql as $$
  insert into public.ops_docs (col, id, data) values ('tasks', p_id, jsonb_build_object('fromDept', p_from, 'toDept', p_to, 'status', '접수', 'kind', 'repair', 'priority', '일반', 'title', '비밀제목', 'detail', '비밀메모',
    'room', '비밀위치', 'roomId', 'main-1203', 'building', 'main', 'createdAt', pg_temp.ms()) || p) $$;
create or replace function pg_temp.deliv(p_id text, u uuid, p jsonb default '{}') returns void language sql as $$
  insert into public.ops_docs (col, id, data) values ('deliveries', p_id, jsonb_build_object('role', 'FO', 'uid', u, 'roomId', 'main-1203', 'b', 'main', 'items', '{"water":2}'::jsonb, 'other', '비밀메모', 'via', 'form', 'at', pg_temp.ms()) || p) $$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$ begin execute q; return 'ok'; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create or replace function pg_temp.names(p_uids jsonb, ids jsonb) returns text language sql as $$ select coalesce(string_agg(k, ',' order by k), '') from jsonb_each_text(ids) e(k, v) where p_uids ? v $$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; f int := 0; n int := 0; r record; u uuid; ids jsonb := '{}'; pv int := private.pledge_cur(); BR text := 'SEOCHO'; mark bigint; o jsonb; k int; g text; s text; aid bigint; m bigint; pin uuid := gen_random_uuid();
  d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD'); before int;
begin
  delete from public.ops_docs where col = 'duty';   -- 시험 DB에 남은 근무 기록이 섞이지 않게(끝에서 되돌림)
  for r in select * from (values ('fo', 'FO', 'staff', '', true, 'x'), ('fo2', 'FO', 'staff', '', true, ''), ('fohead', 'FO', 'dept_admin', '', true, 'x'), ('own', 'FO', 'super_admin', '', true, 'x'),
      ('hkm', 'HK', 'staff', 'main', true, 'main'), ('hka', 'HK', 'staff', 'annex', true, 'annex'), ('hk0', 'HK', 'staff', '', true, ''), ('hkoff', 'HK', 'staff', 'main', true, 'x'), ('hkgone', 'HK', 'staff', 'main', false, 'main'),
      ('headm', 'HK', 'dept_admin', 'main', true, 'x'), ('heada', 'HK', 'dept_admin', 'annex', true, 'x'), ('head0', 'HK', 'dept_admin', '', true, 'x'), ('fm', 'FM', 'staff', '', true, ''), ('fmhead', 'FM', 'dept_admin', '', true, 'x')) v(k, dp, g, hb, act, duty) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, must_change_pin, active, home_b)
    values (u, BR, 't112.' || r.k, 't112.' || r.k || '@x.invalid', '시험' || r.k, (select id from public.departments where code = r.dp and branch_id = BR), r.g::public.staff_role, false, r.act, nullif(r.hb, ''));
    if r.act then perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, u, pv, 'ko'); perform pg_temp.who(null); end if;
    if r.duty <> 'x' then insert into public.ops_docs (branch_id, col, id, data) values (BR, 'duty', 't112' || r.k, jsonb_build_object('uid', u, 'personal', true, 'type', 'start', 'dept', r.dp, 'b', r.duty, 'date', d, 'at', pg_temp.ms(60))); end if;
    ids := ids || jsonb_build_object(r.k, u);
  end loop;

  -- 경우마다: [이름, 누른 사람, 할 일(SQL), 바라는 받을 사람, 바라는 제목]. 받을 사람 '' = 알림 0건
  for r in select * from (values
    ('불출(본관) · 하우스맨 없음: 본관 · 동 빈 근무자 전원', 'fo', $q$select pg_temp.deliv('t112d1', auth.uid())$q$, 'hk0,hkm', '불출 · 본관 1203', 'deliv', '?deliv=t112d1'),
    ('신관 불출 · 하우스맨 없음: 신관 · 동 빈 근무자, 긴급', 'fo', $q$select pg_temp.deliv('t112d2', auth.uid(), '{"roomId":"annex-1405","b":"annex","urgent":true}')$q$, 'hk0,hka', '긴급 · 불출 · 신관 1405', 'deliv', '?deliv=t112d2'),
    ('프론트 → 시설 업무', 'fo', $q$select pg_temp.task('t112t1', 'FO', 'FM')$q$, 'fm', '시설 업무 · 본관 1203', 'task', '?task=t112t1'),
    ('메이드 → 시설(문제 알리기 · 인스펙)', 'hkm', $q$select pg_temp.task('t112t2', 'HK', 'FM', '{"priority":"긴급"}')$q$, 'fm', '긴급 · 시설 업무 · 본관 1203', 'task', '?task=t112t2'),
    ('객실 번호 없는 업무: 직접 친 위치는 안 넣음', 'fo', $q$select pg_temp.task('t112t3', 'FO', 'HK', '{"roomId":"","building":"annex","kind":"clean"}')$q$, 'hk0,hka', '청소 · 신관', 'task', '?task=t112t3'),
    ('시설 → 프론트', 'fm', $q$select pg_temp.task('t112t4', 'FM', 'FO', '{"kind":"issue"}')$q$, 'fo2', '이슈 · 본관 1203', 'task', '?task=t112t4'),
    ('같은 부서 업무: 안 울림', 'hkm', $q$select pg_temp.task('t112t5', 'HK', 'HK')$q$, '', '', '', ''),
    ('저절로 생긴 비번 변경: 안 울림', 'fo', $q$select pg_temp.task('pw__t112', 'FO', 'FM', '{"kind":"pwchange"}')$q$, '', '', '', ''),
    ('채팅에서 생긴 업무: 여기서는 안 울림', 'fo', $q$select pg_temp.task('chat-99112', 'FO', 'FM')$q$, '', '', '', ''),
    ('폼 표시 없는 불출(채팅 · 옛 화면): 안 울림', 'fo', $q$select pg_temp.deliv('t112d3', auth.uid(), '{"via":null}')$q$, '', '', '', ''),
    ('만든 지 31분 된 기록: 안 울림', 'fo', $q$select pg_temp.task('t112t6', 'FO', 'FM', jsonb_build_object('createdAt', pg_temp.ms(31)))$q$, '', '', '', ''),
    ('시작 · 완료 보고: 안 울림', 'fm', $q$update public.ops_docs set data = data || '{"status":"진행 중"}' where id = 't112t1'; update public.ops_docs set data = data || '{"status":"완료 대기"}' where id = 't112t1'$q$, '', '', '', ''),
    ('보통 불출 완료: 안 울림', 'hkm', $q$update public.ops_docs set data = data || '{"done":{"by":"x","partial":false}}' where id = 't112d2'$q$, '', '', '', ''),
    ('못 함 · 맡긴 사람 퇴근: 근무 중 프론트', 'hkm', $q$update public.ops_docs set data = data || '{"fail":{"why":"비밀사유"}}' where id = 't112d1'$q$, 'fo2', '못 함 · 불출 · 본관 1203', 'deliv_end', '?deliv=t112d1'),
    ('10분 안 다시 열고 또 못 함: 안 울림', 'hkm', $q$update public.ops_docs set data = data || '{"fail":null}' where id = 't112d1'; update public.ops_docs set data = data || '{"fail":{"why":"또"}}' where id = 't112d1'$q$, '', '', '', ''),
    ('못 한 불출의 다른 칸 고치기: 안 울림', 'hkm', $q$update public.ops_docs set data = data || '{"updatedAt":1}' where id = 't112d1'$q$, '', '', '', ''),
    ('조치 불가 · 맡긴 메이드 근무 중: 그 사람만', 'fm', $q$update public.ops_docs set data = data || '{"status":"보류"}' where id = 't112t2'$q$, 'hkm', '조치 불가 · 시설 업무 · 본관 1203', 'task_end', '?task=t112t2')
  ) v(nm, w, q, want, title, kind, url) loop
    n := n + 1; select coalesce(max(id), 0) into mark from private.chat_out;
    perform pg_temp.who((ids ->> r.w)::uuid); s := 'ok'; begin execute r.q; exception when others then s := sqlstate || ' ' || sqlerrm; end; perform pg_temp.who(null);
    select count(*), max(body::text)::jsonb into k, o from private.chat_out where id > mark;
    g := case when k = 0 then '' else pg_temp.names(o -> 'uids', ids) end;
    if s = 'ok' and k = (case when r.want = '' then 0 else 1 end) and g = r.want and coalesce(o ->> 'title', '') = r.title and coalesce(o ->> 'kind', '') = r.kind and coalesce(o ->> 'url', '') = r.url and coalesce(o::text, '') !~ '비밀'
      then out := out || E'\n[PASS] ' || r.nm; else f := f + 1; out := out || E'\n[FAIL] ' || r.nm || ' — ' || s || ' · ' || k || '건 · 받음 ' || g || ' · ' || coalesce(o::text, ''); end if;
  end loop;

  -- 일부만 + 맡긴 사람 근무 중(fo2)
  select max(id) into mark from private.chat_out; n := n + 1;
  perform pg_temp.who((ids ->> 'fo2')::uuid); perform pg_temp.deliv('t112d4', auth.uid());
  perform pg_temp.who((ids ->> 'hkm')::uuid); update public.ops_docs set data = data || '{"done":{"partial":true,"note":"비밀"}}' where id = 't112d4'; perform pg_temp.who(null);
  select body into o from private.chat_out where id > mark and body ->> 'kind' = 'deliv_end';
  if pg_temp.names(o -> 'uids', ids) = 'fo2' and o ->> 'title' = '일부만 · 불출 · 본관 1203' and o::text !~ '비밀' then out := out || E'\n[PASS] 일부만: 맡긴 사람 1번'; else f := f + 1; out := out || E'\n[FAIL] 일부만 ' || coalesce(o::text, '0건'); end if;

  -- 채팅으로 올린 불출: 채팅 푸시 1번만
  n := n + 1; select max(id) into mark from private.chat_out;
  perform pg_temp.who((ids ->> 'fo2')::uuid);
  m := (public.chat_send('본관 1203 생수 2병', 'cid-t112-1') ->> 'id')::bigint; perform pg_temp.deliv('t112d5', auth.uid(), '{"via":null}'); perform public.chat_link(m, 'deliveries', 't112d5'); perform pg_temp.who(null);
  select count(*), string_agg(body ->> 'kind', ',') into k, g from private.chat_out where id > mark and fn = 'push-send' and body ->> 'kind' <> 'chat';
  if k = 1 and g = 'chat-deliveries' then out := out || E'\n[PASS] 채팅 불출: 채팅 푸시 1번만'; else f := f + 1; out := out || E'\n[FAIL] 채팅 불출 ' || k || ' ' || coalesce(g, ''); end if;

  -- 한꺼번에: 12건 → 3건 + 묶음 1건, 저장은 12건 모두
  n := n + 1; delete from private.chat_out; perform pg_temp.who((ids ->> 'fohead')::uuid);
  insert into public.ops_docs (col, id, data) select 'tasks', 't112b' || i, jsonb_build_object('fromDept', 'FO', 'toDept', 'FM', 'status', '접수', 'kind', 'repair', 'roomId', 'main-12' || lpad(i::text, 2, '0'), 'createdAt', pg_temp.ms()) from generate_series(1, 12) i;
  perform pg_temp.who(null); select count(*), (array_agg(body ->> 'title' order by id desc))[1] into k, g from private.chat_out;
  if k = 4 and g = '일이 여러 건 더 왔습니다' and (select count(*) from public.ops_docs where id like 't112b%') = 12 and not exists (select 1 from private.chat_out where body ->> 'tag' like 'more-%' and (body ->> 'url' <> '' or body ->> 'ref' is not null))
    then out := out || E'\n[PASS] 12건 한꺼번에: 알림 4건 · 저장 12건'; else f := f + 1; out := out || E'\n[FAIL] 한꺼번에 ' || k || ' ' || g; end if;
  -- 많은 옛 기록 고치기 · 지우기: 0건
  n := n + 1; delete from private.chat_out; perform pg_temp.who((ids ->> 'fm')::uuid); update public.ops_docs set data = data || '{"updatedAt":5}' where id like 't112b%'; perform pg_temp.who(null);
  delete from public.ops_docs where id like 't112b%' and id <> 't112b1'; select count(*) into k from private.chat_out;
  if k = 0 then out := out || E'\n[PASS] 묶음 고치기 · 지우기: 0건'; else f := f + 1; out := out || E'\n[FAIL] 묶음 고치기 ' || k; end if;

  -- 불출은 나르는 사람 먼저: 본관 하우스맨(직함 앞뒤 공백 포함) · 동 빈 책임자 · 본관 부서장만. 신관 하우스맨 · 룸메이드는 빠짐
  n := n + 1; delete from private.chat_out; update public.profiles set title = ' 하우스맨 ' where user_id in ((ids ->> 'hkm')::uuid, (ids ->> 'hka')::uuid); update public.profiles set lead = true where user_id = (ids ->> 'hk0')::uuid;
  insert into public.ops_docs (branch_id, col, id, data) select BR, 'duty', 't112z' || x, jsonb_build_object('uid', ids ->> x, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'main', 'date', d, 'at', pg_temp.ms(60)) from unnest(array['headm', 'hkoff']) x;
  perform pg_temp.who((ids ->> 'fo')::uuid); perform pg_temp.deliv('t112h1', auth.uid()); perform pg_temp.task('t112h2', 'FO', 'HK', '{"kind":"clean"}'); perform pg_temp.who(null);
  select pg_temp.names(body -> 'uids', ids) into g from private.chat_out where body ->> 'kind' = 'deliv'; select pg_temp.names(body -> 'uids', ids) into s from private.chat_out where body ->> 'kind' = 'task';
  if g = 'headm,hk0,hkm' and s = 'headm,hk0,hkm,hkoff' then out := out || E'\n[PASS] 불출은 하우스맨 · 부서장 · 책임자만 · 청소 업무는 그 동 전원'; else f := f + 1; out := out || E'\n[FAIL] 나르는 사람 ' || coalesce(g, '-') || ' / ' || coalesce(s, '-'); end if;

  -- 근무 중 0명: 부서장(본관 부서장 + 동 빈 부서장). 맡긴 사람 · 동료도 근무 아님: 맡긴 사람
  n := n + 1; delete from public.ops_docs where col = 'duty'; delete from private.chat_out;
  perform pg_temp.who((ids ->> 'fo')::uuid); perform pg_temp.deliv('t112d6', auth.uid()); perform pg_temp.who(null); select body into o from private.chat_out;
  if pg_temp.names(o -> 'uids', ids) = 'head0,headm' then out := out || E'\n[PASS] 근무 중 0명: 그 동 부서장 · 동 빈 부서장'; else f := f + 1; out := out || E'\n[FAIL] 부서장 ' || coalesce(o::text, '0건'); end if;
  n := n + 1; delete from private.chat_out; perform pg_temp.who((ids ->> 'hkoff')::uuid); update public.ops_docs set data = data || '{"fail":{"why":"x"}}' where id = 't112d6'; perform pg_temp.who(null); select body into o from private.chat_out;
  if pg_temp.names(o -> 'uids', ids) = 'fo' then out := out || E'\n[PASS] 프론트 근무 중 0명: 맡긴 사람'; else f := f + 1; out := out || E'\n[FAIL] 맡긴 사람 ' || coalesce(o::text, '0건'); end if;
  -- 공용 PIN 계정이 맡김 · 근무 중 0명 → 못 함은 아무에게도 안 감. 저장은 됨
  n := n + 1; delete from private.chat_out; insert into public.ops_docs (branch_id, col, id, data) values (BR, 'deliveries', 't112d7', jsonb_build_object('role', 'FO', 'uid', pin, 'roomId', 'main-1203', 'b', 'main'));
  perform pg_temp.who((ids ->> 'hkoff')::uuid); update public.ops_docs set data = data || '{"fail":{"why":"x"}}' where id = 't112d7'; perform pg_temp.who(null); select count(*) into k from private.chat_out;
  if k = 0 and (select data ? 'fail' from public.ops_docs where id = 't112d7') then out := out || E'\n[PASS] 공용 계정이 맡긴 일 · 서버 저장: 0건'; else f := f + 1; out := out || E'\n[FAIL] 공용 ' || k; end if;

  -- 되돌리기: 지운 업무 되살리기
  n := n + 1; delete from private.chat_out; perform pg_temp.who((ids ->> 'own')::uuid);
  perform pg_temp.task('t112u', 'FO', 'FM'); delete from public.ops_docs where id = 't112u'; perform pg_temp.who(null);
  select id into aid from private.biz_audit where doc_id = 't112u' and op = 'delete' order by id desc limit 1; delete from private.chat_out;
  perform pg_temp.who((ids ->> 'own')::uuid); s := pg_temp.try(format('select public.audit_undo(%s, true)', aid)); perform pg_temp.who(null); select count(*) into k from private.chat_out;
  if s = 'ok' and k = 0 and exists (select 1 from public.ops_docs where id = 't112u') then out := out || E'\n[PASS] 되돌리기로 되살아난 업무: 0건'; else f := f + 1; out := out || E'\n[FAIL] 되돌리기 ' || s || ' ' || k || ' aid=' || coalesce(aid::text, '-'); end if;

  -- 직원이 새 함수를 직접 부르지 못함
  n := n + 1; perform pg_temp.who((ids ->> 'fo')::uuid); s := pg_temp.try($q$select private.task_push_put('SEOCHO', '{}', 'task', 'tasks', 'x', 'x', 'x', false, 'x')$q$); perform pg_temp.who(null);
  if s like '42501%' then out := out || E'\n[PASS] 직원은 보내기 함수를 못 부름'; else f := f + 1; out := out || E'\n[FAIL] 권한 ' || s; end if;

  -- 보내기가 고장 나도 저장은 됨
  n := n + 1; execute $x$create or replace function private.chat_out_put(p_fn text, p_msg bigint, p_body jsonb) returns bigint language plpgsql as $y$ begin raise exception 'boom'; end $y$$x$;
  perform pg_temp.who((ids ->> 'fo')::uuid); s := pg_temp.try($q$select pg_temp.task('t112e', 'FO', 'FM'), pg_temp.deliv('t112e2', auth.uid())$q$);
  perform pg_temp.who((ids ->> 'fm')::uuid); s := s || pg_temp.try($q$update public.ops_docs set data = data || '{"status":"보류"}' where id = 't112e'$q$); perform pg_temp.who(null);
  if s = 'okok' and (select data ->> 'status' from public.ops_docs where id = 't112e') = '보류' and exists (select 1 from public.ops_docs where id = 't112e2') then out := out || E'\n[PASS] 보내기 고장: 저장 3번 모두 됨'; else f := f + 1; out := out || E'\n[FAIL] 고장 ' || s; end if;

  raise exception E'%\n결과: % %/%', out, case when f = 0 then '통과' else '실패' end, n - f, n;
end $t$;
