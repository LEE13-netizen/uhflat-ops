-- 0107 시험 — **로컬 PostgreSQL 전용**. 저장소 맨 위에서:
--   bash tools/qa/sql/0107-first-checkin-local.sh
-- 이름 · 번호는 모두 지어낸 값. 시험 DB · 운영 DB에 돌리지 않는다.
\set ON_ERROR_STOP 1
\i supabase/migrations/0107_first_checkin.sql
\i supabase/migrations/0107_first_checkin.sql
create schema t;
create or replace function t.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin execute 'reset role';
  perform set_config('request.jwt.claims', case when u is null then '' else (jsonb_build_object('sub', u, 'role', 'authenticated') || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text end, false);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is not null then execute 'set role authenticated'; end if; end $w$;
create or replace function t.put(p jsonb) returns text language plpgsql as $w$ declare r jsonb; begin r := public.guest_first_put(p); return case when r ? 'again' then 'again' else 'ok' end; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create or replace function t.x(q text) returns text language plpgsql as $w$ declare n int; begin execute q; get diagnostics n = row_count; return 'ok ' || n; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
create table t.r (n serial, ok boolean, what text, note text);
create or replace function t.ck(ok boolean, what text, note text default '') returns void language sql security definer as $w$ insert into t.r (ok, what, note) values (coalesce(ok, false), what, note) $w$;
create table t.u (k text primary key, id uuid);
grant usage on schema t to authenticated; grant execute on all functions in schema t to authenticated; grant select on t.u to authenticated;
create or replace function t.sheet(rows jsonb, stays jsonb default '{}') returns jsonb language plpgsql as $w$   -- 예약표 연동 한 번: 손님 줄 → 판(실제 순서)
declare d date := (now() at time zone 'Asia/Seoul')::date; r jsonb; keys jsonb;
begin
  perform t.who(null);
  select coalesce(jsonb_agg(jsonb_build_array(e ->> 'room', e ->> 'ci')), '[]') into keys from jsonb_array_elements(rows) e;
  r := public.guest_put_sync(rows, 'SEOCHO', jsonb_build_object('from', d, 'to', d + 7, 'keys', keys));
  if stays is not null then update public.ops_docs set data = jsonb_build_object('date', d, 'rooms', (select jsonb_object_agg('main-' || n, jsonb_build_object('stay', coalesce(stays ->> n::text, '공실'))) from generate_series(9701, 9720) n)) where col = 'roomDays' and id = d::text; end if;
  return r;
end $w$;
do $s$
declare k text; u uuid; dd uuid; d date := (now() at time zone 'Asia/Seoul')::date;
begin
  foreach k in array array['FO', 'FO2', 'HK', 'FM'] loop
    u := gen_random_uuid(); select id into dd from public.departments where code = left(k, 2) and branch_id = 'SEOCHO';
    insert into auth.users (id) values (u); insert into t.u values (k, u);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't.' || lower(k), lower(k) || '@x', '시험' || k, dd, 'staff', false, false, true);
    perform t.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform t.who(null);
  end loop;
  insert into public.ops_docs (col, id, branch_id, data) values
    ('property', 'main', 'SEOCHO', jsonb_build_object('rooms', (select jsonb_object_agg('main-' || n, jsonb_build_object('no', n::text, 'b', 'main')) from generate_series(9701, 9720) n))),
    ('roomDays', d::text, 'SEOCHO', '{"rooms":{}}'),
    ('stayIndex', 'main', 'SEOCHO', jsonb_build_object('rooms', jsonb_build_object('main-9711', jsonb_build_array(jsonb_build_array(d + 1, d + 3))))) on conflict (col, id) do update set data = excluded.data;
end $s$;

do $t$
declare d date := (now() at time zone 'Asia/Seoul')::date; fo uuid := (select id from t.u where k = 'FO'); hk uuid := (select id from t.u where k = 'HK'); r text; j jsonb; g public.guest_info; v0 int; n int; doc jsonb;
  A jsonb := jsonb_build_object('room', 'main-9705', 'ci', d, 'out', d + 2, 'name', '가짜에이', 'resNo', 'ZZ1005');
  i7 int;
  X jsonb := jsonb_build_object('room', 'main-9701', 'ci', d, 'out', d + 1, 'name', '가짜당일', 'key', 'k1');
