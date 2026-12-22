-- 0097 불출 수량 999 시험 — 읽기만(순수 함수 호출, 표를 쓰지 않음). 시험 DB · 로컬 어디서나, 0097 적용 뒤. 한 줄이라도 틀리면 오류
do $t$
declare r record; got jsonb; bad text := ''; n int := 0;
begin
  for r in select * from (values
    ('99 그대로',        '{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":99}]}'::jsonb,  '99',  null),
    ('100 그대로',       '{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":100}]}',        '100', null),
    ('999 그대로',       '{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":999}]}',        '999', null),
    ('1000 = 확인 필요', '{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":1000}]}',       null,  'check'),
    ('큰 수도 오류 없음','{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":99999999999}]}', null, 'check'),
    ('1000 + bld',       '{"kind":"deliv","room":"1203","need":"bld","items":[{"id":"water","qty":1000}]}',            null,  'check'),
    ('수 없음 = 1',      '{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water"}]}',                  '1',   null),
    ('need 그대로',      '{"kind":"deliv","room":"1203","need":"bld","items":[{"id":"water","qty":100}]}',             '100', 'bld'),
    ('재고는 그대로',    '{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000}]}',                            null,  null),
    ('청소는 그대로',    '{"kind":"clean","rid":"main-1203","room":"1203","kinds":["정비"]}',                          null,  null)
  ) v(name, p, qty, need) loop
    got := private.chat_parse_one(r.p); n := n + 1;
    if got is null or (got #>> '{items,0,qty}') is distinct from r.qty or (got ->> 'need') is distinct from r.need then bad := bad || r.name || ' -> ' || coalesce(got::text, 'null') || E'\n'; end if;
  end loop;
  -- 재고 1000장 · 여러 건(0088) 안의 100
  if private.chat_parse_one('{"kind":"stock","b":"main","lines":[{"id":"large","qty":1000}]}') #>> '{lines,0,qty}' is distinct from '1000' then bad := bad || '재고 1000 '; end if;
  got := private.chat_parse_ok('{"kind":"multi","list":[{"kind":"deliv","rid":"main-1203","room":"1203","items":[{"id":"water","qty":100}]},{"kind":"deliv","rid":"main-1204","room":"1204","items":[{"id":"big","qty":1000}]}]}');
  if got #>> '{list,0,items,0,qty}' is distinct from '100' or got #>> '{list,0,need}' is not null or got #>> '{list,1,need}' is distinct from 'check' then bad := bad || '여러 건 -> ' || got::text; end if;
  -- 로그인 직원이 직접 부르지 못함
  if has_function_privilege('authenticated', 'private.chat_parse_one(jsonb)', 'execute') or has_function_privilege('anon', 'private.chat_parse_one(jsonb)', 'execute') then bad := bad || '실행 권한 열림'; end if;
  if bad <> '' then raise exception '0097 실패: %', bad; end if;
  raise notice '0097 통과 % 줄 + 3', n;
end $t$;
select '0097 통과' as result;
