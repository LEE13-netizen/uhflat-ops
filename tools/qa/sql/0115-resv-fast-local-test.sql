-- 0115 시험 — **로컬 PostgreSQL 전용**. 저장소 맨 위에서: bash tools/qa/sql/0115-resv-fast-local.sh
-- 무작위 손님 줄 · 무작위 예약표 줄을 옛 함수와 새 함수에 똑같이 넣고, 돌려준 값 · 손님 표 · 당일 입실 문서 · 조회 기록 · 감사 기록이 모두 같은지 본다. 값은 모두 지어낸 것. 시험 · 운영 DB에 돌리지 않는다.
\set ON_ERROR_STOP 1
\i supabase/migrations/0115_resv_fast.sql
create schema t; create table t.r (n serial, ok boolean, what text, note text);
create or replace function t.ck(ok boolean, what text, note text default '') returns void language sql as $w$ insert into t.r (ok, what, note) values (coalesce(ok, false), what, note) $w$;
-- 옛 함수를 다른 이름으로(되돌림 파일의 정의 그대로). 고르기 함수는 남겨 새 함수와 나란히 부른다
select pg_get_functiondef('public.guest_put_sync(jsonb,text,jsonb)'::regprocedure) new_put, pg_get_functiondef('private.audit_strip(jsonb,text[])'::regprocedure) new_strip \gset
\i supabase/rollback/0115_resv_fast.down.sql
alter function public.guest_put_sync(jsonb, text, jsonb) rename to old_put; alter function private.audit_strip(jsonb, text[]) rename to old_strip;
:new_put; :new_strip;
\i supabase/migrations/0115_resv_fast.sql
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001');
create or replace function t.pick(a text[]) returns text language sql volatile as $w$ select a[1 + floor(random() * array_length(a, 1))::int] $w$;
create or replace function t.d(k int) returns date language sql as $w$ select (now() at time zone 'Asia/Seoul')::date + k $w$;
-- 처음 상태: 방 14 · 입실일 -9 ~ +8. 사라진 줄 · 특이사항 · 잠금 · 직접 넣음 · 퇴실 처리 · 노쇼 · 옮김 · 메신저 · 당일 입실
create or replace function t.base() returns void language plpgsql as $w$ declare i int; r text; c int; g boolean; p1 text; p2 text; begin
  truncate public.guest_info, public.guest_view_log; truncate private.biz_audit cascade; alter table public.ops_docs disable trigger user; delete from public.ops_docs where col = 'manualStays'; alter table public.ops_docs enable trigger user;
  for i in 1..70 loop
    r := t.pick(array['main-9701','main-9702','main-9703','main-9704','main-9705','annex-8101','annex-8102','annex-8103','annex-8104']); c := floor(random() * 18)::int - 9; g := random() < 0.2;
    p1 := case when random() < 0.8 then '0101234' || lpad(floor(random() * 40)::text, 4, '0') end; p2 := case when p1 is not null and random() < 0.25 then '+821099990' || lpad(floor(random() * 9)::text, 3, '0') end;
    if not g and exists (select 1 from public.guest_info x where x.room_id = r and x.ci_date = t.d(c) and x.gone_at is null) then continue; end if;
    insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, phone2, phone2_src, src, platform, sheet_pos, gone_at, locked, note, note_at, co_at, noshow_at, moved_from, msg_id, msg_kind, updated_at)
    values ('SEOCHO', r, t.d(c), t.d(c + 1 + floor(random() * 5)::int), t.pick(array['가짜일', '가짜이', 'KIM TEST', null]), t.pick(array['HM' || i, 'HM' || (i % 9), 'hm-' || (i % 9), null]), p1, case when p1 is not null then t.pick(array['resv','resv','resv','clean','manual']) end,
      p2, case when p2 is not null then t.pick(array['resv','resv','clean','manual']) end, t.pick(array['sheet','sheet','sheet','sheet','manual']), t.pick(array['아고다', '부킹닷컴', null]), t.pick(array['A1', 'B2', null]),
      case when g then now() - interval '2 days' end, case when random() < 0.12 then t.pick(array['{name}', '{res_no}', '{name,res_no}'])::text[] else '{}' end, case when random() < 0.2 then t.pick(array['늦은 도착', repeat('긴', 120)]) end, now() - interval '1 day',
      case when random() < 0.08 then now() - (floor(random() * 60) || ' days')::interval end, case when random() < 0.05 then now() - interval '1 day' end, case when random() < 0.05 then 'main-9799' end, null, null, now() - interval '3 days');
  end loop;
  update public.guest_info set msg_id = 'line_id_1', msg_kind = 'LINE' where random() < 0.15 and private.guest_msg_ok('line_id_1', 'LINE');