begin
  perform t.sheet(jsonb_build_array(A), '{"9705":"입실","9709":"연박","9710":"퇴실"}');
  perform t.who(hk); perform t.ck(not public.guest_first_can(), '키핑: 단추 안 보임'); perform t.who(fo); perform t.ck(public.guest_first_can(), '프론트 개인 계정: 단추 보임');
  perform t.who((select id from t.u where k = 'FM')); perform t.ck(t.put(X) like '42501%', '시설은 손님을 넣을 수 없음', t.put(X));
  perform t.who(hk); perform t.ck(t.put(X) like '42501%', '키핑은 손님을 넣을 수 없음', t.put(X));
  perform t.who(gen_random_uuid(), '{"dept":"FO"}'); r := t.put(X); perform t.ck(r like '42501%', '공용 PIN은 손님을 넣을 수 없음', r);
  perform t.who(fo);
  r := t.put(X); perform t.ck(r = 'ok', '프론트: 빈방에 당일 손님 넣기', r);
  r := t.put(X); perform t.ck(r = 'again', '같은 번호로 다시 눌러도 한 번만', r);
  r := t.put(X || '{"key":"k2","name":"가짜다른"}'); perform t.ck(r like '23P01%', '같은 방 두 번째 손님 거절', r);
  r := t.put(X || '{"key":"k3","room":"main-9709"}'); perform t.ck(r like '23P01%묵고%', '묵는 방 거절', r);
  r := t.put(X || '{"key":"k3","room":"main-9710"}'); perform t.ck(r like '23P01%퇴실 처리 전%', '퇴실 처리 전 거절', r);
  r := t.put(X || '{"key":"k3","room":"main-9705"}'); perform t.ck(r like '23P01%들어올 예약%', '오늘 예약 있는 방 거절', r);
  r := t.put(X || jsonb_build_object('key', 'k3', 'room', 'main-9711', 'out', d + 2)); perform t.ck(r like '23P01%들어올 예약%', '내일 예약과 겹치는 2박 거절', r);
  r := t.put(X || jsonb_build_object('key', 'k4', 'room', 'main-9711')); perform t.ck(r = 'ok', '같은 방 1박은 됨(내일 예약 전까지)', r);
  r := t.put(X || jsonb_build_object('key', 'k5', 'room', 'main-9712', 'ci', d + 1, 'out', d + 2)); perform t.ck(r like '22023%', '내일 손님은 거절', r);
  r := t.x('delete from public.ops_docs where col = ''manualStays'' and id = ''main-9701__' || d || ''''); perform t.ck(r like '42501%', '표시 문서를 화면에서 직접 지우기 거절', r);
  r := t.x('select public.guest_first_cancel(''main-9711__' || d || ''')'); perform t.ck(r like 'ok%', '빼기', r);
  r := t.put(X || jsonb_build_object('key', 'k6', 'room', 'main-9711')); perform t.ck(r = 'ok', '뺀 방에 새 손님(사라진 줄이 남아 있어도 됨)', r);
  perform t.x('select public.guest_first_cancel(''main-9711__' || d || ''')');
  -- 연동이 와도 남음
  perform t.who(null); select version into v0 from public.guest_info where room_id = 'main-9701' and gone_at is null;
  j := t.sheet(jsonb_build_array(A), '{"9705":"입실","9709":"연박","9710":"퇴실"}'); select * into g from public.guest_info where room_id = 'main-9701' and gone_at is null;
  perform t.ck(g.id is not null and g.version = v0 and (j ->> 'goneCur')::int = 0, '예약표에 없어도 연동이 지우지 않음 · 줄도 그대로', j::text);
  -- gsheet-resv는 답이 늦으면 같은 내용으로 한 번 더 부르고, 멈춤 때는 p_seen = null로 부른다
  select count(*) into n from private.biz_audit; select count(*) into v0 from public.guest_info;
  j := t.sheet(jsonb_build_array(A), null); perform t.ck((j ->> 'changed')::int = 0 and (select count(*) from private.biz_audit) = n and (select count(*) from public.guest_info) = v0, '같은 연동을 다시 불러도 새 줄 · 감사 기록 없음', j::text);
  j := public.guest_put_sync(p_rows => jsonb_build_array(A), p_branch => 'SEOCHO', p_seen => null); perform t.ck((j ->> 'gone')::int = 0 and (select count(*) from public.guest_info where gone_at is null and first_doc is not null) = 1, '멈춤 때(p_seen = null)도 그대로', j::text);
  -- 예약표에 들어옴: 손님 줄 먼저 → 판은 아직(확인 대기) → 표시 유지 → 판이 바뀌면 끝
  perform t.sheet(jsonb_build_array(A, X - 'key' || jsonb_build_object('resNo', 'ZZ2001', 'out', d + 2)), null);
  select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9701__' || d; select * into g from public.guest_info where room_id = 'main-9701' and gone_at is null;
  perform t.ck(doc -> 'pre' ? 'seen' and doc ->> 'nights' = '2' and g.res_no = 'ZZ2001' and g.plan_out = d + 2, '예약표에 적힘 → 한 줄로 합침(예약번호 · 퇴실일은 예약표 값), 판이 바뀌기 전에는 표시 유지', doc::text);
  perform t.sheet(jsonb_build_array(A, X - 'key' || jsonb_build_object('resNo', 'ZZ2001', 'out', d + 2)), '{"9701":"입실","9705":"입실"}');
  select count(*) into n from public.ops_docs where col = 'manualStays' and id = 'main-9701__' || d; select * into g from public.guest_info where room_id = 'main-9701' and gone_at is null;
  perform t.ck(n = 0 and g.first_doc is null, '판까지 바뀌면 표시가 저절로 없어짐');
  -- 방 바꾸기 9705 → 9706
  perform t.who(fo); r := t.x('select public.guest_first_move(''main-9705'', ''' || d || ''', ''main-9706'')'); perform t.ck(r like 'ok%', '입실 전 방 바꾸기', r);
  r := t.put(X || '{"key":"k7","room":"main-9705","name":"가짜빈자리"}'); perform t.ck(r = 'ok', '옮겨서 빈 방에는 다른 손님을 넣을 수 있음', r);
  perform t.sheet(jsonb_build_array(A), '{"9705":"입실"}'); select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9705__' || d;
  perform t.ck((select name from public.guest_info where room_id = 'main-9705' and gone_at is null) = '가짜빈자리' and (select name from public.guest_info where room_id = 'main-9706' and gone_at is null) = '가짜에이' and not doc -> 'pre' ? 'conf', '그때 예약표가 옛 방 그대로여도 두 손님이 섞이지 않음', doc -> 'pre' #>> '{}');
  perform t.who(fo); perform t.x('select public.guest_first_cancel(''main-9705__' || d || ''')');
  perform t.sheet(jsonb_build_array(A), '{"9705":"입실"}');
  select count(*) into n from public.guest_info where room_id = 'main-9705' and gone_at is null; select * into g from public.guest_info where room_id = 'main-9706' and gone_at is null;
  perform t.ck(n = 0 and g.name = '가짜에이' and g.first_doc is not null, '예약표가 옛 방이어도 옛 방에 되살아나지 않음 · 새 방 유지');
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9707"}'), '{"9707":"입실"}');
  select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9706__' || d; select count(*) into n from public.guest_info where room_id in ('main-9706', 'main-9707') and gone_at is null;
  perform t.ck(n = 2 and doc -> 'pre' ->> 'other' = 'main-9707', '예약표가 제3의 방 → 둘 다 남기고 표시', doc -> 'pre' #>> '{}');
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}'), '{"9706":"입실"}');
  select count(*) into n from public.ops_docs where col = 'manualStays' and id = 'main-9706__' || d;
  perform t.ck(n = 0 and (select gone_at is not null from public.guest_info where room_id = 'main-9707'), '예약표를 새 방으로 고치면 끝 · 제3의 방 줄은 사라짐');
  -- [예약표대로 ○○호]
  perform t.who(fo); perform t.put(X || '{"key":"kA","room":"main-9713","name":"가짜비","resNo":"ZZ3001"}');
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9714","name":"가짜비","resNo":"ZZ3001"}'), '{"9706":"입실","9714":"입실"}');
  perform t.who(fo); r := t.x('select public.guest_first_cancel(''main-9713__' || d || ''')'); perform t.who(null);
  perform t.ck(r like 'ok%' and (select string_agg(room_id, ',') from public.guest_info where res_no = 'ZZ3001' and gone_at is null) = 'main-9714', '[예약표대로] → 예약표의 방 한 줄만 남음', r);
  -- 238 그대로: 예약표에서 사라진 보통 예약은 사라짐 표시
  j := t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', jsonb_build_object('room','main-9716','ci',d,'out',d+1,'name','가짜보통','resNo','ZZ4001')), '{"9706":"입실","9716":"입실"}');
  j := t.sheet(jsonb_build_array(A || '{"room":"main-9706"}'), '{"9706":"입실"}'); perform t.ck((j ->> 'goneCur')::int = 1 and (select gone_at is not null from public.guest_info where res_no = 'ZZ4001'), '보통 예약의 사라짐 처리(238)는 그대로', j ->> 'goneCur');
  -- 파일 올리기 길(직원 로그인) · 청소표
  perform t.who(fo); perform t.put(X || '{"key":"kF","room":"main-9717","name":"가짜파일"}');
  r := t.x('select public.guest_put_many(''' || jsonb_build_array(X - 'key' || '{"room":"main-9717","name":"가짜파일"}')::text || ''', ''clean'')'); perform t.who(null);
  select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9717__' || d; perform t.ck(r like 'ok%' and not doc -> 'pre' ? 'seen', '청소표 파일은 "예약표에 적힘"으로 보지 않음', r);
  perform t.who(fo); r := t.x('select public.guest_put_many(''' || jsonb_build_array(X - 'key' || jsonb_build_object('room', 'main-9717', 'name', '가짜파일', 'out', d + 3))::text || ''', ''resv'')'); perform t.who(null);
  select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9717__' || d; perform t.ck(r like 'ok%' and doc -> 'pre' ? 'seen' and doc ->> 'nights' = '3', '예약표 파일로 올려도 합쳐짐 · 박수도 같이', r || ' ' || doc::text);
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}'), '{"9706":"입실"}'); select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9717__' || d;
  perform t.ck(doc is not null and not doc -> 'pre' ? 'seen', '적혔다가 예약표에서 다시 지워지면 표시로 돌아감');
  perform t.who(fo); perform t.x('select public.guest_first_cancel(''main-9717__' || d || ''')');
  -- 어제 먼저 입실 · 오늘 퇴실, 퇴실 처리 전
  perform t.who(null); insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src, first_doc) values ('SEOCHO', 'main-9718', d - 1, d, '가짜어제', 'manual', 'main-9718__' || (d - 1));
  insert into public.ops_docs (col, id, branch_id, data) values ('manualStays', 'main-9718__' || (d - 1), 'SEOCHO', jsonb_build_object('roomId', 'main-9718', 'start', d - 1, 'nights', 1, 'pre', '{"k":"new","at":1}'::jsonb));
  perform t.who(fo); r := t.put(X || '{"key":"kG","room":"main-9718"}'); perform t.ck(r like '23P01%퇴실 처리 전%', '먼저 입실한 손님도 퇴실 처리 전에는 새 손님 거절', r); perform t.who(null);
  delete from public.ops_docs where id like 'main-9718__%'; perform private.guest_first_tick(); perform t.ck((select first_doc is null from public.guest_info where room_id = 'main-9718'), '표시 문서가 없어지면 손님 줄 표시도 풀림');
  perform t.ck(t.x(format('select private.guest_first_day(%L, %L)', '2026-12-26', '2026-12-26 20:59+00')) like 'ok%' and t.x(format('select private.guest_first_day(%L, %L)', '2026-12-26', '2026-12-26 21:01+00')) like '22023%', '05:59에는 어제 손님 됨 · 06:01에는 거절');
  -- 원래 방으로
  perform t.who(fo); perform t.x('select public.guest_first_move(''main-9706'', ''' || d || ''', ''main-9708'')'); r := t.x('select public.guest_first_move(''main-9708'', ''' || d || ''', ''main-9706'')');
  perform t.who(null); select count(*) into n from public.ops_docs where col = 'manualStays' and data ? 'pre'; select * into g from public.guest_info where room_id = 'main-9706' and gone_at is null;
  perform t.ck(r like 'ok%' and n = 0 and g.first_doc is null, '원래 방으로 되돌리면 표시도 없어짐', r);
  -- 다른 손님이 적힘
  perform t.who(fo); perform t.put(X || '{"key":"k8","room":"main-9712","name":"KIM GAJJA"}');
  j := t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9712","name":"김가짜"}'), '{"9706":"입실","9712":"입실"}');
  select data into doc from public.ops_docs where col = 'manualStays' and id = 'main-9712__' || d; select * into g from public.guest_info where room_id = 'main-9712' and gone_at is null;
  perform t.ck((j ->> 'held')::int = 1 and doc -> 'pre' ? 'conf' and g.name = 'KIM GAJJA', '성함이 다르면 덮지 않고 표시', j::text);
  update public.ops_docs set data = jsonb_set(data, '{pre,at}', to_jsonb(((extract(epoch from now()) - 1900) * 1000)::bigint)) where col = 'manualStays' and data ? 'pre';
  n := private.guest_first_tick(); perform t.ck(n = 1 and private.guest_first_tick() = 0, '30분 뒤 알림 1번 · 다시 돌려도 더 안 씀');
  perform t.ck(not exists (select 1 from public.chat_msgs where body ~ '가짜|GAJJA|ZZ'), '채팅 글에 손님 값 없음', (select string_agg(body, ' / ') from public.chat_msgs where auto ->> 'key' = 'first_late'));
  perform t.who(fo); perform t.x('select public.guest_first_same(''main-9712__' || d || ''')');
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9712","name":"김가짜"}'), '{"9706":"입실","9712":"입실"}');
  select * into g from public.guest_info where room_id = 'main-9712' and gone_at is null; perform t.ck(g.name = '김가짜' and g.first_doc is null, '[같은 손님] 뒤 예약표 값으로 합쳐지고 끝');
  perform t.ck(not exists (select 1 from public.ops_docs where data::text ~ '가짜|GAJJA|ZZ[0-9]') and not exists (select 1 from private.biz_audit b where to_jsonb(b)::text ~ '가짜|GAJJA|ZZ[0-9]'), '모두가 읽는 문서 · 감사 기록에 손님 값 없음');
  perform t.ck((select count(*) from private.biz_audit b where to_jsonb(b)::text like '%main-9712%') >= 2, '넣기 · 끝남이 감사 기록에 남음');
  -- 타워 검토 ①: 파일 올리기(로그인 사용자) — 첫 줄 퇴실일 바뀜, 둘째 줄 표시(seen) 갱신, 셋째 줄 다른 성함(conf)
  perform t.who(fo); for i7 in 1..3 loop perform t.put(X || jsonb_build_object('key', 'u' || i7, 'room', 'main-970' || (i7 + 1), 'name', '가짜올림' || i7)); end loop;
  r := t.x(format('select public.guest_put_many(%L, ''resv'')', jsonb_build_array(X || jsonb_build_object('room', 'main-9702', 'name', '가짜올림1', 'out', d + 3), X || '{"room":"main-9703","name":"가짜올림2"}', X || '{"room":"main-9704","name":"딴사람"}'))); perform t.who(null);
  perform t.ck(r like 'ok%' and (select data ->> 'nights' = '3' and data -> 'pre' ? 'seen' from public.ops_docs where col = 'manualStays' and id = 'main-9702__' || d) and (select data -> 'pre' ? 'seen' from public.ops_docs where col = 'manualStays' and id = 'main-9703__' || d)
    and (select data -> 'pre' ? 'conf' from public.ops_docs where col = 'manualStays' and id = 'main-9704__' || d), '파일 올리기: 앞 줄 퇴실일이 바뀌어도 뒤 줄 표시까지 모두 됨', r);
  perform t.who(fo); r := t.x('update public.ops_docs set data = data || ''{"memo":"x"}'' where col = ''manualStays'' and id = ''main-9702__' || d || ''''); perform t.ck(r like '42501%', '올린 뒤에도 화면이 직접 고치기는 거절(표시가 켜진 채 남지 않음)', r); perform t.who(null);
  perform t.who(fo); r := t.put(X || jsonb_build_object('key', 'u9', 'room', 'main-9717', 'name', repeat('가', 70))); perform t.ck(r = 'ok', '긴 성함(70자)도 날것의 오류 없이 60자까지 저장', r); perform t.x('select public.guest_first_cancel(''main-9717__' || d || ''')'); perform t.who(null);
  perform t.ck(coalesce(current_setting('ops.first', true), '') = '' and coalesce(current_setting('ops.first_doc', true), '') = '', '함수가 끝나면 안쪽 표시가 꺼짐');
  -- ③ 멈춤 장치: 먼저 입실 7명 + 예약표 줄 3개 중 1개가 사라짐 → 7명은 세지 않고 1개만 정상 정리
  perform t.who(fo); foreach i7 in array array[13, 14, 19] loop perform t.put(X || jsonb_build_object('key', 'w' || i7, 'room', 'main-97' || i7, 'name', '가짜많음' || i7)); end loop; perform t.who(null);
  select count(*) into n from public.guest_info where first_doc is not null and gone_at is null;
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9717","name":"가짜사라짐"}', X || '{"room":"main-9702","name":"가짜올림1"}'), null);
  j := t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9702","name":"가짜올림1"}'), null);
  perform t.ck(n > 5 and j -> 'goneCurHold' = 'null'::jsonb and (select gone_at is not null from public.guest_info where name = '가짜사라짐') and (select count(*) from public.guest_info where first_doc is not null and gone_at is null) = n, '먼저 입실 ' || n || '명이 있어도 멈춤 장치가 켜지지 않고 사라진 1줄은 정상 정리', j::text);
  -- ② 노쇼 방: 예약표에 있으면 까닭 한 줄, 지우면 새 손님 됨 · 노쇼 기록은 남음
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}', X || '{"room":"main-9720","name":"가짜노쇼"}'), '{"9706":"입실","9720":"입실"}');
  insert into public.ops_docs (col, id, branch_id, data) values ('roomSvc', d || '__main-9720', 'SEOCHO', jsonb_build_object('date', d, 'roomId', 'main-9720', 'ns', jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint)));
  perform t.who(fo); r := t.put(X || '{"key":"n1","room":"main-9720","name":"가짜노쇼뒤"}'); perform t.ck(r like '23P01%노쇼 처리한 방%', '노쇼 방이 예약표에 남아 있으면 까닭 한 줄', r);
  perform t.sheet(jsonb_build_array(A || '{"room":"main-9706"}'), '{"9706":"입실"}');
  perform t.who(fo); r := t.put(X || '{"key":"n1","room":"main-9720","name":"가짜노쇼뒤"}'); perform t.who(null);
  perform t.ck(r = 'ok' and (select noshow_at is not null and gone_at is not null and private.guest_state(gi) = 'noshow' from public.guest_info gi where name = '가짜노쇼') and (select noshow_at is null and gone_at is null from public.guest_info where name = '가짜노쇼뒤')
    and (select data -> 'ns' = 'null'::jsonb from public.ops_docs where id = d || '__main-9720'), '예약표에서 지운 노쇼 방: 새 손님 됨 · 노쇼 시각과 상태는 장부에 그대로 · 새 손님은 노쇼 아님', r);
  update public.ops_docs set data = data || '{"ci":{"at":1}}' where id = d || '__main-9720'; perform t.who(fo); perform t.ck(t.x('select public.guest_first_cancel(''main-9720__' || d || ''')') like '22023%입실 취소%', '입실한 손님은 [입실 취소]가 먼저'); perform t.who(null);
  insert into public.ops_docs (col, id, branch_id, data) values ('roomSvc', d || '__main-9718', 'SEOCHO', jsonb_build_object('date', d, 'roomId', 'main-9718', 'ci', '{"at":1}'::jsonb));
  perform t.who(fo); r := t.put(X || '{"key":"n2","room":"main-9718","name":"가짜표시"}'); perform t.ck(r like '23P01%입실 표시가 남은%', '입실 표시가 남은 방은 까닭 한 줄', r); perform t.who(null);
end $t$;
-- 두 직원이 정말 동시에(접속 둘). 먼저 잡은 쪽이 1.5초 붙들고 있음
\! for u in FO FO2; do psql -h /tmp/pglocal-qa -p 55433 -U postgres -d ops -qtA -c "begin; select t.who((select id from t.u where k = '$u')); select t.ck(false, 'race', t.put(jsonb_build_object('room','main-9715','ci',(now() at time zone 'Asia/Seoul')::date,'out',(now() at time zone 'Asia/Seoul')::date+1,'name','race$u','key','r$u'))); select pg_sleep(1.5); commit;" >/dev/null 2>&1 & done; wait
select t.who(null) \gset
select t.ck(count(*) = 2 and count(*) filter (where note = 'ok') = 1 and count(*) filter (where note like '23P01%') = 1, '동시에 같은 방: 한 명만 됨', string_agg(note, ' / ')) from t.r where what = 'race' \gset
delete from t.r where what = 'race';
-- 되돌림: 연동이 그대로 돌고 예전 규칙(예약표에 없으면 사라짐)으로 돌아감
select t.who((select id from t.u where k = 'FO')) \gset
select t.put(jsonb_build_object('room','main-9716','ci',(now() at time zone 'Asia/Seoul')::date,'out',(now() at time zone 'Asia/Seoul')::date+1,'name','가짜되돌림','key','z')) \gset
select t.who(null) \gset
delete from public.ops_docs where col = 'manualStays' and data -> 'pre' ->> 'key' ~ '^[uwn]'; select private.guest_first_tick() \gset
delete from public.guest_info where name ~ '^가짜(올림|많음|노쇼)';
\i supabase/rollback/0107_first_checkin.down.sql
select t.sheet(('[{"room":"main-9720","ci":"' || (now() at time zone 'Asia/Seoul')::date || '","out":"' || ((now() at time zone 'Asia/Seoul')::date + 1) || '","name":"가짜끝"}]')::jsonb, '{"9720":"입실"}') \gset
-- ⑤ 사라진 줄과 산 줄이 함께 있는 방: 되돌린 뒤 연동 · 고치기가 산 줄만 고침
insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, src, version, locked, gone_at, updated_at) values ('SEOCHO', 'main-9720', (now() at time zone 'Asia/Seoul')::date, (now() at time zone 'Asia/Seoul')::date + 1, '가짜옛줄', 'manual', 1, '{}', now(), now() + interval '1 hour');
select t.sheet(('[{"room":"main-9720","ci":"' || (now() at time zone 'Asia/Seoul')::date || '","out":"' || ((now() at time zone 'Asia/Seoul')::date + 2) || '","name":"가짜끝"}]')::jsonb, '{"9720":"입실"}') \gset
select t.ck((select count(*) from public.guest_info where room_id = 'main-9720' and gone_at is null) = 1 and (select plan_out from public.guest_info where room_id = 'main-9720' and gone_at is null) = (now() at time zone 'Asia/Seoul')::date + 2 and (select gone_at is not null and version = 1 from public.guest_info where name = '가짜옛줄'), '되돌린 뒤에도 사라진 줄이 아니라 산 줄을 고침') \gset
select t.ck((select gone_at is not null from public.guest_info where name = '가짜되돌림') and not exists (select 1 from public.ops_docs where col = 'manualStays' and data ? 'pre') and to_regprocedure('public.guest_first_put(jsonb)') is null, '되돌림 파일 뒤 예전 규칙대로') \gset
\i supabase/migrations/0107_first_checkin.sql
select t.ck(to_regprocedure('public.guest_first_put(jsonb)') is not null, '되돌린 뒤 다시 적용됨') \gset
\pset tuples_only on
\pset format unaligned
select case when ok then '[PASS] ' else '[FAIL] ' end || what || case when note <> '' then ' — ' || left(note, 170) else '' end from t.r order by n;
select '결과: ' || case when bool_and(ok) then '통과 ' else '실패 ' end || count(*) filter (where ok) || '/' || count(*) from t.r;
