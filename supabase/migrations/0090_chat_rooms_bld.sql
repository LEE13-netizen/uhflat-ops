-- 0090 업무 채팅 서버 호수 해석을 화면 규칙과 맞춤(2026-12-20 대표 결정 384 = 가, Ops 11기 채팅 원문 "… 383 가 384 가.")
--   질문 384(Ops 전달): 서버 채팅 규칙(private.chat_rooms가 글에 쓴 동을 무시하고, "분실물"의 "분"을 시간으로 읽음)을 새 DB 규칙으로 고칠지 — 가.
--   승인: 시험 DB 진행 · PR 합치기. 운영 적용은 합친 뒤 백업하고 적용 직전 대표에게 알림.
--   근거: docs/단톡재생-시험-결과.md 4장 F4 · 7-2장. 화면 규칙(js/chatparse.js)과 서버 함수 사본(_shared/chatparse.js)은 #678 · #681에서 이미 고침.
-- 바꾸는 것: private.chat_rooms(p_branch, p_body) 하나(돌려주는 모양 text[] · 부르는 곳 chat_send 두 판 그대로).
--   ① 호수 뒤 단위: "분실물 · 시계"는 단위가 아님(분(?!실) · 시(?!계)), 롤(휴지 제외) · 세트 · pcs · ml · kg · g를 더함 — js/chatparse.js DICT.notRoomAfter와 같음
--   ② 호수 뒤 쉼표 · 점 · 쌍점은 숫자가 이어질 때만 막음("1,203" · "12.50"은 아님, "1203, 1507"은 두 호수) — 화면 findRooms와 같음
--   ③ 같은 호수가 두 동에 있으면 글에 쓴 동만: 그 호수 바로 앞에서 가장 가까운 동 낱말(신관 · 본관 · 신 1405 · 본 307 · new 914 · main 307 ·
--      new building · main building · annex) → 없으면 글 전체에 한 동만 쓰였으면 그 동 → 없으면 지금처럼 두 동(그러면 chat_bld = common)
--      — 화면 textBld와 같음. 글에 쓴 동이 그 호수에 없으면(예: "본관 1803"인데 신관에만 있는 호수) 있는 방 그대로.
--   글자는 화면처럼 소문자 · 공백 한 칸으로 바꿔서 본다. 표 · 권한 · 다른 함수 변경 없음. 이미 쌓인 글의 rooms · bld는 고치지 않음(새 글부터).
-- 되돌리기: supabase/rollback/0090_chat_rooms_bld.down.sql(0074 판). 시험: tools/qa/sql/0090-chat-rooms-bld-test.sql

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
