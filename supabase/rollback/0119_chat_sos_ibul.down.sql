-- 0119 되돌리기 — chat_sos_kind를 0103 정의로. 자료 변경 없음
create or replace function private.chat_sos_kind(p_body text)
returns text language plpgsql immutable set search_path = '' as $f$
declare b text := lower(coalesce(p_body, '')); f boolean; p boolean;
begin
  if b = '' then return null; end if;
  f := b ~ '(불이 ?(났|나(요|서|는|고|$)|붙)|불 ?났|불이야|불 ?붙|불길|불 ?타|불꽃(?! ?놀이)|화재(?! ?(보험|훈련|예방|안전 ?교육))|연기(가|도)? ?(나(요|서|는|고|네|와|옵|$|[ .!?~])|자욱|많|차|냄새|보여|보이|올라|피어|퍼져|가득)|탄 ?내|타는 ?냄새|그을|(방|복도|실내|객실|거실)[^.!?]{0,6}뿌(예|옇)|가스 ?(냄새|누출|새|샘|샌|소리)|경보기(가)? ?(울|작동)|스파크|스프링클러|소화기 ?(써|썼|사용했|뿌)|\mfire\M(?! ?(extinguisher|exit|escape|drill|insurance))|smoke|spark|burning smell|gas (leak|smell)|smells? (of |like )?gas)'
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
