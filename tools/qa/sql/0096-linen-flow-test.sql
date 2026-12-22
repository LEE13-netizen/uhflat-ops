-- 0096 린넨 구분(폐기 · 오염 · 분실 · 타지점 불출) · 재고 합계 읽기 — 직급별 허용 · 거절 · 숫자 맞춤
-- 시험 DB(uhc-ops-staging) 또는 로컬 PG(bash tools/qa/sql/local-pg.sh 이 파일). 끝에서 일부러 오류를 내어 모두 되돌린다. 운영 DB에서는 돌리지 않는다.
-- 계정은 이 묶음 안에서만 만드는 가짜(t96.*). 숫자는 "이 시험 앞과 뒤의 차이"로 보므로 이미 있는 기록과 섞이지 않는다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
-- 한 줄 적기: 되면 id, 안 되면 'ERR 코드'
create or replace function pg_temp.put(j jsonb) returns text language plpgsql as $w$
declare i uuid;
begin
  insert into public.linen_log (b, kind, ref, item, qty, why, room, note, flow, dest)
  values (coalesce(j ->> 'b', 'main'), coalesce(j ->> 'kind', 'discard'), (j ->> 'ref')::uuid, j ->> 'item', (j ->> 'qty')::int, j ->> 'why', j ->> 'room', j ->> 'note',
          coalesce(j ->> 'flow', 'discard'), j ->> 'dest') returning id into i;
  return i::text;
exception when others then return 'ERR ' || sqlstate; end $w$;
create or replace function pg_temp.st(j jsonb, k text, p_b text, p_i text) returns int language sql as $w$
  select (x ->> 'qty')::int from jsonb_array_elements(j -> k) x where x ->> 'b' = p_b and x ->> 'item' = p_i $w$;
create or replace function pg_temp.dy(j jsonb, p_b text, p_i text, p_f text) returns int language sql as $w$
  select coalesce(sum((x ->> 'qty')::int), 0)::int from jsonb_array_elements(j -> 'days') x where x ->> 'b' = p_b and x ->> 'item' = p_i and x ->> 'flow' = p_f $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; s text; BR text := 'SEOCHO'; acc jsonb := '{}'::jsonb; k text; u uuid; dd record; pv int := private.pledge_cur();
  t date := (now() at time zone 'Asia/Seoul')::date; j jsonb; j0 jsonb; d1 text; so1 text; lo1 text; ou1 text; ok1 text; cv text; cm text; dn text; n int; t0 timestamptz := (t::timestamp) at time zone 'Asia/Seoul';
