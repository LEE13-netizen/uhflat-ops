-- 0092 채팅 재고 기록(결정 389) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0092-chat-stock-local-test.sql)
-- 가짜 계정 · 가짜 글로 시험하고 끝에서 일부러 오류를 내어 모두 되돌린다(시험 DB에서 돌려도 남는 것 없음).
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; m1 bigint; m2 bigint; m3 bigint; m4 bigint; n int;
  fo uuid; hk uuid; hkh uuid; foh uuid; own uuid; pin uuid; dFO uuid; dHK uuid; pv int; t date := (now() at time zone 'Asia/Seoul')::date;
  procedure_ok text;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); hk := gen_random_uuid(); hkh := gen_random_uuid(); foh := gen_random_uuid(); own := gen_random_uuid(); pin := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, hk, hkh, foh, own, pin]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, null), (hk, 't.hk', 't.hk@x', '시험메이드', dHK, 'staff', false, 'main'),
    (hkh, 't.hkh', 't.hkh@x', '시험키핑장', dHK, 'dept_admin', false, 'main'), (foh, 't.foh', 't.foh@x', '시험프론트장', dFO, 'dept_admin', false, null),
    (own, 't.own', 't.own@x', '시험오너', dFO, 'super_admin', false, null);
  perform pg_temp.who(fo);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  perform pg_temp.who(hk);  insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hk, pv, 'ko');
  perform pg_temp.who(hkh); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hkh, pv, 'ko');
  perform pg_temp.who(foh); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', foh, pv, 'ko');
  perform pg_temp.who(own); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', own, pv, 'ko');
  perform pg_temp.who(null);
  delete from private.chat_out;

  -- 0 해석 모양: 재고 칸만 남김 · 수 0~99999 · 단위 9개 · 12줄까지 · 나쁜 id 빠짐 · 여러 건 안의 재고는 빠짐
  j := private.chat_parse_ok('{"kind":"stock","b":"main","room":"1203","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":"700"},{"id":"BAD!","qty":3},{"id":"water","qty":100000,"unit":"kg"}],"evil":1}');
  j2 := private.chat_parse_ok(jsonb_build_object('kind', 'stock', 'lines', (select jsonb_agg(jsonb_build_object('id', 'w' || g, 'qty', g)) from generate_series(1, 15) g)));
  ok := j = '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":700},{"id":"water"}]}'::jsonb
        and jsonb_array_length(j2 -> 'lines') = 12
        and private.chat_parse_ok('{"kind":"stock","ask":true,"b":"x","lines":[{"id":"large"}]}') = '{"kind":"stock","ask":true,"lines":[{"id":"large"}]}'::jsonb
        and jsonb_array_length(private.chat_parse_ok('{"kind":"multi","list":[{"kind":"stock","lines":[{"id":"large","qty":1}]},{"kind":"defect","room":"1203"},{"kind":"defect","room":"1207"}]}') -> 'list') = 2
        and private.chat_parse_ok('{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}') = '{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}'::jsonb;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 0 해석 모양 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 1 메이드가 재고 글(바스 1000 · 페이스 700, 본관), 프론트가 묻는 글
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('수건 전체 재고 확인 부탁드립니다', 'cid-0092-ask', '{}', null, '{"kind":"stock","ask":true,"lines":[{"id":"large"},{"id":"small"}]}'::jsonb)$q$);
  m1 := (j ->> 'id')::bigint;
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format($q$select public.chat_send('천 장 7백 장', 'cid-0092-ans', '{}', %s, '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":700,"unit":"장"}]}'::jsonb)$q$, m1));
  m2 := (j ->> 'id')::bigint;
  ok := m1 is not null and m2 is not null and (select parse ->> 'kind' from public.chat_msgs where id = m2) = 'stock';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 재고 글 보냄(묻는 글 · 답장) — ' || coalesce(j::text, '') || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 「확인 필요」: 답장(재고)은 stock으로 들어가고 묻는 글은 안 들어감
  j := public.chat_need();
  ok := exists (select 1 from jsonb_array_elements(j) e where (e ->> 'id')::bigint = m2 and e ->> 'why' = 'stock' and e ->> 'dept' = 'HK')
        and not exists (select 1 from jsonb_array_elements(j) e where (e ->> 'id')::bigint = m1);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 확인 필요에 재고 확정 대기' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 권한: 다른 부서 직원(프론트) · 다른 부서 부서장(프론트장) · 공용 PIN 거절, 묻는 글은 확정 안 됨
  perform pg_temp.who(fo);  j := pg_temp.tryj(format('select public.stock_confirm(%s)', m2));
  perform pg_temp.who(foh); j2 := pg_temp.tryj(format('select public.stock_confirm(%s)', m2));
  ok := j ->> '_err' = '42501' and j2 ->> '_err' = '42501';
  perform pg_temp.who(pin, '{"dept":"HK"}'); j := pg_temp.tryj(format('select public.stock_confirm(%s)', m2));
  ok := ok and j ->> '_err' = '42501';
  perform pg_temp.who(fo);  j := pg_temp.tryj(format('select public.stock_confirm(%s)', m1));
  ok := ok and j ->> '_err' = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 다른 부서 직원 · 다른 부서장 · 공용 PIN 거절, 묻는 글 거절 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 쓴 본인 확정 → 2줄 · 두 번째는 거절 · 확인 필요에서 빠짐 · 목록 · 상태
  perform pg_temp.who(hk); j := pg_temp.tryj(format('select public.stock_confirm(%s)', m2)); j2 := pg_temp.tryj(format('select public.stock_confirm(%s)', m2));
  ok := (j ->> 'n')::int = 2 and j2 ->> '_err' = '23505'
        and not exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m2)
        and jsonb_array_length(public.stock_list(t, t)) = 2
        and (public.stock_list(t, t) -> 0 ->> 'by') = '시험메이드'
        and public.stock_status(array[m2]) ? m2::text;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 본인 확정 · 두 번 거절 · 목록 · 상태 — ' || j::text || ' / ' || j2::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 같은 지점 다른 부서 직원도 목록을 봄(Q4 가) · 표 직접 읽기도 같은 지점만
  perform pg_temp.who(fo);
  ok := jsonb_array_length(public.stock_list(t, t)) = 2 and (select count(*) from public.stock_counts) = 2
        and (pg_temp.tryj(format($q$select public.stock_list('%s'::date, '%s'::date)$q$, t - 400, t)) ->> '_err') = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 지점 직원 읽기 · 기간 1년 넘으면 거절' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 되돌리기: 다른 부서 직원 거절 · 그 부서 부서장(키핑장) 됨 · 확인 필요로 돌아옴 · OWNER가 다시 확정
  j := pg_temp.tryj(format('select public.stock_undo(%s)', m2));
  perform pg_temp.who(hkh); j2 := pg_temp.tryj(format('select public.stock_undo(%s)', m2));
  ok := j ->> '_err' = '42501' and (j2 ->> 'n')::int = 2 and not (public.stock_status(array[m2]) ? m2::text)
        and exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m2)
        and (pg_temp.tryj(format('select public.stock_undo(%s)', m2)) ->> '_err') = 'P0002';
  perform pg_temp.who(own); j := pg_temp.tryj(format('select public.stock_confirm(%s)', m2));
  ok := ok and (j ->> 'n')::int = 2 and (select count(*) from public.stock_counts where msg_id = m2) = 4
        and (select count(*) from public.stock_counts where msg_id = m2 and undone_at is null) = 2;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 되돌리기(부서장) · 다시 확정(OWNER) · 기록은 지우지 않음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 키핑장은 프론트 직원 글을 확정 못 함 · 동 고르기 전 거절 · 수 없는 재고 거절 · [재고 아님](대화로 고침) → 확인 필요에서 빠짐
  perform pg_temp.who(fo);
  m3 := (public.chat_send('생수 재고 3박스 남았어요', 'cid-0092-fo', '{}', null, '{"kind":"stock","need":"bld","lines":[{"id":"water","qty":3,"unit":"박스"}]}'::jsonb) ->> 'id')::bigint;
  m4 := (public.chat_send('샴푸 재고 남은 거', 'cid-0092-noqty', '{}', null, '{"kind":"stock","lines":[{"id":"shampoo"}]}'::jsonb) ->> 'id')::bigint;
  perform pg_temp.who(hkh); j := pg_temp.tryj(format('select public.stock_confirm(%s)', m3));
  perform pg_temp.who(fo);  j2 := pg_temp.tryj(format('select public.stock_confirm(%s)', m3));
  ok := j ->> '_err' = '42501' and j2 ->> '_err' = '22023' and (pg_temp.tryj(format('select public.stock_confirm(%s)', m4)) ->> '_err') = '22023'
        and exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m3 and e ->> 'why' = 'bld');
  perform public.chat_parse_edit(m4, '{"kind":"chat"}');
  ok := ok and not exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m4);
  perform public.chat_parse_edit(m3, '{"kind":"stock","b":"annex","lines":[{"id":"water","qty":3,"unit":"박스"}]}');
  j := pg_temp.tryj(format('select public.stock_confirm(%s)', m3));   -- 따로 부름(같은 식 안의 select는 함수가 넣은 줄을 못 봄)
  ok := ok and ((j ->> 'n')::int = 1)
        and (select b from public.stock_counts where msg_id = m3) = 'annex';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 다른 부서장 거절 · 동 · 수 없으면 거절 · 재고 아님 · 고친 뒤 확정' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 감사 기록: 확정 · 되돌리기가 남음
  perform pg_temp.who(null);
  select count(*) into n from private.biz_audit where tbl = 'public.stock_counts';
  ok := n >= 7;   -- 넣기 2 + 되돌림 2 + 다시 넣기 2 + 신관 1(줄마다)
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 감사 기록 ' || n || '줄' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 규칙이 못 읽은 재고 글(해석 없음) → AI로 넘김
  perform pg_temp.who(hk);
  perform public.chat_send('바스 재고 몇 장 있어요', 'cid-0092-ai', '{}', null, null);
  perform pg_temp.who(null);
  ok := exists (select 1 from private.chat_out o where o.fn = 'chat-ai' and o.body ->> 'text' = '바스 재고 몇 장 있어요');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 재고 낱말 → AI 넘김' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 1년 삭제
  insert into public.stock_counts (branch_id, item, qty, by_uid, at) values ('SEOCHO', 'large', 1, own, now() - interval '400 days');
  perform private.chat_purge();
  ok := not exists (select 1 from public.stock_counts where at < now() - interval '1 year') and (select count(*) from public.stock_counts) = 5;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 1년 지난 재고 기록 삭제' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 표 직접 쓰기 막힘
  perform pg_temp.who(own);
  j := pg_temp.tryj($q$insert into public.stock_counts (branch_id, item, qty, by_uid) values ('SEOCHO', 'large', 1, gen_random_uuid()) returning '{}'::jsonb$q$);
  ok := j ->> '_err' = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 표 직접 쓰기 거절' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  perform pg_temp.who(null);
  raise exception E'\n%결과: 통과 %, 실패 %', out, npass, fails;
end $t$;
