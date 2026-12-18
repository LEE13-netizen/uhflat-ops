-- 0082 업무 채팅 → 청소 요청 해석 칸 — **로컬 PostgreSQL 전용**(bash tools/qa/sql/local-pg.sh tools/qa/sql/0082-work-chat-clean-local-test.sql)
do $t$
declare out text := ''; fails int := 0; npass int := 0; ok boolean; j jsonb;
begin
  -- 1 clean + 칸이 그대로 남음
  j := private.chat_parse_ok('{"kind":"clean","room":"1203","rid":"main-1203","from":"11:00","to":"15:00","kinds":["정비","쓰레기 수거","정비"],"only":"","pm":false}');
  ok := j ->> 'kind' = 'clean' and j ->> 'from' = '11:00' and j ->> 'to' = '15:00' and j -> 'kinds' = '["정비","쓰레기 수거"]' and not j ? 'only' and not j ? 'pm';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 1 clean 칸 남음 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 2 이상한 값은 지움(시각 꼴 · 정해 두지 않은 종류 · only · 글 본문 같은 다른 칸)
  j := private.chat_parse_ok('{"kind":"clean","rid":"main-1203","from":"11시","to":"25:00","kinds":["정비","손님 홍길동 010-1234-5678"],"only":"guest","pm":"true","text":"원문","name":"홍길동"}');
  ok := j ->> 'kind' = 'clean' and not j ? 'from' and not j ? 'to' and j -> 'kinds' = '["정비"]' and not j ? 'only' and (j ->> 'pm')::boolean and not j ? 'text' and not j ? 'name';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 2 이상한 값 · 본문 · 이름 지움 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 3 수건만 · 청소 안 함
  ok := private.chat_parse_ok('{"kind":"clean","rid":"main-1203","only":"towel","kinds":[]}') ->> 'only' = 'towel' and private.chat_parse_ok('{"kind":"clean","rid":"main-1203","only":"none"}') ->> 'only' = 'none';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 3 수건만 · 청소 안 함' || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  -- 4 다른 종류에는 청소 칸이 붙지 않음 · 0078 모양 그대로
  j := private.chat_parse_ok('{"kind":"deliv","room":"1713","rid":"main-1713","items":[{"id":"water","qty":3}],"from":"11:00","kinds":["정비"],"only":"towel"}');
  ok := j ->> 'kind' = 'deliv' and j -> 'items' = '[{"id":"water","qty":3}]' and not j ? 'from' and not j ? 'kinds' and not j ? 'only'
        and private.chat_parse_ok('{"kind":"weird"}') is null and private.chat_parse_ok('{"kind":"chat"}') ->> 'kind' = 'chat';
  out := out || case when ok then '[PASS]' else '[FAIL]' end || ' 4 다른 종류 그대로 — ' || j::text || E'\n'; if ok then npass := npass + 1; else fails := fails + 1; end if;
  raise warning E'\n%결과: % 통과 · % 실패', out, npass, fails;
  if fails > 0 then raise exception '0082 시험 실패 %', fails; end if;
end $t$;
