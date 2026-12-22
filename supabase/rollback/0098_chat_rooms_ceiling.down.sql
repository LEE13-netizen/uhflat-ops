-- 0098 되돌리기: 0090의 chat_rooms 정의로 돌아감("천장" 앞 호수를 다시 못 읽음). 그 사이 저장된 글의 호수 목록은 그대로 남는다.

create or replace function private.chat_rooms(p_branch text, p_body text)
returns text[] language plpgsql stable security definer set search_path = '' as $f$
declare
  t text := lower(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  pats constant jsonb := jsonb_build_object(
    'annex', jsonb_build_array('신관', '(?<![가-힣])신(?= ?-? ?[0-9]{3,4}(?![0-9]))', '(?<![a-z])new(?: ?building)?(?= ?-? ?[0-9]{3,4}(?![0-9]))', 'new building', '(?<![a-z])annex(?![a-z])'),
    'main',  jsonb_build_array('본관', '(?<![가-힣])본(?= ?-? ?[0-9]{3,4}(?![0-9]))', '(?<![a-z])main(?: ?building)?(?= ?-? ?[0-9]{3,4}(?![0-9]))', 'main building'));
  hits jsonb := '[]';           -- [[위치, 동], …] — 글 안 동 낱말 전부
  b text; p text; i int; pos int; sole text; at int; said text;
  keys text[]; nums text[]; n text; ids text[]; pick text[]; outv text[] := '{}';
begin
  select coalesce(array_agg(k order by k), '{}') into keys
    from public.ops_docs o, jsonb_object_keys(case when jsonb_typeof(o.data -> 'rooms') = 'object' then o.data -> 'rooms' else '{}'::jsonb end) k
   where o.col = 'property' and o.id = 'main' and o.branch_id = p_branch;
  if cardinality(keys) = 0 or t = '' then return '{}'; end if;

  -- 3~4자리 숫자(앞이 숫자 · 쉼표 · 점 · 쌍점 아님, 뒤가 숫자 · 숫자 붙은 쉼표/점/쌍점 · 단위 아님), 나온 순서대로 한 번씩
  select coalesce(array_agg(x.n order by x.o), '{}') into nums from (
    select m[1] n, min(ord) o
      from regexp_matches(t, '(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9]|[,.:][0-9])(?!\s*(?:시(?!계)|분(?!실)|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천|롤(?!\s*휴지)|세트|pcs|ml|kg|g\M))', 'g')
           with ordinality as r(m, ord)
     group by m[1]) x;
  if cardinality(nums) = 0 then return '{}'; end if;

  -- 동 낱말 위치
  for b in select jsonb_object_keys(pats) loop
    for p in select jsonb_array_elements_text(pats -> b) loop
      i := 1;
      loop
        pos := regexp_instr(t, p, 1, i, 0, 'i');
        exit when pos = 0 or i > 50;
        hits := hits || jsonb_build_array(jsonb_build_array(pos, b));
        i := i + 1;
      end loop;
    end loop;
  end loop;
  select case when count(distinct h ->> 1) = 1 then min(h ->> 1) end into sole from jsonb_array_elements(hits) h;

  foreach n in array nums loop
    select coalesce(array_agg(k order by k), '{}') into ids from unnest(keys) k where k ~ ('^[a-z0-9_]+-' || n || '$');
    continue when cardinality(ids) = 0;
    said := null;
    if cardinality(ids) > 1 then
      at := regexp_instr(t, '(?<![0-9])' || n || '(?![0-9])');
      if at > 0 then
        select h ->> 1 into said from jsonb_array_elements(hits) h where (h ->> 0)::int < at order by (h ->> 0)::int desc limit 1;
      end if;
      said := coalesce(said, sole);
    end if;
    pick := case when said is not null then array(select k from unnest(ids) k where split_part(k, '-', 1) = said) else ids end;
    if cardinality(pick) = 0 then pick := ids; end if;
    outv := outv || pick;
  end loop;
  return coalesce((select array_agg(distinct x order by x) from unnest(outv) x), '{}');
end $f$;
revoke execute on function private.chat_rooms(text, text) from public, anon, authenticated;
