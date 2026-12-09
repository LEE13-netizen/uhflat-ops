-- 0039 업무 감사 기록 · 되돌리기 시험 — 시험 DB(uhc-ops-staging)에서만, 0039 적용 뒤. 로컬 임시 DB에서도 같은 파일(supabase/tests/0039/run.sh).
-- 끝에서 일부러 오류를 내어 시험 행 · 등급 변경 · 계정 삭제를 모두 되돌린다(결과는 그 오류 글). 운영 DB에서는 돌리지 않는다.
-- 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반) · mn01(등급을 잠시 바꿔 씀) · hk.admin(키핑 부서장) · hk02(키핑 일반)
-- 손님 · 메모 값은 지어낸 값이다(가짜메모 · 가짜손님 · 01000000000). 설계 11장 1~16 · 14-1 · 14-2 · 14-3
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
create or replace function pg_temp.tryj(q text) returns jsonb language plpgsql as $w$
declare j jsonb;
begin execute q into j; return coalesce(j, '{}'::jsonb) || '{"_ok":true}'; exception when others then return jsonb_build_object('_err', sqlstate, 'msg', sqlerrm); end $w$;
grant execute on all functions in schema pg_temp to authenticated;

do $t$
declare
  out text := ''; fails int := 0; npass int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; hk uuid; leg uuid := gen_random_uuid();
  fodept uuid; fmdept uuid; hkdept uuid; mndept0 uuid; mnrole0 text;
  d0 text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  sa text; sb text; sc text; n int; n0 int; ok boolean; j jsonb; e text; r record; x bigint; y bigint; z bigint; t0 timestamptz; ms1 numeric; ms2 numeric;
  big jsonb;
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  if owner is null or fo is null or mn is null or hkh is null or hk is null then raise exception '시험 계정이 없습니다'; end if;
  select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into fmdept from public.departments where code = 'FM' and branch_id = 'SEOCHO';
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select dept_id, role::text into mndept0, mnrole0 from public.profiles where user_id = mn;
  -- 시험용 등급 고정(이 묶음 안에서만): fo01 = 프론트 일반, hk02 = 키핑 일반, hk.admin = 키핑 부서장, mn01 = 키핑 · 프론트 밖(아래에서 바꿈)
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true, delete_at = null where user_id = fo;
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true, delete_at = null where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true, delete_at = null where user_id = hkh;
  update public.profiles set dept_id = fmdept, role = 'dept_admin', lead = false, active = true, delete_at = null where user_id = mn;
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true)
    on conflict (branch_id) do update set legacy_dept_login = true;
  sa := d0 || '__main-9901'; sb := d0 || '__main-9902'; sc := d0 || '__main-9903';
  delete from public.ops_docs where id in (sa, sb, sc, sa || '__cancel') or (col = 'roomNotes' and id = 'main-9901') or (col = 'roomDays' and id = 'T39-big')
    or (col = 'property' and id = 'T39-rules') or (col in ('tasks','taskEvents') and id like 'T39-%');

  -- 0) 붙은 곳
  select count(*) into n from pg_trigger where tgname = 'zz_biz_audit' and not tgisinternal;
  ok := n >= 8; out := out || format(E'\n[%s] 0 감사 트리거 붙은 표 %s개(ops_docs · na_docs · 정산 6 · guest_info)', case when ok then 'PASS' else 'FAIL' end, n);
  select count(*) into n from cron.job where jobname in ('biz_audit_purge', 'staff_purge') and schedule in ('20 19 * * *', '30 19 * * *');
  ok := ok and n = 2; out := out || format(E'\n[%s] 0 예약 작업 2개(04:20 · 04:30 한국)', case when n = 2 then 'PASS' else 'FAIL' end);
  -- 빠뜨림 막기(설계 2-5): public 표 중 감사 표에도, 허용 목록에도 없는 표
  select string_agg(c.relname, ',') into e from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relkind = 'r'
     and ('public.' || c.relname) not in (select tbl from private.audit_tables)
     and c.relname not in ('profiles','auth_guard','app_settings','branches','departments','feedback','audit_logs',
                           'staff_pledges','guest_view_log','guest_purge_log','guest_sync_fail','settle_issue_log','settle_config_log',
                           'sync_runs','sync_state');   -- 0041 구글 연동 실행 기록 · 상태(기록 표 자체)
  ok := e is null; out := out || format(E'\n[%s] 0 감사 기록이 안 붙은 업무 표 없음(%s)', case when ok then 'PASS' else 'FAIL' end, coalesce(e, '없음'));

  -- 1) 개인 계정 청소 완료 → 한 줄(누가 · 경로 · 객실 · 부서)
  perform pg_temp.who(hk);
  insert into public.ops_docs (col, id, data) values ('roomSvc', sa, jsonb_build_object('date', d0, 'roomId', 'main-9901', 'propertyId', 'SEOCHO',
    'start', jsonb_build_object('at', 1), 'log', jsonb_build_array(jsonb_build_object('at', 1, 'act', '청소 시작'))));
  update public.ops_docs set data = data || jsonb_build_object('done', jsonb_build_object('at', 2),
    'log', jsonb_build_array(jsonb_build_object('at', 2, 'act', '청소 완료')) || (data -> 'log')) where col = 'roomSvc' and id = sa;
  perform pg_temp.who(null);
  select * into r from private.biz_audit where col = 'roomSvc' and doc_id = sa order by id desc limit 1;
  x := r.id;   -- 청소 완료 기록
  ok := r.actor_uid = hk and r.actor_kind = 'personal' and r.actor_name is not null and r.actor_dept = 'HK' and r.op = 'update'
        and r.paths @> array['done','log'] and r.room = 'main-9901' and r.depts @> array['HK','FO'] and r.label = '청소 완료'
        and r.before is not null and r.after -> 'done' = '{"at":2}'::jsonb and not (r.pk @> '[["log"]]');
  out := out || format(E'\n[%s] 1 청소 완료 한 줄: %s · %s · %s · 경로 %s · 부서 %s', case when ok then 'PASS' else 'FAIL' end, r.actor_kind, r.actor_dept, r.label, r.paths, r.depts);
  if not ok then fails := fails + 1; end if;

  -- 2) 공용 계정 → legacy, 이름 없음
  perform pg_temp.who(leg, '{"dept":"HK"}');
  e := pg_temp.try(format($q$insert into public.ops_docs (col, id, data) values ('roomSvc', %L, '{"date":"%s","roomId":"main-9902","log":[{"at":1,"act":"청소 시작"}]}')$q$, sb, d0));
  perform pg_temp.who(null);
  select * into r from private.biz_audit where col = 'roomSvc' and doc_id = sb order by id desc limit 1;
  ok := e = 'ok' and r.actor_kind = 'legacy' and r.actor_name is null and r.actor_dept = 'HK';
  out := out || format(E'\n[%s] 2 공용 계정 저장 → legacy · 이름 없음(%s)', case when ok then 'PASS' else 'FAIL' end, e);
  if not ok then fails := fails + 1; end if;

  -- 3) 거절된 저장 → 기록 없음(키핑이 프론트 전용 칸 reply)
  select count(*) into n0 from private.biz_audit;
  perform pg_temp.who(hk);
  e := pg_temp.try(format($q$update public.ops_docs set data = data || '{"reply":{"items":["x"]},"log":[{"at":3,"act":"재실 요청"},{"at":2,"act":"청소 완료"},{"at":1,"act":"청소 시작"}]}' where col = 'roomSvc' and id = %L$q$, sa));
  perform pg_temp.who(null);
  select count(*) into n from private.biz_audit;
  ok := e like '42501%' and n = n0;
  out := out || format(E'\n[%s] 3 권한 밖 저장 거절 → 감사 줄 0(%s)', case when ok then 'PASS' else 'FAIL' end, left(e, 40));
  if not ok then fails := fails + 1; end if;

  -- 4) 메모 칸 → 값 없음(글자 수 · 해시만). 이전 메모(__prev)는 문서에만(14-2 앞부분)
  perform pg_temp.who(fo);
  update public.ops_docs set data = data || jsonb_build_object('memo', jsonb_build_object('text', '가짜메모A 010-0000-0000'),
    'log', jsonb_build_array(jsonb_build_object('at', 4, 'act', '메모')) || (data -> 'log')) where col = 'roomSvc' and id = sa;
  update public.ops_docs set data = jsonb_set(data, '{memo,text}', '"가짜메모B"') || jsonb_build_object(
    'log', jsonb_build_array(jsonb_build_object('at', 5, 'act', '메모')) || (data -> 'log')) where col = 'roomSvc' and id = sa;
  perform pg_temp.who(null);
  select * into r from private.biz_audit where col = 'roomSvc' and doc_id = sa order by id desc limit 1;
  y := r.id;  -- 메모 A → B
  -- 결정 88 = 가: 메모 본문은 가린 글로 남김(전화 꼴 · 7자리 넘는 숫자 → [번호])
  ok := r.paths @> array['memo.text'] and (r.after #> '{memo,text}') ? '_m' and (r.after #>> '{memo,text,n}')::int = 5
        and r.after #>> '{memo,text,t}' = '가짜메모B' and r.before #>> '{memo,text,t}' = '가짜메모A [번호]'
        and not exists (select 1 from private.biz_audit b where coalesce(b.before::text, '') ~ '010-0000' or coalesce(b.after::text, '') ~ '010-0000')
        and (select data #>> '{memo,text__prev,v}' from public.ops_docs where col = 'roomSvc' and id = sa) = '가짜메모A 010-0000-0000';
  out := out || format(E'\n[%s] 4 메모: 감사 기록에 가린 글 "%s" → "%s"(전화번호 없음) · 문서 안 이전 메모 = A', case when ok then 'PASS' else 'FAIL' end, r.before #>> '{memo,text,t}', r.after #>> '{memo,text,t}');
  if not ok then fails := fails + 1; end if;
  -- 예약자 정보(0028): 칸 이름만
  if to_regclass('public.guest_info') is not null then
    delete from public.staff_pledges where user_id = fo and version >= 2;
    perform pg_temp.who(fo);
    insert into public.staff_pledges (user_id, version, lang) values (fo, private.pledge_cur(), 'ko');
    e := pg_temp.try(format($q$select public.guest_put(jsonb_build_object('room','main-9901','ci',%L::date,'out',%L::date + 1,'name','가짜손님Q','resNo','TESTRES039','phones',jsonb_build_array(jsonb_build_object('n','01000000000','s','manual'))))$q$, d0, d0));
    perform pg_temp.who(null);
    select * into r from private.biz_audit where tbl = 'public.guest_info' order by id desc limit 1;
    ok := e = 'ok' and r.paths @> array['name','res_no','phone1'] and (r.after -> 'name') ? '_m' and not ((r.after -> 'name') ? 't')
          and not exists (select 1 from private.biz_audit b where b.tbl = 'public.guest_info' and (b.after::text ~ '가짜손님|TESTRES|0100000' or coalesce(b.before::text, '') ~ '가짜손님|TESTRES|0100000'));
    out := out || format(E'\n[%s] 4 예약자 정보: 칸 이름만 · 값 없음(%s)', case when ok then 'PASS' else 'FAIL' end, left(e, 40));
    if not ok then fails := fails + 1; end if;
  end if;

  -- 5) 64KB 넘는 저장 → too_big, 값 없음 / 판 보관(14-1: 손님 칸 빠짐)
  big := (select jsonb_object_agg('main-' || g, jsonb_build_object('stay', '연박', 'nh', md5(g::text), 'pad', repeat('x', 40))) from generate_series(1, 1200) g);
  big := big || '{"main-9901":{"stay":"연박","name":"가짜손님V","phone":"01000000000","rsv":{"resNo":"TESTRES040"}}}';
  perform pg_temp.who(fo);
  insert into public.ops_docs (col, id, data) values ('roomDays', 'T39-big', jsonb_build_object('rooms', big, 'v', 1));
  update public.ops_docs set data = jsonb_build_object('rooms', (select jsonb_object_agg(k, case when k = 'main-9901' then v else v || '{"stay":"퇴실"}' end) from jsonb_each(big) q(k, v)) - 'main-1', 'v', 2)
   where col = 'roomDays' and id = 'T39-big';
  perform pg_temp.who(null);
  select * into r from private.biz_audit where col = 'roomDays' and doc_id = 'T39-big' order by id desc limit 1;
  z := r.id;
  ok := r.too_big and r.before is null and r.after is null and r.paths @> array['rooms.main-1','rooms.main-2','v'] and r.doc_h is not null;
  out := out || format(E'\n[%s] 5 64KB 넘는 저장 → too_big · 값 없음 · 경로 %s개', case when ok then 'PASS' else 'FAIL' end, cardinality(r.paths));
  if not ok then fails := fails + 1; end if;
  select data into j from private.doc_versions where audit_id = z;
  ok := j is not null and j #>> '{rooms,main-9901,stay}' = '연박' and j #> '{rooms,main-9901,name}' is null and j #> '{rooms,main-9901,phone}' is null
        and j #> '{rooms,main-9901,rsv,resNo}' is null and j::text !~ '가짜손님|0100000|TESTRES' and j #>> '{v}' = '1';
  out := out || format(E'\n[%s] 14-1 판 보관: 손님 이름 · 예약번호 · 연락처 칸 없음(값 · 이름 모두)', case when ok then 'PASS' else 'FAIL' end);
  if not ok then fails := fails + 1; end if;

  -- 6) 읽기
  perform pg_temp.who(owner);
  j := pg_temp.tryj('select public.audit_list(''{"limit":500}'')');
  ok := (j ->> '_ok')::boolean and (j ->> 'all')::boolean and jsonb_array_length(j -> 'rows') >= 5;
  out := out || format(E'\n[%s] 6 OWNER 전체 읽기(%s줄)', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows'));
  if not ok then fails := fails + 1; end if;
  perform pg_temp.who(hkh);
  j := pg_temp.tryj('select public.audit_list(''{"limit":500}'')');
  ok := (j ->> '_ok')::boolean and not (j ->> 'all')::boolean
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') q where not (q -> 'depts') ? 'HK')
        and exists (select 1 from jsonb_array_elements(j -> 'rows') q where q ->> 'actor_dept' = 'FO' and q ->> 'col' = 'roomSvc')
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') q where q ->> 'col' = 'roomDays');
  out := out || format(E'\n[%s] 6 키핑 부서장 = 키핑 줄만(프론트가 바꾼 청소 기록 포함, 예약표 줄 없음) %s줄', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows'));
  if not ok then fails := fails + 1; end if;
  perform pg_temp.who(hk);
  j := pg_temp.tryj('select public.audit_list()');
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 6 일반 직원 읽기 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  e := pg_temp.try('select count(*) from private.biz_audit');
  ok := e like '42501%'; out := out || format(E'\n[%s] 6 표 직접 읽기 거절(%s)', case when ok then 'PASS' else 'FAIL' end, left(e, 30)); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(leg, '{"dept":"MG","owner":"true"}');
  j := pg_temp.tryj('select public.audit_list()');
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 6 공용 OWNER 계정 읽기 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(null);
  update public.profiles set dept_id = fodept, role = 'staff', lead = true where user_id = mn;   -- 책임 매니저
  perform pg_temp.who(mn);
  j := pg_temp.tryj('select public.audit_list()');
  ok := (j ->> '_ok')::boolean and (j ->> 'all')::boolean; out := out || format(E'\n[%s] 6 책임 매니저 전체 읽기', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 7) 되돌리기 권한(x = 키핑 일반의 청소 완료)
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 7 책임 매니저가 남의 것 되돌리기 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(null);
  update public.profiles set dept_id = fmdept, role = 'dept_admin', lead = false where user_id = mn;   -- 시설 부서장
  perform pg_temp.who(mn);
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 7 다른 부서장 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 7 다른 직원 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(leg, '{"dept":"HK"}');
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 7 공용 계정 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(hkh);
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := (j ->> '_ok')::boolean and j ->> 'method' = 'R' and j ->> 'preview' = 'true';
  out := out || format(E'\n[%s] 7 그 부서 부서장 = 됨(미리 보기 %s · 함께 저장 %s)', case when ok then 'PASS' else 'FAIL' end, j ->> 'method', j ->> 'siblings'); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(owner);
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', x));
  ok := (j ->> '_ok')::boolean; out := out || format(E'\n[%s] 7 OWNER = 됨', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 8 · 9) 다른 칸만 바뀜 → 됨 / 결과: 값이 전으로 · 이력 줄 덧붙음 · undo 줄 · undone_by
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  select data into big from public.ops_docs where col = 'roomSvc' and id = sa;
  select * into r from private.biz_audit where undo_of = x;
  ok := (j ->> '_ok')::boolean and big -> 'done' is null and big #>> '{memo,text}' = '가짜메모B' and big -> 'log' -> 0 ->> 'act' = '되돌리기(청소 완료)'
        and big -> 'log' -> 0 ->> 'uid' = hk::text and jsonb_array_length(big -> 'log') = 5
        and r.op = 'undo' and (select undone_by from private.biz_audit where id = x) = r.id;
  out := out || format(E'\n[%s] 8 · 9 메모가 바뀐 뒤 청소 완료 되돌리기 → 완료 칸 지움 · 메모 그대로 · 이력 "%s" 덧붙음 · undo 줄 %s (%s)', case when ok then 'PASS' else 'FAIL' end,
    big -> 'log' -> 0 ->> 'act', r.id, coalesce(j ->> 'msg', j ->> 'method'));
  if not ok then fails := fails + 1; end if;
  -- 8) 충돌: 같은 칸을 그 뒤에 다른 사람이 바꿈 → 거절 + 누가
  perform pg_temp.who(hk);
  insert into public.ops_docs (col, id, data) values ('roomSvc', sc, jsonb_build_object('date', d0, 'roomId', 'main-9903', 'done', jsonb_build_object('at', 1),
    'log', jsonb_build_array(jsonb_build_object('at', 1, 'act', '청소 완료'))));
  update public.ops_docs set data = data || jsonb_build_object('insp', jsonb_build_object('at', 2), 'log', jsonb_build_array(jsonb_build_object('at', 2, 'act', '점검 완료')) || (data -> 'log'))
   where col = 'roomSvc' and id = sc;
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = sc;
  perform pg_temp.who(hkh);
  update public.ops_docs set data = data || jsonb_build_object('insp', jsonb_build_object('at', 3, 'ok', false), 'log', jsonb_build_array(jsonb_build_object('at', 3, 'act', '점검 다시')) || (data -> 'log'))
   where col = 'roomSvc' and id = sc;
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  ok := j ->> '_err' = '40001' and j ->> 'msg' like '그 뒤에 %님이%'
        and j ->> 'msg' like '%' || (select name from public.profiles where user_id = hkh) || '%';
  out := out || format(E'\n[%s] 8 충돌 → 거절 "%s"', case when ok then 'PASS' else 'FAIL' end, j ->> 'msg'); if not ok then fails := fails + 1; end if;

  -- 10) 두 번 되돌리기 · 되돌림 되돌리기 → 거절
  perform pg_temp.who(null);
  select id, undone_by into x, y from private.biz_audit where undone_by is not null order by id desc limit 1;
  perform pg_temp.who(owner);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  ok := j ->> '_err' = '22023' and j ->> 'msg' like '이미 되돌린%';
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', y));
  ok := ok and j ->> '_err' = '22023' and j ->> 'msg' like '되돌린 기록은%';
  out := out || format(E'\n[%s] 10 같은 줄 두 번 · 되돌림의 되돌림 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 11) 방법별: 추가만 되는 기록 = 취소 기록(C) / 새 업무 = 상태 취소 / 큰 저장 = 판(V) / 정산 실행 = 거절
  perform pg_temp.who(hk);
  insert into public.ops_docs (col, id, data) values ('taskEvents', 'T39-ev1', '{"taskId":"T39-t1","action":"메모","note":"가짜메모E"}');
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = 'T39-ev1';
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  select data into big from public.ops_docs where col = 'taskEvents' and id = 'T39-ev1__cancel';
  ok := (j ->> '_ok')::boolean and j ->> 'method' = 'C' and big ->> 'cancelOf' = 'T39-ev1' and big ->> 'uid' = hk::text
        and exists (select 1 from public.ops_docs where col = 'taskEvents' and id = 'T39-ev1');
  out := out || format(E'\n[%s] 11 업무 이력 되돌리기 = 취소 기록 추가(원래 기록 남음) %s', case when ok then 'PASS' else 'FAIL' end, coalesce(j ->> 'msg', '')); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  insert into public.ops_docs (col, id, data) values ('tasks', 'T39-t1', '{"title":"시험 업무","status":"접수","fromDept":"FO","toDept":"HK"}');
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = 'T39-t1';
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  ok := (j ->> '_ok')::boolean and (select data ->> 'status' from public.ops_docs where col = 'tasks' and id = 'T39-t1') = '취소'
        and (select label from private.biz_audit where id = x) = '업무 만들기: 시험 업무';
  out := out || format(E'\n[%s] 11 새 업무 되돌리기 = 상태 "취소" %s', case when ok then 'PASS' else 'FAIL' end, coalesce(j ->> 'msg', '')); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', z));
  perform pg_temp.who(null);
  select data into big from public.ops_docs where col = 'roomDays' and id = 'T39-big';
  ok := (j ->> '_ok')::boolean and j ->> 'method' = 'V' and big ->> 'v' = '1' and big #> '{rooms,main-1}' is not null
        and big #>> '{rooms,main-9901,name}' = '가짜손님V';   -- 뺀 칸은 지금 값으로 다시 채움
  out := out || format(E'\n[%s] 11 큰 저장 되돌리기 = 판(V) %s', case when ok then 'PASS' else 'FAIL' end, coalesce(j ->> 'msg', '')); if not ok then fails := fails + 1; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settle_runs') then
    e := pg_temp.try($q$insert into public.settle_runs (branch_id, kind, period, files_key, engine_ver, status) values ('SEOCHO', 'daily', '2026-01', 'T39', 't', 'ok')$q$);
    select max(id) into x from private.biz_audit where tbl = 'public.settle_runs';
    perform pg_temp.who(owner);
    j := pg_temp.tryj(format('select public.audit_undo(%s, false)', coalesce(x, -1)));
    perform pg_temp.who(null);
    ok := e <> 'ok' or (j ->> '_err' = '22023' and j ->> 'msg' like '정산 실행%');
    out := out || format(E'\n[%s] 11 정산 실행 기록 → 거절 + 이유 %s', case when ok then 'PASS' else 'FAIL' end, case when e <> 'ok' then '(시험 행 못 넣어 건너뜀: ' || left(e, 40) || ')' else '' end);
    if not ok then fails := fails + 1; end if;
  end if;

  -- 12) 되돌림도 기존 쓰기 검사를 통과해야 함: 키핑이 끝낸 업무(완료 → 진행 중은 요청 부서만) → 거절
  perform pg_temp.who(fo);
  insert into public.ops_docs (col, id, data) values ('tasks', 'T39-t2', '{"title":"시험 업무2","status":"접수","fromDept":"FO","toDept":"HK"}');
  perform pg_temp.who(hk);
  update public.ops_docs set data = data || '{"status":"진행 중"}' where col = 'tasks' and id = 'T39-t2';
  update public.ops_docs set data = data || '{"status":"완료"}' where col = 'tasks' and id = 'T39-t2';
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = 'T39-t2';
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  ok := j ->> '_err' = '42501' and (select data ->> 'status' from public.ops_docs where col = 'tasks' and id = 'T39-t2') = '완료'
        and (select undone_by from private.biz_audit where id = x) is null;
  out := out || format(E'\n[%s] 12 되돌림도 업무 흐름 규칙 통과해야 함 → 거절 "%s"', case when ok then 'PASS' else 'FAIL' end, j ->> 'msg'); if not ok then fails := fails + 1; end if;

  -- 14-2) 이전 메모(P): 객실 비고 A → B → [되돌리기] → A, __prev = B / 그 사이 다른 사람이 고쳤으면 거절 / 판에 __prev 없음
  perform pg_temp.who(fo);
  insert into public.ops_docs (col, id, data) values ('roomNotes', 'main-9901', '{"FO":{"text":"가짜비고A","at":1}}');
  update public.ops_docs set data = jsonb_set(data, '{FO,text}', '"가짜비고B"') where col = 'roomNotes' and id = 'main-9901';
  perform pg_temp.who(null);
  select * into r from private.biz_audit where col = 'roomNotes' and doc_id = 'main-9901' order by id desc limit 1;
  x := r.id;
  ok := r.paths = array['FO.text'] and (r.after #> '{FO,text}') ? '_m' and r.after #>> '{FO,text,t}' = '가짜비고B' and r.before #>> '{FO,text,t}' = '가짜비고A' and r.depts @> array['FO']
        and (select data #>> '{FO,text__prev,v}' from public.ops_docs where col = 'roomNotes' and id = 'main-9901') = '가짜비고A';
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  select data into big from public.ops_docs where col = 'roomNotes' and id = 'main-9901';
  ok := ok and (j ->> '_ok')::boolean and big #>> '{FO,text}' = '가짜비고A' and big #>> '{FO,text__prev,v}' = '가짜비고B'
        and (select after #>> '{FO,text,t}' from private.biz_audit where undo_of = x) = '가짜비고A'
        and not exists (select 1 from private.biz_audit b where b.doc_id = 'main-9901' and (coalesce(b.after::text, '') ~ '__prev' or coalesce(b.before::text, '') ~ '__prev'));
  out := out || format(E'\n[%s] 14-2 이전 메모: A → B 되돌리기 → 글 A · 이전 메모 B · 되돌림 기록에 가린 글 A · __prev는 감사 기록에 안 들어감 %s', case when ok then 'PASS' else 'FAIL' end, coalesce(j ->> 'msg', '')); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(fo);
  update public.ops_docs set data = jsonb_set(data, '{FO,text}', '"가짜비고D"') where col = 'roomNotes' and id = 'main-9901';
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = 'main-9901';
  perform pg_temp.who(hk);
  update public.ops_docs set data = jsonb_set(data, '{FO,text}', '"가짜비고C"') where col = 'roomNotes' and id = 'main-9901';
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  ok := j ->> '_err' = '40001';
  out := out || format(E'\n[%s] 14-2 그 사이 다른 사람이 고침 → 거절 "%s"', case when ok then 'PASS' else 'FAIL' end, j ->> 'msg'); if not ok then fails := fails + 1; end if;
  -- 메모를 통째로 지움(memo = null) → 되돌리면 지우기 전 메모로
  perform pg_temp.who(fo);
  update public.ops_docs set data = data || jsonb_build_object('memo', null, 'log', jsonb_build_array(jsonb_build_object('at', 6, 'act', '메모 지움')) || (data -> 'log'))
   where col = 'roomSvc' and id = sa;
  perform pg_temp.who(null);
  select max(id) into x from private.biz_audit where doc_id = sa;
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.audit_undo(%s, true)', x));
  perform pg_temp.who(null);
  ok := (j ->> '_ok')::boolean and (select data #>> '{memo,text}' from public.ops_docs where col = 'roomSvc' and id = sa) = '가짜메모B'
        and not exists (select 1 from private.biz_audit b where b.doc_id = sa and (coalesce(b.after::text, '') ~ '010-0000|__prev' or coalesce(b.before::text, '') ~ '010-0000|__prev'));
  out := out || format(E'\n[%s] 14-2 메모 칸을 통째로 지운 기록 되돌리기 → 지우기 전 메모 %s', case when ok then 'PASS' else 'FAIL' end, coalesce(j ->> 'msg', '')); if not ok then fails := fails + 1; end if;
  -- 판 보관 모음(지점 정보 · 고정 청소 규칙 메모)에서 메모 · 이전 메모가 판에 없음
  insert into public.ops_docs (col, id, data) values ('property', 'T39-rules', '{"main-9901":{"mode":"매일","memo":"가짜규칙메모1"}}');
  update public.ops_docs set data = '{"main-9901":{"mode":"요청","memo":"가짜규칙메모2"}}' where col = 'property' and id = 'T39-rules';
  update public.ops_docs set data = jsonb_set(data, '{main-9901,mode}', '"매일"') where col = 'property' and id = 'T39-rules';
  perform pg_temp.who(null);
  ok := (select count(*) from private.doc_versions where doc_id = 'T39-rules') = 2
        and not exists (select 1 from private.doc_versions where doc_id = 'T39-rules' and (data::text ~ '가짜규칙|__prev'))
        and (select data #>> '{main-9901,memo__prev,v}' from public.ops_docs where col = 'property' and id = 'T39-rules') = '가짜규칙메모1';
  out := out || format(E'\n[%s] 14-2 판에 메모 · 이전 메모(__prev) 없음(문서에는 이전 메모 있음)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 화면 동작 기록(audit_note): CSV 내보내기 한 줄 · 허용 밖 칸 · 손님 값 꼴 거절 · 되돌리기 없음
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select jsonb_build_object('id', public.audit_note('export', '{"kind":"linen-use","from":"2026-11-01","to":"2026-11-30","rows":412}'))$q$);
  e := pg_temp.try($q$select public.audit_note('export', '{"kind":"x","name":"가짜손님N"}')$q$);
  ok := (j ->> '_ok')::boolean and (j ->> 'id') is not null and e like '22023%';
  e := pg_temp.try($q$select public.audit_note('export', '{"kind":"x","target":"010-0000-0000"}')$q$);
  ok := ok and e like '22023%';
  e := pg_temp.try($q$select public.audit_note('export', '{"kind":"x","target":"TESTRES12345678"}')$q$);
  ok := ok and e like '22023%';
  perform pg_temp.who(null);
  select * into r from private.biz_audit where tbl = 'screen' order by id desc limit 1;
  ok := ok and r.op = 'note' and r.actor_uid = fo and r.label = '내보내기: linen-use 412줄' and r.after ->> 'rows' = '412' and r.depts = array['FO']
        and (select count(*) from private.biz_audit where tbl = 'screen') = 1;
  perform pg_temp.who(owner);
  j := pg_temp.tryj(format('select public.audit_undo(%s, false)', r.id));
  ok := ok and j ->> '_err' = '22023';
  perform pg_temp.who(leg, '{"dept":"FO"}');
  e := pg_temp.try($q$select public.audit_note('export', '{"kind":"ops-log","rows":3}')$q$);
  perform pg_temp.who(null);
  ok := ok and e = 'ok' and (select actor_kind from private.biz_audit where tbl = 'screen' order by id desc limit 1) = 'legacy';
  out := out || format(E'\n[%s] 화면 동작 기록: 내보내기 한 줄 · 허용 밖 칸 · 전화 · 긴 번호 거절 · 되돌리기 없음 · 공용 계정은 이름 없이', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;

  -- 서버 함수 이름(ops.system_actor): 로그인 없이 저장하면 actor_kind = system, 이름 = 알린 이름(0041 구글 연동)
  perform set_config('ops.system_actor', '구글 연동', true);
  update public.ops_docs set data = data || '{"sysT":1}' where col = 'roomSvc' and id = sb;
  perform set_config('ops.system_actor', '', true);
  select * into r from private.biz_audit where doc_id = sb order by id desc limit 1;
  ok := r.actor_kind = 'system' and r.actor_name = '구글 연동' and r.actor_uid is null;
  out := out || format(E'\n[%s] 서버 함수 저장: system · 이름 "%s"', case when ok then 'PASS' else 'FAIL' end, r.actor_name); if not ok then fails := fails + 1; end if;

  -- 14) 1년 자동 삭제: 1년 1초 지난 줄만
  insert into private.biz_audit (at, branch_id, actor_kind, tbl, doc_id, op) values (now() - interval '1 year 1 second', 'SEOCHO', 'system', 'T39', 'old', 'update'),
    (now() - interval '1 year' + interval '1 minute', 'SEOCHO', 'system', 'T39', 'keep', 'update');
  insert into public.audit_logs (branch_id, at, action, target_type) values ('SEOCHO', now() - interval '1 year 1 second', 'T39_old', 'test'),
    ('SEOCHO', now() - interval '1 year' + interval '1 minute', 'T39_keep', 'test');
  j := private.biz_audit_purge();
  ok := not exists (select 1 from private.biz_audit where doc_id = 'old' and tbl = 'T39') and exists (select 1 from private.biz_audit where doc_id = 'keep' and tbl = 'T39')
        and not exists (select 1 from public.audit_logs where action = 'T39_old') and exists (select 1 from public.audit_logs where action = 'T39_keep')
        and (j ->> 'biz_audit')::int >= 1 and (j ->> 'audit_logs')::int >= 1 and exists (select 1 from private.audit_purge_log where kind = 'biz_audit' and at > now() - interval '1 minute');
  out := out || format(E'\n[%s] 14 1년 자동 삭제: 1년 1초 지난 줄만 지움 · 수 기록 %s', case when ok then 'PASS' else 'FAIL' end, j); if not ok then fails := fails + 1; end if;

  -- 15) 속도(숫자만 기록): 청소 기록 300번 고치기 — 감사 트리거 켬 / 끔(이 묶음 안에서만)
  t0 := clock_timestamp();
  for n in 1 .. 300 loop update public.ops_docs set data = data || jsonb_build_object('t', n) where col = 'roomSvc' and id = sb; end loop;
  ms1 := round(extract(epoch from clock_timestamp() - t0) * 1000);
  alter table public.ops_docs disable trigger zz_biz_audit;
  t0 := clock_timestamp();
  for n in 1 .. 300 loop update public.ops_docs set data = data || jsonb_build_object('t', n + 1000) where col = 'roomSvc' and id = sb; end loop;
  ms2 := round(extract(epoch from clock_timestamp() - t0) * 1000);
  alter table public.ops_docs enable trigger zz_biz_audit;
  t0 := clock_timestamp();
  update public.ops_docs set data = jsonb_set(data, '{v}', '3') where col = 'roomDays' and id = 'T39-big';
  out := out || format(E'\n[INFO] 15 속도: 청소 기록 300번 %s ms(감사 켬) / %s ms(끔) · 큰 예약표 문서 1번 %s ms', ms1, ms2, round(extract(epoch from clock_timestamp() - t0) * 1000));

  -- 14-3) 직원 삭제 예정: 지난 계정만 실제로 지움, 1분 남은 계정은 남음, audit_logs 한 줄 / 되돌리기 = 다시 활성
  update public.profiles set active = false, delete_at = now() - interval '1 second', delete_by = owner where user_id = hk;
  update public.profiles set active = false, delete_at = now() + interval '1 minute', delete_by = owner where user_id = mn;
  perform pg_temp.who(mn);
  ok := private.ops_actor() is null;       -- 삭제 예정(비활성) = 로그인해도 아무것도 못 함
  perform pg_temp.who(null);
  n := private.staff_purge();
  ok := ok and n = 1 and not exists (select 1 from public.profiles where user_id = hk) and not exists (select 1 from auth.users where id = hk)
        and exists (select 1 from public.profiles where user_id = mn)
        and exists (select 1 from public.audit_logs where action = 'staff_delete' and target_id = hk::text and after ->> 'by' = 'staff_purge')
        and exists (select 1 from private.biz_audit where actor_uid = hk);   -- 지운 계정이 남긴 업무 기록은 그대로
  update public.profiles set active = true, delete_at = null, delete_by = null where user_id = mn;
  perform pg_temp.who(mn);
  ok := ok and private.ops_actor() is not null;
  perform pg_temp.who(null);
  out := out || format(E'\n[%s] 14-3 직원 삭제 예정: 지난 계정만 지움(%s명) · 1분 남은 계정 남음 · 기록 남음 · 되돌리면 다시 활성', case when ok then 'PASS' else 'FAIL' end, n);
  if not ok then fails := fails + 1; end if;

  -- 다시 적용해도 같음(트리거 수)
  select count(*) into n from pg_trigger where tgname in ('zz_biz_audit', 'zz_memo_prev') and not tgisinternal;
  out := out || format(E'\n[INFO] 트리거 %s개 · 감사 줄 %s · 판 %s', n, (select count(*) from private.biz_audit), (select count(*) from private.doc_versions));

  select count(*) into npass from regexp_matches(out, '\[PASS\]', 'g');
  raise exception '시험 끝(일부러 되돌림) — PASS %, FAIL % %', npass, fails, out;
end $t$;
