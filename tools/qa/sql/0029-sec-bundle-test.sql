-- DB 규칙 0029(파일 0056) 서버 보안 묶음 — 직급별 허용 · 거절 시험
-- 로컬 PostgreSQL(tools/qa/sql/local-pg.sh) · 시험 DB(uhc-ops-staging) 둘 다 쓸 수 있다. 가짜 계정 · 가짜 문서를 만들고 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 시험 DB에서 돌릴 때도 마지막 raise로 전부 되돌린다(auth.users · profiles · ops_docs · biz_audit 남는 것 없음).
-- 보는 것: ① 모음 · 번호 · 지점 잠금(모든 등급 · 서버 함수 예외) ② 프론트 · 시설 전용 모음 · 객실 비고 부서 칸 ③ 감사 로그 범위 · 되돌리기 권한(관리 부서장)
create or replace function pg_temp.who(u uuid, meta jsonb default null) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', (jsonb_build_object('sub', u, 'role', 'authenticated')
    || case when meta is not null then jsonb_build_object('app_metadata', meta) else '{}'::jsonb end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.try(q text) returns text language plpgsql as $w$
begin execute q; return 'ok'; exception when others then return sqlstate || ' ' || sqlerrm; end $w$;
grant execute on all functions in schema pg_temp to authenticated;

do $t$
declare
  out text := ''; fails int := 0; npass int := 0; r text; j jsonb; ok boolean; n int;
  dFO uuid := (select id from public.departments where code = 'FO' and branch_id = 'SEOCHO');
  dHK uuid := (select id from public.departments where code = 'HK' and branch_id = 'SEOCHO');
  dFM uuid := (select id from public.departments where code = 'FM' and branch_id = 'SEOCHO');
  dMG uuid := (select id from public.departments where code = 'MG' and branch_id = 'SEOCHO');
  own uuid := gen_random_uuid(); foh uuid := gen_random_uuid(); fol uuid := gen_random_uuid(); fo uuid := gen_random_uuid();
  hkh uuid := gen_random_uuid(); hk uuid := gen_random_uuid(); fmh uuid := gen_random_uuid(); fm uuid := gen_random_uuid();
  mgh uuid := gen_random_uuid(); mg uuid := gen_random_uuid(); leg uuid := gen_random_uuid();
  xfo bigint; xmg bigint; xhk bigint; own0 uuid;
