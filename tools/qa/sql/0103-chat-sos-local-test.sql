-- 0103 긴급 알림(대표 결정 485 = 가) — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0103-chat-sos-local-test.sql)
-- 가짜 계정 · 가짜 객실 · 가짜 글. 로컬에는 Vault · pg_net이 없어 푸시는 chat_out 줄(보낼 내용)까지만 본다. 끝에서 일부러 오류를 내어 모두 되돌린다.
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
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb; s text; n int; m1 bigint; m2 bigint; r record; sid bigint;
  fo uuid; fo2 uuid; hk uuid; hk2 uuid; fm uuid; hkh uuid; own uuid; gone uuid; pin uuid; dFO uuid; dHK uuid; dFM uuid; pv int;
  d text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD'); nowms bigint := (extract(epoch from now()) * 1000)::bigint;
  cases jsonb; e jsonb; bad text := ''; u uuid[];
begin
  -- 1) 서버 판정 정답표($cases$ 사이 — tools/qa/chat-sos-same-test.js가 같은 문장을 화면 규칙(js/chatparse.js)으로 돌려 비교)
  cases := $cases$[
    ["1713 손님이 쓰러지셨어요", "person"], ["불이 났어요", "fire"], ["직원이 다치셨어요", "person"], ["엘리베이터에 손님이 갇히셨어요", "person"],
    ["본관 3층 복도 연기가 나요", "fire"], ["1205 탄내가 심해요", "fire"], ["가스 냄새 나요 신관 주방", "fire"], ["화재경보기가 울려요", "fire"],
    ["손님이 숨을 못 쉬어요 119 불러 주세요", "person"], ["낯선 사람이 침입했어요", "person"], ["손님끼리 폭행이 있어요", "person"],
    ["다친 손님 있고 연기도 나요", "fire"], ["Guest collapsed in the lobby", "person"], ["There is smoke in room 1203", "fire"],
    ["화재경보기 점검 끝났습니다 이상 없음", null], ["어제 1203 불났던 거 보고서 올렸어요", null], ["소화기 사용법 알려 주세요", null],
    ["가스 껐습니다", null], ["화재경보기 또 울려요 아까 점검 끝났는데", "fire"], ["1503 불이 나갔어요 전구 교체 부탁", null],
    ["체크인 연기가 가능한가요", null], ["1119호 수건 3장", null], ["119호 수건 2장", null], ["119동 앞 택시", null], ["119에 신고했어요 손님이 쓰러졌어요", "person"], ["1203 생수 2병", null], ["1207 변기 막혔어요", null],
    ["화재경보기 점검 예정입니다 내일 10시", null], ["소방 훈련 오후 3시", null], ["쓰러졌던 손님 괜찮아지셨어요", null],
    ["청소 연기 나중에 해주세요", null], ["담배 연기 나요 1203", null], ["가스 냄새 났었는데 지금은 괜찮습니다", null], ["key card stuck in the door", null], ["fire extinguisher location?", null], ["화재보험 서류 어디 있어요", null], ["화재 훈련 내일 오전", null], ["4층 연기", "fire"], ["복도에 연기가 보여요", "fire"], ["비상벨 울려요", "person"], ["1203 콘센트에서 불꽃이 튀어요", "fire"], ["쓰레기통이 불타요", "fire"], ["스파크 튀어요 1507", "fire"], ["손님이 안 일어나세요", "person"], ["깨워도 반응이 없어요", "person"], ["손님이 머리를 부딪히셨어요", "person"], ["피 흘리고 계세요 1203", "person"], ["엘리베이터 안에 사람 있어요", "person"], ["모르는 사람이 방에 들어왔어요", "person"], ["칼 들고 있는 사람이 있어요", "person"], ["Guest fell down in the bathroom", "person"], ["콘센트 그을림 있어요", "fire"], ["방이 뿌예요", "fire"], ["가스 소리 나요", "fire"], ["계단에서 구르셨어요", "person"], ["1203 며칠째 문을 안 열어요", "person"], ["guest stuck in the elevator", "person"], ["담배 피우다 불이 났어요", "fire"],
    ["1203호 이불 타월 주세요", null], ["1203호 이불 1개 바스타올 2장 주세요", null], ["이불 타올 부탁드려요", null], ["1203호 이불이랑 바스타올 주세요", null], ["이불솜 3개 바스 타올 10장 남았어요", null], ["1203호 콘센트 녹차", null], ["겨울이불 타월 2장", null], ["이불 타지점 불출 3장", null], ["이불 났두고 갈게요", null],
    ["이불에 불이 붙었어요", "fire"], ["이불 타고 있어요", "fire"], ["이불 타올라요", "fire"], ["이불에서 연기가 나요", "fire"], ["이불 타월이 타요", "fire"], ["이불 불타요", "fire"]
]$cases$;
  for e in select * from jsonb_array_elements(cases) loop
    s := private.chat_sos_kind(e ->> 0);
    if s is distinct from (e ->> 1) then bad := bad || ' [' || (e ->> 0) || ' → ' || coalesce(s, 'null') || ' / 기대 ' || coalesce(e ->> 1, 'null') || ']'; end if;
  end loop;
  ok := bad = '';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 서버 판정 정답표 ' || jsonb_array_length(cases) || '문장(쓰러지셨어요 · 불이 났어요 · 다치셨어요 · 갇히셨어요 포함, 다시 · 또 있으면 안 뺌)' || bad || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 계정: 프론트 2(근무 중 아님) · 메이드 본관(근무 중) · 메이드 신관(근무 중) · 시설 1(근무 시작 안 함) · 키핑 부서장 · 오너 · 비활성 프론트
  select id into dHK from public.departments where code = 'HK' and branch_id = 'SEOCHO';
  select id into dFO from public.departments where code = 'FO' and branch_id = 'SEOCHO';
  select id into dFM from public.departments where code = 'FM' and branch_id = 'SEOCHO';
  pv := private.pledge_cur();
  fo := gen_random_uuid(); fo2 := gen_random_uuid(); hk := gen_random_uuid(); hk2 := gen_random_uuid(); fm := gen_random_uuid(); hkh := gen_random_uuid(); own := gen_random_uuid(); gone := gen_random_uuid();
  insert into auth.users (id) select unnest(array[fo, fo2, hk, hk2, fm, hkh, own, gone]);
  insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, must_change_pin, home_b, active) values
    (fo, 's.fo', 's.fo@x', '시험프론트', dFO, 'staff', false, null, true), (fo2, 's.fo2', 's.fo2@x', '시험프론트2', dFO, 'staff', false, null, true),
    (hk, 's.hk', 's.hk@x', '시험메이드', dHK, 'staff', false, 'main', true), (hk2, 's.hk2', 's.hk2@x', '시험신관메이드', dHK, 'staff', false, 'annex', true),
    (fm, 's.fm', 's.fm@x', '시험시설', dFM, 'staff', false, null, true), (hkh, 's.hkh', 's.hkh@x', '시험키핑장', dHK, 'dept_admin', false, 'main', true),
    (own, 's.own', 's.own@x', '시험오너', dFO, 'super_admin', false, null, true), (gone, 's.gone', 's.gone@x', '시험퇴사', dFO, 'staff', false, null, false);
  perform pg_temp.who(fo); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', fo, pv, 'ko');
  perform pg_temp.who(hk); insert into public.staff_pledges (branch_id, user_id, version, lang) values ('SEOCHO', hk, pv, 'ko');
  perform pg_temp.who(null);
  insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO', 'property', 'main', '{"rooms":{"main-1203":{},"main-1503":{},"main-1713":{},"annex-1405":{}}}')
    on conflict (col, id) do update set data = excluded.data;
  insert into public.ops_docs (branch_id, col, id, data) values
    ('SEOCHO', 'duty', 's1', jsonb_build_object('uid', hk, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'main', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 's2', jsonb_build_object('uid', hk2, 'personal', true, 'type', 'start', 'dept', 'HK', 'b', 'annex', 'date', d, 'at', nowms - 3600000)),
    ('SEOCHO', 'duty', 's3', jsonb_build_object('uid', fo, 'personal', true, 'type', 'start', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 7200000)),
    ('SEOCHO', 'duty', 's4', jsonb_build_object('uid', fo, 'personal', true, 'type', 'end', 'dept', 'FO', 'b', '', 'date', d, 'at', nowms - 3600000));
  delete from private.chat_out; delete from public.chat_sos;

  -- 2) 받는 사람: 근무 중(메이드 2) + 부서장 · 오너 + 근무 중 0명인 부서 전원(프론트 2 · 시설 1 · 오너) − 쓴 사람 − 비활성, 동 구분 없음
  u := private.chat_sos_targets('SEOCHO', fo, '{}');
  ok := hk = any(u) and hk2 = any(u) and hkh = any(u) and own = any(u) and fo2 = any(u) and fm = any(u) and not (fo = any(u)) and not (gone = any(u));
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 받는 사람(근무 중 · 부서장 · 오너 · 근무 0명 부서 전원 · 쓴 사람 · 비활성 빼기) — ' || cardinality(u) || '명' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 키핑이 모두 근무 중이 아니면 키핑 전원
  update public.ops_docs set data = data || '{"type":"end"}' where col = 'duty' and id in ('s1', 's2');
  u := private.chat_sos_targets('SEOCHO', null, '{}');
  ok := hk = any(u) and hk2 = any(u) and fo = any(u) and fm = any(u);
  update public.ops_docs set data = data || '{"type":"start"}' where col = 'duty' and id in ('s1', 's2');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2-1 아무도 근무 시작 안 함 → 전 부서 전원 — ' || cardinality(u) || '명' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 3) 프론트가 보냄(호수 있음): 긴급 한 줄 · 푸시 1개 · 본문 없음 · 위치 "본관 1713" · 일반 채팅 푸시 없음
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('1713 손님이 쓰러지셨어요', 'cid-sos-0001')$q$);
  m1 := (j ->> 'id')::bigint;
  perform pg_temp.who(null);
  select * into r from public.chat_sos where msg_id = m1;
  select count(*) filter (where body ->> 'kind' = 'sos'), count(*) filter (where body ->> 'kind' = 'chat'),
         max(body ->> 'title') filter (where body ->> 'kind' = 'sos'), max(body ->> 'body') filter (where body ->> 'kind' = 'sos')
    into n, sid, s, bad from private.chat_out where msg_id = m1 and fn = 'push-send';
  ok := (j ->> 'sos') = 'true' and r.kind = 'person' and r.src = 'server' and r.rid = 'main-1713' and n = 1 and sid = 0
        and s = '긴급 — 사람이 다침 · 갇힘 · 본관 1713 · 확인' and bad = '' and position('쓰러' in s) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 보냄 → 긴급 1건 · 푸시 1(본문 없음) · 일반 푸시 0 — ' || coalesce(s, 'null') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;
  bad := '';

  -- 4) 두 번 안 울림(같은 글 다시) · 같은 방 10분 안 다른 사람 글은 묶음(푸시 없음)
  perform private.chat_sos_raise((select x from public.chat_msgs x where x.id = m1), 'person', null, 'server');
  perform pg_temp.who(hk);
  j := pg_temp.tryj($q$select public.chat_send('1713 쓰러진 손님 의식 없어요', 'cid-sos-0002')$q$);
  m2 := (j ->> 'id')::bigint;
  perform pg_temp.who(null);
  select count(*) into n from public.chat_sos;
  ok := n = 1 and (select m2 = any(msgs) from public.chat_sos where msg_id = m1)
        and (select count(*) from private.chat_out where msg_id = m2 and fn = 'push-send') = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 같은 글 한 번 · 같은 방 10분 묶음(새 푸시 없음) — 긴급 ' || n || '건' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 5) 호수 없는 다른 사람 글은 묶지 않음(새로 울림) · 같은 사람 3분 안 호수 없는 글은 묶음
  perform pg_temp.who(fo);
  j := pg_temp.tryj($q$select public.chat_send('연기가 나요 어디인지 모르겠어요', 'cid-sos-0003')$q$);
  perform pg_temp.who(hk);
  j := pg_temp.tryj($q$select public.chat_send('여기도 연기가 나요', 'cid-sos-0004')$q$);
  perform pg_temp.who(hk);
  j := pg_temp.tryj($q$select public.chat_send('연기 점점 많아요', 'cid-sos-0005')$q$);
  perform pg_temp.who(null);
  select count(*) into n from public.chat_sos where kind = 'fire';
  ok := n = 2 and (select title from (select body ->> 'title' title from private.chat_out where body ->> 'kind' = 'sos' order by id desc limit 1) z) like '%에게 전화%';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 5 호수 없는 다른 사람 글은 따로 · 같은 사람 3분은 묶음 · "○○에게 전화" — 화재 ' || n || '건' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 6) 공용 PIN(legacy, 프로필 없음): 보통 글은 거절, 긴급 글은 보냄(이름 = 프론트 공용, 서약 없이)
  pin := gen_random_uuid(); insert into auth.users (id) values (pin);
  perform pg_temp.who(pin, '{"dept":"FO"}');
  j := pg_temp.tryj($q$select public.chat_send('1203 생수 2병', 'cid-sos-0006')$q$);
  s := coalesce(j ->> '_err', 'ok') || ':' || coalesce(private.ops_actor() ->> 'kind', 'null');
  j := pg_temp.tryj($q$select public.chat_send('1503 손님이 다치셨어요', 'cid-sos-0007')$q$);
  perform pg_temp.who(null);
  ok := s like '42501%' and (j ->> 'sos') = 'true' and exists (select 1 from public.chat_sos x where x.rid = 'main-1503' and x.by_name = '프론트 공용');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 6 공용 PIN: 보통 글 거절 · 긴급 글은 보냄(프론트 공용) — ' || s || ' / ' || coalesce(j ->> '_err', 'ok') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 7) 화면만 sos(서버 판정 없음) → 울림 · 어긋남 기록(src screen, srv_kind null)
  perform pg_temp.who(hk2);
  j := pg_temp.tryj($q$select public.chat_send('1203 손님 상태가 이상해요', 'cid-sos-0008', '{}', null, '{"kind":"none","sos":"person","rid":"main-1203"}'::jsonb)$q$);
  perform pg_temp.who(null);
  select * into r from public.chat_sos where msg_id = (j ->> 'id')::bigint;
  ok := r.src = 'screen' and r.scr_kind = 'person' and r.srv_kind is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 7 화면만 sos → 울림 + 어긋남 기록(src screen) — ' || coalesce(r.src, 'null') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 8) AI가 늦게 sos(parse_src ai) → 같은 길
  insert into public.chat_msgs (branch_id, uid, name, dept, kind, body) values ('SEOCHO', own, '시험오너', 'FO', 'user', 'Guest is not okay please come') returning id into m2;
  update public.chat_msgs set parse = '{"kind":"none","sos":"person"}', parse_src = 'ai' where id = m2;
  ok := exists (select 1 from public.chat_sos where msg_id = m2 and src = 'ai');
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 8 AI 늦은 sos → 긴급(src ai)' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 9) 확인 · 잘못 울림(받은 사람에게 1번, 두 번 눌러도 1번) · 다시 알리기(누가 · 무엇을 되돌렸나 남음)
  select id into sid from public.chat_sos where msg_id = m1;
  perform pg_temp.who(hk);
  j := pg_temp.tryj(format('select public.chat_sos_ack(%s)', sid));
  j := pg_temp.tryj(format('select public.chat_sos_ack(%s)', sid));
  n := jsonb_array_length(j -> 'acks');
  j := pg_temp.tryj(format($q$select public.chat_sos_end(%s, 'false')$q$, sid));
  j := pg_temp.tryj(format($q$select public.chat_sos_end(%s, 'false')$q$, sid));
  perform pg_temp.who(fo);
  j := pg_temp.tryj(format('select public.chat_sos_reopen(%s)', sid));
  perform pg_temp.who(null);
  select * into r from public.chat_sos where id = sid;
  ok := n = 1 and r.ended_at is null and jsonb_array_length(r.reopened) = 1 and r.reopened -> 0 ->> 'by' = '시험메이드' and r.reopened -> 0 ->> 'was' = 'false'
        and (select count(*) from private.chat_out where body ->> 'tag' = 'sos-' || sid and body ->> 'title' like '잘못 울림%') = 1
        and (select count(*) from private.chat_out where body ->> 'tag' = 'sos-' || sid and body ->> 'title' like '%다시 알림%') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 9 확인 1번 · 잘못 울림 알림 1번 · [다시 알리기] 이름 남김' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 10) 아무도 확인 안 함 → 3분 다시 알림 · 6분 응답 없음, 확인하면 안 울림
  update public.chat_sos set armed_at = now() - interval '4 minutes', acks = '[]', ring = 0 where id = sid;
  n := private.chat_sos_tick();
  update public.chat_sos set armed_at = now() - interval '7 minutes' where id = sid;
  n := n + private.chat_sos_tick();
  ok := n >= 2 and (select ring from public.chat_sos where id = sid) = 2
        and (select count(*) from private.chat_out where body ->> 'tag' = 'sos-' || sid and body ->> 'title' like '%응답 없음 7분%') = 1;
  update public.chat_sos set armed_at = now() - interval '4 minutes', ring = 0, acks = '[{"uid":"x","name":"y"}]' where id <> sid;
  n := private.chat_sos_tick();
  ok := ok and n = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 10 다시 울림 3분 · 6분, 확인한 건은 안 울림' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 11) 한 사람 10분 5건 넘으면 화면만(푸시 없음) · 지점 하루 n건째 OWNER에게 1번
  for n in 1..5 loop
    insert into public.chat_msgs (branch_id, uid, name, dept, kind, body) values ('SEOCHO', fo2, '시험프론트2', 'FO', 'user', 'x') returning id into m2;
    insert into public.chat_sos (branch_id, msg_id, kind, src, by_uid, at) values ('SEOCHO', m2, 'person', 'server', fo2, now() - interval '5 minutes');
  end loop;
  update private.chat_cfg set v = ((select count(*) from public.chat_sos) + 1)::text where k = 'sos_day_warn';
  perform pg_temp.who(fo2);
  j := pg_temp.tryj($q$select public.chat_send('1405 사람이 쓰러졌어요', 'cid-sos-0009')$q$);
  perform pg_temp.who(null);
  ok := (select limited from public.chat_sos where msg_id = (j ->> 'id')::bigint)
        and (select count(*) from private.chat_out where msg_id = (j ->> 'id')::bigint and body ->> 'kind' = 'sos') = 0
        and (select count(*) from private.chat_out where msg_id = (j ->> 'id')::bigint and body ->> 'kind' = 'sos_warn' and body -> 'uids' ? own::text) = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 11 한 사람 10분 5건 넘음 → 화면만 · 하루 n건째 OWNER 1번' || coalesce(' ' || (j ->> '_err'), '') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 12) 읽기 권한: 표 직접 쓰기 막힘 · 같은 지점 읽기 됨 · 목록에 본문 없음 · 해석 모양에 sos 남음
  perform pg_temp.who(hk2);
  s := coalesce(pg_temp.tryj($q$select to_jsonb(1) from (select 1 from public.chat_sos limit 0) z$q$) ->> '_err', 'ok');
  j := pg_temp.tryj($q$select public.chat_sos_list()$q$);
  bad := coalesce(pg_temp.tryj($q$with x as (update public.chat_sos set kind = 'fire' returning 1) select to_jsonb(count(*)) from x$q$) ->> '_err', 'ok');
  perform pg_temp.who(null);
  ok := s = 'ok' and bad = '42501' and jsonb_array_length(j) >= 1 and position('쓰러' in j::text) = 0
        and private.chat_parse_ok('{"kind":"defect","room":"1203","sos":"fire"}') ->> 'sos' = 'fire'
        and private.chat_parse_ok('{"kind":"multi","list":[{"kind":"defect","room":"1203","sos":"person"}],"sos":"person"}') -> 'list' -> 0 ->> 'sos' = 'person'
        and private.chat_parse_ok('{"kind":"defect","room":"1203","sos":"evil"}') ->> 'sos' is null;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 12 직접 쓰기 막힘(' || bad || ') · 목록에 본문 없음 · 해석 sos 칸 남음' || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 13) [긴급] 단추(결정 486): 글 없이 종류만 → 본문 판정 없이 울림(src button) · 기본 글 · 푸시 · 같은 번호 다시 = 1줄
  perform pg_temp.who(hk2);
  j := pg_temp.tryj($q$select public.chat_sos_send('fire', '', 'cid-sos-btn-01')$q$);
  s := coalesce(pg_temp.tryj($q$select public.chat_sos_send('fire', '', 'cid-sos-btn-01')$q$) ->> 'dup', 'x');
  perform pg_temp.who(null);
  select * into r from public.chat_sos where msg_id = (j ->> 'id')::bigint;
  ok := r.src = 'button' and r.kind = 'fire' and r.srv_kind is null and s = 'true'
        and (select body from public.chat_msgs where id = (j ->> 'id')::bigint) = '긴급 — 불 · 가스 · 위치 확인 중'
        and (select count(*) from private.chat_out where msg_id = (j ->> 'id')::bigint and body ->> 'kind' = 'sos') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 13 [긴급] 단추 → src button · 기본 글 · 푸시 1 · 같은 번호 다시 1줄 — ' || coalesce(r.src, coalesce(j ->> 'msg', 'null')) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 14) 서약을 건너뛰는 길은 긴급만 · 로그인한 활성 계정만: 비활성 · 로그아웃 · 틀린 종류는 거절, 공용 PIN 단추는 됨
  perform pg_temp.who(gone);
  s := coalesce(pg_temp.tryj($q$select public.chat_sos_send('person', '', 'cid-sos-btn-02')$q$) ->> '_err', 'ok')
    || '|' || coalesce(pg_temp.tryj($q$select public.chat_send('1503 손님이 쓰러졌어요', 'cid-sos-gone-1')$q$) ->> '_err', 'ok');
  perform pg_temp.who(null);
  s := s || '|' || coalesce(pg_temp.tryj($q$select public.chat_sos_send('person', '', 'cid-sos-btn-03')$q$) ->> '_err', 'ok');
  perform pg_temp.who(fo);
  s := s || '|' || coalesce(pg_temp.tryj($q$select public.chat_sos_send('flood', '', 'cid-sos-btn-04')$q$) ->> '_err', 'ok');
  perform pg_temp.who(fo2);
  s := s || '|' || coalesce(pg_temp.tryj($q$select public.chat_send('1203 생수 2병', 'cid-sos-nopledge')$q$) ->> '_err', 'ok');
  perform pg_temp.who(pin, '{"dept":"HK"}');
  s := s || '|' || coalesce(pg_temp.tryj($q$select public.chat_sos_send('person', '', 'cid-sos-btn-05')$q$) ->> '_err', 'ok');
  perform pg_temp.who(null);
  ok := s = '42501|42501|42501|22023|42501|ok';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 14 비활성 · 로그아웃 거절 · 틀린 종류 거절 · 서약 없는 보통 글 거절 · 공용 PIN 단추 됨 — ' || s || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 15) 알림 켠 직원(결정 487): OWNER 전체 · 키핑 부서장(담당 동 main) = 키핑 본관만 · 일반 직원 거절 · 담당 동 없는 키핑 부서장 = 키핑 전체 + noHomeB · 기기 정보 없음
  insert into public.push_subs (branch_id, uid, endpoint, p256dh, auth, device) values
    ('SEOCHO', hk, 'https://push.example.test/sos-cov-1', repeat('P', 87), repeat('A', 22), '안드로이드 · 크롬');
  perform pg_temp.who(own); j := pg_temp.tryj('select public.push_coverage()');
  perform pg_temp.who(hkh); e := pg_temp.tryj('select public.push_coverage()');
  perform pg_temp.who(fo); s := coalesce(pg_temp.tryj('select public.push_coverage()') ->> '_err', 'ok');
  perform pg_temp.who(null);
  update public.profiles set home_b = null where user_id = hkh;
  perform pg_temp.who(hkh); cases := pg_temp.tryj('select public.push_coverage()');
  perform pg_temp.who(null);
  ok := (j ->> 'scope') = 'all' and (j ->> 'on')::int >= 1 and (j ->> 'total')::int >= 7
        and (e ->> 'total')::int = 2 and (e ->> 'on')::int = 1 and s = '42501'
        and (cases ->> 'noHomeB') = 'true' and (cases ->> 'total')::int = 3
        and position('안드로이드' in j::text) = 0 and position('push.example' in j::text) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 15 알림 켠 직원: OWNER 전체 · 키핑 본관 부서장 ' || coalesce(e ->> 'on', '?') || '/' || coalesce(e ->> 'total', '?') || ' · 일반 거절 · 담당 동 없음 = 키핑 전체 · 기기 정보 없음 — ' || s || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 16) 같은 사람이라도 다른 방이면 따로 울림(Ops 11기 1)
  update public.chat_sos set ended_at = now(), end_why = 'end' where ended_at is null;
  perform pg_temp.who(hkh);
  j := pg_temp.tryj($q$select public.chat_send('1203 불났어요', 'cid-sos-g16a')$q$);
  e := pg_temp.tryj($q$select public.chat_send('1713 불났어요', 'cid-sos-g16b')$q$);
  perform pg_temp.who(null);
  ok := (select count(*) from public.chat_sos where ended_at is null and kind = 'fire' and rid in ('main-1203', 'main-1713')) = 2
        and (select count(*) from private.chat_out where msg_id = (e ->> 'id')::bigint and body ->> 'kind' = 'sos') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 16 같은 사람 · 다른 방 = 따로 울림' || coalesce(' ' || (e ->> '_err'), '') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 17) [긴급] 단추(호수 없음) → 같은 사람이 3분 안 호수를 적음 = 묶음 · 위치 채움 · "위치: 본관 1503" 알림 1번 · 단추 답에 limited
  perform pg_temp.who(hkh);
  j := pg_temp.tryj($q$select public.chat_sos_send('person', '', 'cid-sos-g17a')$q$);
  e := pg_temp.tryj($q$select public.chat_send('1503 손님 쓰러지셨어요', 'cid-sos-g17b')$q$);
  perform pg_temp.who(null);
  select * into r from public.chat_sos where id = (j ->> 'sosId')::bigint;
  ok := r.rid = 'main-1503' and (e ->> 'id')::bigint = any(r.msgs) and (j ->> 'limited') = 'false'
        and (select count(*) from private.chat_out where msg_id = r.msg_id and body ->> 'kind' = 'sos' and body ->> 'title' like '%위치: 본관 1503%') = 1
        and (select count(*) from public.chat_sos where msg_id = (e ->> 'id')::bigint) = 0;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 17 단추 → 나중에 호수: 묶음 · 위치 채움 · 위치 알림 1번 — ' || coalesce(r.rid, 'null') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 18) 공용 PIN은 한 사람 제한(10분 5건)에서 빠짐(여러 사람이 씀, Ops 11기 4)
  for n in 1..5 loop
    insert into public.chat_msgs (branch_id, uid, name, dept, kind, body) values ('SEOCHO', pin, '키핑 공용', 'HK', 'user', 'x') returning id into m2;
    insert into public.chat_sos (branch_id, msg_id, kind, src, by_uid, at, ended_at) values ('SEOCHO', m2, 'person', 'server', pin, now() - interval '5 minutes', now());
  end loop;
  perform pg_temp.who(pin, '{"dept":"HK"}');
  j := pg_temp.tryj($q$select public.chat_sos_send('fire', '1405 연기 나요', 'cid-sos-g18')$q$);
  perform pg_temp.who(null);
  ok := (j ->> 'limited') = 'false' and (select count(*) from private.chat_out where msg_id = (j ->> 'id')::bigint and body ->> 'kind' = 'sos') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 18 공용 PIN은 한 사람 제한 없음 — limited ' || coalesce(j ->> 'limited', j ->> '_err', 'null') || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  -- 19) 울리기 오류 → 글은 저장 · 보통 채팅 푸시(긴급 표시) · 오류 기록(Ops 11기 2)
  execute $x$create or replace function private.chat_sos_raise(m public.chat_msgs, p_srv text, p_scr text, p_src text) returns void language plpgsql as $y$ begin raise exception 'boom'; end $y$$x$;
  perform pg_temp.who(hkh);
  j := pg_temp.tryj($q$select public.chat_send('신관 1405 가스 냄새 나요', 'cid-sos-g19')$q$);
  perform pg_temp.who(null);
  ok := (j ->> 'id') is not null and exists (select 1 from public.chat_msgs where id = (j ->> 'id')::bigint)
        and (select count(*) from private.chat_sos_err where msg_id = (j ->> 'id')::bigint and err = 'boom') = 1
        and (select count(*) from private.chat_out where msg_id = (j ->> 'id')::bigint and body ->> 'kind' = 'chat' and body ->> 'urgent' = 'true') = 1;
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 19 울리기 오류 → 글 남음 · 긴급 표시 채팅 푸시 · 오류 기록' || coalesce(' ' || (j ->> '_err'), '') || ' err=' || (select count(*) from private.chat_sos_err) || ' out=' || (select coalesce(string_agg(body ->> 'kind' || ':' || (body ->> 'urgent'), ','), '-') from private.chat_out where msg_id = (j ->> 'id')::bigint) || E'\n';
  if ok then npass := npass + 1; else fails := fails + 1; end if;

  raise exception E'\n%통과 % · 실패 %', out, npass, fails;
end $t$;
