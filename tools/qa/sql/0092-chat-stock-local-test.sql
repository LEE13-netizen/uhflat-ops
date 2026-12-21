-- 0092 재고 장부 + 채팅 양쪽 확정(결정 389 · 390~397) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0092-chat-stock-local-test.sql)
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; j2 jsonb; j3 jsonb; q bigint; m bigint; i bigint; xid text; n int;
  fo uuid; foh uuid; hk uuid; hkh uuid; hka uuid; ld uuid; own uuid; pin uuid; dFO uuid; dHK uuid; dFM uuid; pv int;
  t date := (now() at time zone 'Asia/Seoul')::date; u uuid;
begin
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into dFM from public.departments where code = 'FM' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); foh := gen_random_uuid(); hk := gen_random_uuid(); hkh := gen_random_uuid(); hka := gen_random_uuid(); ld := gen_random_uuid(); own := gen_random_uuid(); pin := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, foh, hk, hkh, hka, ld, own, pin]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b) values
    (fo, 't.fo', 't.fo@x', '시험프론트', dFO, 'staff', false, null), (foh, 't.foh', 't.foh@x', '시험프론트장', dFO, 'dept_admin', false, null),
    (hk, 't.hk', 't.hk@x', '시험메이드', dHK, 'staff', false, 'main'), (hkh, 't.hkh', 't.hkh@x', '시험본관키핑장', dHK, 'dept_admin', false, 'main'),
    (hka, 't.hka', 't.hka@x', '시험신관키핑장', dHK, 'dept_admin', false, 'annex'), (ld, 't.ld', 't.ld@x', '시험시설책임', dFM, 'staff', false, null),
    (own, 't.own', 't.own@x', '시험직원', dFO, 'staff', false, null);   -- 시험 DB는 지점당 OWNER 1명(profiles_one_super)이라 일반 직원
  update public.profiles set lead = true where user_id = ld;
  foreach u in array array[fo, foh, hk, hkh, hka, ld, own] loop
    perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', u, pv, 'ko');
  end loop;
  perform pg_temp.who(null);
  delete from private.chat_out;

  -- 0 해석 모양
  j := private.chat_parse_ok('{"kind":"stock","b":"main","room":"1203","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":"700"},{"id":"BAD!","qty":3},{"id":"water","qty":100000,"unit":"kg"}],"evil":1}');
  ok := j = '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":700},{"id":"water"}]}'::jsonb
        and jsonb_array_length(private.chat_parse_ok(jsonb_build_object('kind', 'stock', 'lines', (select jsonb_agg(jsonb_build_object('id', 'w' || g, 'qty', g)) from generate_series(1, 15) g))) -> 'lines') = 12
        and jsonb_array_length(private.chat_parse_ok('{"kind":"multi","list":[{"kind":"stock","lines":[{"id":"large","qty":1}]},{"kind":"defect","room":"1203"},{"kind":"defect","room":"1207"}]}') -> 'list') = 2
        and private.chat_parse_ok('{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}') = '{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}]}'::jsonb;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 0 해석 모양 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 1 품목: 기본 18개 · 프론트 직원 거절 · 프론트장 「기타」 더함 · 숫자 이름 · 같은 이름 거절
  perform pg_temp.who(fo);
  ok := (select count(*) from public.stock_items) = 18 and (pg_temp.tryj($q$select public.stock_item_put(null, '샴푸 리필', '통')$q$) ->> '_err') = '42501';
  perform pg_temp.who(foh);
  j := pg_temp.tryj($q$select public.stock_item_put(null, '샴푸 리필', '통')$q$); xid := j ->> 'id';
  ok := ok and xid ~ '^x[0-9a-f]{8}$' and (pg_temp.tryj($q$select public.stock_item_put(null, '1203호 물건', '개')$q$) ->> '_err') = '22023'
        and (pg_temp.tryj($q$select public.stock_item_put(null, '샴푸 리필', '통')$q$) ->> '_err') = '23505';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 품목 목록 · 기타 더하기 권한 · 이름 검사' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 실사 · 입고 권한: 메이드 거절 · 신관 키핑장은 본관 거절 · 본관 키핑장 됨 · 시설 책임 매니저(어느 부서든) 됨 · 공용 PIN 거절
  perform pg_temp.who(hk);  j := pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"large","qty":1200}]')$q$);
  perform pg_temp.who(hka); j2 := pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"large","qty":1200}]')$q$);
  ok := j ->> '_err' = '42501' and j2 ->> '_err' = '42501';
  perform pg_temp.who(hkh); j := pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"large","qty":1200,"calc":1194},{"item":"small","qty":900,"note":"선반 두 칸"}]')$q$);
  perform pg_temp.who(ld); j2 := pg_temp.tryj(format($q$select public.stock_put('in', 'annex', '[{"item":"water","qty":240},{"item":"%s","qty":18}]')$q$, xid));
  perform pg_temp.who(pin, '{"dept":"HK"}'); j3 := pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"large","qty":1}]')$q$);
  ok := ok and (j ->> 'n')::int = 2 and (j2 ->> 'n')::int = 2 and j3 ->> '_err' = '42501';
  perform pg_temp.who(hkh);
  ok := ok and (pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"nope","qty":1}]')$q$) ->> '_err') = '22023'
        and (pg_temp.tryj($q$select public.stock_put('count', 'main', '[{"item":"large","qty":1,"note":"010-1234-5678"}]')$q$) ->> '_err') = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 실사 · 입고 권한(동 · 책임 매니저 · 공용 PIN) · 품목 · 메모 숫자 막음 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 고치기 · 취소: 키핑장 바스 1200 → 1180, 페이스 취소, 취소된 줄은 다시 못 고침, 신관 키핑장은 본관 줄 거절
  select id into i from public.stock_moves where item = 'large' and kind = 'count';
  j := pg_temp.tryj(format('select public.stock_fix(%s, 1180, %L)', i, '다시 셈'));
  select id into m from public.stock_moves where item = 'small' and kind = 'count';
  j2 := pg_temp.tryj(format('select public.stock_fix(%s, null)', m));
  ok := j ? 'id' and j2 ? 'id' and (pg_temp.tryj(format('select public.stock_fix(%s, 5)', m)) ->> '_err') = '23514';
  perform pg_temp.who(hka); ok := ok and (pg_temp.tryj(format('select public.stock_fix(%s, 5)', i)) ->> '_err') = '42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 고치기 · 취소 · 동 검사' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 읽기(395 = 가): 메이드도 읽음 · 오늘 사건 · 내일부터 본 기준(바스 1180, 페이스는 취소라 없음) · 실사 뒤 입고 합
  perform pg_temp.who(null);
  insert into public.stock_moves (branch_id, b, item, kind, qty, by_uid, at) values ('SEOCHO', 'annex', 'water', 'count', 360, own, now() - interval '1 hour');
  perform pg_temp.who(hk);
  j := public.stock_moves_list(t, t); j2 := public.stock_moves_list(t + 1, t + 1);
  ok := jsonb_array_length(j -> 'items') = 19 and jsonb_array_length(j -> 'moves') >= 7
        and exists (select 1 from jsonb_array_elements(j2 -> 'base') e where e ->> 'item' = 'large' and e ->> 'b' = 'main' and (e ->> 'qty')::int = 1180)
        and not exists (select 1 from jsonb_array_elements(j2 -> 'base') e where e ->> 'item' = 'small')
        and exists (select 1 from jsonb_array_elements(j2 -> 'base') e where e ->> 'item' = 'water' and e ->> 'b' = 'annex' and (e ->> 'qty')::int = 360 and (e ->> 'in_after')::int = 240)
        and (pg_temp.tryj(format($q$select public.stock_moves_list('%s'::date, '%s'::date)$q$, t - 500, t)) ->> '_err') = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 읽기 · 기준(고침 반영 · 취소 빠짐 · 실사 뒤 입고) — ' || (j2 -> 'base')::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 채팅 양쪽 확정: 프론트가 묻고 메이드가 답장 → 물어본 사람 먼저 ✓(기다림) → 보낸 사람 ✓ → 재고(참고: 둘 다 관리자 아님)
  perform pg_temp.who(fo);
  q := (public.chat_send('수건 전체 재고 확인 부탁드립니다', 'cid-92-ask', '{}', null, '{"kind":"stock","ask":true,"lines":[{"id":"large"},{"id":"small"}]}'::jsonb) ->> 'id')::bigint;
  perform pg_temp.who(hk);
  m := (public.chat_send('천 장 7백 장', 'cid-92-ans', '{}', q, '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000,"unit":"장"},{"id":"small","qty":700,"unit":"장"}]}'::jsonb) ->> 'id')::bigint;
  j := public.stock_chat_status(array[q, m]);
  ok := not (j ? q::text) and j -> m::text -> 'sides' = '["writer","asker"]'::jsonb
        and exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m and e ->> 'why' = 'stock');
  perform pg_temp.who(foh); ok := ok and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m)) ->> '_err') = '42501';   -- 프론트장은 이 글의 쪽이 아님
  perform pg_temp.who(fo);  j := pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m));
  ok := ok and j ->> 'side' = 'asker' and (j ->> 'done')::boolean = false and j -> 'wait' = '["writer"]'::jsonb
        and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', q)) ->> '_err') = '22023';
  perform pg_temp.who(hk);  j2 := pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m));
  ok := ok and j2 ->> 'side' = 'writer' and (j2 ->> 'done')::boolean and j2 ->> 'kind' = 'note' and (j2 ->> 'n')::int = 2;
  ok := ok and not exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m)
        and (public.stock_chat_status(array[m]) -> m::text ->> 'done')::boolean;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 양쪽 확정(물어본 사람 → 보낸 사람) → 참고 기록 — ' || j2::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 남은 뒤 되돌리기: 보낸 사람(관리자 아님) 거절 · 본관 키핑장 됨 → 확인 필요로 돌아옴 · 다시 양쪽 확정
  ok := (pg_temp.tryj(format('select public.stock_chat_undo(%s)', m)) ->> '_err') = '42501';
  perform pg_temp.who(hkh); j := pg_temp.tryj(format('select public.stock_chat_undo(%s)', m));
  ok := ok and (j ->> 'voided')::int = 2 and not (public.stock_chat_status(array[m]) -> m::text ->> 'done')::boolean
        and exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m);
  perform pg_temp.who(hk); perform public.stock_chat_confirm(m);
  perform pg_temp.who(hk); ok := ok and (pg_temp.tryj(format('select public.stock_chat_undo(%s)', m)) ->> 'undone')::int = 1;   -- 남기 전 = 내 ✓만 취소
  perform public.stock_chat_confirm(m);
  perform pg_temp.who(fo); ok := ok and (public.stock_chat_confirm(m) ->> 'done')::boolean;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 되돌리기(남은 뒤 = 관리자 · 남기 전 = 내 ✓) · 다시 확정' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 묻는 글 없는 재고 글: 메이드 ✓ → 재고 관리자 기다림 · 프론트 직원 · 신관 키핑장 거절 · 본관 키핑장 ✓ → 실사(count)
  perform pg_temp.who(hk);
  m := (public.chat_send('린넨실 바스 재고 1000장', 'cid-92-solo', '{}', null, '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000,"unit":"장"}]}'::jsonb) ->> 'id')::bigint;
  j := public.stock_chat_confirm(m);
  ok := j -> 'wait' = '["mgr"]'::jsonb;
  perform pg_temp.who(fo);  ok := ok and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m)) ->> '_err') = '42501';
  perform pg_temp.who(hka); ok := ok and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m)) ->> '_err') = '42501';
  perform pg_temp.who(hkh); j := pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m));
  ok := ok and j ->> 'side' = 'mgr' and j ->> 'kind' = 'count';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 혼자 올린 재고 → 재고 관리자 두 번째 확정 → 실사 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 쓴 사람이 재고 관리자면 한 번으로 끝 · 자기 질문에 자기 답장은 묻는 글 없음으로 봄
  perform pg_temp.who(hkh);
  m := (public.chat_send('바스 재고 1100', 'cid-92-mgr', '{}', null, '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1100}]}'::jsonb) ->> 'id')::bigint;
  j := public.stock_chat_confirm(m);
  ok := (j ->> 'done')::boolean and j ->> 'kind' = 'count';
  perform pg_temp.who(fo);
  q := (public.chat_send('생수 재고?', 'cid-92-ask2', '{}', null, '{"kind":"stock","ask":true,"lines":[{"id":"water"}]}'::jsonb) ->> 'id')::bigint;
  m := (public.chat_send('생수 3박스', 'cid-92-self', '{}', q, '{"kind":"stock","b":"annex","lines":[{"id":"water","qty":3,"unit":"박스"}]}'::jsonb) ->> 'id')::bigint;
  ok := ok and public.stock_chat_status(array[m]) -> m::text -> 'sides' = '["writer","mgr"]'::jsonb;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 관리자 혼자 확정 · 자기 질문 답장' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 거절: 동 없음 · 목록에 없는 품목 · 공용 PIN · [재고 아님]이면 확인 필요에서 빠짐
  m := (public.chat_send('바스 재고 900', 'cid-92-nob', '{}', null, '{"kind":"stock","need":"bld","lines":[{"id":"large","qty":900}]}'::jsonb) ->> 'id')::bigint;
  i := (public.chat_send('뭔가 재고 9', 'cid-92-noitem', '{}', null, '{"kind":"stock","b":"main","lines":[{"id":"zzz","qty":9}]}'::jsonb) ->> 'id')::bigint;
  ok := (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', m)) ->> '_err') = '22023' and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', i)) ->> '_err') = '22023';
  perform pg_temp.who(pin, '{"dept":"FO"}'); ok := ok and (pg_temp.tryj(format('select public.stock_chat_confirm(%s)', i)) ->> '_err') = '42501';
  perform pg_temp.who(fo); perform public.chat_parse_edit(i, '{"kind":"chat"}');
  ok := ok and not exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = i)
        and exists (select 1 from jsonb_array_elements(public.chat_need()) e where (e ->> 'id')::bigint = m and e ->> 'why' = 'bld');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 동 · 품목 · 공용 PIN 거절 · 재고 아님' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10 규칙이 못 읽은 재고 글(해석 없음) → AI로 넘김
  perform pg_temp.who(hk); perform public.chat_send('바스 재고 몇 장 있어요', 'cid-92-ai', '{}', null, null);
  perform pg_temp.who(null);
  ok := exists (select 1 from private.chat_out o where o.fn = 'chat-ai' and o.body ->> 'text' = '바스 재고 몇 장 있어요');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 재고 낱말 → AI 넘김' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11 표 직접 쓰기 막힘 · 감사 기록 · 채팅 글이 지워져도 재고 줄은 남음
  perform pg_temp.who(own);
  ok := (pg_temp.tryj($q$insert into public.stock_moves (branch_id, b, item, kind, qty, by_uid) values ('SEOCHO', 'main', 'large', 'count', 1, gen_random_uuid()) returning '{}'::jsonb$q$) ->> '_err') = '42501'
        and (pg_temp.tryj($q$insert into public.stock_items (branch_id, id, cat, name) values ('SEOCHO', 'zz', 'etc', 'zz') returning '{}'::jsonb$q$) ->> '_err') = '42501';
  perform pg_temp.who(null);
  select count(*) into n from private.biz_audit where tbl in ('public.stock_moves', 'public.stock_items', 'public.stock_chat_ok');
  delete from public.chat_msgs where body = '바스 재고 1100';
  ok := ok and n >= 20 and exists (select 1 from public.stock_moves where msg_id is null and src = 'chat' and qty = 1100);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 직접 쓰기 거절 · 감사 기록 ' || n || '줄 · 글 지워도 재고 남음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'\n%결과: 통과 %, 실패 %', out, npass, fails;
end $t$;
