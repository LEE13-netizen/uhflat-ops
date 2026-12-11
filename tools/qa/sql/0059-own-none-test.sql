-- 0059 담당 없는 방 청소 단계 저장 막기 직급별 시험 — 시험 DB(uhc-ops-staging), 0053 · 0059 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: hk02(키핑 일반) · 다른 키핑 일반 계정 하나(남의 방 판정용) · hk.admin(키핑 부서장) · fo01(프론트). 등급 · 직급은 이 묶음 안에서만 바꿈
-- 객실은 시험용 T59-*, 날짜는 2030-01-15(실제 자료와 겹치지 않게)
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
  perform public.ops_merge('roomSvc', '2030-01-15__' || room, jsonb_build_object('date', '2030-01-15', 'roomId', room) || extra
    || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20);
  return '{"_ok":true}';
exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm);
end $w$;
-- 화면이 실제로 쓰는 저장(ops_merge: 바뀐 칸만 + 이력 한 줄). 결과 = ok / 오류 문구
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-15__' || room, patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb;
  hk uuid; hk2 uuid; hkh uuid; fo uuid; dHK uuid; dFO uuid; nmHk text; nmHk2 text; r text;
  st jsonb := jsonb_build_object('start', jsonb_build_object('at', 1, 'by', '시험'));
