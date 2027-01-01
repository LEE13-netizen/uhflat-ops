-- 0114 시험 — **로컬 PostgreSQL 전용**. 저장소 맨 위에서: bash tools/qa/sql/0114-settle-parts-local.sh
-- 같은 순서로 넣고 읽기를 옛 함수(되돌림 파일 = 0072 정의)와 새 함수로 돌려 돌려주는 글자가 모두 같은지 본다. 값은 모두 지어낸 것. 시험 · 운영 DB에 돌리지 않는다.
\set ON_ERROR_STOP 1
create schema t;
create table t.r (n serial, ok boolean, what text, note text);
create or replace function t.ck(ok boolean, what text, note text default '') returns void language sql security definer as $w$ insert into t.r (ok, what, note) values (coalesce(ok, false), what, note) $w$;
create or replace function t.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text end, false);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is not null then execute 'set role authenticated'; end if; end $w$;
create or replace function t.x(q text) returns text language plpgsql as $w$ declare r text; begin execute q into r; return r; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create table t.u (k text primary key, id uuid);
grant usage on schema t to authenticated; grant execute on all functions in schema t to authenticated; grant select on t.u to authenticated;
do $s$ declare k text; u uuid; dd uuid; begin
  foreach k in array array['FO', 'HK', 'FM'] loop
    u := gen_random_uuid(); select id into dd from public.departments where code = k and branch_id = 'SEOCHO';
    insert into auth.users (id) values (u); insert into t.u values (k, u);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't.' || lower(k), lower(k) || '@x', '시험' || k, dd, 'staff', false, false, true);
  end loop; end $s$;
-- 지어낸 묶음(칸 수 · 메모 수 · 섞는 수에 따라 다름). v1 = 낱말 사전 없음, 한글 · 소수 · null · 빈 칸 섞음
create or replace function t.pay(seed int, n int, v int default 2) returns jsonb language sql immutable as $w$
  select jsonb_build_object('v', v, 'dual', true, 'spanFail', false,
    'cells', (select jsonb_agg(jsonb_build_array('2026-12-' || lpad((1 + g % 31)::text, 2, '0'), 200 + g % 90, g * 1000 + seed + 0.5, case when g % 3 = 0 then '아고다' else '' end, 'R' || g, 0, 0, 'm' || g)) from generate_series(1, n) g),
    'nights', (select jsonb_agg(jsonb_build_array('2026-12-01', g, 'sold', g / 3.0, '부킹', 0, '', 1, '')) from generate_series(1, n * 2) g),
    'spans', '[]'::jsonb, 'r4', '{"R1":"0001"}'::jsonb, 'book', case when seed % 2 = 0 then 'null'::jsonb else jsonb_build_object('days', jsonb_build_object('2026-12-01', jsonb_build_object('misc', seed))) end,
    'memo', (select jsonb_object_agg('g' || g, jsonb_build_object('h', md5(g::text), 't', repeat(md5((g + n)::text), 8), 'x', 'A')) from generate_series(1, n) g), 'rmap', jsonb_build_object('R' || md5(n::text), 'R1'),
    'ledger', (select jsonb_agg(jsonb_build_object('id', 'R' || g, 'amt', g * 10 + seed, 't', '2026-12-28T00:00:00Z')) from generate_series(1, n) g),
    'checks', (select jsonb_agg(jsonb_build_object('k', 'zero', 'd', '2026-12-' || lpad((1 + g % 31)::text, 2, '0'), 'room', g, 'r4', '')) from generate_series(1, n / 2) g))
    || case when v = 2 then jsonb_build_object('tk', repeat('Kabcdefgh', n)) else '{}' end || case when seed % 3 = 0 then '{"hid":{"rooms":["1018"],"n":1,"skip":""},"misc":[["2026-12-03",5000]],"colors":null}'::jsonb else '{}' end
