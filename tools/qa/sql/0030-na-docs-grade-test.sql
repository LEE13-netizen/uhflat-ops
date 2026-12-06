-- 0030 야간 검수 공용 기록(na_docs) 직급별 읽기 · 쓰기 시험 — 시험 DB(uhc-ops-staging)에서만 돌린다
-- 끝에서 일부러 오류를 내어 시험 중 만든 행 · 바꾼 계정을 모두 되돌린다(아무것도 남지 않음). 결과는 그 오류 글에 나온다.
-- 필요한 시험 계정(login_id): boss.test(OWNER) · fo01(프론트 일반) · mn01(예전 매니지먼트 일반) · hk.admin(키핑 부서장) · hk02(키핑 일반) · fm01(시설 일반)
--   프론트 책임자 · 프론트 부서장 · 관리 부서 부서장은 시험 안에서 fo01 · mn01의 등급을 잠시 바꿔 흉내 낸다(끝에서 되돌림)
do $t$
declare
  out text := '';
  fails int := 0;
  owner uuid; fo uuid; mn uuid; hkh uuid; hk uuid; fm uuid;
  mgdept uuid;
  n int; m int; ok boolean; v text; post_owner text; post_fo text;
  procedure_dummy int;
  who text;
begin
  select user_id into owner from public.profiles where login_id = 'boss.test';
  select user_id into fo from public.profiles where login_id = 'fo01';
  select user_id into mn from public.profiles where login_id = 'mn01';
  select user_id into hkh from public.profiles where login_id = 'hk.admin';
  select user_id into hk from public.profiles where login_id = 'hk02';
  select user_id into fm from public.profiles where login_id = 'fm01';
  select id into mgdept from public.departments where code = 'MG' and branch_id = 'SEOCHO';
  if owner is null or fo is null or mn is null or hkh is null or hk is null or fm is null then raise exception '시험 계정이 없습니다'; end if;

  -- 준비: OWNER가 관리자 모음과 라운지 글 1개를 만든다(서버 함수 경로가 아니라 OWNER 로그인으로)
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'staffAttrConfig', 'aliases', '{"map":{}}');
  insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'teamConfig', 'ciMap', '{"map":{}}');
  insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'lounge', 'tOwnerPost', '{"cat":"일반","text":"OWNER 글","uid":"forged","by":"가짜"}');
  select data ->> 'uid', data ->> 'by' into post_owner, v from public.na_docs where col = 'lounge' and id = 'tOwnerPost';
  ok := post_owner = owner::text and v is not null and v <> '가짜';
  out := out || format(E'\n[%s] OWNER: 라운지 작성자를 서버가 채움(uid=%s by=%s)', case when ok then 'PASS' else 'FAIL' end, post_owner = owner::text, v);
  if not ok then fails := fails + 1; end if;
  begin
    insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'teamConfig', 'pin', '{"salt":"x","hash":"y"}');
    out := out || E'\n[FAIL] OWNER: 팀 PIN 저장이 됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] OWNER: 팀 PIN 저장 거절(' || sqlerrm || ')'; end;
  begin
    insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'reservationErrors', 'x1', '{}');
    out := out || E'\n[FAIL] OWNER: 열지 않은 모음(reservationErrors) 저장이 됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] OWNER: 열지 않은 모음 거절'; end;
  begin
    insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'loungeReplies', 'tR0', '{"postId":"nope","text":"x"}');
    out := out || E'\n[FAIL] OWNER: 없는 글에 답글이 달림'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] OWNER: 없는 글에 답글 거절'; end;
  begin
    insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'monthLocks', '2026-11', '{}');
    out := out || E'\n[FAIL] OWNER: 월 마감(이 표에 두지 않음) 저장이 됨'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] OWNER: 월 마감 · 점유 통계는 이 표에 못 넣음'; end;
  update public.na_docs set data = data || '{"map":{"a":"b"}}' where col = 'staffAttrConfig' and id = 'aliases';
  get diagnostics n = row_count;
  out := out || format(E'\n[%s] OWNER: 기입자 연결표 고치기 %s행', case when n = 1 then 'PASS' else 'FAIL' end, n); if n <> 1 then fails := fails + 1; end if;
  execute 'reset role';

  -- 등급 흉내: mn01 = 관리 부서 부서장(OWNER 아님)
  update public.profiles set dept_id = mgdept, role = 'dept_admin' where user_id = mn;

  -- 사람마다: [이름, uid, 등급 바꾸기(fo01만), 라운지 기대(true/false)]
  for who, procedure_dummy in select * from (values ('fo-일반', 1), ('fo-책임자', 2), ('fo-부서장', 3), ('mg-부서장', 4), ('hk-부서장', 5), ('hk-일반', 6), ('fm-일반', 7)) s(a, b) loop
    declare
      u uuid; lounge_ok boolean;
    begin
      execute 'reset role';
      if procedure_dummy = 1 then u := fo; update public.profiles set role = 'staff', lead = false where user_id = fo; lounge_ok := true;
      elsif procedure_dummy = 2 then u := fo; update public.profiles set role = 'staff', lead = true where user_id = fo; lounge_ok := true;
      elsif procedure_dummy = 3 then u := fo; update public.profiles set role = 'dept_admin', lead = false where user_id = fo; lounge_ok := true;
      elsif procedure_dummy = 4 then u := mn; lounge_ok := true;
      elsif procedure_dummy = 5 then u := hkh; lounge_ok := false;
      elsif procedure_dummy = 6 then u := hk; lounge_ok := false;
      else u := fm; lounge_ok := false; end if;
      perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', u::text, true);
      execute 'set local role authenticated';

      -- 관리자 모음: 읽기 0행 · 넣기 거절 · 고치기 0행 · 지우기 0행
      select count(*) into n from public.na_docs where col in ('staffAttrConfig', 'teamConfig');
      out := out || format(E'\n[%s] %s: 관리자 모음 읽기 %s행(0이어야)', case when n = 0 then 'PASS' else 'FAIL' end, who, n); if n <> 0 then fails := fails + 1; end if;
      begin
        insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'staffAttrConfig', 'access', '{}');
        out := out || format(E'\n[FAIL] %s: 기입자 설정 넣기가 됨', who); fails := fails + 1;
      exception when others then out := out || format(E'\n[PASS] %s: 기입자 설정 넣기 거절', who); end;
      update public.na_docs set data = '{}' where col = 'staffAttrConfig'; get diagnostics n = row_count;
      delete from public.na_docs where col = 'teamConfig'; get diagnostics m = row_count;
      out := out || format(E'\n[%s] %s: 관리자 모음 고치기 %s행 · 지우기 %s행', case when n = 0 and m = 0 then 'PASS' else 'FAIL' end, who, n, m); if n <> 0 or m <> 0 then fails := fails + 1; end if;

      -- 라운지
      select count(*) into n from public.na_docs where col = 'lounge';
      if lounge_ok then
        out := out || format(E'\n[%s] %s: 라운지 읽기 %s행(1 이상)', case when n >= 1 then 'PASS' else 'FAIL' end, who, n); if n < 1 then fails := fails + 1; end if;
        begin
          insert into public.na_docs (branch_id, col, id, data) values ('XX', 'lounge', 'tP' || procedure_dummy, '{"cat":"일반","text":"직원 글","uid":"forged"}');
          select data ->> 'uid', branch_id into post_fo, v from public.na_docs where col = 'lounge' and id = 'tP' || procedure_dummy;
          ok := post_fo = u::text and v = 'SEOCHO';
          out := out || format(E'\n[%s] %s: 라운지 글 넣기(작성자 = 나, 지점 = 서버가 정함)', case when ok then 'PASS' else 'FAIL' end, who); if not ok then fails := fails + 1; end if;
        exception when others then out := out || format(E'\n[FAIL] %s: 라운지 글 넣기 거절(%s)', who, sqlerrm); fails := fails + 1; end;
        begin
          insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'loungeReplies', 'tR' || procedure_dummy, '{"postId":"tOwnerPost","text":"답글"}');
          out := out || format(E'\n[PASS] %s: 남의 글에 답글', who);
        exception when others then out := out || format(E'\n[FAIL] %s: 답글 거절(%s)', who, sqlerrm); fails := fails + 1; end;
        update public.na_docs set data = data || '{"text":"고침"}' where col = 'lounge' and id = 'tP' || procedure_dummy; get diagnostics n = row_count;
        out := out || format(E'\n[%s] %s: 자기 글 고치기 %s행(0 — 고치기는 OWNER만)', case when n = 0 then 'PASS' else 'FAIL' end, who, n); if n <> 0 then fails := fails + 1; end if;
        delete from public.na_docs where col = 'lounge' and id = 'tOwnerPost'; get diagnostics n = row_count;
        out := out || format(E'\n[%s] %s: 남(OWNER)의 글 지우기 %s행(0)', case when n = 0 then 'PASS' else 'FAIL' end, who, n); if n <> 0 then fails := fails + 1; end if;
        delete from public.na_docs where col = 'lounge' and id = 'tP' || procedure_dummy; get diagnostics n = row_count;
        out := out || format(E'\n[%s] %s: 자기 글 지우기 %s행(1)', case when n = 1 then 'PASS' else 'FAIL' end, who, n); if n <> 1 then fails := fails + 1; end if;
      else
        out := out || format(E'\n[%s] %s: 라운지 읽기 %s행(0)', case when n = 0 then 'PASS' else 'FAIL' end, who, n); if n <> 0 then fails := fails + 1; end if;
        begin
          insert into public.na_docs (branch_id, col, id, data) values ('SEOCHO', 'lounge', 'tP' || procedure_dummy, '{"cat":"일반","text":"x"}');
          out := out || format(E'\n[FAIL] %s: 라운지 글 넣기가 됨', who); fails := fails + 1;
        exception when others then out := out || format(E'\n[PASS] %s: 라운지 글 넣기 거절', who); end;
      end if;
    end;
  end loop;

  -- OWNER: 글을 지우면 다른 사람 답글도 함께 지워짐
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.na_docs where col = 'loungeReplies' and data ->> 'postId' = 'tOwnerPost';
  delete from public.na_docs where col = 'lounge' and id = 'tOwnerPost';
  execute 'reset role';
  select count(*) into procedure_dummy from public.na_docs where col = 'loungeReplies' and data ->> 'postId' = 'tOwnerPost';
  out := out || format(E'\n[%s] OWNER: 글 지우면 답글 %s개도 함께 지워짐(남은 %s)', case when n >= 4 and procedure_dummy = 0 then 'PASS' else 'FAIL' end, n, procedure_dummy);
  if not (n >= 4 and procedure_dummy = 0) then fails := fails + 1; end if;

  -- 익명(로그인 안 함): 표 권한 없음
  begin
    execute 'set local role anon';
    perform count(*) from public.na_docs;
    out := out || E'\n[FAIL] 익명: 표를 읽음'; fails := fails + 1;
  exception when others then out := out || E'\n[PASS] 익명: 표 권한 없음'; end;
  execute 'reset role';

  raise exception '%', format(E'결과: %s (실패 %s) — 시험 행 · 계정 변경은 이 오류로 모두 되돌림%s', case when fails = 0 then '통과' else '실패' end, fails, out);
end $t$;
