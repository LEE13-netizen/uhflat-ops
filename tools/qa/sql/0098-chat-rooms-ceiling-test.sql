-- 0098 서버 호수 읽기 "천장"(결정 466) — 로컬 PostgreSQL(bash tools/qa/sql/local-pg.sh tools/qa/sql/0098-chat-rooms-ceiling-test.sql) · 시험 DB 둘 다
-- 객실 목록(property/main)을 이 트랜잭션 안에서만 가짜 목록으로 바꾸고, 끝에서 일부러 오류를 내어 모두 되돌린다.
-- 예문 목록($cases$ 사이 JSON)은 화면 규칙 비교 시험 tools/qa/chat-rooms-same-test.js가 그대로 읽는다 — 줄 모양 ["글", "호수 호수"]을 지킨다. 새 예문은 여기 한 곳에만 더한다.
do $t$
declare out text := ''; npass int := 0; fails int := 0; c record; got text; br text;
begin
  insert into public.ops_docs (branch_id, col, id, data)
  values ('SEOCHO', 'property', 'main', jsonb_build_object('rooms', (select jsonb_object_agg('main-' || n, '{}'::jsonb) from unnest(array[610, 1000, 1203, 1204, 1405, 1507, 1810]) n)))
  on conflict (col, id) do update set data = excluded.data
  returning branch_id into br;
  for c in select e ->> 0 body, e ->> 1 want from jsonb_array_elements($cases$[
["1810 천장에서 물 새요", "1810"],
["1810천장 누수", "1810"],
["1810호 천장 얼룩", "1810"],
["1810 천정 곰팡이", "1810"],
["1203 생수 2병, 1810 천장 물 새요", "1203 1810"],
["1810 수건 천 장", "1810"],
["수건 천 장", ""],
["바스 1 천장", ""],
["바스 1천장", ""],
["1203 천 장", ""],
["1203천 원", ""],
["수건 1203매", ""],
["수건 1203 매 주세요", ""],
["생수 1203통", ""],
["1203 매트리스 얼룩", "1203"],
["1203 매니저 호출", "1203"],
["1203 통로 청소", "1203"],
["1203 통화 부탁", "1203"],
["1203만 청소", ""],
["1203 만원", ""],
["1203, 1507 생수", "1203 1507"],
["610 분실물", "610"],
["610 시계 두고 감", "610"],
["14시 30분 610분", ""],
["1,203원 · 12.50 · 1203개", ""],
["1203 롤휴지 2개", "1203"],
["1203롤", ""],
["수건 1000장", ""],
["바스 1000 페이스 700", "1000"],
["생수 500ml 1405", "1405"],
["1405 1204 수건", "1204 1405"],
["010-1234-1203", "1203"],
["9999 생수", ""],
["", ""]
]$cases$::text::jsonb) e loop
    select coalesce(string_agg(split_part(x, '-', 2), ' ' order by split_part(x, '-', 2)::int), '') into got from unnest(private.chat_rooms(br, c.body)) x;
    if got = c.want then npass := npass + 1; out := out || '[PASS] ' || c.body || E'\n';
    else fails := fails + 1; out := out || '[FAIL] ' || c.body || ' → "' || got || '" (기대 "' || c.want || E'")\n'; end if;
  end loop;
  if not exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r where has_function_privilege(r, 'private.chat_rooms(text, text)', 'execute')) then
    npass := npass + 1; out := out || E'[PASS] 직원 · 익명 · service_role 실행 권한 없음\n';
  else fails := fails + 1; out := out || E'[FAIL] 실행 권한 있음\n'; end if;
  raise exception E'ROLLBACK(시험 끝 — 모두 되돌림)\n%결과: % 통과 / % 실패', out, npass, fails;
end $t$;