end $w$;
create or replace function t.sheet() returns jsonb language plpgsql as $w$ declare o jsonb := '[]'; x record; e jsonb; begin
  for x in select * from public.guest_info where gone_at is null and random() < 0.93 order by random() loop
    e := jsonb_build_object('room', x.room_id, 'ci', x.ci_date, 'out', x.plan_out, 'name', x.name, 'resNo', x.res_no, 'platform', x.platform, 'sheetPos', x.sheet_pos, 'phones', (select coalesce(jsonb_agg(p), '[]') from unnest(array_remove(array[x.phone1, x.phone2], null)) p));
    if x.msg_id is not null or random() < 0.5 then e := e || jsonb_build_object('msg', case when x.msg_id is not null then jsonb_build_object('id', x.msg_id, 'kind', x.msg_kind) end); end if;
    if random() < 0.35 then case floor(random() * 24)::int
      when 0 then e := e || jsonb_build_object('name', '새이름'); when 1 then e := e || '{"name":"  "}'; when 2 then e := e || jsonb_build_object('name', ' ' || coalesce(x.name, '') || ' '); when 3 then e := e || '{"resNo":"ZZ-77"}'; when 4 then e := e - 'resNo';
      when 5 then e := e || jsonb_build_object('out', x.plan_out + 1); when 6 then e := e || jsonb_build_object('ci', x.ci_date + 1, 'out', x.plan_out + 1); when 7 then e := e || '{"room":"main-9720"}'; when 8 then e := e || jsonb_build_object('room', ' ' || x.room_id);
      when 9 then e := e || '{"phones":["010-5555-6666"]}'; when 10 then e := e || '{"phones":["12"]}'; when 11 then e := e || '{"phones":"x"}'; when 12 then e := e || '{"phones":[null]}'; when 13 then e := e || '{"phones":["01055556666","01055556666","01077778888"]}'; when 14 then e := e - 'phones';
      when 15 then e := e || '{"msg":{"id":"kakao9","kind":"KakaoTalk"}}'; when 16 then e := e || '{"msg":{"id":"","kind":"LINE"}}'; when 17 then e := e || '{"platform":"익스피디아"}'; when 18 then e := e || '{"sheetPos":"Z9","platform":" "}'; when 19 then e := e || '{"out":"2026-02-30"}'; when 20 then e := e || '{"ci":"내일"}';
      when 21 then e := e || jsonb_build_object('phones', jsonb_build_array(regexp_replace(coalesce(x.phone1, '01000001111'), '^(...)(....)', '\1-\2-'))); when 22 then e := e || '{"src":"manual","from":"clean"}'; else o := o || jsonb_build_array(e || '{"name":"겹친줄"}'); end case; end if;
    o := o || jsonb_build_array(e);
  end loop;
  if random() < 0.3 then o := o || '[null, "글자", {}, {"room":"main-9701"}]'; end if;
  return o;
end $w$;
create or replace function t.snap() returns jsonb language sql as $w$ select jsonb_build_object(
  'g', (select jsonb_agg(to_jsonb(x) - 'id' order by x.room_id, x.ci_date, x.gone_at nulls first, x.name, x.res_no, x.note, x.phone1, x.version, x.plan_out, x.platform, x.sheet_pos) from public.guest_info x),
  'd', (select jsonb_agg(x.data - 'updatedAt' order by x.id) from public.ops_docs x where col = 'manualStays'), 'l', (select jsonb_agg(to_jsonb(x) - 'id' - 'at' order by x.id) from public.guest_view_log x),
  'a', (select jsonb_agg(z.j order by z.j::text) from (select jsonb_build_array(x.op, x.room, array_remove(x.paths, 'id'), x.before - 'id', x.after - 'id', x.pk, x.depts, x.too_big, x.label, x.actor_name) j from private.biz_audit x) z)) $w$;   -- 새로 넣은 줄의 번호(id)는 넣을 때마다 달라 뺀다
