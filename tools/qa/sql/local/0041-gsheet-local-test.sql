-- 0041 구글 청소표 연동 — 로컬 PostgreSQL 시험(흉내 supabase-stub.sql 위에서만). 운영 · 시험 DB에 돌리지 않는다.
-- 실행: bash tools/qa/sql/local/run-0041.sh  (PostgreSQL 16이 있는 컴퓨터)
\set ON_ERROR_STOP 1
-- 0039 감사 기록 흉내: 저장 때 동작자 설정을 받아 적는다(설계 7-1 · Q7)
create table if not exists public.t_actor (col text, id text, actor text);
create or replace function public.t_actor_rec() returns trigger language plpgsql as $$
begin insert into public.t_actor values (new.col, new.id, current_setting('ops.system_actor', true)); return null; end $$;
drop trigger if exists zz_t_actor on public.ops_docs;
create trigger zz_t_actor after insert or update on public.ops_docs for each row execute function public.t_actor_rec();

do $t$
declare
  out text := ''; fails int := 0;
  today date := (now() at time zone 'Asia/Seoul')::date;
  dfo uuid := gen_random_uuid(); dhk uuid := gen_random_uuid(); dfm uuid := gen_random_uuid();
  u_owner uuid := gen_random_uuid(); u_fo uuid := gen_random_uuid(); u_hk uuid := gen_random_uuid(); u_hkh uuid := gen_random_uuid(); u_hkl uuid := gen_random_uuid(); u_fmh uuid := gen_random_uuid();
  r jsonb; doc jsonb; n int; ok boolean; err text;
  procedure_ok boolean;
  p1 jsonb; p2 jsonb;
