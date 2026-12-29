-- 0119 "이불 타월 주세요"가 「화재 긴급」으로 울리던 것 — 대표 결정 615 = 가 ①(2026-12-30, 원문 "615 가 지금 고치기"): 시험 DB 진행 · PR 합치기 · 운영 적용(백업 뒤, 적용 직전 알림) 승인
-- 왜: 0103 판정의 "불 타 · 불 났 · 불 붙 · 불이 나"가 낱말 「이불」의 「불」에도 걸렸다("이불 타월" · "이불이 났").
-- 바꾸는 것(함수 하나, private.chat_sos_kind): 화재를 보기 전에 낱말 「이불」만 가린다. 나머지 식은 0103 그대로.
--   진짜 신고는 그대로 울린다: "이불 타요 · 이불 타고 있어요 · 이불 타올라요 · 이불 타월이 타요"는 가리지 않고, "이불에 불이 붙었어요 · 이불에서 연기"는 뒤의 말이 걸린다.
--   붙여 쓴 "큰불이 났어요 · 주방에불이났어요 · 손님이불이났대요"도 그대로 울린다(앞에 한글이 붙었다고 다 빼지 않고, 따로 선 낱말 「이불」만).
-- 표 · 권한 · 다른 함수는 그대로. 여러 번 돌려도 같다. 되돌리기: supabase/rollback/0119_chat_sos_ibul.down.sql. 시험: tools/qa/sql/0103-chat-sos-local-test.sql 정답표

create or replace function private.chat_sos_kind(p_body text)
returns text language plpgsql immutable set search_path = '' as $f$
declare b text := lower(coalesce(p_body, '')); f boolean; p boolean; q text;
begin
  if b = '' then return null; end if;
  -- 낱말 「이불」(솜이불 · 겨울이불 …)은 불이 아님. 바로 뒤가 「타…」면 진짜일 수 있어 가리지 않되, 물건 · 다른 뜻인 말(타월 · 타올 · 타일 · 타지점 …)일 때만 가린다. "이불 타월이 타요" · "이불이 붙었어요"는 그대로 울림
  q := regexp_replace(b, '(^|[^가-힣])(솜|홑|새|큰|겨울|여름|아기|애기|유아|퀸|킹|싱글|더블|차렵|구스|극세사|침대|추가|여분)?이불(?!이? ?붙| ?타(?!(월|올(?![라랐랏르른릅린]))(?![^,.!?]{0,10}(타(요|고|는|네|니|서|며|면|들|올[라랐]|오르| ?버)|탔|녹(?!차)))|일|블|이[레머틀]|입|지[점역]|업체|호실|객실|부서| ?(가[셨져]|갔|오[셨라])))', '\1\2덮개', 'g');
  f := q ~ '(불이 ?(났|나(요|서|는|고|$)|붙)|불 ?났|불이야|불 ?붙|불길|불 ?타|불꽃(?! ?놀이)|화재(?! ?(보험|훈련|예방|안전 ?교육))|연기(가|도)? ?(나(요|서|는|고|네|와|옵|$|[ .!?~])|자욱|많|차|냄새|보여|보이|올라|피어|퍼져|가득)|탄 ?내|타는 ?냄새|그을|(방|복도|실내|객실|거실)[^.!?]{0,6}뿌(예|옇)|가스 ?(냄새|누출|새|샘|샌|소리)|경보기(가)? ?(울|작동)|스파크|스프링클러|소화기 ?(써|썼|사용했|뿌)|\mfire\M(?! ?(extinguisher|exit|escape|drill|insurance))|smoke|spark|burning smell|gas (leak|smell)|smells? (of |like )?gas)'
       or b ~ '^[^가-힣a-z]*((본관|신관) ?)?([0-9]+ ?(층|호)? ?)?(복도|계단|방|객실)?(에서|에)? ?연기[ !.~?]*$';   -- "4층 연기"처럼 짧은 말(Ops 11기 3)
  -- 담배 연기는 불이 아님(단 "불이 · 화재 · fire"가 함께 있으면 울림)
  if f and b ~ '(담배|흡연|cigarette|smoking|vape)' and b !~ '(불이|불 ?났|불 ?붙|불길|불꽃|화재|\mfire\M)' then f := false; end if;
  p := b ~ '(다쳤|다치셨|다침|다친 ?(분|사람|손님|직원)|부상|피가 ?(나|많이)|피(를)? ?흘리|출혈|쓰러|기절|실신|의식(이)? ?(없|잃)|숨(을)? ?(안|못) ?(쉬|쉼)|호흡(이)? ?(곤란|없|이상)|안 ?일어나(세요|셔|요|신|시)|깨워도|반응(이)? ?(없|안)|(머리|얼굴|사람|손님)[^.!?]{0,8}부딪|부딪히셨|계단에서 ?(굴|구르|넘어|떨어)|(엘리베이터|엘베|승강기)[^.!?]{0,15}(사람|갇)|안에 사람 ?(있|갇)|(모르는|낯선) ?사람[^.!?]{0,12}(들어|있)|칼(을)? ?(들|휘두)|흉기|며칠째|비상 ?벨|자해|자살|갇혔|갇히|갇혀|갇힘|침입|위협|폭행|감전|구급(차|대)|(^|[^0-9])119([^0-9호동]|$)|injur|hurt|bleed|unconscious|faint|collaps|not breathing|can''?t breathe|trapped|stuck (in|inside) (the |an? )?(elevator|lift|room|bathroom|toilet)|fell (down|over)|has fallen|intruder|self.?harm|suicide|assault|ambulance|electric shock)';
  if not (f or p) then return null; end if;
  if b !~ '(다시|또 |또$|아직|계속|again|still)'
     and b ~ '(점검 ?(끝|완료|했|함|예정|일정)|소방 ?(점검|훈련)|이상 ?(없|무)|괜찮아(졌|짐|지셨)|(지금은|이제는?|현재는?) ?(괜찮|이상 ?없|정상|안 ?나)|껐(습니다|어요|음)|꺼졌|(어제|아까|지난번|지난 ?주|며칠 ?전)[^.!?]{0,15}(났던|었던|였던|했던|있었)|사용법|하는 ?법|방법(이|은)? ?(뭐|어떻게|알려))' then
    return null;
  end if;
  return case when f then 'fire' else 'person' end;
end $f$;
revoke execute on function private.chat_sos_kind(text) from public, anon;
grant execute on function private.chat_sos_kind(text) to authenticated, service_role;   -- 화면 · 서버 함수가 정답표 비교에 씀(본문을 받아 종류만 돌려줌)
