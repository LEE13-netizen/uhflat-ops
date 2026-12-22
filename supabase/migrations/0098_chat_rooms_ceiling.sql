-- 0098 업무 채팅 서버 호수 읽기: "천장"의 "천"을 숫자 단위로 읽지 않음(2026-12-23 KST 대표 결정 466 = 가, Ops 11기 채팅 원문 "466가")
--   질문 466(Ops 전달): "1810 천장에서 물 새요"의 방 번호도 서버에서 고칠까요? — 서버가 "천장"의 "천"을 숫자 단위로 읽어서 앞의 1810호를 방 번호로 보지 않음. 가(권장): 고침.
--   승인: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
-- 바꾸는 것: private.chat_rooms(p_branch, p_body)의 호수 뽑는 한 줄에서 호수 뒤 단위 두 곳만 — js/chatparse.js DICT.notRoomAfter와 같게
--   ① 만|천| → 만|천(?![장정])| : "1810 천장 · 천정"은 호수, "1810천"은 그대로 수
--   ② 매(?![가-힣]) · 통(?![가-힣]) 더함 : "1203매 · 1203통"은 수, "1203 매트리스 · 통로"는 호수
--   한계(화면과 같음): "1203 천 장"처럼 띄어 쓰면 수(천 장)로 봄.
--   표 · 권한 · 돌려주는 모양 · 부르는 곳(chat_send) · 동 읽기(0090) 그대로. 이미 쌓인 글의 rooms · bld는 고치지 않음(새 글부터).
-- 되돌리기: supabase/rollback/0098_chat_rooms_ceiling.down.sql(0090 판). 시험: tools/qa/sql/0098-chat-rooms-ceiling-test.sql · 화면과 같은지 tools/qa/chat-rooms-same-test.js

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
      from regexp_matches(t, '(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9]|[,.:][0-9])(?!\s*(?:시(?!계)|분(?!실)|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천(?![장정])|롤(?!\s*휴지)|세트|pcs|ml|kg|g\M|매(?![가-힣])|통(?![가-힣])))', 'g')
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
