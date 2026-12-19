-- 0089 공지 고치기 판 확인(결정 355) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0089-notice-ver-local-test.sql)
-- 가짜 계정 · 가짜 객실로 시험하고 끝에서 일부러 오류를 내어 모두 되돌린다. 로컬에는 Vault · pg_net이 없어 비밀은 chat_cfg 대신 · 보내기는 "nourl/err"로 남는 것까지 본다.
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
create or replace function pg_temp.tryn(q text) returns text language plpgsql as $w$
declare v text;
begin execute q into v; return coalesce(v, 'null'); exception when others then return 'ERR ' || sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare hkh uuid; dl text; tk text; c int; out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; s text; n int; mid bigint; r record;
  fo uuid; hk uuid; hk2 uuid; own uuid; dFO uuid; dHK uuid; pv int; d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  nowms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); hk := gen_random_uuid(); hk2 := gen_random_uuid(); own := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, hk, hk2, own]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, null), (hk, 't.hk', 't.hk@x', '시험메이드', dHK, 'staff', false, 'main'),
    (hk2, 't.hk2', 't.hk2@x', '시험신관메이드', dHK, 'staff', false, 'annex'), (own, 't.own', 't.own@x', '시험오너', dFO, 'super_admin', false, null);
  perform pg_temp.who(fo);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  -- 1 프론트 직원이 부서 공지를 씀 → 읽은 판(at)
  perform pg_temp.who(fo); j := public.notice_put(null, 'FO', '시험 공지', '내용'); mid := (j ->> 'id')::bigint;
  perform pg_temp.who(null); update public.notices set at = at - interval '1 minute' where id = mid;   -- 한 트랜잭션 안 시험이라 now()가 같음 → 쓴 시각을 1분 앞으로
  s := (select at::text from public.notices where id = mid);
  -- 2 OWNER가 같은 판으로 고침 → 됨(판이 바뀜)
  perform pg_temp.who(own); j := pg_temp.tryj(format($q$select public.notice_put(%s, 'FO', '오너가 고침', '', null, null, null, %L::timestamptz)$q$, mid, s));
  -- 3 프론트 직원이 옛 판(s)으로 고침 → 40001 거절 · 고친 사람 이름
  perform pg_temp.who(fo); j2 := pg_temp.tryj(format($q$select public.notice_put(%s, 'FO', '직원이 덮어씀', '', null, null, null, %L::timestamptz)$q$, mid, s));
  ok := j ->> '_ok' = 'true' and j2 ->> '_err' = '40001' and j2 ->> 'msg' like '그 사이 시험오너님이 고쳤습니다%' and (select title from public.notices where id = mid) = '오너가 고침';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 같은 판 = 고침 · 옛 판 = 거절(고친 사람 이름) · 덮어쓰지 않음 — ' || coalesce(j2::text, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 4 새 판으로 다시 → 됨 · p_ver 없이(옛 화면) → 됨
  s := (select coalesce(edited_at, at)::text from public.notices where id = mid);
  j := pg_temp.tryj(format($q$select public.notice_put(%s, 'FO', '새 판으로 고침', '', null, null, null, %L::timestamptz)$q$, mid, s));
  j2 := pg_temp.tryj(format($q$select public.notice_put(%s, 'FO', '판 없이 고침', '')$q$, mid));
  perform pg_temp.who(null);
  ok := j ->> '_ok' = 'true' and j2 ->> '_ok' = 'true' and (select title from public.notices where id = mid) = '판 없이 고침'
        and (select count(*) from pg_proc where proname = 'notice_put') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 새 판 = 고침 · 판 없이(옛 화면) = 지금처럼 · notice_put 하나뿐' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
