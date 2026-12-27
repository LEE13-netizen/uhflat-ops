-- 지난 손님 채우기(대표 결정 129 = 가) — 화면이 부르는 서버 함수 guest_put_many가 약속대로인지. 새 DB 규칙 없음. **로컬 PostgreSQL 전용**
--   bash tools/qa/sql/local-pg.sh tools/qa/sql/129-guest-fill-test.sql   (이름 · 번호는 모두 지어낸 값, 끝에서 되돌림)
do $l$ begin if exists (select 1 from pg_attribute where attrelid = 'public.guest_view_log'::regclass and attname = 'uid' and attnotnull) then alter table public.guest_view_log alter column uid drop not null; end if; end $l$;
create schema t;
create or replace function t.who(u uuid) returns void language plpgsql as $w$
begin execute 'reset role'; perform set_config('request.jwt.claims', case when u is null then '' else jsonb_build_object('sub', u, 'role', 'authenticated')::text end, false); perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  if u is not null then execute 'set role authenticated'; end if; end $w$;
create or replace function t.r(room text, ci date, o date, nm text, res text, ph text default null) returns jsonb language sql as $w$
  select jsonb_build_object('room', room, 'ci', ci, 'out', o, 'name', nm, 'resNo', res, 'platform', '가짜', 'phones', case when ph is null then '[]'::jsonb else jsonb_build_array(ph) end) $w$;
grant usage on schema t to authenticated; grant execute on all functions in schema t to authenticated;
do $t$
declare u uuid := gen_random_uuid(); dd uuid; d date := (now() at time zone 'Asia/Seoul')::date; j jsonb; n int := 0; f int := 0; out text := ''; ok boolean; v0 int; a0 int; rows jsonb; docs text;
begin
  select id into dd from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  insert into auth.users (id) values (u);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values (u, 't.fill', 'fill@x', '시험부서장', dd, 'dept_admin', false, false, true);
  perform t.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, 3, 'ko'); perform t.who(null);
  select md5(coalesce(string_agg(col || id || data::text, '|' order by col, id), '')) into docs from public.ops_docs;

  rows := jsonb_build_array(t.r('main-9801', d - 45, d - 42, '가짜하나', 'ZZ-1290001', '01000001291'), t.r('main-9802', d - 95, d - 91, '가짜둘', 'ZZ-1290002', '01000001292'),
    t.r('main-9803', d - 368, d - 366, '가짜셋', 'ZZ-1290003', '01000001293'), t.r('main-9804', d - 3, d - 1, '가짜넷', 'ZZ-1290004', '01000001294'));
  perform t.who(u); j := public.guest_put_many(rows, 'resv'); perform t.who(null);
  ok := (j ->> 'ok')::int = 3 and (j ->> 'skipped')::int = 1 and not exists (select 1 from public.guest_info where room_id = 'main-9803');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 퇴실 1년 지난 줄은 서버가 받지 않음 — ' || j::text || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  ok := (select phone1 from public.guest_info where room_id = 'main-9801') is not null and (select phone1 is null and name = '가짜둘' and res_no is not null from public.guest_info where room_id = 'main-9802');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 연락처: 퇴실 3개월 안만 저장, 지난 줄은 성함 · 예약번호만' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 같은 줄 다시 = 한 줄 · 판 번호 그대로
  select sum(version), count(*) into v0, a0 from public.guest_info where room_id like 'main-98%';
  perform t.who(u); j := public.guest_put_many(rows, 'resv'); perform t.who(null);
  ok := (j ->> 'changed')::int = 0 and (select sum(version) = v0 and count(*) = a0 from public.guest_info where room_id like 'main-98%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 끊긴 뒤 같은 줄이 다시 가도 겹치지 않고 바뀌지 않음' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 다음 예약표 연동(읽은 목록에 지난 줄이 없음) → 사라짐 표시 0
  j := public.guest_put_sync(jsonb_build_array(t.r('main-9810', d, d + 2, '가짜오늘', 'ZZ-1290010')), 'SEOCHO', jsonb_build_object('from', d, 'to', d + 7, 'keys', jsonb_build_array(jsonb_build_array('main-9810', d))));
  ok := not exists (select 1 from public.guest_info where room_id in ('main-9801', 'main-9802', 'main-9804') and gone_at is not null) and (j ->> 'goneCur')::int = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 다음 연동 정리가 지난 줄(어제 퇴실 포함)을 "사라짐"으로 만들지 않음 — ' || j::text || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  -- 화면이 막는 까닭: 같은 예약번호의 취소(앞날) 줄이 있으면 서버가 그 줄을 지운다
  insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, src, version, gone_at) values ('SEOCHO', 'main-9811', d + 9, d + 10, '가짜취소', 'ZZ-1290011', 'sheet', 1, now());
  perform t.who(u); perform public.guest_put_many(jsonb_build_array(t.r('main-9812', d - 20, d - 18, '가짜취소', 'ZZ-1290011')), 'resv'); perform t.who(null);
  ok := not exists (select 1 from public.guest_info where room_id = 'main-9811');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 (알고 있는 동작) 같은 예약번호의 취소 줄은 서버가 지움 → 화면은 이런 줄을 보내지 않고 「확인 필요」' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;

  ok := docs = (select md5(coalesce(string_agg(col || id || data::text, '|' order by col, id), '')) from public.ops_docs);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 객실 상태 · 기간 · 업무 문서(ops_docs) 그대로' || E'\n'; if ok then n := n + 1; else f := f + 1; end if;
  raise exception E'\n%통과 % · 실패 % (모두 되돌림)', out, n, f;
end $t$;
