-- 0124 새 예약표로 바꾸기(대표 결정 637) — 로컬 PostgreSQL 전용. 지어낸 파일 번호 · 이름. 끝에서 일부러 오류를 내어 모두 되돌린다
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role'; perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true); perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if; end $w$;
create or replace function pg_temp.q(sql text) returns text language plpgsql as $w$
declare r text; begin execute sql into r; return coalesce(r, 'null'); exception when others then return 'ERR ' || sqlstate || ' ' || sqlerrm; end $w$;
create or replace function pg_temp.seen(base text, m text) returns jsonb language sql as $w$
  select (public.gsheet_book_seen(jsonb_build_object('base', base, 'files', jsonb_build_array(jsonb_build_object('id', 'NEW', 'name', '01. 2027 [가짜] 예약표', 'mod', m), jsonb_build_object('id', 'OLD', 'name', '쓰는 것', 'mod', m), '{"id":"BAD","mod":"글자"}'::jsonb))) -> 'cands' -> 0) $w$;
grant execute on all functions in schema pg_temp to authenticated, service_role;
do $t$
declare out text := ''; np int := 0; nf int := 0; u uuid[]; T record; k text := md5('NEW'); j jsonb; lid text;
begin
  create temp table t (id text, want text, got text) on commit drop; grant all on t to authenticated;
  select array_agg(gen_random_uuid()) into u from generate_series(1, 7); insert into auth.users (id) select unnest(u);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, title, active, must_change_pin) values
    (u[1], 'b1', 'b1@x', '김프론', (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO'), 'dept_admin', '부서장', true, false),
    (u[2], 'b2', 'b2@x', '이키핑', (select id from public.departments where code = 'HK' and branch_id = 'SEOCHO'), 'staff', '룸메이드', true, false),
    (u[3], 'b3', 'b3@x', '박대표', (select id from public.departments where code = 'MG' and branch_id = 'SEOCHO'), 'super_admin', '대표', true, false),
    (u[4], 'b4', 'b4@x', '최시설', (select id from public.departments where code = 'FM' and branch_id = 'SEOCHO'), 'dept_admin', '시설 팀장', true, false),
    (u[5], 'b5', 'b5@x', '정직원', (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO'), 'staff', '매니저', true, false),
    (u[6], 'b6', 'b6@x', '한관리', (select id from public.departments where code = 'MG' and branch_id = 'SEOCHO'), 'dept_admin', '부서장', true, false),
    (u[7], 'b7', 'b7@x', '오책임', (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO'), 'staff', '책임 매니저', true, false);
  update public.profiles set lead = true where user_id = u[7];
  update public.sync_state set file_id = 'OLD', file_name = '01. 2026 [가짜] 예약표', pending = '{"x":1}', hold_at = now() where source = 'resv';
  insert into t values ('01 처음 = 번호 없음(마지막 반영 파일) · 저절로 꺼짐', '^\{"id": null, "auto": false\}$', public.gsheet_book_get()::text);
  -- 세기: 처음 본 것 0 · 같은 수정 시각 0 · 바뀌면 1씩 · 쓰는 파일과 시각이 이상한 줄은 후보 아님
  j := pg_temp.seen('m0', '2027-01-02T01:00:00Z'); insert into t values ('02 처음 본 것은 세지 않음', '^NEW 0$', j ->> 'id' || ' ' || (j ->> 'mods'));
  perform pg_temp.seen('m0', '2027-01-02T01:00:00Z'); j := pg_temp.seen('m0', '2027-01-02T01:10:00Z'); insert into t values ('02 바뀔 때만 1', '^1$', j ->> 'mods');
  j := pg_temp.seen('m0', '2027-01-02T03:20:00Z'); insert into t values ('02 2번 · 첫 바뀜 01:10 · 마지막 03:20', '^2 02:10:00$', j ->> 'mods' || ' ' || ((j ->> 'last')::timestamptz - (j ->> 'first')::timestamptz));
  j := pg_temp.seen('m1', '2027-01-02T03:30:00Z'); insert into t values ('03 쓰던 예약표에 다시 적으면 처음부터', '^0 -$', j ->> 'mods' || ' ' || coalesce(j ->> 'first', '-'));
  insert into t values ('03 쓰는 파일 · 이상한 줄은 후보가 아님', '^1$', pg_temp.q('select count(*) from private.resv_cand'));
  -- 권한
  insert into t select '04 서버 함수는 직원이 못 부름 ' || f, '^ERR 42501', x from (select 1) z, lateral (select pg_temp.who(u[3])) w, lateral (values ('get', 'select public.gsheet_book_get()'), ('seen', 'select public.gsheet_book_seen(''{}'')'), ('peek', 'select public.gsheet_book_peek(''{}'')'), ('auto', 'select public.gsheet_book_auto(''{}'')'), ('표', 'select count(*) from private.resv_cand')) v(f, s), lateral (select pg_temp.q(v.s) x) y;
  perform pg_temp.who(u[2]); insert into t values ('05 키핑은 보지도 바꾸지도 못함', '^ERR 42501.*ERR 42501', pg_temp.q('select public.resv_book()') || pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(u[4]); insert into t values ('05 시설도', '^ERR 42501', pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(u[1]); insert into t values ('06 살펴보기 전에는 고를 수 없음', '확인되지 않아', pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(null); perform public.gsheet_book_peek('{"id":"NEW","mod":"m","rooms":40,"nights":30}');
  perform pg_temp.who(u[1]); insert into t values ('06 다른 지점(호수 40%)은 고를 수 없음', '확인되지 않아', pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(null); perform public.gsheet_book_peek('{"id":"NEW","mod":"m","rooms":100,"nights":97}');
  -- 꺼져 있을 때: 바꾸지 않고 기록만 · 하루 1줄
  insert into t values ('07 꺼짐: 판정만 남김 · 두 번 불러도 1줄 · 번호 그대로', '^would would 1 -$', public.gsheet_book_auto('{"id":"NEW","from":"OLD"}') || ' ' || public.gsheet_book_auto('{"id":"NEW","from":"OLD"}') || ' ' || pg_temp.q('select count(*) from private.resv_book_log') || ' ' || coalesce(public.gsheet_book_get() ->> 'id', '-'));
  perform pg_temp.who(u[1]); j := public.resv_book(); insert into t values ('08 화면: 이름 · % · 열쇠만, 파일 번호 없음', '^t t 100 97 f$', ((j ->> 'now') like '%2026%')::text::char || ' ' || (j -> 'cands' -> 0 ->> 'key' = k)::text::char || ' ' || (j -> 'cands' -> 0 ->> 'rooms') || ' ' || (j -> 'cands' -> 0 ->> 'nights') || ' ' || (j::text ~ '"(OLD|NEW)"')::text::char);
  perform pg_temp.who(u[5]); insert into t values ('09 프론트 일반 직원: 보기는 됨(can = false) · 바꾸기 거절', '^false ERR 42501.*부서장에게 알려', (public.resv_book() ->> 'can') || ' ' || pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(u[7]); insert into t values ('09 책임 매니저(부서장 아님)도 거절', '^false ERR 42501', (public.resv_book() ->> 'can') || ' ' || pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(u[6]); insert into t values ('09 관리 부서장은 can = true', '^true$', public.resv_book() ->> 'can');
  perform pg_temp.who(u[1]);
  insert into t values ('09 프론트 부서장이 바꿈', '"ok": true', pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  insert into t values ('09 한 번 더 누르면 그대로(기록 안 늘어남)', '보이지 않|same', pg_temp.q(format('select public.resv_book_pick(%L)', k)));
  perform pg_temp.who(null); insert into t values ('09 번호 바뀜 · 멈춰 둔 반영은 지움 · 기록 1', '^NEW t 1$', (public.gsheet_book_get() ->> 'id') || ' ' || pg_temp.q('select (pending is null and hold_at is null)::text::char from public.sync_state where source = ''resv''') || ' ' || pg_temp.q('select count(*) from private.resv_book_log where act = ''switch'''));
  insert into t values ('10 감사 기록에 이름 · 누가', '^읽는 예약표 바꿈: 01. 2027 \[가짜\] 예약표 김프론$', pg_temp.q('select label || '' '' || actor_name from private.biz_audit where col = ''resv_book'' order by id desc limit 1'));
  select id::text into lid from private.resv_book_log where act = 'switch';
  perform pg_temp.who(u[5]); insert into t values ('11 일반 직원은 되돌리지 못함', '^ERR 42501', pg_temp.q('select public.resv_book_undo(' || lid || ')'));
  perform pg_temp.who(u[1]); insert into t values ('11 다른 번호로는 되돌리지 못함', '그 사이 바뀌어', pg_temp.q('select public.resv_book_undo(999999)'));
  insert into t values ('11 되돌림 → 두 번째는 거절', '2026.*그 사이 바뀌어', pg_temp.q('select public.resv_book_undo(' || lid || ')') || pg_temp.q('select public.resv_book_undo(' || lid || ')'));
  perform pg_temp.who(null); insert into t values ('11 번호가 처음 것으로', '^OLD$', public.gsheet_book_get() ->> 'id');
  -- 저절로 바꾸기
  perform pg_temp.who(u[1]); insert into t values ('12 켜기는 OWNER만', '^ERR 42501', pg_temp.q('select public.resv_book_auto_set(true)'));
  perform pg_temp.who(u[3]); insert into t values ('12 OWNER는 켬', '^true$', pg_temp.q('select public.resv_book_auto_set(true)'));
  perform pg_temp.who(null); insert into t values ('13 되돌린 파일은 저절로 다시 바꾸지 않음', '^no OLD$', public.gsheet_book_auto('{"id":"NEW","from":"OLD"}') || ' ' || (public.gsheet_book_get() ->> 'id'));
  update private.resv_cand set no_auto = false;
  insert into t values ('13 그 사이 쓰는 파일이 달라졌으면 하지 않음', '^no$', public.gsheet_book_auto('{"id":"NEW","from":"ZZZ"}'));
  lid := public.gsheet_book_auto('{"id":"NEW","from":"OLD"}');
  insert into t values ('13 켜짐: 저절로 바꿈 · 누른 사람 없음', '^switch NEW auto -$', lid || ' ' || (public.gsheet_book_get() ->> 'id') || ' ' || pg_temp.q('select how || '' '' || coalesce(by_name, ''-'') from private.resv_book_log order by id desc limit 1'));
  perform pg_temp.who(u[1]); insert into t values ('14 저절로 바뀐 것도 부서장이 되돌림', '"ok": true', pg_temp.q('select public.resv_book_undo((public.resv_book() -> ''last'' ->> ''id'')::bigint)'));
  perform pg_temp.who(null);
  for T in select * from t loop if T.got ~ T.want then np := np + 1; else nf := nf + 1; end if; out := out || case when T.got ~ T.want then '[PASS] ' else '[FAIL] ' end || T.id || ' — ' || left(T.got, 200) || E'\n'; end loop;
  raise exception E'결과 통과 % · 실패 %\n%', np, nf, out;
end $t$;
