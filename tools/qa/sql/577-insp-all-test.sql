-- 577(인스펙 [전체 · 나머지 이상 없음]) 서버 확인 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 모두 되돌린다. 결과는 오류 문구로 나온다
--   보는 것: 선택 칸 all이 든 체크(inspM · insp)가 지금 서버 규칙(0053 · 0061 · 0101) 그대로 저장되고 같은 값으로 다시 읽히는가 · 룸메이드 [입실 가능]은 여전히 막히는가
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-17__' || room, jsonb_build_object('date', '2030-01-17', 'roomId', room) || patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '시험'))), 20); return 'ok';
exception when others then return sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare o text := ''; hk uuid; hd uuid; fo uuid; n1 text; dHK uuid; dFO uuid; g jsonb; c0 bigint; c1 bigint; k int;
  ok jsonb := (select jsonb_agg('i' || n) from generate_series(1, 35) n);
  im jsonb; rm text := 'main-9601';
begin
  im := jsonb_build_object('v', 3, 'kind', 'out', 't0', 1, 'n', 36, 'ok', ok, 'bad', '[{"i":"i36","to":"hk","note":"가짜 메모"}]'::jsonb, 'all', 34, 'at', 1893456000000, 'by', '시험');
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select user_id, name into hk, n1 from public.profiles where login_id = 'hk02';
  select user_id into hd from public.profiles where dept_id = dHK and active and login_id <> 'hk02' order by login_id limit 1;
  select user_id into fo from public.profiles where login_id = 'fo01';
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true, title = '룸메이드', clean_name = null, home_b = 'main' where user_id = hk;
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true, title = '하우스맨', home_b = 'main' where user_id = hd;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  if exists (select 1 from public.ops_docs where id like '2030-01-17%') then raise exception '시험 날짜에 이미 기록 있음'; end if;
  perform pg_temp.who(null);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-17', jsonb_build_object('assign', jsonb_build_object(rm, n1), 'cleanSheet', jsonb_build_object(rm, '객실청소'), 'rooms', jsonb_build_object(rm, '{"stay":"퇴실"}'::jsonb)));
  select count(*) into c0 from public.chat_msgs;
  perform pg_temp.who(fo); o := o || '1 프론트 퇴실: ' || pg_temp.m(rm, '{"co":{"at":1,"by":"시험"}}') || E'\n';
  perform pg_temp.who(hk);
  o := o || '2 룸메이드 시작 · 청소 끝: ' || pg_temp.m(rm, '{"start":{"at":2,"by":"시험"}}') || ' · ' || pg_temp.m(rm, '{"cleaned":{"at":3,"by":"시험"}}') || E'\n';
  o := o || '3 룸메이드 체크 저장(O 35 · X 1 · all 34): ' || pg_temp.m(rm, jsonb_build_object('inspM', im)) || E'\n';
  select data -> 'inspM' into g from public.ops_docs where col = 'roomSvc' and id = '2030-01-17__' || rm;
  o := o || '4 룸메이드가 다시 읽음 = 보낸 값과 같음: ' || (g = im)::text || ' · all ' || coalesce(g ->> 'all', '없음') || E'\n';
  o := o || '5 룸메이드 입실 가능(막혀야 함): ' || pg_temp.m(rm, '{"done":{"at":4,"by":"시험"}}') || E'\n';
  perform pg_temp.who(hd);
  o := o || '6 하우스맨 최종 인스펙 · 입실 가능: ' || pg_temp.m(rm, jsonb_build_object('insp', im)) || ' · ' || pg_temp.m(rm, '{"done":{"at":5,"by":"시험"}}') || E'\n';
  select data into g from public.ops_docs where col = 'roomSvc' and id = '2030-01-17__' || rm;
  o := o || '7 하우스맨이 다시 읽음: insp 같음 ' || (g -> 'insp' = im)::text || ' · inspM 그대로 ' || (g -> 'inspM' = im)::text || ' · done ' || (g -> 'done' is not null)::text || E'\n';
  execute 'reset role'; perform set_config('request.jwt.claims', '', true);
  select count(*) into c1 from public.chat_msgs; o := o || '8 채팅 자동 글: ' || (c1 - c0) || E'\n';
  select count(*) into k from private.biz_audit b where b.doc_id = '2030-01-17__' || rm; o := o || '9 감사 기록 줄: ' || k || E'\n';
  raise exception E'되돌림\n%', o;
end $t$;