$w$;
create table t.step (i int primary key, p jsonb);
insert into t.step select i, jsonb_build_object('branch', 'SEOCHO', 'ym', ym, 'bld', bld, 'payload', pl, 'fp', substr(md5(pl::text), 1, 32), 'cells', 3, 'nights', 4, 'src_modified', 'mod' || i) from (values
  (1, '2026-12', 'main', t.pay(1, 40)), (2, '2026-12', 'annex', t.pay(2, 60)), (3, '2026-11', 'main', t.pay(3, 30, 1)),
  (4, '2026-12', 'main', t.pay(5, 40)),       -- 금액 · 장부만 바뀜(메모 그대로)
  (5, '2026-12', 'annex', t.pay(2, 61)),      -- 모두 바뀜
  (6, '2026-12', 'main', t.pay(5, 40)),       -- 같은 묶음 다시
  (8, '2026-11', 'main', t.pay(3, 30, 2)), (9, '2026-10', 'annex', '{"v":2,"cells":[]}'), (10, '2026-10', 'annex', '{}')) q(i, ym, bld, pl);
insert into t.step select 7, p || '{"payload":{"v":1},"src_modified":"mod7"}' from t.step where i = 6;   -- 서버 함수가 "같은 묶음"일 때 보내는 꼴
insert into t.step values (11, '{"branch":"NOPE","ym":"2026-12","bld":"main","payload":{},"fp":"aaaaaaaaaaaaaaaaaaaa"}'), (12, '{"branch":"SEOCHO","ym":"2026-12","bld":"main","payload":[],"fp":"aaaaaaaaaaaaaaaaaaaa"}'),
  (13, '{"branch":"SEOCHO","ym":"2026-13","bld":"main","payload":{},"fp":"aaaaaaaaaaaaaaaaaaaa"}'), (14, '{"branch":"SEOCHO","ym":"2026-12","bld":"main","payload":{},"fp":"x"}');
insert into t.step select 15, jsonb_build_object('branch', 'SEOCHO', 'ym', '2026-12', 'bld', 'main', 'fp', repeat('c', 20), 'payload', jsonb_build_object('v', 2, 'tk', repeat('x', 8400000)));   -- 8MB 넘음
-- 한 단계 넣을 때마다 돌려준 값 + 세 달 읽기 · 서버 읽기 · 점검 수를 글자로
create table t.log (side text, i int, k text, v text, primary key (side, i, k));
create or replace function t.run(side text) returns void language plpgsql as $w$ declare s record; m text; b text; begin
  perform t.who(null); delete from public.settle_sheet_month; delete from public.sync_runs where source = 'settle';
  for s in select * from t.step order by i loop
    perform t.who(null);
    insert into t.log values (side, s.i, 'put', left(regexp_replace(t.x(format('select public.settle_sheet_put(p)::text from t.step where i = %s', s.i)), '(violates check|8MB).*', 'check'), 5));
    foreach m in array array['2026-10', '2026-11', '2026-12'] loop
      foreach b in array array['main', 'annex'] loop insert into t.log values (side, s.i, 'srv ' || m || b, (select (public.settle_sheet_srv('SEOCHO', m, b) - 'changed_at' - 'parts')::text)); end loop;
      perform t.who((select id from t.u where k = 'FO'));
      m := (select m || '=' || coalesce(string_agg(q.bld || q.payload::text || q.src_modified || q.fp || (q.changed_at = q.synced_at), '§' order by q.bld), '') from public.settle_sheet_read(m) q);
      perform t.who(null); insert into t.log values (side, s.i, 'read ' || left(m, 7), md5(m) || ' ' || length(m));
    end loop;
    perform t.who((select id from t.u where k = 'FO')); m := (select string_agg(public.settle_sheet_checks(('2026-12-01'::date + d))::text, ',' order by d) from generate_series(0, 30) d); perform t.who(null);
    insert into t.log values (side, s.i, 'checks', m);
    insert into t.log values (side, s.i, 'runs', (select count(*) || ' ' || max(msg) from public.sync_runs where source = 'settle'));
  end loop;