begin
  -- 결과 적기
  -- (plpgsql 안의 작은 도우미 대신 반복 코드)
  insert into public.departments (id, code) values (dfo, 'FO'), (dhk, 'HK'), (dfm, 'FM');
  insert into public.profiles (user_id, name, role, dept_id, lead) values
    (u_owner, '오너', 'super_admin', dfo, false), (u_fo, '프론트', 'staff', dfo, false), (u_hk, '키핑', 'staff', dhk, false),
    (u_hkh, '키핑장', 'dept_admin', dhk, false), (u_hkl, '키핑책임', 'staff', dhk, true), (u_fmh, '시설장', 'dept_admin', dfm, false);

  -- 1) 예약 작업: 정리 1개만(5분 호출은 스크립트가 대신 — 설계 14장)
  select count(*) into n from cron.job where jobname = 'gsheet-purge';
  if n = 1 and not exists (select 1 from cron.job where jobname = 'gsheet-clean') then out := out || E'\n[PASS] 예약 작업: 매일 정리 1개 · 5분 호출 없음(보내기 방식)'; else fails := fails + 1; out := out || E'\n[FAIL] 예약 작업 모양'; end if;
  insert into public.sync_runs (status, why) values ('fail', 'push');
  if exists (select 1 from public.sync_runs where why = 'push') then out := out || E'\n[PASS] 반영 기록: why = push 받음'; else fails := fails + 1; out := out || E'\n[FAIL] why push'; end if;
  delete from public.sync_runs;

  -- 2) 허용 칸 검사
  ok := private.clean_sheet_keys_ok('{"set":{"cleanSheet":{"main-206":"객실청소"},"assign":{"main-206":"김가짜"},"requests":{"main-208":{"from":"11:00","to":"13:00"}}},"del":{"assign":["annex-1004"]}}');
  if ok then out := out || E'\n[PASS] 허용 칸: 정상 모양 통과'; else fails := fails + 1; out := out || E'\n[FAIL] 정상 모양 거절'; end if;
  if not private.clean_sheet_keys_ok('{"set":{"rooms":{"main-206":"x"}}}') and not private.clean_sheet_keys_ok('{"set":{"memo":{"main-206":"손님 010"}}}')
     and not private.clean_sheet_keys_ok('{"set":{"requests":{"main-208":{"from":"11:00","to":"13:00","memo":"원문"}}}}')
     and not private.clean_sheet_keys_ok('{"set":{"requests":{"main-208":{"from":"오후 2시","to":"16:00"}}}}')
     and not private.clean_sheet_keys_ok('{"set":{"assign":{"../x":"a"}}}')
     and not private.clean_sheet_keys_ok('{"del":{"assign":[1]}}') then
    out := out || E'\n[PASS] 허용 칸: 다른 칸 · 메모 원문 · 시간대 밖 글 · 이상한 객실 id 거절';
  else fails := fails + 1; out := out || E'\n[FAIL] 허용 칸 검사가 막지 못함'; end if;

  -- 3) 날짜: 오늘 · 어제만
  begin perform public.gsheet_apply_clean(jsonb_build_object('date', (today - 2)::text, 'set', '{}'::jsonb, 'changes', '[]'::jsonb)); err := null;
  exception when others then err := sqlerrm; end;
  if err like '%오늘 · 어제만%' then out := out || E'\n[PASS] 그저께 날짜 거절'; else fails := fails + 1; out := out || E'\n[FAIL] 날짜 검사: ' || coalesce(err, '통과됨'); end if;

  -- 4) 첫 반영(그 날짜 처음): 기존 roomDays 다른 칸은 그대로, 세 칸 + src.clean만
  insert into public.ops_docs (col, id, data) values ('roomDays', today::text, jsonb_build_object('date', today::text, 'rooms', '{"main-206":{"stay":"퇴실"}}'::jsonb, 'cleanSheet', '{"main-999":"재실청소"}'::jsonb, 'src', '{"reservation":{"file":"x"}}'::jsonb));
  insert into public.ops_docs (col, id, data) values
    ('roomSvc', today::text || '__main-206', '{"asg":{"name":"급한수정"},"log":[{"act":"담당 → 급한수정"}]}'),
    ('roomSvc', today::text || '__main-208', '{"asg":{"name":"급한수정"},"start":{"at":1},"log":[]}'),
    ('roomSvc', today::text || '__main-209', '{"asg":null,"log":[]}');
  p1 := jsonb_build_object('date', today::text, 'why', 'cron',
    'set', '{"cleanSheet":{"main-206":"객실청소","main-208":"재실청소"},"assign":{"main-206":"김가짜","main-208":"박가짜"},"requests":{"main-208":{"from":"11:00","to":"13:00"}}}'::jsonb,
    'del', '{"cleanSheet":[],"assign":[],"requests":[]}'::jsonb, 'revert', '["main-206","main-208"]'::jsonb,   -- 첫 반영에서는 코어가 revert를 비우지만, DB도 시작한 방은 지키는지 같이 본다
    'seen', '{"main-206":{"k":"a1","a":"b1","r":""}}'::jsonb,
    'changes', '[{"room":"main-206","fields":["cleanSheet","assign"]},{"room":"main-208","fields":["cleanSheet","assign","requests"]}]'::jsonb,
    'file', '{"id":"FILEID","name":"1208 청소표","modified":"2026-12-08T01:00:00Z"}'::jsonb, 'ms', 120);
  delete from public.t_actor;            -- 위 준비 저장(동작자 없음)은 빼고 연동 저장만 본다
  r := public.gsheet_apply_clean(p1);
  select data into doc from public.ops_docs where col = 'roomDays' and id = today::text;
  if doc -> 'rooms' is not null and doc -> 'cleanSheet' ->> 'main-999' = '재실청소' and doc -> 'cleanSheet' ->> 'main-206' = '객실청소'
     and doc -> 'assign' ->> 'main-208' = '박가짜' and doc -> 'requests' -> 'main-208' ->> 'from' = '11:00'
     and doc -> 'src' -> 'reservation' is not null and doc -> 'src' -> 'clean' ->> 'file' = '구글 연동' then
    out := out || E'\n[PASS] 저장: 세 칸은 방 단위로 합침 · 다른 칸(rooms · 예약표 src · 다른 방) 그대로';
  else fails := fails + 1; out := out || E'\n[FAIL] 저장 모양: ' || doc::text; end if;

  -- 5) 결정 33 되돌림: 시작 안 한 방만
  if (r ->> 'reverted')::int = 1
     and (select data -> 'asg' from public.ops_docs where col = 'roomSvc' and id = today::text || '__main-206') = 'null'::jsonb
     and (select data -> 'log' -> 0 ->> 'act' from public.ops_docs where col = 'roomSvc' and id = today::text || '__main-206') = '담당 → 청소표대로(구글 연동)'
     and (select data -> 'log' -> 1 ->> 'act' from public.ops_docs where col = 'roomSvc' and id = today::text || '__main-206') = '담당 → 급한수정'
     and (select data -> 'asg' ->> 'name' from public.ops_docs where col = 'roomSvc' and id = today::text || '__main-208') = '급한수정' then
    out := out || E'\n[PASS] 되돌림: 시작 안 한 방만 1실 · 방 기록 맨 앞에 한 줄 · 예전 기록 유지 · 시작한 방은 그대로';
  else fails := fails + 1; out := out || E'\n[FAIL] 되돌림: ' || r::text; end if;

  -- 6) 반영 기록에 값(이름 · 시간대)이 없음 · 상태 · 0039 동작자
  select count(*) into n from public.sync_runs where status = 'ok' and changes::text not like '%가짜%' and changes::text not like '%11:00%' and rooms_changed = 2 and why = 'cron';
  if n = 1 then out := out || E'\n[PASS] 반영 기록 1줄: 방 · 칸 이름만(담당 이름 · 시간대 없음)'; else fails := fails + 1; out := out || E'\n[FAIL] 반영 기록 ' || n; end if;
  if (select last_ok_at is not null and file_id = 'FILEID' and rooms_changed = 2 and reverted = 1 from public.sync_state where source = 'clean') then
    out := out || E'\n[PASS] 상태: 마지막 성공 · 바뀐 방 수 · 되돌린 수'; else fails := fails + 1; out := out || E'\n[FAIL] 상태'; end if;
  select count(*) into n from public.t_actor where actor = 'gsheet';
  if n >= 2 and not exists (select 1 from public.t_actor where col in ('roomDays', 'roomSvc') and coalesce(actor, '') <> 'gsheet' and id like today::text || '%') then
    out := out || E'\n[PASS] 0039 자리: 연동 저장마다 동작자 설정 ops.system_actor = gsheet';
  else fails := fails + 1; out := out || E'\n[FAIL] 동작자 설정 ' || n; end if;

  -- 7) 다음 반영: 지움(del) · 바뀐 것 없음
  r := public.gsheet_apply_clean(jsonb_build_object('date', today::text, 'set', '{}'::jsonb, 'del', '{"cleanSheet":["main-208"],"assign":["main-208"],"requests":["main-208"]}'::jsonb,
         'revert', '[]'::jsonb, 'seen', '{}'::jsonb, 'changes', '[{"room":"main-208","fields":["cleanSheet","assign","requests"]}]'::jsonb, 'file', '{"id":"FILEID","name":"1208 청소표","modified":"m2"}'::jsonb));
  select data into doc from public.ops_docs where col = 'roomDays' and id = today::text;
  if not (doc -> 'cleanSheet' ? 'main-208') and not (doc -> 'assign' ? 'main-208') and not (doc -> 'requests' ? 'main-208') and doc -> 'cleanSheet' ? 'main-206' then
    out := out || E'\n[PASS] 청소표에서 지운 방은 OPS에서도 빠짐(다른 방 그대로)'; else fails := fails + 1; out := out || E'\n[FAIL] 지우기: ' || doc::text; end if;
  select count(*) into n from public.sync_runs;
  r := public.gsheet_apply_clean(jsonb_build_object('date', today::text, 'set', '{}'::jsonb, 'del', '{}'::jsonb, 'revert', '[]'::jsonb, 'seen', '{}'::jsonb, 'changes', '[]'::jsonb, 'file', '{"id":"FILEID","name":"1208 청소표","modified":"m3"}'::jsonb));
  if (select count(*) from public.sync_runs) = n then out := out || E'\n[PASS] 바뀐 방 없음: 반영 기록 안 늘어남(상태만)'; else fails := fails + 1; out := out || E'\n[FAIL] 변경 없음에 기록이 늘어남'; end if;

  -- 8) 실패 표시: 같은 이유는 1시간에 1줄
  select count(*) into n from public.sync_runs where status = 'fail';
  perform public.gsheet_sync_mark('{"status":"fail","code":"perm","msg":"권한 없음"}'); perform public.gsheet_sync_mark('{"status":"fail","code":"perm","msg":"권한 없음"}');
  perform public.gsheet_sync_mark('{"status":"fail","code":"header","msg":"칸 위치"}');
  if (select count(*) from public.sync_runs where status = 'fail') = n + 2 and (select fail_streak from public.sync_state where source = 'clean') = 3 then
    out := out || E'\n[PASS] 실패: 같은 이유 반복은 1줄, 다른 이유는 새 줄 · 연속 실패 수 3';
  else fails := fails + 1; out := out || E'\n[FAIL] 실패 기록'; end if;
  perform public.gsheet_sync_mark('{"status":"nochange"}');
  if (select fail_streak = 0 and last_code is null from public.sync_state where source = 'clean') then out := out || E'\n[PASS] 변경 없음(성공) = 실패 표시 지움'; else fails := fails + 1; out := out || E'\n[FAIL] nochange'; end if;

  -- 9) 1분에 1번
  update public.sync_state set last_try_at = null where source = 'clean';
  if public.gsheet_try_start('cron') and not public.gsheet_try_start('button') then out := out || E'\n[PASS] 겹침 막기: 바로 다시 부르면 건너뜀'; else fails := fails + 1; out := out || E'\n[FAIL] 겹침 막기'; end if;

  -- 10) [지금 반영] 누를 수 있는 사람
  if public.gsheet_may_trigger(u_owner) and public.gsheet_may_trigger(u_fo) and public.gsheet_may_trigger(u_hkh) and public.gsheet_may_trigger(u_hkl)
     and not public.gsheet_may_trigger(u_hk) and not public.gsheet_may_trigger(u_fmh) and not public.gsheet_may_trigger(gen_random_uuid()) then
    out := out || E'\n[PASS] [지금 반영]: OWNER · 프론트 · 키핑 부서장 · 키핑 책임 매니저만(키핑 일반 · 시설 부서장 · 모르는 계정 아님)';
  else fails := fails + 1; out := out || E'\n[FAIL] 지금 반영 권한'; end if;

  -- 10-1) 예약 작업 호출 비밀(Vault)
  if public.gsheet_call_ok('anything') then fails := fails + 1; out := out || E'\n[FAIL] Vault 비밀 없는데 통과'; end if;
  insert into vault.decrypted_secrets values ('gsheet_sync_secret', 'test-secret-0123456789abcdef');
  if public.gsheet_call_ok('test-secret-0123456789abcdef') and not public.gsheet_call_ok('test-secret-0123456789abcde') and not public.gsheet_call_ok('') and not public.gsheet_call_ok(null) then
    out := out || E'\n[PASS] 호출 비밀: Vault 값과 같을 때만(없음 · 한 글자 모자람 · 빈 값 거절)'; else fails := fails + 1; out := out || E'\n[FAIL] 호출 비밀 비교'; end if;

  -- 11) 보관: 1년 지난 기록 · 7일 지난 지문 지움
  insert into public.sync_runs (at, status) values (now() - interval '400 days', 'ok');
  insert into private.gsheet_seen (date, rooms) values (today - 10, '{}');
  perform private.gsheet_purge();
  if not exists (select 1 from public.sync_runs where at < now() - interval '1 year') and not exists (select 1 from private.gsheet_seen where date = today - 10) then
    out := out || E'\n[PASS] 보관: 1년 · 7일 지난 것 지움'; else fails := fails + 1; out := out || E'\n[FAIL] 보관'; end if;

  raise notice '%', out || E'\n' || case when fails = 0 then '0041 로컬 시험(관리자 권한 부분): 통과' else '0041 로컬 시험: 실패 ' || fails end;
  if fails > 0 then raise exception '실패 %', fails; end if;
