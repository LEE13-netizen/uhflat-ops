-- 0090 서버 호수 해석(결정 384, 단톡 재생 F4) — 로컬 PostgreSQL(bash tools/qa/sql/local-pg.sh tools/qa/sql/0090-chat-rooms-bld-test.sql) · 시험 DB 둘 다
-- 객실 목록 문서(property/main — 표 열쇠가 (col, id)라 지점마다 하나)를 이 트랜잭션 안에서만 가짜 목록(본관 · 신관 같은 호수 포함)으로 바꾸고 private.chat_rooms · chat_bld를 본 뒤, 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 기대값은 화면 규칙(js/chatparse.js findRooms · textBld)과 같다.
do $t$
declare out text := ''; npass int := 0; fails int := 0; c record; got text[]; br text;
begin
  insert into public.ops_docs (branch_id, col, id, data)
  values ('SEOCHO', 'property', 'main', jsonb_build_object('rooms', jsonb_build_object(
    'main-610', '{}'::jsonb, 'main-1203', '{}'::jsonb, 'annex-1203', '{}'::jsonb, 'main-1405', '{}'::jsonb, 'annex-1405', '{}'::jsonb,
    'main-914', '{}'::jsonb, 'annex-914', '{}'::jsonb, 'annex-1507', '{}'::jsonb, 'main-307', '{}'::jsonb, 'annex-307', '{}'::jsonb)))
  on conflict (col, id) do update set data = excluded.data
  returning branch_id into br;
  for c in select * from (values
    ('신관 1203 택배 보관 중',                 '{annex-1203}'),                 -- F4: 글에 쓴 동
    ('본관 1203 생수 2병',                     '{main-1203}'),
    ('1203 생수 2병',                          '{annex-1203,main-1203}'),       -- 동 없음 = 두 동(지금처럼)
    ('신 1405 수건',                           '{annex-1405}'),                 -- 호수 바로 앞 "신"
    ('new 914 towel please',                   '{annex-914}'),
    ('main 307 water',                         '{main-307}'),
    ('본관 1203 생수, 신관 1405 수건',         '{annex-1405,main-1203}'),       -- 호수마다 가장 가까운 앞 동
    ('신관 1203, 1405 생수',                   '{annex-1203,annex-1405}'),      -- 글에 한 동만 = 그 동
    ('본관 610 분실물',                        '{main-610}'),                   -- "분실물"은 시간 아님(옛 판은 빈 값)
    ('610 시계 두고 감',                       '{main-610}'),                   -- "시계"는 시각 아님
    ('1203, 1507 생수',                        '{annex-1203,annex-1507,main-1203}'),  -- 쉼표 뒤 띄어쓰기 = 두 호수
    ('14시 30분 610분',                        '{}'),                           -- 시각
    ('1,203원 · 12.50 · 1203개',               '{}'),                           -- 가격 · 수량
    ('본관 1507 물',                           '{annex-1507}'),                 -- 쓴 동에 없는 호수 = 있는 방 그대로
    ('신관 914 본관 1203',                     '{annex-914,main-1203}'),
    ('',                                       '{}')
  ) v(body, want) loop
    got := private.chat_rooms(br, c.body);
    if got = c.want::text[] then npass := npass + 1; out := out || '[PASS] ' || c.body || E'\n';
    else fails := fails + 1; out := out || '[FAIL] ' || c.body || ' → ' || got::text || ' (기대 ' || c.want || E')\n'; end if;
  end loop;
  -- 동: 글에 쓴 동이면 한 동, 두 동이 남으면 common
  if private.chat_bld(private.chat_rooms(br, '신관 1203 택배'), null) = 'annex'
     and private.chat_bld(private.chat_rooms(br, '1203 택배'), null) = 'common' then
    npass := npass + 1; out := out || E'[PASS] chat_bld: 신관 글 = annex · 동 없는 두 동 호수 = common\n';
  else fails := fails + 1; out := out || E'[FAIL] chat_bld\n'; end if;
  -- 권한: 직원 계정은 직접 못 부름(0074와 같음)
  if not has_function_privilege('authenticated', 'private.chat_rooms(text, text)', 'execute') then
    npass := npass + 1; out := out || E'[PASS] authenticated 실행 권한 없음\n';
  else fails := fails + 1; out := out || E'[FAIL] authenticated 실행 권한 있음\n'; end if;
  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
