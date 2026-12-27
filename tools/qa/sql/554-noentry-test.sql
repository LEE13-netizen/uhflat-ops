-- 554(재실 방 「못 들어감」) 서버 확인 — 시험 DB(uhc-ops-staging)에서만. 끝에서 일부러 오류를 내어 모두 되돌린다. 결과 글은 오류 문구로 나온다
--   보는 것: 이미 있는 칸 stillIn(담당 · 담당 동 검사 대상, 0053~0101)에 까닭(why)을 더해 쓰면 새 DB 규칙 없이 본인 담당 방에만 저장되는가 / 새 칸(noent)이면 검사가 빠지는가
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.m(room text, patch jsonb) returns text language plpgsql as $w$
begin perform public.ops_merge('roomSvc', '2030-01-17__' || room, jsonb_build_object('date', '2030-01-17', 'roomId', room) || patch || jsonb_build_object('log', jsonb_build_array(jsonb_build_object('at', (extract(epoch from clock_timestamp()) * 1000000)::bigint, 'act', '못 들어감'))), 20); return 'ok';
exception when others then return sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare o text := ''; hk uuid; hk2 uuid; fo uuid; fm uuid; n1 text; n2 text; dHK uuid; dFO uuid; dFM uuid; r text; k int; c0 bigint; c1 bigint; x jsonb := '{"stillIn":{"at":1,"by":"시험","why":"dnd"}}'; y jsonb := '{"noent":{"at":1,"by":"시험","why":"dnd"}}';
begin
  select user_id, name into hk, n1 from public.profiles where login_id = 'hk02';
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into dFM from public.departments where code = 'FM' and branch_id = 'SEOCHO';
  select user_id, name into hk2, n2 from public.profiles where dept_id = dHK and role = 'staff' and active and login_id <> 'hk02' order by login_id limit 1;
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into fm from public.profiles where dept_id = dFM and role = 'staff' and active order by login_id limit 1;
  update public.profiles set dept_id = dHK, role = 'staff', lead = false, active = true, title = '룸메이드', clean_name = null, home_b = 'main' where user_id = hk;
  update public.profiles set dept_id = dFO, role = 'staff', lead = false, active = true where user_id = fo;
  if exists (select 1 from public.ops_docs where id like '2030-01-17%') then raise exception '시험 날짜에 이미 기록 있음'; end if;
  perform pg_temp.who(null);
  insert into public.ops_docs (col, id, data) values ('roomDays', '2030-01-17', jsonb_build_object(
    'assign', jsonb_build_object('main-9601', n1, 'annex-9601', n1, 'main-9602', n2),
    'cleanSheet', jsonb_build_object('main-9601', '재실청소', 'annex-9601', '재실청소', 'main-9602', '재실청소', 'main-9603', '재실청소'),
    'rooms', jsonb_build_object('main-9601', '{"stay":"연박"}'::jsonb)));
  select count(*) into c0 from public.chat_msgs;
  perform pg_temp.who(hk);
  o := o || '1 메이드 · 내 방(재실) stillIn+why: ' || pg_temp.m('main-9601', x) || E'\n';
  o := o || '2 메이드 · 남의 방: ' || pg_temp.m('main-9602', x) || E'\n';
  o := o || '3 메이드 · 담당 없는 방: ' || pg_temp.m('main-9603', x) || E'\n';
  o := o || '4 메이드 · 다른 동 내 이름 방: ' || pg_temp.m('annex-9601', x) || E'\n';
  o := o || '5 메이드 · 되돌리기(null): ' || pg_temp.m('main-9601', '{"stillIn":null}') || E'\n';
  o := o || '6 메이드 · 다시 적음: ' || pg_temp.m('main-9601', '{"stillIn":{"at":2,"by":"시험","why":"refuse"}}') || E'\n';
  o := o || '7 메이드 · 나중에 청소 완료: ' || pg_temp.m('main-9601', '{"done":{"at":3,"by":"시험","kind":"재실청소"}}') || E'\n';
  o := o || '8 [비교] 새 칸 noent · 남의 방: ' || pg_temp.m('main-9602', y) || E'\n';
  o := o || '9 [비교] 새 칸 noent · 다른 동: ' || pg_temp.m('annex-9601', y) || E'\n';
  perform pg_temp.who(fo); o := o || '10 프론트 · 재실 방: ' || pg_temp.m('main-9603', x) || E'\n';
  if fm is not null then perform pg_temp.who(fm); o := o || '11 시설: ' || pg_temp.m('main-9603', '{"stillIn":{"at":9,"by":"시험","why":"in"}}') || E'\n'; end if;
  execute 'reset role'; perform set_config('request.jwt.claims', '', true);
  select data -> 'stillIn' ->> 'why' into r from public.ops_docs where id = '2030-01-17__main-9601'; o := o || '12 저장된 까닭: ' || coalesce(r, '없음') || E'\n';
  select count(*) into c1 from public.chat_msgs; o := o || '13 채팅 자동 글 늘어난 수: ' || (c1 - c0) || E'\n';
  select count(*) into k from private.biz_audit b where b.doc_id like '2030-01-17__main-9601' ; o := o || '14 감사 기록 줄: ' || k || E'\n';
  raise exception E'되돌림\n%', o;
end $t$;