begin
  for dd in select * from (values ('maid','HK','staff',false,'main'), ('maid2','HK','staff',false,'main'), ('hkh','HK','dept_admin',false,'main'), ('hka','HK','dept_admin',false,'annex'),
                                  ('hkl','HK','staff',true,'main'), ('foh','FO','dept_admin',false,''), ('fol','FO','staff',true,''), ('fo','FO','staff',false,''), ('fm','FM','staff',false,'')) v(k, d, r, l, h) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active, home_b)
    values (u, BR, 't96.' || dd.k, 't96.' || dd.k || '@x.invalid', '시험' || dd.k, (select id from public.departments where code = dd.d and branch_id = BR), dd.r::public.staff_role, dd.l, false, true, nullif(dd.h, ''));
    acc := acc || jsonb_build_object(dd.k, u);
    perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, u, pv, 'ko'); perform pg_temp.who(null);
  end loop;
  -- 기준: 본관 실사 바스 100 · 이불 커버 50 · 매트리스 퀸 40, 입고 바스 20 — 오늘 0시 직전(이미 있는 실사보다 뒤)
  insert into public.stock_moves (branch_id, b, item, kind, qty, by_uid, at) values
    (BR, 'main', 'large', 'count', 100, (acc ->> 'hkh')::uuid, t0 - interval '2 seconds'), (BR, 'main', 'dc', 'count', 50, (acc ->> 'hkh')::uuid, t0 - interval '2 seconds'),
    (BR, 'main', 'mq', 'count', 40, (acc ->> 'hkh')::uuid, t0 - interval '2 seconds'), (BR, 'main', 'large', 'in', 20, (acc ->> 'hkh')::uuid, t0 - interval '1 second');
  perform pg_temp.who((acc ->> 'fo')::uuid); j0 := public.linen_loss_list(t, t); perform pg_temp.who(null);

  -- 1 메이드: 폐기(새 품목 키) · 오염 · 분실 적음, 타지점 불출은 거절
  perform pg_temp.who((acc ->> 'maid')::uuid);
  d1  := pg_temp.put('{"item":"large","qty":5,"why":"torn","room":"1203"}'); so1 := pg_temp.put('{"flow":"soil","item":"large","qty":7}'); lo1 := pg_temp.put('{"flow":"lost","item":"large","qty":3}');
  s := left(d1, 3) || left(so1, 3) || left(lo1, 3); s := (s !~ 'ERR')::text || ',' || pg_temp.put('{"flow":"out","item":"large","qty":10,"dest":"가짜 지점"}');
  perform pg_temp.who(null);
  ok := s = 'true,ERR 42501'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 메이드: 폐기 · 오염 · 분실 적음 · 타지점 불출 거절 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 2 모양: 사유 없는 폐기 · 사유 있는 분실 · 받는 곳 있는 폐기 · 없는 품목 · 51장 · 옛 커버로 오염 · 모르는 구분 = 모두 거절, 옛 화면(커버 키 · 구분 없이)은 폐기로 됨
  perform pg_temp.who((acc ->> 'maid')::uuid);
  s := pg_temp.put('{"item":"large","qty":1}') || ',' || pg_temp.put('{"flow":"lost","item":"large","qty":1,"why":"torn"}') || ',' || pg_temp.put('{"item":"large","qty":1,"why":"torn","dest":"가짜 지점"}') || ','
    || pg_temp.put('{"item":"nope","qty":1,"why":"torn"}') || ',' || pg_temp.put('{"flow":"lost","item":"large","qty":51}') || ',' || pg_temp.put('{"flow":"soil","item":"cover_d","qty":1}') || ',' || pg_temp.put('{"flow":"zzz","item":"large","qty":1,"why":"torn"}');
  begin insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'cover_d', 2, 'stain') returning id::text into cv; insert into public.linen_log (b, kind, item, qty, why) values ('main', 'discard', 'cover_m', 4, 'stain') returning id::text into cm;
  exception when others then cv := 'ERR ' || sqlstate; end;
  perform pg_temp.who(null);
  ok := s = 'ERR 23514,ERR 23514,ERR 23514,ERR 22023,ERR 23514,ERR 22023,ERR 23514' and cv !~ 'ERR'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 모양 거절 7 · 옛 화면 폐기 그대로 — ' || s || ' / ' || cv || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3 타지점 불출: 본관 키핑장 됨(30) · 신관 키핑장은 본관 거절 · 프론트장 됨 · 프론트 일반 · 시설 거절 · 501 · 받는 곳 없음 · 전화번호 거절
  perform pg_temp.who((acc ->> 'hkh')::uuid); ou1 := pg_temp.put('{"flow":"out","item":"large","qty":30,"dest":"가짜 지점"}');
  s := (ou1 !~ 'ERR')::text || ',' || (pg_temp.put('{"b":"annex","flow":"out","item":"large","qty":1,"dest":"가짜 지점"}')) || ',' || pg_temp.put('{"flow":"out","item":"large","qty":501,"dest":"가짜 지점"}') || ','
    || pg_temp.put('{"flow":"out","item":"large","qty":1}') || ',' || pg_temp.put('{"flow":"out","item":"large","qty":1,"dest":"010-0000-0000"}') || ',' || pg_temp.put('{"flow":"out","item":"large","qty":1,"why":"torn","dest":"가짜 지점"}');
  perform pg_temp.who((acc ->> 'hka')::uuid); s := s || ',' || pg_temp.put('{"flow":"out","item":"large","qty":1,"dest":"가짜 지점"}');
  perform pg_temp.who((acc ->> 'foh')::uuid); dn := pg_temp.put('{"flow":"out","item":"small","qty":500,"dest":"가짜 지점"}'); s := s || ',' || (dn !~ 'ERR')::text || ',' || pg_temp.put('{"flow":"lost","item":"large","qty":1}');
  perform pg_temp.who((acc ->> 'fo')::uuid); s := s || ',' || pg_temp.put('{"flow":"out","item":"large","qty":1,"dest":"가짜 지점"}');
  perform pg_temp.who((acc ->> 'fm')::uuid); s := s || ',' || pg_temp.put('{"flow":"out","item":"large","qty":1,"dest":"가짜 지점"}');
  perform pg_temp.who(null);
  ok := s = 'true,ERR 42501,ERR 23514,ERR 23514,ERR 22023,ERR 23514,ERR 42501,true,ERR 42501,ERR 42501,ERR 42501';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 타지점 불출: 그 동 재고 관리자만 · 500장까지 · 받는 곳 필수 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 4 확인: 오염은 누구도 확인 못 함 · 분실 · 타지점 불출은 0042 확인자(키핑장 · 프론트 책임), 메이드 · 키핑 책임 · 프론트장 거절 · 확인 줄 구분은 서버가 채움
  perform pg_temp.who((acc ->> 'maid')::uuid); s := pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', lo1));
  perform pg_temp.who((acc ->> 'hkl')::uuid); s := s || ',' || pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', lo1));
  perform pg_temp.who((acc ->> 'foh')::uuid); s := s || ',' || pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', lo1));
  perform pg_temp.who((acc ->> 'hkh')::uuid); s := s || ',' || pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', so1)) || ',' || pg_temp.put(jsonb_build_object('kind', 'back', 'ref', so1, 'note', '다시'));
  perform pg_temp.who((acc ->> 'fo')::uuid); j := public.linen_loss_list(t, t); perform pg_temp.who(null);
  ok := s = 'ERR 42501,ERR 42501,ERR 42501,ERR 22023,ERR 22023'
    and pg_temp.st(j, 'now', 'main', 'large') = pg_temp.st(j0, 'now', 'main', 'large') and pg_temp.dy(j, 'main', 'large', 'soil') - pg_temp.dy(j0, 'main', 'large', 'soil') = 7
    and pg_temp.dy(j, 'main', 'large', 'lost') = pg_temp.dy(j0, 'main', 'large', 'lost');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 확인 거절 · 확인 전에는 총재고 그대로 · 오염은 바로 합계에(총재고 그대로) — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5 확인하면 총재고에서 빠짐: 바스 120 − 폐기 5 − 분실 3 − 불출 30 = 82 · 옛 이불 커버 2 → 48 · 옛 매트리스 4는 품목에서 안 빼고 합계에만
  perform pg_temp.who((acc ->> 'hkh')::uuid); ok1 := pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', d1, 'flow', 'soil', 'dest', '가짜'));
  s := (ok1 !~ 'ERR')::text || ',' || (pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', cv)) !~ 'ERR')::text || ',' || (pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', cm)) !~ 'ERR')::text;
  perform pg_temp.who((acc ->> 'fol')::uuid); lo1 := lo1; s := s || ',' || (pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', lo1)) !~ 'ERR')::text || ',' || (pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', ou1)) !~ 'ERR')::text || ',' || pg_temp.put(jsonb_build_object('kind', 'ok', 'ref', ou1));
  perform pg_temp.who((acc ->> 'fo')::uuid); j := public.linen_loss_list(t, t); perform pg_temp.who(null);
  ok := s = 'true,true,true,true,true,ERR 22023' and pg_temp.st(j, 'now', 'main', 'large') = 82 and pg_temp.st(j, 'start', 'main', 'large') = 120 and pg_temp.st(j, 'now', 'main', 'dc') = 48 and pg_temp.st(j, 'now', 'main', 'mq') = 40
    and pg_temp.dy(j, 'main', 'large', 'lost') - pg_temp.dy(j0, 'main', 'large', 'lost') = 3 and pg_temp.dy(j, 'main', 'large', 'out') - pg_temp.dy(j0, 'main', 'large', 'out') = 30 and pg_temp.dy(j, 'main', 'cover_m', 'discard') - pg_temp.dy(j0, 'main', 'cover_m', 'discard') = 4
    and (select flow = 'discard' and dest is null and b = 'main' from public.linen_log where id = ok1::uuid);
  out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 5 확인 → 총재고 바스 %s(82) · 기간 시작 %s(120) · 이불 %s(48) · 매트리스 %s(40) · 확인 줄 구분은 서버가 — ', pg_temp.st(j, 'now', 'main', 'large'), pg_temp.st(j, 'start', 'main', 'large'), pg_temp.st(j, 'now', 'main', 'dc'), pg_temp.st(j, 'now', 'main', 'mq')) || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6 취소: 확인된 폐기를 적은 본인은 못 취소 · 남의 오염 못 취소 · 오염은 본인이 취소 · 키핑장이 폐기 취소 → 총재고 +5 · 프론트 책임이 자기 확인(불출) 취소 → +30 · 취소의 취소 거절
  perform pg_temp.who((acc ->> 'maid2')::uuid); s := pg_temp.put(jsonb_build_object('kind', 'void', 'ref', so1));
  perform pg_temp.who((acc ->> 'maid')::uuid); s := s || ',' || pg_temp.put(jsonb_build_object('kind', 'void', 'ref', d1)) || ',' || (pg_temp.put(jsonb_build_object('kind', 'void', 'ref', so1)) !~ 'ERR')::text;
  perform pg_temp.who((acc ->> 'hkh')::uuid); dn := pg_temp.put(jsonb_build_object('kind', 'void', 'ref', d1)); s := s || ',' || (dn !~ 'ERR')::text || ',' || pg_temp.put(jsonb_build_object('kind', 'void', 'ref', dn));
  perform pg_temp.who((acc ->> 'fo')::uuid); j := public.linen_loss_list(t, t); n := pg_temp.st(j, 'now', 'main', 'large'); perform pg_temp.who(null);
  select l.id::text into dn from public.linen_log l where l.ref = ou1::uuid and l.kind = 'ok';
  perform pg_temp.who((acc ->> 'fol')::uuid); s := s || ',' || (pg_temp.put(jsonb_build_object('kind', 'void', 'ref', dn)) !~ 'ERR')::text;
  perform pg_temp.who((acc ->> 'fo')::uuid); j := public.linen_loss_list(t, t); perform pg_temp.who(null);
  ok := s = 'ERR 42501,ERR 42501,true,true,ERR 22023,true' and n = 87 and pg_temp.st(j, 'now', 'main', 'large') = 117 and pg_temp.dy(j, 'main', 'large', 'soil') = pg_temp.dy(j0, 'main', 'large', 'soil') and pg_temp.dy(j, 'main', 'large', 'out') = pg_temp.dy(j0, 'main', 'large', 'out');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 6 취소하면 총재고가 돌아옴: 82 → %s(87) → %s(117) · 오염 취소 = 합계에서 빠짐 — ', n, pg_temp.st(j, 'now', 'main', 'large')) || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7 새 실사 뒤에는 그 앞 분실을 다시 빼지 않음 · 기간 시작 재고는 그 시점 값
  insert into public.stock_moves (branch_id, b, item, kind, qty, by_uid, at) values (BR, 'main', 'large', 'count', 110, (acc ->> 'hkh')::uuid, now() + interval '1 second');
  perform pg_temp.who((acc ->> 'fo')::uuid); j := public.linen_loss_list(t, t); perform pg_temp.who(null);
  ok := pg_temp.st(j, 'now', 'main', 'large') = 110 and pg_temp.st(j, 'start', 'main', 'large') = 120;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 새 실사 110 → 지금 110(앞 분실 다시 안 뺌) · 기간 시작 120 그대로' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8 읽기: 프론트 일반은 장부 줄 0 · 합계는 봄, 사람 · 메모 · 받는 곳 · 객실 칸 없음 · 401일 · 거꾸로 거절 · 로그인 없음 거절 · 안쪽 함수 직접 못 부름
  perform pg_temp.who((acc ->> 'fo')::uuid); select count(*) into n from public.linen_log; s := n::text || ',' || (select string_agg(distinct x, '' order by x) from jsonb_array_elements(j -> 'days') e, jsonb_object_keys(e) x);
  begin perform public.linen_loss_list(t - 401, t); s := s || ',됨'; exception when others then s := s || ',' || sqlstate; end;
  begin perform public.linen_loss_list(t, t - 1); s := s || ',됨'; exception when others then s := s || ',' || sqlstate; end;
  begin perform * from private.linen_book(BR, now()); s := s || ',됨'; exception when others then s := s || ',' || sqlstate; end;
  perform pg_temp.who(null); execute 'set local role anon';
  begin perform public.linen_loss_list(t, t); s := s || ',됨'; exception when others then s := s || ',' || sqlstate; end;
  execute 'reset role';
  ok := s = '0,bdflowitemqty,22023,22023,42501,42501'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 합계만 읽기 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9 추가만 · 감사 기록
  perform pg_temp.who((acc ->> 'hkh')::uuid);
  begin update public.linen_log set flow = 'soil' where id = lo1::uuid; get diagnostics n = row_count; exception when insufficient_privilege then n := 0; end; perform pg_temp.who(null);
  ok := n = 0 and exists (select 1 from private.biz_audit where tbl = 'public.linen_log' and after::text like '%"lost"%');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 고치기 0행 · 감사 기록에 구분이 남음' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'시험 끝(되돌림) — 통과 % · 실패 %\n%', npass, fails, out;
end $t$;