end $t$;

-- 12) 직원 권한(RLS · 칸 권한 · 실행 권한) — 로그인한 직원으로 바꿔서
grant usage on schema public, private to authenticated;
set role authenticated;
do $u$
declare n int; err text; out text := ''; fails int := 0; hk uuid; fo uuid;
begin
  select user_id into hk from public.profiles where name = '키핑'; select user_id into fo from public.profiles where name = '프론트';
  perform set_config('test.uid', hk::text, true);
  select count(*) into n from public.sync_runs;
  if n = 0 then out := out || E'\n[PASS] 키핑 일반: 반영 기록 안 보임'; else fails := fails + 1; out := out || E'\n[FAIL] 키핑 일반이 기록 ' || n || '줄 봄'; end if;
  select count(*) into n from (select last_ok_at, last_code, rooms_changed from public.sync_state) s;
  if n = 1 then out := out || E'\n[PASS] 키핑 일반: 상태 한 줄(멈춤 경고용)은 보임'; else fails := fails + 1; out := out || E'\n[FAIL] 상태 안 보임'; end if;
  begin perform file_id from public.sync_state; err := null; exception when insufficient_privilege then err := 'denied'; end;
  if err = 'denied' then out := out || E'\n[PASS] 파일 id · 시트 모양 칸은 직원에게 안 보임'; else fails := fails + 1; out := out || E'\n[FAIL] 파일 id가 보임'; end if;
  perform set_config('test.uid', fo::text, true);
  select count(*) into n from public.sync_runs;
  if n > 0 then out := out || E'\n[PASS] 프론트: 반영 기록 보임'; else fails := fails + 1; out := out || E'\n[FAIL] 프론트가 기록 못 봄'; end if;
  begin insert into public.sync_runs (status) values ('ok'); err := null; exception when insufficient_privilege then err := 'denied'; end;
  if err = 'denied' then out := out || E'\n[PASS] 직원은 반영 기록을 직접 못 씀'; else fails := fails + 1; out := out || E'\n[FAIL] 직원이 기록을 씀'; end if;
  begin perform public.gsheet_apply_clean('{}'::jsonb); err := null; exception when insufficient_privilege then err := 'denied'; end;
  if err = 'denied' then out := out || E'\n[PASS] 직원은 저장 함수를 못 부름(서버 함수만)'; else fails := fails + 1; out := out || E'\n[FAIL] 직원이 저장 함수를 부름'; end if;
  begin perform public.gsheet_call_ok('x'); err := null; exception when insufficient_privilege then err := 'denied'; end;
  if err is distinct from 'denied' then fails := fails + 1; out := out || E'\n[FAIL] 직원이 호출 비밀 확인 함수를 부름'; end if;
  begin perform public.gsheet_seen_get(current_date); err := null; exception when insufficient_privilege then err := 'denied'; end;
  if err = 'denied' then out := out || E'\n[PASS] 직원은 지문 · 보조 함수를 못 부름'; else fails := fails + 1; out := out || E'\n[FAIL] 보조 함수 열림'; end if;
  raise notice '%', out || E'\n' || case when fails = 0 then '0041 로컬 시험(직원 권한 부분): 통과' else '0041 로컬 시험(직원): 실패 ' || fails end;
  if fails > 0 then raise exception '실패 %', fails; end if;
end $u$;
reset role;
