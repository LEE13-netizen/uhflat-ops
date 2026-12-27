-- 0104 재고 11품목 — 이름 · 순서 · 폐기 허용/거절 · 실사 → 총재고 · 되돌림. 시험 DB 또는 로컬 PG(bash tools/qa/sql/local-pg.sh 이 파일).
-- 끝에서 일부러 오류를 내어 모두 되돌린다. 계정은 이 묶음 안의 가짜(t104.*), 숫자도 가짜. 운영 DB에서는 돌리지 않는다.
create or replace function pg_temp.who(u uuid) returns void language plpgsql as $w$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), true);
  if u is not null then execute 'set local role authenticated'; end if;
end $w$;
create or replace function pg_temp.lg(p_item text, p_flow text) returns text language plpgsql as $w$
begin insert into public.linen_log (b, kind, item, qty, why, flow) values ('annex', 'discard', p_item, 2, case when p_flow = 'discard' then 'torn' end, p_flow); return 'ok';
exception when others then return sqlstate; end $w$;
grant execute on all functions in schema pg_temp to authenticated;
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; s text; BR text := 'SEOCHO'; hk uuid; maid uuid; dd record; u uuid; pv int := private.pledge_cur(); j jsonb; ids text[]; cntl jsonb; n int; t date := (now() at time zone 'Asia/Seoul')::date;
begin
  for dd in select * from (values ('hka', 'dept_admin'), ('maid', 'staff')) v(k, r) loop
    u := gen_random_uuid(); insert into auth.users (id) values (u);
    insert into public.profiles (user_id, branch_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active, home_b)
    values (u, BR, 't104.' || dd.k, 't104.' || dd.k || '@x.invalid', '시험' || dd.k, (select id from public.departments where code = 'HK' and branch_id = BR), dd.r::public.staff_role, false, false, true, 'annex');
    perform pg_temp.who(u); insert into public.staff_pledges (branch_id, user_id, version, lang) values (BR, u, pv, 'ko'); perform pg_temp.who(null);
    if dd.k = 'hka' then hk := u; else maid := u; end if;
  end loop;

  select string_agg(name, '|' order by sort), array_agg(id order by sort) into s, ids from public.stock_items where branch_id = BR and cat = 'linen' and on_;
  ok := s = '이불 커버 S|이불 커버 Q|매트 커버 S|매트 커버 Q|패드 S|패드 Q|베개피|바스 타올|페이스 타올|이불솜 S|이불솜 Q';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 켜진 린넨 = 시트 11품목 · 순서 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  select string_agg(id || name, ',' order by id) into s from public.stock_items where branch_id = BR and cat = 'linen' and not on_;
  select count(*) into n from public.stock_items where branch_id = BR and cat = 'supply' and on_;
  ok := s = 'dc이불 커버,mq매트리스 커버 퀸(침대),ms매트리스 커버 싱글(침대),tq매트리스 커버 퀸(토퍼),ts매트리스 커버 싱글(토퍼)' and n = 10;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 옛 5줄은 이름 그대로 꺼짐 · 비품 10줄 그대로 — ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 실사 11품목(신관 키핑장) → 총재고 11품목 = 넣은 수
  select jsonb_agg(jsonb_build_object('item', x, 'qty', 1000 + i) order by i) into cntl from unnest(ids) with ordinality z(x, i);
  perform pg_temp.who(hk); j := public.stock_put('count', 'annex', cntl);
  begin perform public.stock_put('count', 'annex', '[{"item":"mq","qty":1}]'::jsonb); s := '됨'; exception when others then s := sqlstate; end;
  j := j || public.linen_loss_list(t, t); perform pg_temp.who(null);
  select count(*) into n from jsonb_array_elements(j -> 'now') e join jsonb_array_elements(cntl) l on l ->> 'item' = e ->> 'item' and l ->> 'qty' = e ->> 'qty' where e ->> 'b' = 'annex';
  ok := (j ->> 'n')::int = 11 and n = 11 and s = '22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || format(' 3 신관 실사 11품목 저장 → 총재고 %s품목 같음 · 끈 품목 거절 %s', n, s) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  update public.stock_moves set at = now() - interval '1 minute' where by_uid = hk;   -- 같은 묶음 안은 시각이 모두 같아, 실사를 앞 시각으로(시험에서만)

  -- 메이드 폐기 · 오염 · 분실: 11품목 모두 됨, 옛 키 거절
  perform pg_temp.who(maid);
  select string_agg(pg_temp.lg(x, f), '') into s from unnest(ids) x cross join unnest(array['discard', 'soil', 'lost']) f;
  s := s || '/' || pg_temp.lg('mq', 'discard') || ',' || pg_temp.lg('dc', 'lost'); perform pg_temp.who(null);
  ok := s = repeat('ok', 33) || '/22023,22023';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 메이드: 11품목 × 폐기 · 오염 · 분실 33건 됨 · 옛 키 거절 — ' || right(s, 12) || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 확인하면 총재고에서 빠짐(폐기 2 + 분실 2, 오염은 그대로)
  perform pg_temp.who(hk);
  insert into public.linen_log (b, kind, ref) select 'annex', 'ok', l.id from public.linen_log l where l.by_uid = maid and l.kind = 'discard' and l.flow <> 'soil';
  j := public.linen_loss_list(t, t); perform pg_temp.who(null);
  s := (select string_agg(distinct ((l ->> 'qty')::int - (e ->> 'qty')::int)::text, ',') from jsonb_array_elements(j -> 'now') e join jsonb_array_elements(cntl) l on l ->> 'item' = e ->> 'item' where e ->> 'b' = 'annex');
  ok := s = '4'; out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 확인된 폐기 2 + 분실 2가 11품목 모두에서 빠짐(오염은 그대로) — 줄어든 수 ' || s || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'시험 끝(되돌림) — 통과 % · 실패 %\n%', npass, fails, out;
end $t$;
