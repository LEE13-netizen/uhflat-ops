-- 0061 담당 동 · 담당 확인 안 된 방 직급별 시험 — 시험 DB(uhc-ops-staging), 0053 · 0059 · 0061 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: hk02(키핑 일반) · 다른 키핑 일반 계정 하나 · hk.admin(키핑 부서장) · fo01(프론트). 등급 · 직급 · 담당 동은 이 묶음 안에서만 바꿈
-- 객실은 시험용 main-96xx · annex-96xx, 날짜는 2030-01-16(실제 자료와 겹치지 않게)
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
-- roomSvc 문서 저장 = 화면이 실제로 쓰는 ops_merge(바뀐 칸만 + 이력 한 줄, 0020). 결과 = 성공 / 오류 문구
create or replace function pg_temp.svc(room text, extra jsonb) returns jsonb language plpgsql as $w$
begin
  perform public.ops_merge('roomSvc', '2030-01-16__' || room, jsonb_build_object('date', '2030-01-16', 'roomId', room) || extra
    || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20);
  return '{"_ok":true}';
exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm);
end $w$;
-- 화면이 실제로 쓰는 저장(ops_merge: 바뀐 칸만 + 이력 한 줄). 결과 = ok / 오류 문구
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-16__' || room, patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; r text;
  hk uuid; hk2 uuid; hkh uuid; fo uuid; dHK uuid; dFO uuid; nmHk text; nmHk2 text;
  st jsonb := jsonb_build_object('start', jsonb_build_object('at', 1, 'by', '시험'));