end $w$;
\i supabase/rollback/0114_settle_parts.down.sql
select t.ck(to_regclass('public.settle_sheet_part') is null and to_regprocedure('public.settle_sheet_parts(text,text[],jsonb)') is null, '되돌림: 새 표 · 새 함수 없음');
select t.run('old');
-- 옛 자료가 있는 채로 규칙 적용(두 번)
create table t.before as select ym, bld, payload, fp, changed_at from public.settle_sheet_month;
\i supabase/migrations/0114_settle_parts.sql
\i supabase/migrations/0114_settle_parts.sql
grant select on t.before to authenticated; select t.who((select id from t.u where k = 'FO'));
select t.ck(count(*) = 4 and bool_and(b.payload::text = r.payload::text and b.fp = r.fp and b.changed_at = r.changed_at), $q$자료가 있는 채로 적용: 읽기 글자 · 지문 · 바뀐 시각 그대로$q$, count(*)::text) from (values ($q$2026-10$q$), ($q$2026-11$q$), ($q$2026-12$q$)) m(ym) cross join lateral public.settle_sheet_read(m.ym) r left join t.before b on b.ym = m.ym and b.bld = r.bld;
select t.who(null);
select t.ck(count(*) = 4 and bool_and(b.payload::text = m.payload::text), '옛 덩어리는 지우지 않고 그대로') from public.settle_sheet_month m join t.before b using (ym, bld);
-- 되돌리면 그대로 돌아오는지
\i supabase/rollback/0114_settle_parts.down.sql
select t.ck(count(*) = 4 and bool_and(b.payload = m.payload), '되돌리면 한 덩어리가 그대로 돌아옴', count(*)::text) from public.settle_sheet_month m join t.before b using (ym, bld);
\i supabase/migrations/0114_settle_parts.sql
select t.run('new');
select t.ck(count(*) = 180 and bool_and(o.v is not distinct from n.v), '같은 순서로 넣고 읽기: 옛 함수와 모든 글자가 같음', count(*) || '개 비교 · 다른 것 ' || coalesce(string_agg(o.i || ':' || o.k, ' ') filter (where o.v is distinct from n.v), '없음'))
  from (select * from t.log where side = 'old') o full join (select * from t.log where side = 'new') n using (i, k);
select t.ck(count(*) = 15 and count(*) filter (where v like '{"cha%') = 10, '넣기 결과: 성공 10 · 거절 5(지점 없음 · 모양 · 달 · 지문 · 8MB)', string_agg(v, ' ' order by i)) from t.log where side = 'new' and k = 'put';
-- 바뀐 조각만 쓰는지: 금액만 바꾼 묶음
do $t$ declare a timestamptz; begin
  perform t.x('select public.settle_sheet_put(p)::text from t.step where i = 1'); update public.settle_sheet_part set changed_at = '2020-01-01';
  perform t.x('select public.settle_sheet_put(p)::text from t.step where i = 4');
  perform t.ck((select string_agg(part, ',' order by part) from public.settle_sheet_part where ym = '2026-12' and bld = 'main' and changed_at > '2021-01-01') = 'base,ledger', '금액만 바뀌면 금액 · 장부 조각만 다시 씀', (select string_agg(part, ',' order by part) from public.settle_sheet_part where changed_at > '2021-01-01'));