-- 회차마다 저장(한 트랜잭션이면 지운 줄이 쌓여 느려짐)
create or replace procedure t.loop(n int) language plpgsql as $t$ declare i int; rows jsonb; seen jsonb; ro jsonb; rn jsonb; so jsonb; sn jsonb; bad int := 0; nsame int := 0; nall int := 0; nchg int := 0; first text; nf int := 0; sm int[]; g public.guest_info; begin
  perform setseed(0.592);
  for i in 1..n loop
    perform t.base();
    if i % 4 = 0 then   -- 당일 입실(0107)로 넣은 손님
      select * into g from public.guest_info where gone_at is null and co_at is null and noshow_at is null order by random() limit 1;
      begin insert into public.ops_docs (col, id, branch_id, data) values ('manualStays', 'fs' || i, 'SEOCHO', jsonb_build_object('roomId', g.room_id, 'start', g.ci_date, 'end', g.plan_out, 'name', g.name, 'pre', jsonb_build_object('at', 1, 'from', case when i % 8 = 0 then 'main-9702' end)));
        update public.guest_info set first_doc = 'fs' || i where id = g.id; nf := nf + 1; exception when others then null; end;
    end if;
    rows := t.sheet(); seen := case when i % 5 = 0 then null else jsonb_build_object('from', t.d(0), 'to', t.d(8), 'keys', (select coalesce(jsonb_agg(jsonb_build_array(e ->> 'room', e ->> 'ci')), '[]') from jsonb_array_elements(rows) e where jsonb_typeof(e) = 'object' and e ->> 'ci' ~ '^\d{4}-\d\d-\d\d$' and e ->> 'room' is not null)) end;
    if i % 7 = 0 then delete from private.guest_sweep_once; insert into private.guest_sweep_once (branch_id, until) values ('SEOCHO', now() + interval '1 hour'); end if;
    sm := private.guest_sync_same('SEOCHO', rows); nsame := nsame + cardinality(sm); nall := nall + jsonb_array_length(rows);
    begin ro := public.old_put(rows, 'SEOCHO', seen); so := t.snap(); raise exception 'rb'; exception when others then if sqlerrm <> 'rb' then ro := to_jsonb(sqlstate || sqlerrm); so := null; end if; end;
    begin rn := public.guest_put_sync(rows, 'SEOCHO', seen); sn := t.snap(); raise exception 'rb'; exception when others then if sqlerrm <> 'rb' then rn := to_jsonb(sqlstate || sqlerrm); sn := null; end if; end;
    if so is null then raise notice '오류로 끝남: %', ro; end if;
    nchg := nchg + coalesce((ro ->> 'changed')::int, 0);
    if ro is distinct from rn or so is distinct from sn or so is null then bad := bad + 1; first := coalesce(first, i || ' ' || ro::text || ' / ' || rn::text || ' ' || (select string_agg(k || '=' || ((so -> k) is not distinct from (sn -> k))::text, ' ') from unnest(array['g','d','l','a']) k)); end if;
    commit;
  end loop;
  perform t.ck(bad = 0, '무작위 220번: 옛 함수와 돌려준 값 · 손님 표 · 당일 입실 문서 · 조회 기록 · 감사 기록이 모두 같음', '다른 것 ' || bad || coalesce(' · ' || first, '') || ' · 줄 ' || nall || ' · 건너뛴 줄 ' || nsame || ' · 바뀐 줄 ' || nchg || ' · 당일 입실 섞은 번 ' || nf);
  perform t.ck(nsame > nall * 0.3 and nchg > 300 and nf > 30, '시험이 실제로 두 길을 다 지남(건너뛴 줄 30% 넘음 · 바뀐 줄 있음 · 당일 입실 섞임)');