begin
  perform pg_temp.who(null);
  -- OWNER: 시험 DB는 지점마다 OWNER 1명(profiles_one_super)이라 이미 있으면 그 계정을 쓴다(값을 바꾸지 않음)
  select user_id into own0 from public.profiles where branch_id = 'SEOCHO' and role = 'super_admin' and active limit 1;
  if own0 is not null then own := own0;
  else
    insert into auth.users (id) values (own);
    insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active)
      values (own, 't29.own', 't29.own@x', '시험오너', dMG, 'super_admin', false, false, true);
  end if;
  insert into auth.users (id) select unnest(array[foh, fol, fo, hkh, hk, fmh, fm, mgh, mg, leg]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) values
    (foh, 't29.foh', 't29.foh@x', '프론트부서장', dFO, 'dept_admin', false, false, true),
    (fol, 't29.fol', 't29.fol@x', '프론트책임', dFO, 'staff', true, false, true),
    (fo, 't29.fo', 't29.fo@x', '프론트일반', dFO, 'staff', false, false, true),
    (hkh, 't29.hkh', 't29.hkh@x', '키핑부서장', dHK, 'dept_admin', false, false, true),
    (hk, 't29.hk', 't29.hk@x', '키핑일반', dHK, 'staff', false, false, true),
    (fmh, 't29.fmh', 't29.fmh@x', '시설부서장', dFM, 'dept_admin', false, false, true),
    (fm, 't29.fm', 't29.fm@x', '시설일반', dFM, 'staff', false, false, true),
    (mgh, 't29.mgh', 't29.mgh@x', '관리부서장', dMG, 'dept_admin', false, false, true),
    (mg, 't29.mg', 't29.mg@x', '관리일반', dMG, 'staff', false, false, true);
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true) on conflict (branch_id) do update set legacy_dept_login = true;
  -- 가짜 문서(서버 권한으로 — 트리거 검사 없음)
  insert into public.ops_docs (col, id, data) values
    ('property', 'T29main', '{"rooms":{"a":1}}'), ('tasks', 'T29task', '{"status":"접수","fromDept":"FO","toDept":"HK","title":"t"}'),
    ('staff', 'T29staff', '{}'), ('manualStays', 'T29ms', '{"roomId":"r1"}'), ('roomNotes', 'T29room', '{"FO":{"text":"f"},"HK":{"text":"h"}}'),
    ('roomDays', 'T29day', '{"rooms":{}}');

  -- ① 모음 · 번호 · 지점 잠금 ------------------------------------------------------
  perform pg_temp.who(hk);
  r := pg_temp.try($q$update public.ops_docs set col = 'T29x' where col = 'property' and id = 'T29main'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-1 키핑 일반: 객실 마스터 모음 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set id = 'T29task2' where col = 'tasks' and id = 'T29task'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-2 키핑 일반: 업무 번호 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set col = 'T29y' where col = 'staff' and id = 'T29staff'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-3 키핑 일반: 직원 목록 모음 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set col = 'T29z' where col = 'manualStays' and id = 'T29ms'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-4 키핑 일반: 예약 문서 모음 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fo);
  r := pg_temp.try($q$update public.ops_docs set id = 'T29day2' where col = 'roomDays' and id = 'T29day'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-5 프론트 일반: 날짜별 객실 번호 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set data = data || '{"x":1}' where col = 'roomDays' and id = 'T29day'$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ①-6 프론트 일반: 날짜별 객실 내용 고치기는 그대로 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$select public.ops_merge('roomDays', 'T29day', '{"y":1}'::jsonb)$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ①-7 프론트 일반: ops_merge(같은 번호 합치기) 그대로 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(own);
  r := pg_temp.try($q$update public.ops_docs set col = 'T29x' where col = 'property' and id = 'T29main'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-8 OWNER도 모음 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set branch_id = 'ZZZ' where col = 'property' and id = 'T29main'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ①-9 OWNER도 지점 바꾸기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(null);
  r := pg_temp.try($q$update public.ops_docs set id = 'T29staff2' where col = 'staff' and id = 'T29staff'$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ①-10 서버 함수(로그인 없음)는 검사하지 않음 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- ② 프론트 · 시설 전용 모음 ---------------------------------------------------------
  perform pg_temp.who(hk);
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o1', '{"on":true}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-1 키핑 일반: 판매 중지 지정 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('manualStays', 'T29ms2', '{}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-2 키핑 일반: 예약 직접 추가 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$delete from public.ops_docs where col = 'manualStays' and id = 'T29ms'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-3 키핑 일반: 직접 추가 예약 지우기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set data = jsonb_set(data, '{FO}', '{"text":"x"}') where col = 'roomNotes' and id = 'T29room'$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-4 키핑 일반: 프론트 객실 비고 고치기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$update public.ops_docs set data = jsonb_set(data, '{HK}', '{"text":"x"}') where col = 'roomNotes' and id = 'T29room'$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-5 키핑 일반: 키핑 객실 비고는 그대로 고침 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fo);
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o2', '{"on":true}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-6 프론트 일반: 판매 중지 지정 거절(정답표 = 시설 · 관리 · OWNER) — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('manualStays', 'T29ms3', '{}')$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-7 프론트 일반: 예약 직접 추가 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$delete from public.ops_docs where col = 'manualStays' and id = 'T29ms3'$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-8 프론트 일반: 직접 추가 예약 지우기 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fm);
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o3', '{"on":true}')$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-9 시설 일반: 판매 중지 지정 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('manualStays', 'T29ms4', '{}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-10 시설 일반: 예약 직접 추가 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(mg);
  r := pg_temp.try($q$update public.ops_docs set data = data || '{"on":false}' where col = 'ooo' and id = 'T29o3'$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-11 관리 일반: 판매 중지 풀기 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('manualStays', 'T29ms5', '{}')$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-12 관리 일반: 예약 직접 추가 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(hkh);
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o4', '{"on":true}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-13 키핑 부서장: 판매 중지 지정 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(own);
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o5', '{"on":true}')$q$);
  ok := r = 'ok'; out := out || format(E'\n[%s] ②-14 OWNER: 판매 중지 지정 됨 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(leg, '{"dept":"HK"}');
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('ooo', 'T29o6', '{"on":true}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-15 키핑 공용 PIN 계정: 판매 중지 지정 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try($q$insert into public.ops_docs (col, id, data) values ('manualStays', 'T29ms6', '{}')$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ②-16 키핑 공용 PIN 계정: 예약 직접 추가 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- ③ 감사 로그 범위 · 되돌리기 ---------------------------------------------------------
  perform pg_temp.who(null);
  select count(*) into n from private.biz_audit where doc_id = 'T29ms5' and depts @> array['MG'] and depts @> array['FO'];
  ok := n >= 1; out := out || format(E'\n[%s] ③-1 관리 일반이 한 일 = 감사 줄에 관리(MG) 부서가 붙음 — %s줄', case when ok then 'PASS' else 'FAIL' end, n); if ok then npass := npass + 1; else fails := fails + 1; end if;
  select count(*) into n from private.biz_audit where doc_id = 'T29ms3' and depts @> array['MG'];
  ok := n = 0; out := out || format(E'\n[%s] ③-2 프론트 일반이 한 일에는 MG가 안 붙음 — %s줄', case when ok then 'PASS' else 'FAIL' end, n); if ok then npass := npass + 1; else fails := fails + 1; end if;
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, tbl, col, doc_id, op, depts, label)
    values ('SEOCHO', fo, '시험', 'personal', 'FO', 'public.ops_docs', 'tasks', 'T29A-FO', 'update', array['FO'], '업무') returning id into xfo;
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, tbl, col, doc_id, op, depts, label)
    values ('SEOCHO', mg, '시험', 'personal', 'FO', 'public.ops_docs', 'settings', 'T29A-MG', 'update', array['FO'], '설정') returning id into xmg;
  insert into private.biz_audit (branch_id, actor_uid, actor_name, actor_kind, actor_dept, tbl, col, doc_id, op, depts, label)
    values ('SEOCHO', hk, '시험', 'personal', 'HK', 'public.ops_docs', 'roomSvc', 'T29A-HK', 'update', array['HK'], '청소') returning id into xhk;
  perform pg_temp.who(mgh);
  j := public.audit_list('{"q":"T29A-","limit":50}'::jsonb);
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 1 and j -> 'rows' -> 0 ->> 'doc_id' = 'T29A-MG';
  out := out || format(E'\n[%s] ③-3 관리 부서장 = 관리 기록만(프론트 · 키핑 기록 안 보임) — %s', case when ok then 'PASS' else 'FAIL' end,
    coalesce((select string_agg(x ->> 'doc_id', ',') from jsonb_array_elements(j -> 'rows') x), '없음')); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xfo));
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-4 관리 부서장: 프론트 직원 기록 되돌리기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xmg));
  ok := r = 'ok'; out := out || format(E'\n[%s] ③-5 관리 부서장: 관리 직원 기록 되돌리기 권한 있음 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(foh);
  j := public.audit_list('{"q":"T29A-","limit":50}'::jsonb);
  ok := (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 3;
  out := out || format(E'\n[%s] ③-6 프론트 부서장 = 전체(3줄, 0048 그대로) — %s', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows')); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xfo));
  ok := r = 'ok'; out := out || format(E'\n[%s] ③-7 프론트 부서장: 프론트 직원 기록 되돌리기 권한 있음 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xmg));
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-8 프론트 부서장: 관리 직원 기록 되돌리기 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xhk));
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-9 프론트 부서장: 키핑 기록 되돌리기 거절(결정 35 그대로) — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(hkh);
  j := public.audit_list('{"q":"T29A-","limit":50}'::jsonb);
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 1 and j -> 'rows' -> 0 ->> 'doc_id' = 'T29A-HK';
  out := out || format(E'\n[%s] ③-10 키핑 부서장 = 키핑 기록만 — %s', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows')); if ok then npass := npass + 1; else fails := fails + 1; end if;
  r := pg_temp.try(format('select private.audit_get_for_undo(%s)', xhk));
  ok := r = 'ok'; out := out || format(E'\n[%s] ③-11 키핑 부서장: 키핑 기록 되돌리기 권한 있음 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fmh);
  j := public.audit_list('{"q":"T29A-","limit":50}'::jsonb);
  ok := not (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 0;
  out := out || format(E'\n[%s] ③-12 시설 부서장 = 시설 기록만(여기선 0줄) — %s', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows')); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fol);
  r := pg_temp.try($q$select public.audit_list('{}'::jsonb)$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-13 책임 매니저(부서장 아님) = 거절(0052 그대로) — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(fo);
  r := pg_temp.try($q$select public.audit_list('{}'::jsonb)$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-14 프론트 일반 = 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(own);
  j := public.audit_list('{"q":"T29A-","limit":50}'::jsonb);
  ok := (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') = 3;
  out := out || format(E'\n[%s] ③-15 OWNER = 전체 — %s', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows')); if ok then npass := npass + 1; else fails := fails + 1; end if;
  perform pg_temp.who(leg, '{"dept":"FO"}');
  r := pg_temp.try($q$select public.audit_list('{}'::jsonb)$q$);
  ok := r like '42501%'; out := out || format(E'\n[%s] ③-16 공용 PIN 계정 = 거절 — %s', case when ok then 'PASS' else 'FAIL' end, r); if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'시험 끝(되돌림) — 통과 %개 · 실패 %개%', npass, fails, out;
end $t$;