end $t$;
-- 새 읽기: 조각을 합치면 옛 읽기와 같음(장부 · 점검 빼고)
select t.who((select id from t.u where k = 'FO'));
select t.ck(count(*) = 2 and bool_and((q.base::jsonb || q.memo::jsonb) = r.payload - array['ledger', 'checks'] and q.fp = r.fp and q.synced_at = r.synced_at), '조각 읽기: 금액 + 메모 = 옛 읽기(장부 · 점검 빼고)') from public.settle_sheet_parts('2026-12', '{base,memo}') q join public.settle_sheet_read('2026-12') r using (bld);
select t.ck(bool_and(memo is null and not base::jsonb ?| array['memo', 'tk', 'rmap', 'ledger', 'checks'] and base::jsonb ?& array['cells', 'nights', 'r4', 'book']), '금액만 달라고 하면 메모는 오지 않음') from public.settle_sheet_parts('2026-12');
select t.ck(bool_and(base is null and memo::jsonb ? 'memo' and base_fp is not null), '메모만 달라고 하면 금액은 지문만') from public.settle_sheet_parts('2026-12', '{memo}');
select t.ck(bool_or(q.bld = 'main' and q.base is null) and bool_or(q.bld = 'annex' and q.base is not null), '가진 지문이 같은 동은 금액을 다시 보내지 않음') from public.settle_sheet_parts('2026-12', '{base}', (select jsonb_build_object('main', base_fp, 'annex', 'x') from public.settle_sheet_parts('2026-12') where bld = 'main')) q;
select t.ck(t.x($q$select count(*)::text from public.settle_sheet_parts('2026-12', '{ledger}')$q$) like '22023%' and t.x($q$select count(*)::text from public.settle_sheet_parts('2026-1')$q$) like '22023%', '모르는 조각 · 틀린 달은 거절');
select t.ck(t.x('select count(*)::text from public.settle_sheet_part') like '42501%', '표를 직접 못 읽음(프론트)');
select t.who(null);
select t.ck(bool_and((select sum(octet_length(data)) filter (where data <> '{}') from private.settle_sheet_split(p -> 'payload')) = octet_length((p -> 'payload')::text)), '8MB 한도: 조각 글자 수의 합 = 묶음 글자 수') from t.step where i <= 9 or i = 15;
-- 볼 사람: 옛 읽기와 같은 답
do $t$ declare kk text; a text; b text; begin
  foreach kk in array array['FO', 'HK', 'FM', 'pin', 'none'] loop
    if kk = 'pin' then perform t.who(gen_random_uuid(), '{"dept":"FO"}'); else perform t.who(coalesce((select id from t.u where t.u.k = kk), gen_random_uuid())); end if;
    a := t.x($q$select count(*)::text from public.settle_sheet_read('2026-12')$q$); b := t.x($q$select count(*)::text from public.settle_sheet_parts('2026-12')$q$);
    perform t.ck(a = b and (a = '2') = (kk = 'FO'), '볼 사람 ' || kk || ': 옛 읽기와 같음', a || ' / ' || b);
  end loop; perform t.who(null); end $t$;
select t.ck(not has_function_privilege('anon', 'public.settle_sheet_parts(text,text[],jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.settle_sheet_put(jsonb)', 'execute') and has_function_privilege('service_role', 'public.settle_sheet_put(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.settle_sheet_join(text,text,text)', 'execute'), '권한: 익명 · 직원이 넣기 · 안쪽 함수를 못 부름');
-- 1년 삭제: 달 줄이 지워지면 조각도
update public.settle_sheet_part set changed_at = now(); insert into public.settle_sheet_month (branch_id, ym, bld, payload, fp) values ('SEOCHO', '2024-01', 'main', '{}', repeat('a', 20));
select private.settle_sheet_part_put('SEOCHO', '2024-01', 'main', '{"cells":[]}'); select private.gsheet_purge();
select t.ck(not exists (select 1 from public.settle_sheet_part where ym = '2024-01') and exists (select 1 from public.settle_sheet_part where ym = '2026-12'), '12달 지난 달은 조각까지 지워지고 나머지는 그대로');
select case when ok then '[PASS] ' else '[FAIL] ' end || what || case when note <> '' then ' — ' || left(note, 300) else '' end from t.r order by n;
select case when bool_and(ok) then '결과: 통과 ' else '결과: 실패 ' end || count(*) filter (where ok) || '/' || count(*) from t.r;