begin
  select user_id, name into hk, nmHk from public.profiles where login_id = 'hk02';
  select pr.user_id, pr.name into hk2, nmHk2 from public.profiles pr join public.departments dp on dp.id = pr.dept_id
   where dp.code = 'HK' and pr.role = 'staff' and pr.active and pr.login_id not in ('hk02') order by pr.login_id limit 1;
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true, title = '룸메이드', clean_name = null, home_b = 'main' where user_id = hk;
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true where user_id = hk2;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true, home_b = 'main' where user_id = hkh;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true, home_b = null where user_id = fo;
  if exists (select 1 from public.ops_docs where col = 'roomSvc' and id like '2030-01-16__%-96%') then raise exception '시험 객실 *-96xx에 이미 기록 있음'; end if;
  -- 그날 청소표 담당: main-9601 · annex-9601 = hk02 · main-9602 = 다른 계정 · main-9603 · annex-9603 = 어느 계정과도 안 맞는 이름 · 나머지 없음
  perform pg_temp.who(null);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-16',
    jsonb_build_object('assign', jsonb_build_object('main-9601', nmHk, 'annex-9601', nmHk, 'main-9602', nmHk2, 'main-9603', '가짜없는이름', 'annex-9603', '가짜없는이름')))
  on conflict (col, id) do update set data = public.ops_docs.data || excluded.data;
  -- 1 룸메이드(main) · 다른 동 내 방 시작 거절
  perform pg_temp.who(hk);
  j := pg_temp.svc('annex-9601', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 룸메이드(main) · 다른 동 내 방 시작 거절 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 룸메이드(main) · 다른 동 방 [할게요] 거절
  j := pg_temp.svc('annex-9602', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk))); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 룸메이드(main) · 다른 동 방 [할게요] 거절 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 룸메이드(main) · 같은 동 내 방 시작 허용
  j := pg_temp.svc('main-9601', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 룸메이드(main) · 같은 동 내 방 시작 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 룸메이드 · 담당 확인 안 된 방 시작 거절(148 바꿈)
  j := pg_temp.svc('main-9603', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%담당 확인이 안 된 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 룸메이드 · 담당 확인 안 된 방 시작 거절(148 바꿈) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 룸메이드 · 담당 확인 안 된 방 [할게요] 뒤 시작 허용
  j := pg_temp.svc('main-9603', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk))); ok := j ->> '_ok' = 'true';
  if ok then j := pg_temp.svc('main-9603', st); ok := j ->> '_ok' = 'true'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 룸메이드 · 담당 확인 안 된 방 [할게요] 뒤 시작 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 룸메이드 · 남의 방 거절(0053 그대로)
  j := pg_temp.svc('main-9602', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%담당입니다%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 룸메이드 · 남의 방 거절(0053 그대로) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 룸메이드 · 담당 없는 방 거절(0059 그대로)
  j := pg_temp.svc('main-9604', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%배정 안 된 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 룸메이드 · 담당 없는 방 거절(0059 그대로) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 룸메이드 · 다른 동 방 메모(단계 아님) 허용(202 읽기 · 그 밖 칸 그대로)
  j := pg_temp.svc('annex-9605', jsonb_build_object('hkMemo', '시험 메모')); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 룸메이드 · 다른 동 방 메모(단계 아님) 허용(202 읽기 · 그 밖 칸 그대로) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 룸메이드 · ops_merge 다른 동 시작 거절
  r := pg_temp.m('annex-9601', st); j := null; ok := r like '%다른 동 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 룸메이드 · ops_merge 다른 동 시작 거절 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 담당 동 빈 룸메이드 · 다른 동 내 방 시작 허용(201)
  perform pg_temp.who(null); update public.profiles set home_b = null where user_id = hk;
  perform pg_temp.who(hk);
  j := pg_temp.svc('annex-9601', st); ok := j ->> '_ok' = 'true';
  perform pg_temp.who(null); update public.profiles set home_b = 'main' where user_id = hk;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 담당 동 빈 룸메이드 · 다른 동 내 방 시작 허용(201) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 하우스맨(main) · 다른 동 시작 거절 · 같은 동 담당 없는 방 허용
  perform pg_temp.who(null); update public.profiles set title = '하우스맨' where user_id = hk;
  perform pg_temp.who(hk);
  j := pg_temp.svc('annex-9606', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%';
  if ok then j := pg_temp.svc('main-9606', st); ok := j ->> '_ok' = 'true'; end if;
  perform pg_temp.who(null); update public.profiles set title = '룸메이드' where user_id = hk;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 하우스맨(main) · 다른 동 시작 거절 · 같은 동 담당 없는 방 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 12 키핑 부서장(main) · 다른 동 시작 · 담당 바꾸기 거절, 같은 동 허용
  perform pg_temp.who(hkh);
  j := pg_temp.svc('annex-9607', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%';
  if ok then j := pg_temp.svc('annex-9608', jsonb_build_object('asg', jsonb_build_object('to', hk2::text, 'name', nmHk2))); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%'; end if;
  if ok then j := pg_temp.svc('main-9607', st); ok := j ->> '_ok' = 'true'; end if;
  if ok then j := pg_temp.svc('main-9608', jsonb_build_object('asg', jsonb_build_object('to', hk2::text, 'name', nmHk2))); ok := j ->> '_ok' = 'true'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 키핑 부서장(main) · 다른 동 시작 · 담당 바꾸기 거절, 같은 동 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 13 키핑 책임자(lead, main) · 다른 동 거절 · 같은 동 담당 없는 방 허용(키핑 전원 한 동, 담당 검사는 0053 그대로 대상 아님)
  perform pg_temp.who(null); update public.profiles set lead = true where user_id = hk;
  perform pg_temp.who(hk);
  j := pg_temp.svc('annex-9609', st); ok := j ->> '_err' = '42501' and j ->> 'msg' like '%다른 동 방%';
  if ok then j := pg_temp.svc('main-9609', st); ok := j ->> '_ok' = 'true'; end if;
  perform pg_temp.who(null); update public.profiles set lead = false where user_id = hk;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 키핑 책임자(lead, main) · 다른 동 거절 · 같은 동 담당 없는 방 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 14 프론트 · 동 검사 대상 아님
  perform pg_temp.who(fo);
  j := pg_temp.svc('annex-9610', st); ok := coalesce(j ->> 'msg', '') not like '%다른 동%' and coalesce(j ->> 'msg', '') not like '%담당 확인이 안 된%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 프론트 · 동 검사 대상 아님 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 15 공용 PIN · 대상 아님
  perform pg_temp.who('00000000-0000-0000-0000-00000000c061'::uuid, '{"dept":"HK"}'::jsonb);
  j := pg_temp.svc('annex-9611', st); ok := coalesce(j ->> 'msg', '') not like '%다른 동%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 공용 PIN · 대상 아님 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 16 서버 함수 · 허용
  perform pg_temp.who(null);
  j := pg_temp.svc('annex-9612', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 16 서버 함수 · 허용 — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 17 home_b 형식 검사(대문자 · 빈칸 거절)
  begin update public.profiles set home_b = 'Main X' where user_id = hk; ok := false; exception when check_violation then ok := true; end; j := null; r := 'check';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 17 home_b 형식 검사(대문자 · 빈칸 거절) — ' || coalesce(j::text, r, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'0061 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