begin
  select user_id, name into hk, nmHk from public.profiles where login_id = 'hk02';
  select pr.user_id, pr.name into hk2, nmHk2 from public.profiles pr join public.departments dp on dp.id = pr.dept_id
   where dp.code = 'HK' and pr.role = 'staff' and pr.active and pr.login_id not in ('hk02') order by pr.login_id limit 1;   -- 다른 키핑 일반 계정 하나
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true, title = '룸메이드', clean_name = null where user_id = hk;
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true where user_id = hk2;
  update public.profiles set dept_id = dHK, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  if exists (select 1 from public.ops_docs where col = 'roomSvc' and id like '2030-01-15__T59-%') then raise exception '시험 객실 T59-*에 이미 기록 있음'; end if;
  -- 그날 청소표 담당(서버가 넣음): 902 = hk02 · 903 = 다른 키핑 계정 · 904 = 어느 계정과도 안 맞는 이름 · 905 = 빈 이름 · 나머지 없음
  perform pg_temp.who(null);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-15',
    jsonb_build_object('assign', jsonb_build_object('T59-902', nmHk, 'T59-903', nmHk2, 'T59-904', '가짜없는이름', 'T59-905', '')))
  on conflict (col, id) do update set data = public.ops_docs.data || excluded.data;

  -- 1 룸메이드: 담당 없는 방(청소표에도 없음) 시작 → 거절(0059)
  perform pg_temp.who(hk);
  j := pg_temp.svc('T59-901', st);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%배정 안 된 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 룸메이드 · 담당 없는 방 시작 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 룸메이드: 청소표 담당 이름이 빈 방 시작 → 거절
  j := pg_temp.svc('T59-905', st);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%배정 안 된 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 룸메이드 · 빈 이름 방 시작 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 룸메이드: 기록 담당이 이름 · 계정 모두 빈 칸(asg {name:''}) → 거절
  j := pg_temp.svc('T59-906', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk)));   -- 먼저 내 담당으로 만들 수는 있음
  perform pg_temp.who(null);
  update public.ops_docs set data = data || jsonb_build_object('asg', jsonb_build_object('name', '')) where col = 'roomSvc' and id = '2030-01-15__T59-906';
  perform pg_temp.who(hk);
  j := pg_temp.svc('T59-906', st);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%배정 안 된 방%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 룸메이드 · 기록 담당 빈 칸 시작 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 룸메이드: [이 방 내가 할게요](asg.to = 나) 뒤 시작 → 허용
  j := pg_temp.svc('T59-901', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk)));
  ok := j ->> '_ok' = 'true';
  if ok then j := pg_temp.svc('T59-901', st); ok := j ->> '_ok' = 'true'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 룸메이드 · [이 방 내가 할게요] 뒤 시작 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 룸메이드: 청소표 담당 = 나 → 허용(0053 그대로)
  j := pg_temp.svc('T59-902', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 룸메이드 · 내 방 시작 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 룸메이드: 청소표 담당 = 다른 키핑 계정 → 거절(0053 그대로, "담당입니다")
  j := pg_temp.svc('T59-903', st);
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%담당입니다%' and j ->> 'msg' not like '%배정 안 된%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 룸메이드 · 남의 방 시작 거절(0053) — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 룸메이드: 어느 계정과도 안 맞는 이름 → 허용(148 = 가 그대로)
  j := pg_temp.svc('T59-904', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 룸메이드 · 담당 확인 안 됨 방 허용(148) — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 룸메이드: 담당 없는 방이라도 청소 단계가 아닌 칸(메모)은 허용
  j := pg_temp.svc('T59-907', jsonb_build_object('hkMemo', '시험 메모')); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 룸메이드 · 담당 없는 방 메모(단계 아님) 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 룸메이드: 담당 없는 방에서 퇴실 확인(co) · 재실 확인(stillIn)도 거절
  j := pg_temp.svc('T59-908', jsonb_build_object('co', jsonb_build_object('at', 1)));
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%배정 안 된 방%';
  if ok then j := pg_temp.svc('T59-908', jsonb_build_object('stillIn', jsonb_build_object('at', 1))); ok := j ->> '_err' = '42501'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 룸메이드 · 담당 없는 방 co · stillIn 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 하우스맨: 담당 없는 방 시작 → 허용(대상 아님)
  perform pg_temp.who(null); update public.profiles set title = '하우스맨' where user_id = hk;
  perform pg_temp.who(hk);
  j := pg_temp.svc('T59-909', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 하우스맨 · 담당 없는 방 시작 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null); update public.profiles set title = '룸메이드' where user_id = hk;

  -- 11 책임자(lead): 허용(대상 아님)
  update public.profiles set lead = true where user_id = hk;
  perform pg_temp.who(hk);
  j := pg_temp.svc('T59-910', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 키핑 책임자 · 담당 없는 방 시작 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null); update public.profiles set lead = false where user_id = hk;

  -- 12 키핑 부서장: 허용
  perform pg_temp.who(hkh);
  j := pg_temp.svc('T59-911', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 키핑 부서장 · 담당 없는 방 시작 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 13 프론트: 0059 거절 문구가 나오지 않음(검사 대상 아님 — 다른 규칙 결과와 상관없이 "배정 안 된" 문구 없음)
  perform pg_temp.who(fo);
  j := pg_temp.svc('T59-912', st);
  ok := coalesce(j ->> 'msg', '') not like '%배정 안 된%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 프론트 · 0059 검사 대상 아님 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 14 공용 PIN(legacy, 프로필 없음): 0059 거절 문구 없음
  perform pg_temp.who('00000000-0000-0000-0000-00000000c059'::uuid, '{"dept":"HK"}'::jsonb);
  j := pg_temp.svc('T59-913', st);
  ok := coalesce(j ->> 'msg', '') not like '%배정 안 된%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 공용 PIN · 0059 검사 대상 아님 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 15 서버 함수(로그인 없음): 허용
  perform pg_temp.who(null);
  j := pg_temp.svc('T59-914', st); ok := j ->> '_ok' = 'true';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 서버 함수 · 허용 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 16 룸메이드: 담당 칸을 남에게 넘기기 → 거절(0053 ① 그대로)
  perform pg_temp.who(hk);
  j := pg_temp.svc('T59-902', jsonb_build_object('asg', jsonb_build_object('to', hk2::text, 'name', nmHk2)));
  ok := j ->> '_err' = '42501' and j ->> 'msg' like '%부서장이 바꿉니다%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 16 룸메이드 · 담당 남에게 넘기기 거절(0053) — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 17 화면 저장(ops_merge): 남의 방(청소표 담당 = 다른 계정) [할게요] 없이 시작 → 거절(0053 그대로)
  perform pg_temp.who(null);
  update public.ops_docs set data = data || jsonb_build_object('assign', (data -> 'assign') || jsonb_build_object('T59-915', nmHk2, 'T59-916', nmHk2)) where col = 'roomDays' and id = '2030-01-15';
  perform pg_temp.who(hk);
  r := pg_temp.m('T59-915', st);
  ok := r like '%담당입니다%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 17 ops_merge · 남의 방 시작 거절(0053) — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 18 화면 저장(ops_merge): 남의 방 [이 방 내가 할게요] 뒤 시작 → 허용(0053부터 있던 거절 문제를 0059가 고침)
  r := pg_temp.m('T59-916', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk)));
  ok := r = 'ok';
  if ok then r := pg_temp.m('T59-916', st); ok := r = 'ok'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 18 ops_merge · 남의 방 [할게요] 뒤 시작 허용(고침) — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 19 화면 저장(ops_merge): 담당 없는 방 시작 거절 → [할게요] 뒤 허용
  r := pg_temp.m('T59-917', st);
  ok := r like '%배정 안 된 방%';
  if ok then r := pg_temp.m('T59-917', jsonb_build_object('asg', jsonb_build_object('to', hk::text, 'name', nmHk))); ok := r = 'ok'; end if;
  if ok then r := pg_temp.m('T59-917', st); ok := r = 'ok'; end if;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 19 ops_merge · 담당 없는 방 거절 → [할게요] 뒤 허용 — ' || r || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'0059 시험 결과(되돌림): 통과 % / 실패 %\n%', npass, fails, out;
end $t$;