end $t$;
call t.loop(220);
do $t$ declare rows jsonb; begin
  -- 바뀐 것이 없는 연동: 모두 건너뜀(메신저 · 연락처 두 칸 포함)
  truncate public.guest_info; insert into public.guest_info (branch_id, room_id, ci_date, plan_out, name, res_no, phone1, phone1_src, src, platform) select 'SEOCHO', 'main-' || (9000 + n), t.d(n % 7), t.d(n % 7 + 2), '가짜', 'HM' || n, '0101111' || lpad(n::text, 4, '0'), 'resv', 'sheet', '아고다' from generate_series(1, 300) n;
  rows := (select jsonb_agg(jsonb_build_object('room', room_id, 'ci', ci_date, 'out', plan_out, 'name', name, 'resNo', res_no, 'phones', jsonb_build_array(phone1), 'platform', platform)) from public.guest_info);
  perform t.ck(cardinality(private.guest_sync_same('SEOCHO', rows)) = 300, '바뀐 것이 없으면 모든 줄을 건너뜀');
  perform t.ck(cardinality(private.guest_sync_same('NOPE', rows)) = 0, '다른 지점 줄과는 견주지 않음');
end $t$;
-- 감사 기록의 "저장 직전 판": 무작위 문서로 옛 함수와 비교
do $t$ declare i int; v jsonb; m text[]; bad int := 0; hit int := 0; fast int := 0; a jsonb; k text; begin
  for i in 1..1500 loop
    v := (select jsonb_object_agg(k1, case floor(random() * 5)::int when 0 then to_jsonb(random()) when 1 then '[{"name":"x"}]'::jsonb when 2 then to_jsonb(t.pick(array['name', '"name": ', '__prev": ', '가'])) when 3 then '{}'::jsonb
          else (select jsonb_object_agg(t.pick(array['a', 'b', 'st', 'memo', 'name', 'x__prev', 'q"r__prev', 'phone1', 'no', 't']) || '', case when random() < 0.3 then jsonb_build_object(t.pick(array['guest', 'z', 'memo', 'a.b']), 1) else to_jsonb(n) end) from generate_series(1, 3) n) end)
          from (select distinct t.pick(array['rooms', 'a', 'memo', 'name', 'main-101', 'resNo', 'log', 'b', 'c', 'd', 'e', 'f', 'k__prev']) k1 from generate_series(1, 1 + i % 4)) q);
    if i % 50 = 0 then v := (array['null'::jsonb, '[]'::jsonb, '3'::jsonb, null, '{}'::jsonb, '"name"'::jsonb])[1 + (i / 50) % 6]; end if;
    if i % 5 = 2 then m := '{!a,rooms.*}'; elsif i % 5 = 1 then m := '{*.memo}'; elsif i % 5 = 3 then m := '{memo}'; elsif i % 5 = 4 then m := null; else m := '{}'; end if;
    a := private.old_strip(v, m); if a is distinct from private.audit_strip(v, m) then bad := bad + 1; end if; if jsonb_array_length(a -> 'stripped') > 0 then hit := hit + 1; else fast := fast + 1; end if;
  end loop; perform t.ck(bad = 0 and hit > 300 and fast > 300, '저장 직전 판에서 손님 정보 칸 빼기: 무작위 문서 1,500개가 옛 함수와 같음', '다른 것 ' || bad || ' · 뺀 칸 있음 ' || hit || ' · 없음 ' || fast);
end $t$;
select t.ck(not has_function_privilege('authenticated', 'private.guest_sync_same(text,jsonb)', 'execute') and not has_function_privilege('anon', 'public.guest_put_sync(jsonb,text,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.guest_put_sync(jsonb,text,jsonb)', 'execute') and has_function_privilege('service_role', 'public.guest_put_sync(jsonb,text,jsonb)', 'execute'), '권한 그대로(서버 함수만)');
select case when ok then '[PASS] ' else '[FAIL] ' end || what || case when note <> '' then ' — ' || left(note, 700) else '' end from t.r order by n;
select case when bool_and(ok) then '결과: 통과 ' else '결과: 실패 ' end || count(*) filter (where ok) || '/' || count(*) from t.r;
