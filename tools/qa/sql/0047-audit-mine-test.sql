-- 0047 내 최근 기록 시험 — 시험 DB(uhc-ops-staging) · 로컬 임시 DB, 0039 · 0047 적용 뒤. 끝에서 일부러 오류를 내어 모두 되돌린다
-- 계정: fo01 · hk02 · hk.admin. 값은 지어낸 것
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
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; x bigint;
  fo uuid; hk uuid; hkh uuid; hkdept uuid; fodept uuid; d0 text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD'); sa text; sb text;
begin
  select user_id into fo from public.profiles where login_id = 'fo01'; select user_id into hk from public.profiles where login_id = 'hk02'; select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select id into hkdept from public.departments where code = 'HK' and branch_id = 'SEOCHO'; select id into fodept from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  update public.profiles set dept_id = fodept, role = 'staff', lead = false, active = true where user_id = fo;
  update public.profiles set dept_id = hkdept, role = 'staff', lead = false, active = true where user_id = hk;
  update public.profiles set dept_id = hkdept, role = 'dept_admin', lead = false, active = true where user_id = hkh;
  insert into public.app_settings (branch_id, legacy_dept_login) values ('SEOCHO', true) on conflict (branch_id) do update set legacy_dept_login = true;
  delete from private.biz_audit where actor_uid in (fo, hk, hkh);   -- 시험 계정의 예전 기록(시험 DB)을 이 묶음 안에서만 비움(끝에서 되돌림)
  sa := d0 || '__main-9901'; sb := d0 || '__main-9902';
  delete from public.ops_docs where id in (sa, sb);
  perform pg_temp.who(hk);
  insert into public.ops_docs (col, id, data) values ('roomSvc', sa, jsonb_build_object('date', d0, 'roomId', 'main-9901', 'log', jsonb_build_array(jsonb_build_object('at', 1, 'act', '청소 시작'))));
  update public.ops_docs set data = data || jsonb_build_object('done', jsonb_build_object('at', 2), 'log', jsonb_build_array(jsonb_build_object('at', 2, 'act', '청소 완료')) || (data -> 'log')) where col = 'roomSvc' and id = sa;
  insert into public.ops_docs (col, id, data) values ('roomSvc', sb, jsonb_build_object('date', d0, 'roomId', 'main-9902', 'log', jsonb_build_array(jsonb_build_object('at', 1, 'act', '청소 시작'))));
  perform public.audit_note('export', '{"kind":"t47","rows":1}');
  perform pg_temp.who(fo);
  update public.ops_docs set data = data || jsonb_build_object('memo', jsonb_build_object('text', '가짜메모47'), 'log', jsonb_build_array(jsonb_build_object('at', 3, 'act', '메모')) || (data -> 'log')) where col = 'roomSvc' and id = sa;
  -- 키핑 일반: 본인 줄만(3줄: 청소 시작 · 청소 완료 · 9902 청소 시작), note 빠짐, 값 · 칸 이름 없음
  perform pg_temp.who(hk);
  j := pg_temp.tryj('select public.audit_mine()');
  ok := (j ->> '_ok')::boolean and jsonb_array_length(j -> 'rows') = 3
        and not exists (select 1 from jsonb_array_elements(j -> 'rows') r where r ->> 'label' = '메모' or r ? 'before' or r ? 'after' or r ? 'paths' or r ->> 'op' = 'note')
        and (j -> 'rows' -> 0 ->> 'can')::boolean and j::text !~ '가짜메모';
  out := out || format(E'\n[%s] 키핑 일반: 본인 줄만 %s줄 · 다른 사람(프론트 메모) · 화면 동작 기록 · 값 · 칸 이름 없음', case when ok then 'PASS' else 'FAIL' end, jsonb_array_length(j -> 'rows')); if not ok then fails := fails + 1; end if;
  j := pg_temp.tryj(format($q$select public.audit_mine(jsonb_build_object('col', 'roomSvc', 'doc_id', %L))$q$, sa));
  ok := jsonb_array_length(j -> 'rows') = 2 and j -> 'rows' -> 0 ->> 'label' = '청소 완료';
  out := out || format(E'\n[%s] 문서 거르기(그 객실 청소 기록): 2줄 · 맨 위 = 청소 완료', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  j := pg_temp.tryj($q$select public.audit_mine('{"room":"main-9902"}')$q$);
  ok := jsonb_array_length(j -> 'rows') = 1; out := out || format(E'\n[%s] 객실 거르기 1줄', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- 본인 되돌리기 → 목록에 되돌림 줄 · undone
  x := (select (j2 -> 'rows' -> 0 ->> 'id')::bigint from (select public.audit_mine(jsonb_build_object('doc_id', sa)) j2) z);
  perform public.audit_undo(x, true);
  j := pg_temp.tryj(format($q$select public.audit_mine(jsonb_build_object('doc_id', %L))$q$, sa));
  ok := j -> 'rows' -> 0 ->> 'op' = 'undo' and not (j -> 'rows' -> 0 ->> 'can')::boolean
        and exists (select 1 from jsonb_array_elements(j -> 'rows') r where (r ->> 'id')::bigint = x and (r ->> 'undone')::boolean and not (r ->> 'can')::boolean);
  out := out || format(E'\n[%s] 본인 되돌리기 뒤: 되돌림 줄(can = false) · 원래 줄 undone', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- 프론트 일반: 본인 메모 1줄만
  perform pg_temp.who(fo);
  j := pg_temp.tryj('select public.audit_mine()');
  ok := jsonb_array_length(j -> 'rows') = 1 and j -> 'rows' -> 0 ->> 'label' = '메모';
  out := out || format(E'\n[%s] 프론트 일반: 본인 1줄만', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- 부서장도 audit_mine은 본인 줄만(남의 줄은 「감사 로그」로)
  perform pg_temp.who(hkh);
  j := pg_temp.tryj('select public.audit_mine()');
  ok := jsonb_array_length(j -> 'rows') = 0; out := out || format(E'\n[%s] 키핑 부서장: audit_mine = 본인 줄만(0줄)', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  -- 공용 계정 거절 · 시간 창
  perform pg_temp.who(gen_random_uuid(), '{"dept":"HK"}');
  j := pg_temp.tryj('select public.audit_mine()');
  ok := j ->> '_err' = '42501'; out := out || format(E'\n[%s] 공용 계정 거절', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(null);
  update private.biz_audit set at = now() - interval '25 hours' where actor_uid = hk;
  perform pg_temp.who(hk);
  j := pg_temp.tryj('select public.audit_mine()');
  ok := jsonb_array_length(j -> 'rows') = 0;
  j := pg_temp.tryj('select public.audit_mine(''{"hours":48}'')');
  ok := ok and jsonb_array_length(j -> 'rows') >= 3;
  out := out || format(E'\n[%s] 시간 창: 기본 24시간 밖 = 0줄 · hours 48 = 보임', case when ok then 'PASS' else 'FAIL' end); if not ok then fails := fails + 1; end if;
  perform pg_temp.who(null);
  select count(*) into npass from regexp_matches(out, '\[PASS\]', 'g');
  raise exception '시험 끝(일부러 되돌림) — PASS %, FAIL % %', npass, fails, out;
end $t$;
