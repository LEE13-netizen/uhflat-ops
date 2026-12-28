/* 업무 채팅 글 해석 — 1차 낱말 규칙(대표 결정 293 = 가 · 294 = 라, 설계 docs/업무채팅-웹푸시-설계메모.md 4-2 · 4-4)
   - 순수 함수(화면 · 서버 함수 · 시험이 같은 파일을 씀). 서버 함수용 사본: supabase/functions/_shared/chatparse.js(같은 글자 — 시험 ui-chatparse가 비교)
   - 결과 모양(업무 채팅 C · chat-ai와 같음, 2026-12-18):
     { ok:true, src:"rule", kind:"deliv"|"defect"|"lost"|"hand"|"chat"|"none", room:"1713"|"", rid:"main-1713"|"", items:[{id,qty}], item, qty, how, lang, ko:"", en:"", urgent, need?, done?(이미 한 불출 — 331) }
     kind stock = 재고(결정 389 · 390~397, DB 규칙 0092): 재고 낱말 + 품목 + 큰 수("바스 1000 페이스 700" · "생수 3박스 남았어요") 또는 재고를 묻는 글에 단 답장("천 장 7백 장")
       → { ask?:true(묻는 글 — 수 없음), b:"main"|"annex"|"", lines:[{ id, qty?, unit? }], need?:"bld"|"check" } — 한글 수(천 · 7백 · 1천2백 · 만) 읽음, 호수 있는 불출 · 하자 · 청소가 먼저
     kind chat = 인사 · 짧은 답(대표 지시 2026-12-18 "자유 글 정리" 2) — AI · 「확인 필요」에 보내지 않는다
     kind clean = 청소 요청(대표 결정 326 = 가, 2026-12-18): 호수 + 청소 낱말(재실 · 정비 · 청소 · 수건만 · 청소 안 함 …)
       → { from:"HH:MM"|"", to:"HH:MM"|"", kinds:["정비"|"전체 정비"|"쓰레기 수거"|"수건 교체"|"침구 교체"], only:"towel"|"none"|"", pm:true(1~7시를 오후로 봄) }
       "11~15" · "11:00~18:00" = from · to, "15~" · "15시부터" · 시각 하나("14:00" · "오후 2시") = from만, "15시 전까지" = to만, 시간 없음 = 화면이 넣어 둔 시간 또는 기본 정비 시간대(설정 한 곳)
       need "check"의 까닭 why(이 기기에서만, 서버로 보내지 않음): day 오늘이 아님 · past 오늘은 지난 시간(ctx.now "HH:MM"을 줬을 때) · time 시각을 못 읽음 · mixed 하라는 말인지 말라는 말인지 모름
     거절("생수 필요없대요" · "수건 그만 주세요" · "생수 말고 수건")은 그 품목을 요청으로 보지 않는다(2026-12-23 재검수 A3) — 남는 요청이 없으면 kind chat, 애매하면 need "check"
     need = "room": 품목 · 하자 · 분실물 낱말은 있는데 호수가 없음 → 화면이 "호수를 넣으면 …으로 보냅니다" 한 줄
     need = "bld": 같은 호수가 본관 · 신관 둘 다 있고 ctx.bld(근무 동) · ctx.home(소속 동)으로 못 정함 → 결과 줄 [본관 | 신관] 1번(rid 빔)
     need = "check": AI가 확실하지 않음(chat-ai) · 규칙이 수를 믿을 수 없음("수건 셋", 아래 qx)
     qx = [{ id, n, unit, raw }](이 기기 화면에서만, 서버로 보내지 않음): 자동으로 기록하면 안 되는 수(2026-12-22 대표 지적 "생수 100병 → 1병") — n = 실제로 읽은 수(99 초과) | null = 숫자 같은 것이 있는데 못 읽음. 1 · 99로 줄이지 않는다
   - 엄격하게 시작(4-4): 호수 + 낱말 + 부정 · 해결 표현 없음일 때만. 한 글에 하나(불출 > 하자 > 분실물). 인수인계는 호수가 없어도 됨(기록을 만들지 않음).
   - 낱말 사전은 아래 DICT 한 곳(원칙 4). 품목 id = OPS.Desk.ITEMS · TASKS id 그대로, 부르는 쪽이 ctx.items로 넘기면 그 이름(ko · en)도 낱말로 씀.
   - 손님 정보: 글을 해석만 하고 저장 · 전송하지 않는다(결과에 원문 없음). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  // "괜찮대요 · 괜찮습니다" = 사양. "괜찮을까요 · 괜찮아요?"처럼 묻는 말은 아님
  const SWAPSET = "(?:교체|교환|갈아|바꿔)(?! ?(?:했|완료|함(?![가-힣])|됨|해 ?드렸|드렸))";
  const BEDREQ = "(?:시트|침구(?: ?(?:세트|셋트)(?: ?(?:[0-9]{1,2}|하나|한|둘|두|셋|세) ?(?:개|세트)?)?)?|이불 ?커버|베개 ?커버|매트리스 ?커버)(?:만|도|를|을|좀)? ?(?:(?:좀|다|모두|전체|전부|새로) ?)*(?:교체|교환|갈아|바꿔)(?! ?(?:했|완료|함(?![가-힣])|됨|해 ?드렸|드렸))";   // 침구를 갈아 달라는 말 — 청소 낱말이 없어도 청소표(침구 교체)
  // 품목 낱말 중 긴 꼴 — DICT.items에 넣으면 AI 프롬프트의 "다른 말" 목록(chat-ai-core withAlias)이 깨져서 따로 둠
  const SETX = w => w + " ?(?:세트|셋트)(?= ?(?:[0-9]|하나|한|둘|두|셋|세|넷|네|다섯))";   // "토퍼 세트 2개" = 2(세트를 "1세트"로 먼저 읽어 뒤의 수를 놓치던 것, 558)
  // 토퍼 세트 = 침구 세트 = 토퍼 1 + 이불 1 + 베개 1(대표 결정 561, 2026-12-28). 품목 사전의 "bset"은 글을 읽을 때만 쓰는 이름 — 결과에는 세 품목으로 풀어 나간다(BSET). "침구 세트 교체"는 불출이 아니라 청소(침구 교체, BEDREQ)
  const BSET = ["topper", "blanket", "pillow"], BNUM = "(?:[0-9]{1,3}|하나|한|둘|두|셋|세|네|다섯) ?";
  const ITEMX = { blanket: [SETX("이불")], pillow: [SETX("베개")], big: ["바스(?= ?(?:이?랑|하고|와|,)? ?페이스)", "(?:바스|큰 ?거)(?= ?(?:(?:한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?장|하나|둘|셋|넷))"], small: ["(?:페이스|작은 ?거)(?= ?(?:(?:한|두|세|석|네|넉|다섯|여섯|일곱|여덟|아홉|열) ?장|하나|둘|셋|넷))"], trash: ["쓰레기[^,.\\n]{0,12}(?:가져 ?가|회수)", "쓰레기통(?:을|도|좀|만)? ?비워", "쓰레기(?:가|이|도)? ?(?:(?:너무|좀|많이|꽉|또) ?)*(?:많|있|차|찼|쌓|넘)[가-힣]* ?(?:(?:좀|빨리|바로) ?)*(?:수거|버려|치워|비워)"], collect: ["(?:수건|타월)(?:을|를|은|도|좀)? ?(?:[0-9]+ ?장 ?)?(?:다 ?)?(?:내놨|내놓|내놨으|내다 ?놨|내어 ?놓)[^,.\\n]{0,14}(?:가져 ?가|수거|회수|치워)", "(?:수건|타월)(?:들)?(?:\\s*(?:[0-9]{1,3}|한|두|세|네|다섯)\\s*(?:장|개|매))?(?:을|를|은|도|좀|만)? ?(?:(?:좀|다|모두|전부) ?)*(?:회수|수거|걷어|가져 ?가 ?(?:주|달))"] };
  // 「물」 한 글자는 달라는 말 · 수량 · 거절 말 · 다른 물건이 바로 이어질 때만 생수(재검수 2026-12-23). "바닥에 물이 흥건해요 · 변기 물이 계속 내려가요"는 생수가 아님
  const WATERW = "(?<![가-힣])물(?![건품들]|티슈)(?=(?:이랑|랑|하고|이나|과|도|을|를|만|은|이)?(?:이?요(?![가-힣]))?\\s*(?:$|[,.!~?\\n+&:x×*)0-9]|(?:매일|하루|날마다|한두|두어|두세|서너|너댓|하나|한|둘|두|셋|세(?!면|탁)|넷|네|다섯|여섯|일곱|여덟|아홉|열|백|몇|여러) ?(?:개|병|박스|세트|통|팩|묶음|요|만|더|\\s|$)|(?:많이|좀|조금|더|또|추가|새로|빨리|지금|바로|먼저|같이) ?(?:$|[0-9]|한|두|세|네|하나|더|주|달|갖|가져|부탁|필요|넣|보내|올려|추가)|주(?!방|차)|달라|달래|갖|가져|부탁|필요|없|떨어|부족|모자|넣|채워|올려 ?(?:주|달)|보내|요청|리필|보충|불출|전달|드렸|드림|드려|줬|못 ?드|안 ?(?:주|줬|왔|받|넣|갖|가져|필요|부족|모자|드|해도)|원하|마실|괜찮|됐|그만|말고|말구|빼고|대신|충분|넉넉|아직|거절|사양|다 ?(?:떨어|마셨|마시|드셨)|쏟|엎|흘렸|차가운|시원한|따뜻한|찬 ?거|수건|타월|휴지|티슈|베개|이불|세제|봉투|바스|페이스|큰|작은))";
  const NOTHX = "괜찮(?:대|다고|다 ?하|다시|습|아요|으시대|으시답|으십|음|으니|고(?! ?싶))(?![^,.\\n]{0,5}[?？])";
  const DICT = {
    items: {   // 품목 id → 다른 말(정규식 조각, 소문자 비교)
      // "물" 앞이 한글이면 생수가 아님(분실물 · 세탁물 · 음식물 · 우편물 · 건물 — 단톡 재생 F1, 2026-12-20), 뒤가 "건 · 품 · 들"이어도 아님(물건 · 물품 · 물들다)
      water: ["생수", WATERW, "water", "bottled water", "mineral water"],
      // 현장 줄임(단톡 대조 2026-12-19): "큰2 · 큰수 2 · 작수 · 작 3 · 페이스2장 · 바스 2장 · big 2 · 2large · 4small" — 숫자가 붙은 "큰 · 작 · 바스 · 페이스 · big · large · small"만(혼자 쓴 "big!"은 대화)
      big: ["바스 ?타월", "바스 ?수건", "큰 ?수건", "대 ?수건", "bath ?towels?", "large towels?", "big towels?", "큰 ?수(?![가-힣])", "큰(?= ?[0-9])", "바스(?= ?[0-9])", "(?<![a-z])big(?= ?[0-9])", "(?<=[0-9] ?)big(?![a-z])", "(?<![a-z])large(?= ?[0-9])", "(?<=[0-9] ?)large(?![a-z])"],
      small: ["페이스 ?타월", "페이스 ?수건", "작은 ?수건", "소 ?수건", "핸드 ?타월", "face ?towels?", "hand ?towels?", "small towels?", "작 ?수(?![가-힣])", "작(?= ?[0-9])", "페이스(?= ?[0-9])", "(?<![a-z])small(?= ?[0-9])", "(?<=[0-9] ?)small(?![a-z])"],
      roll: ["롤 ?휴지", "두루마리", "화장지", "(?<!롤 ?)휴지(?!통)", "toilet ?paper", "toilet ?roll"],
      tissue: ["(?<!물|키친 ?)(?:각 ?)?티슈", "(?<!wet )tissues?"],
      pillow: ["베개", "pillows?"],
      blanket: ["이불", "담요", "duvet", "blankets?"],
      topper: ["토퍼", "toppers?"],
      bset: ["토퍼 ?(?:풀 ?)?(?:세트|셋트|set(?![a-z]))", "침구류? ?(?:풀 ?)?(?:세트|셋트|set(?![a-z]))(?!(?: ?" + BNUM + "(?:개|세트)?)?(?:만|도|를|을|좀)? ?(?:(?:좀|다|모두|전체|전부|새로) ?)*(?:" + SWAPSET + "))", "침구류?(?= ?" + BNUM + "(?:세트|셋트))", "toppers? ?sets?(?![a-z])", "(?<!(?:change|changing|changed|replace|replacing|replaced|swap) (?:the |my |our |all |all the )?)bedding ?sets?(?![a-z]| (?:is|are|was|has)(?![a-z]))", "(?<=sets? )of (?:toppers?|bedding)(?![a-z])"],
      detergent: ["세제", "detergent"],
      bag: ["쓰레기 ?봉투", "봉투", "trash ?bags?", "garbage ?bags?"],
      hanger: ["옷걸이", "hangers?"],
      iron: ["다리미", "스팀 ?다리미", "iron"], mat: ["발 ?매트", "욕실 ?매트", "bath ?mats?"], scent: ["발향기", "디퓨저", "diffusers?"],
      trash: ["쓰레기(?:만|도|는|를|좀)? ?수거", "쓰레기(?:만|도|는|를|좀)? ?버려", "쓰레기 ?(?:만|도|는|를|좀)? ?(?:치워|비워)", "쓰레기만(?![가-힣])", "분리 ?수거", "재활용(?:품|만|도)* ?(?:수거|버려|치워|비워)", "collect trash", "take out (the )?trash", "trash only", "(?:just|only) (?:the )?trash"],
      swap: ["수건 ?교체", "수건 ?바꿔", "replace towels?", "change towels?"],
      collect: ["수건 ?수거", "사용 ?수건", "collect (used )?towels?"]
    },
    // 수건만 말하면 바스 타월로 본다(가장 흔한 요청). 결과 줄에서 1번 고칠 수 있음
    towelFallback: ["(?<!키친 ?|발 ?)수건", "(?<!키친 ?|발 ?)타월", "(?<!paper )(?<!kitchen )towels?"],
    // 위험(재검수 2026-12-23): AI를 기다리지 않고 규칙에서 바로 긴급 하자. "나는지 확인"처럼 묻는 꼴도 긴급(안전한 쪽) · "청소 연기해 주세요 · 불꽃놀이 · 담배 연기"는 아님
    emerg: ["(?<!(?:담배|체크 ?인|체크 ?아웃|입실|퇴실|청소|정비|예약|일정|출발|도착) ?)연기(?=[\\s.!~]*$)", "비상 ?벨(?:이|도|을)? ?(?:(?:계속|자꾸|또|막) ?)*(?:울|눌)", "(?:콘센트|전선|플러그|멀티 ?탭|벽|전등|조명|차단기)[^,.\\n]{0,8}(?:그을|시커[멓매메])", "(?:방|복도|실내|거실|주방)(?: ?안)?(?:이|가)? ?(?:(?:온통|전부|다) ?)?뿌(?:예요|옇|예)(?!서)",
            "난간[^,.\\n]{0,8}(?:덜렁|흔들|떨어|빠[졌질]|부러)", "물[^,.\\n]{0,8}(?:전등|조명|콘센트|전기|차단기)[^,.\\n]{0,8}(?:새|떨|흘|들어)", "(?:콘센트|차단기|전등|조명|형광등)(?:에서|에|로) ?물", "(?:계단|침대)[^,.\\n]{0,8}(?:구르(?:셨|신|심)|굴렀|굴러|떨어지셨|넘어지)", "가스(?: ?밸브| ?배관| ?호스)?(?:에서|가)? ?소리", "(?:guest|someone|person|people|kid|child)[a-z ]{0,12}(?:stuck|locked) in", "가스[^,.\\n]{0,12}(?:쉭|쉬익|새는)", "엘리베이터[^.\\n]{0,20}안에[^.\\n]{0,6}(?:사람|손님|고객|있(?!는))",
            "며칠 ?째(?! ?(?:청소|정비))[^.\\n]{0,20}(?:안 ?(?:여[세시신]|열|받|나오)|대답|인기척|연락)", "(?:안 ?(?:여[세시신]|열|받|나오)|대답|인기척|연락)[^.\\n]{0,20}며칠 ?째", "복도(?:까지|로|에)? ?물[^,.\\n]{0,6}(?:흘|새|넘|나[와오])", "(?:유리문|통유리|유리창|창문)[^,.\\n]{0,8}(?:통째|박살|와장창|산산)", "불꽃(?! ?놀이)", "스파크", "(?<!담배 ?)연기(?:가|도|만)? ?(?:(?:조금|좀|막|계속) ?)*(?:나(?!중)|납|난|났|남(?![가-힣])|올라|자욱|차(?!후)|새|보여)", "(?:타는|탄) ?(?:냄새|내(?![가-힣]))(?! ?(?:는 |가 )?(?:안 ?[나난날났]|없))", "가스 ?(?:냄새|누출|가? ?새(?![로것]))(?! ?(?:는 |가 )?(?:안 ?[나난날났]|없))", "쓰러(?:졌|지(?!듯)|진|져)", "의식(?:이|을)? ?(?:없|잃|불명)", "갇(?:혔|혀|힘|히)", "(?<![가-힣])피(?:가|를)? ?(?:나(?!무|콜|눠)|납|났|남(?![가-힣])|흘)", "다(?:쳤|치셨|치신|침(?![가-힣]))", "폭발(?!적)", "숨(?:을|이)? ?(?:못|안) ?쉬", "호흡 ?곤란", "발작", "심정지", "흉기", "폭행", "(?:물|변기|욕조|세면대|배수구)[^,.\\n]{0,8}넘(?:쳐|칩|침|치고|치는|쳤)", "(?:뭐가|뭔가|무언가|콘센트|전선|플러그|멀티 ?탭|이불|커튼|냄비|전자레인지)[^,.\\n]{0,8}(?:타(?:요|고|는|네|올)|탔)", "가스 ?불(?:이|을)? ?안 ?꺼", "피(?:를|가)? ?토", "(?:손님|사람|아이|아기|고객|분)(?:이|가|께서)? ?(?:[가-힣]+에서 ?)?(?:떨어(?:졌|지셨)|추락|굴러|구르|굴렀)", "(?:손|발|팔|다리|얼굴|머리|유리|칼)[^,.\\n]{0,6}(?:베였|베었|베이|(?<=손|손가락)[^,.\\n]{0,3}찢어졌)", "(?:물|국|기름|불|손|팔|다리)[^,.\\n]{0,4} ?데(?:였|었|이셨)", "(?:취한|모르는|낯선|수상한) ?(?:사람|남자|여자|분)", "(?:손님|사람|아이|아기|고객|분)[^,.\\n]{0,12}(?:안|못) ?(?:일어나(?!셨는)|깨어|움직(?!이는))", "(?:손님|사람|아이|아기|고객|분)[^,.\\n]{0,8}움직이(?:지|질) ?않", "숨 ?소리", "(?:가슴|심장)(?:이|을)? ?(?:너무 ?|많이 ?)?(?:아프|아파|통증|답답|조[이여])", "통증", "(?:삼켰|삼킨|삼키셨)", "스프링클러[^,.\\n]{0,6}(?:터|작동|물|새)", "(?<![가-힣])펑(?: ?하는)? ?소리|(?<![가-힣])펑 ?(?:하고|터)", "연기 ?(?:비슷|같)", "미끄러(?:지셨|졌|지심|져서)", "늘어졌", "울면서", "(?:손님|고객|사람|아이|아기|할머니|할아버지|아버지|어머니)[^,.\\n]{0,8}넘어(?:지셨|졌|지심)", "(?:얼굴|입술)[^,.\\n]{0,6}(?:파래|파랗|창백)", "약을? ?(?:너무 ?)?많이 ?(?:드|먹)", "(?:발|손|팔|다리)에 ?박[혔힘]", "매달려 ?있", "말을? ?(?:잘 ?)?못 ?하(?:세|시)", "(?:못|안) ?나오(?:세|시|신(?!대)|고 ?(?:있|계))", "(?:천장|천정|벽)[^,.\\n]{0,6}(?:처졌|처져|휘었|갈라)", "(?:전선|플러그|콘센트|멀티 ?탭|충전기|배터리)[^,.\\n]{0,6}(?:녹|부풀)", "(?:머리|이마|얼굴)(?:를|을|가)? ?(?:(?:세게|심하게|크게) ?)?(?:부딪|찧|다쳐)", "(?:깨워도|불러도|흔들어도)[^,.\\n]{0,8}(?:반응|대답|안|못)", "불 ?타(?:요|고|는|네|올)", "고열|열이 ?(?:너무 ?|많이 ?|심하게 ?)?(?:나(?!와)|납|난|났|3[89] ?도|4[0-2] ?도)", "문(?:을|이)? ?(?:계속 ?|자꾸 ?|막 ?)?(?:두드(?!려도)|두들)", "무섭", "알레르기[^,.\\n]{0,12}(?:올라|부|반응|왔|심)", "(?:얼굴|입술|목|눈)(?:이|가)? ?(?:너무 ?|많이 ?)?부(?:었|어(?!요 ?주))", "누전", "감전", "합선", "물바다", "침수", "(?:물|천장|천정)[^,.\\n]{0,8}쏟아(?:져|지|짐|졌|집)", "(?:화재 ?)?경보(?: ?기|음|벨)?(?:가|이|도)? ?(?:(?:계속|자꾸|막|또|지금) ?)*(?:울(?!리지 ?않)|안 ?꺼|안 ?멈)", "화재(?! ?(?:경보|감지|보험|대피|예방|안내|훈련|점검))", "불길", "불이야", "(?:연기|탄내|타는 ?냄새|가스 ?(?:냄새)?|누전|불꽃)[^,.\n]{0,16}(?:다시|아직도?|또|계속|여전히) ?(?:나(?!갔)|난|남(?![가-힣])|새|올라|튀)", "탄 ?내(?=가|도|는|요|이|[^가-힣]|$)(?!(?:가|도|는|이)? ?(?:안 ?[나난날났]|없))", "매캐", "(?<![0-9])119(?![0-9]|호|동)(?=[^,.\\n]{0,8}(?:불러|불렀|부르|부를|부릅|신고|전화|연락|구급|출동|대원)|이?요(?![가-힣])|\\s*!)", "(?:불러|신고|전화)[^,.\\n]{0,6}(?<![0-9])119(?![0-9]|호|동)", "구급차", "앰뷸런스|엠뷸런스", "응급(?! ?(?:키트|상자|약|함|처치 ?세트))", "(?<!한)숨(?:을|이|도)? ?(?:(?:잘|제대로) ?)*(?:못|안|차)", "기절", "실신", "경련", "질식", "의식(?:이|을)? ?(?:흐|희미)", "자해", "자살", "투신", "뛰어 ?내리", "무너(?!지지 ?않)", "내려 ?앉", "(?:문|창문|현관)(?:을|이)? ?(?:(?:막|계속|자꾸) ?)*부(?:수|숴|쉈)", "(?<!아)침입", "도둑", "(?<![가-힣])칼(?:을|로)? ?(?:들|휘|위협|찔)", "협박", "비명", "살려", "(?:몸 ?)?싸(?:우|움|웁)", "때(?:리|렸)", "(?:물|배관|수도|파이프|보일러|호스)(?:이|가|관|관이)? ?터(?:졌|져|진|짐)", "(?:물|수도)[^,.\n]{0,8}(?:콸콸|뿜)", "화상(?! ?(?:통화|회의|채팅|미팅|연고))", "피(?:가|를)? ?(?:많이|계속|엄청|안 ?멈)", "(?<![가-힣])불(?:이)? ?(?:났|붙)",
            "sparks?(?![a-z])", "gas (?:smell|leak)", "burning smell", "(?<![a-z])(?:on )?fire(?! ?(?:extinguisher|works?|place|escape|exit|door|drill|insurance|pit))(?![a-z])", "flood(?:ing|ed|s)?(?![a-z])", "(?:can'?t|cannot|not|trouble|difficulty) breath", "water (?:is )?(?:everywhere|pouring|gushing)", "bleeding", "ambulance", "collaps", "passed out", "(?:guest|someone|person|he|she|man|woman|child) (?:has |just )?(?:fell|fallen)", "^(?!.*(?:cart|card|key|luggage|bag|phone|trolley|towel|linen)).*stuck in (?:the |an? )?(?:elevator|lift)(?![a-z])", "(?:elevator|lift)(?![a-z])[^,.\\n]{0,12}stuck[^,.\\n]{0,14}(?:people|guest|someone|person|inside)", "(?:baby|boy|girl|staff|maid|man|woman|i am|i'm|we are) (?:is |are |got )?(?:stuck|locked) in(?![a-z]| (?:the |a )?(?:traffic|meeting|line|queue|bus|subway))", "(?:guest|someone|person|baby|child|kid) (?:is |got |was |has been )?(?:badly )?(?:hurt|injured)(?![a-z])", "heavy smoke", "unconscious", "suicid", "explo(?:sion|ded)", "(?:smell|something|is) (?:something )?burning", "(?:smoke detector|fire alarm|alarm)[a-z ]{0,20}(?:beep|ring|going off|went off)", "smoke (?:coming|from|in|is|alarm|everywhere)", "(?:see|smell|there is|there's) (?:some |a lot of )?smoke", "(?:guest|someone|person) (?:collapsed|fainted|unconscious)", "trapped"],
    defect: ["(?:온수|뜨거운 ?물|샤워기? ?물)[^,.\\n]{0,8}(?:미지근|차가|차갑|안 ?따뜻|안 ?뜨거)", "(?:인터넷|와이파이|wi-?fi)(?:이|가|도)? ?(?:(?:너무|자꾸|계속|좀|많이|잘) ?)*(?:느[려리림]|끊|안 ?(?:잡|돼|되|터)|약(?:해|하|함))", "계속 ?(?:켜져|울려|울리|울림)", "(?:이상한|이상하게|삐걱|덜컹|삐|웅웅)[^,.\\n]{0,6}소리", "삐걱", "뻑뻑", "구르는 ?소리", "안 ?(?:시원|따뜻|뜨거|뜨겁)", "(?:소리|진동)(?:가|이|도)? ?(?:(?:너무|좀|많이|계속|엄청) ?)*(?:심[하해함한합]|크[네게]|커요|시끄)",
             "(?:에어컨|티비|tv|세탁기|건조기|냉장고|스타일러|보일러|변기|샤워기|수전|세면대|전등|조명|도어락|인덕션|전자레인지|환풍기|온수|난방|콘센트|창문|방충망)(?:도|를|을|좀|이|가)? ?(?:(?:좀|한 ?번|빨리|바로|지금) ?)*(?:봐 ?(?:주|달)|점검(?! ?(?:중|완료|했|끝|예정|하러|마쳤|다녀))|확인 ?(?:부탁|해 ?주|필요))", "고장",
             // 2026-12-23 재검수 A9 나머지: 배터리 · 전구 교체, 기계 멈춤("비 멈췄어요"는 아님)
             "(?:배터리|건전지|밧데리|battery|batteries) ?(?:가|를|을|도|좀)? ?(?:교체|교환|갈아|없|다 ?(?:됐|된|돼|닳)|방전|나갔|나감|부족|dead|low|replace)", "방전", "(?:전구|전등|형광등|필터) ?(?:을|를|도|좀)? ?(?:교체|교환|갈아)", "replace (?:the )?(?:door ?lock |remote )?(?:batter|bulb|filter)",
             "(?:세탁기|건조기|에어컨|냉장고|엘리베이터|엘베|스타일러|보일러|환풍기|정수기|제습기|히터|온풍기|기계)(?:가|이|도|는)? ?(?:(?:자꾸|또|계속|갑자기|중간에|도중에|안) ?)*멈(?:춤|췄|춰|춥|추)", "(?<!면 ?)안 ?(?:돼|됨|됩|된(?!다면)|되(?=네|고|어|는|서|요|나(?!요)|니|구|지|ㅁ|\\s|$))", "안 ?나(?:와|옴|옵|온(?!다면)|오(?!면|던|셨|신|시|세|셔))", "안 ?켜", "안 ?꺼", "안 ?(?:열리|잠기|닫히|눌리|켜지|꺼지)(?!면|던)", "안 ?(?:열|눌)(?:려|린(?!다면)|립|림)", "안 ?잠(?:겨|긴|깁|김)", "안 ?닫(?:혀|힌|힙|힘)", "안 ?먹(?:혀|힌|힙|힘)", "누수",
             // 2026-12-23 재검수 A9(현장 말): 작동 안합니다 · 전등 나감 · 바퀴벌레 · 시끄럽대요. "손님 나감"은 하자가 아님(전등 · 불 · 전기처럼 물건이 있을 때만)
             "(?:작동|동작|가동|반응)(?:이|을|도|은)? ?(?:잘 ?)?(?:안|못|불)", "오작동", "(?:전등|형광등|조명|전구|전기|(?<![가-힣])불|(?<![가-힣])등|led|램프|차단기|퓨즈|티비|tv)(?:이|가|도|은)? ?(?:(?:다|또|자꾸|한 ?개|하나|두 ?개) ?)*나(?:감|갔|갑|간(?!다면)|가(?=요|네|서|고|있))", "벌레", "시끄(?:럽(?!지 ?않)|러(?!울 ?수))", "부러(?:졌|짐|진|져)", "정전", "안 ?내려 ?(가|갑|감|와|옴|옵|오)", "헛돌", "먹통", "까맣게|까매|검은 ?화면", "(?:리모컨|버튼|스위치|키패드|터치)[^,.\\n]{0,4}안 ?먹", "(?:온도|수압|불|블라인드|커튼|변기 ?커버)[^,.\\n]{0,4}안 ?올라", "(?:냉장고|에어컨|세탁기|환풍기|실외기|건조기|도어락|벽|천장|보일러)[^,.\\n]{0,8}소리(?! ?(?:안|없))", "신호(?:가|도)? ?(?:없|안 ?잡)", "(?:난방|온수|불|전기|보일러|물|가스|와이파이|인터넷|화면|전원|텔레비전|티비|tv)(?:이|가|도|은|는)? ?안 ?들어(?:오|와|온|옴|옵)", "삑삑|삐삐|삐익", "깜빡", "(?:현관|방|욕실|화장실)?문(?:에서)? ?소리(?! ?(?:안|없))", "(?:헤드|손잡이|나사|문고리|선반|수전|호스|버튼|경첩|봉|고리|다리|콘센트)[^,.\\n]{0,5}(?:빠졌|빠짐|빠져|떨어졌|떨어짐|헐거|흔들)", "안 ?빠져", "넘쳐", "새요", "샌다", "막힘", "막혔", "역류", "깨짐", "깨졌", "깨져", "파손", "곰팡이", "냄새", "소음", "고쳐", "수리", "점검 ?필요",
             "broken", "(?<!no )(?<!not )leak", "not working", "doesn'?t work", "(?<!(?:guest|he|she|they|i|we) )won'?t", "clogged", "no hot water", "dripping", "(?<!no )(?<!no more )(?<!no smoking )smell", "noisy", "repair"],
    lost: ["두고 ?(?:나)?(?:감(?!사)|갔|가[셨신심])", "두고 ?감", "두고 ?가", "놓고 ?감", "놓고 ?가", "분실", "습득", "잃어버", "lost", "left behind", "forgot", "found (a |an |the )?"],
    lostThings: ["지갑", "여권", "충전기", "휴대폰", "핸드폰", "안경", "시계", "반지", "목걸이", "귀걸이", "카드", "wallet", "passport", "charger", "phone", "glasses", "watch", "ring"],
    hand: ["다음 ?근무", "인수인계", "야간에", "주간에", "내일 ?아침", "handover", "next shift"],
    negate: ["(?:수리|점검|조치|작업|처리|교체) ?(?:다 ?)?(?:끝(?=[\\s.!~]*$)|끝났(?!는데|지만)|마쳤(?!는데|지만))", "잡았(?:어요|습니다|음(?![가-힣]))", "뚫(?:었어요|었습니다|음(?![가-힣]))", "(?:배터리|건전지|밧데리|전구|전등|형광등|필터)[^,.\\n]{0,4}(?:(?:교체|교환) ?(?:했|하였|완료|함(?![가-힣])|됨|해 ?드렸)|갈았|갈아 ?드렸)", "벌레.{0,8}(?:잡았|처리했|치웠|없어졌|없습니다|없어요)", "아님", "아니에요", "아닙니다", "고쳤(?!다던|다는데|는데|던|지만)", "해결", "됐어요", "되었습니다", "됐습니다", "취소(?!했다가)", "안 ?주셔도", "진행 ?안 ?(주|하)셔도", "드렸어요", "드렸습니다", "완료했", "전달했", "갖다 ?드렸", "넣어 ?드렸", "켜 ?드렸",
             "fixed", "solved", "resolved", "(?<!not |no |n't )(?:working|ok(?:ay)?|good|fine) now[\\s.!~]*$", "cancel", "never ?mind", "delivered", "done"],
    how: { hangbell: ["문고리.{0,3}(벨|노크)", "hang.{0,6}(ring|bell|knock)"], hang: ["문고리", "door ?handle", "hang"], hand: ["직접", "벨 ?누르", "벨링", "hand (it )?to", "in person"],
           enter: ["부재", "외출", "안 ?계시", "guest (is )?out"], front: ["프론트로", "프론트에 ?(두|맡)", "to (the )?front"] },
    urgent: ["(?<![가-힣])급(?=[\\s.!~]*$)", "긴급", "급해요", "급합니다", "급함", "빨리", "urgent", "asap", "right now"],
    // 인사 · 짧은 답(대표 지시 2026-12-18 "자유 글 정리" 2): 호수 · 요청 낱말이 없으면 "대화"(kind chat) — AI · 「확인 필요」에 보내지 않음
    chat: ["감사합니다", "감사해요", "고맙습니다", "고마워요", "수고하세요", "수고하셨습니다", "수고 많으셨", "안녕하세요", "네+", "넵+", "넹", "예", "알겠습니다", "알겠어요", "확인(했습니다|했어요)?", "ㅇㅋ", "ㅇㅇ", "오케이", "좋아요", "좋습니다",
           "👍", "🙏", "👌", "ㅎ+", "ㅋ+", "thank you", "thanks", "thx", "ok(ay)?", "noted", "got it", "good (morning|night|job)", "hello", "hi", "bye", "xie ?xie", "谢谢", "好的", "ありがとう"],
    // 이미 한 불출(결정 331 = 가, 2026-12-19): "남겼어 · 놓고 왔어 · 넣어 둠"처럼 한 일을 쓴 글 = 바로 「완료」 기록(키핑 할 일에 안 올림). 요청 말투("넣어 주세요")는 걸리지 않음
    doneDeliv: ["드림(?=[\\s.!~]*$)", "(?<!(?:안|못|덜) ?)(?:가져다|갖다|앞에|방에|[개병장롤]) ?놓(?:았|고 ?왔)(?:어요|습니다|음)", "(?<!(?:안|못|만|언제|덜) ?)줬(?:어요|습니다|음|고(?! ?싶))", "불출 ?(?:완료|했|함(?![가-힣])|됨|됐)(?! ?(?:해|부탁|요청|바라|바랍|필요))", "(?:갖|가져)다 ?드림(?![가-힣])", "남겼", "남겨 ?(놨|뒀|둠|놓았|드렸)", "놓고 ?왔", "놔 ?(뒀|둠|놨|드렸)", "넣어 ?(둠|뒀|놨|놓았|드렸)", "넣었", "(갖|가져)다 ?(놨|뒀|둠|드렸|줬)", "걸어 ?(놨|뒀|둠|드렸)", "걸었",
                "두고 ?왔", "채워 ?(놨|뒀|둠|드렸)", "채웠", "전달 ?(했|함|완료)", "드렸", "delivered", "dropped (it |them )?off", "left (it |them )?(at|on|in|by)", "put (it |them )?in"],
    request: ["부탁", "주세요", "필요", "해 ?주", "갖다", "가져다", "달래", "달라(?:고|시|십|하|네)", "please", "need", "bring", "can you"],
    // 청소 요청(결정 326): 호수와 함께 있을 때만. kinds = OPS.Svc.REQ_KINDS 이름 그대로
    clean: { full: ["전체 ?재실", "전체 ?정비", "전체 ?청소", "full clean"], stay: ["재실 ?정비", "재실 ?청소", "정비", "청소", "재실", "make ?up", "clean(ing)?(?! ?x)", "housekeeping"],
             trash: ["쓰레기(?! ?봉투)", "분리 ?수거", "재활용", "(?<![a-z])(?:trash|garbage)(?! ?bag)"], towel: ["수건 ?교체", "수건 ?바꿔"], bed: ["침구(?!류? ?(?:풀 ?)?(?:세트|셋트)|류? ?" + BNUM + "(?:세트|셋트))", BEDREQ, "시트 ?교체", "이불 ?교체"],
             towelOnly: ["수건만", "타월만", "towels? only"], none: ["(?:(?:전체|재실) ?)*(?:청소|정비|재실|메이크 ?업)(?:는|은|도|를|을|가)? ?(?:(?:오늘은?|지금은?|이제|이젠|따로|굳이|더) ?)*(?:x(?![a-z])|엑스|no(?![a-z])|안 ?(?:함|해(?! ?(?:줬|주셨|주신|줘서|놨|놔|져|서))|하(?:셔도|신|시(?!던)|겠|기|길|십|세|고 ?싶|고(?=[^.\\n]{0,20}만))|할|한대|한다|원하|받)"
                + "|필요 ?(?:가 ?|는 ?|도 ?)?없|필요 ?(?:하지|하진|치) ?않|안 ?필요|원(?:하지|치) ?않|거부|거절|사양|생략|패스|스킵|제외|빼(?! ?먹)|말고|하지 ?(?:마|말|않아도)|" + NOTHX + ")",
               "(?:청소|정비|재실)(?:는|은) ?됐(?:대|다고|다 ?하|고)", "노 ?청소", "no (?:need (?:for|to) |more )?(?:clean(?:ing)?|housekeeping|make ?up)", "(?:do not|don'?t|does not|doesn'?t) (?:need|want)? ?(?:to )?(?:any |the )?(?:clean(?:ing)?|housekeeping|make ?up)(?: the)?", "(?:skip|refused?|declined?) (?:the )?(?:clean(?:ing)?|housekeeping|make ?up)", "do not disturb", "dnd"],
             notToday: ["내일", "모레", "글피", "낼(?![가-힣])", "명일", "익일", "다음 ?(?:날|주|달)", "담주", "주말", "tomorrow", "day after", "next (?:day|week)", "weekend"] },
    // 글에 쓴 동(단톡 대조 2026-12-19: 신관 글의 약 1/3이 근무 동으로 잘못 감) — 호수 바로 앞 "신 1405 · new 914 · main 307"과 "신관 · 본관" 낱말
    bld: { annex: ["신관", "(?<![가-힣])신(?= ?-? ?[0-9]{3,4}(?![0-9]))", "(?<![a-z])new(?: ?building)?(?= ?-? ?[0-9]{3,4}(?![0-9]))", "new building", "(?<![a-z])annex(?![a-z])"],
           main: ["본관", "(?<![가-힣])본(?= ?-? ?[0-9]{3,4}(?![0-9]))", "(?<![a-z])main(?: ?building)?(?= ?-? ?[0-9]{3,4}(?![0-9]))", "main building"] },
    // 재고(결정 389): 재고 낱말 · 물음 · 품목(린넨 8품목 키 = 재고 키, 바스 · 페이스는 불출 big · small과 같은 것). 「기타」 품목 이름은 부르는 쪽 ctx.stockItems(stock_items)
    stock: ["재고", "수량", "몇 ?장", "몇 ?개", "몇 ?병", "남은", "남아", "남았", "있는 ?수", "실사", "세어", "카운트", "inventory", "stock", "how many"],
    stockAsk: ["부탁", "확인", "알려", "몇", "\\?", "？", "주세요", "please", "how many"],
    stockItems: {
      large: ["바스 ?타월", "바스 ?수건", "큰 ?수건", "바스", "bath ?towels?"], small: ["페이스 ?타월", "페이스 ?수건", "작은 ?수건", "페이스", "face ?towels?"],
      mq: ["(매트리스 ?)?커버 ?퀸(?! ?토퍼)", "퀸 ?(침대 ?)?커버"], tq: ["퀸 ?토퍼 ?커버", "토퍼 ?커버 ?퀸", "커버 ?퀸 ?토퍼"],
      ms: ["(매트리스 ?)?커버 ?싱글(?! ?토퍼)", "싱글 ?(침대 ?)?커버"], ts: ["싱글 ?토퍼 ?커버", "토퍼 ?커버 ?싱글", "커버 ?싱글 ?토퍼"],
      pc: ["베개 ?커버", "베개 ?피", "pillow ?cases?"], dc: ["이불 ?커버", "duvet ?covers?"],
      water: ["생수", "water"], roll: ["롤 ?휴지", "두루마리", "화장지", "toilet ?paper"], tissue: ["각 ?티슈", "티슈"], pillow: ["베개(?! ?(?:커버|피))"], blanket: ["이불(?! ?(?:커버|솜))", "담요"],
      topper: ["토퍼(?! ?커버)"], detergent: ["세제"], bag: ["쓰레기 ?봉투", "봉투"], hanger: ["옷걸이"], iron: ["다리미"]
    },
    // 재고 11품목(대표 결정 505, DB 규칙 0104) — 서버 품목표에 새 줄이 있을 때(ctx.stockIds)만 씀. 이불 커버에 S · Q가 없으면 짐작하지 않음
    stockItems11: {
      dcs: ["이불 ?커버 ?\\(?(?:s|싱글)(?![a-z])\\)?", "(?:s|싱글) ?이불 ?커버"], dcq: ["이불 ?커버 ?\\(?(?:q|퀸)(?![a-z])\\)?", "(?:q|퀸) ?이불 ?커버"],
      mcs: ["매(?:트|트리스) ?커버 ?\\(?(?:s|싱글)(?![a-z])\\)?", "(?:s|싱글) ?매(?:트|트리스) ?커버"], mcq: ["매(?:트|트리스) ?커버 ?\\(?(?:q|퀸)(?![a-z])\\)?", "(?:q|퀸) ?매(?:트|트리스) ?커버"],
      pds: ["패드 ?\\(?(?:s|싱글)(?![a-z])\\)?", "(?:s|싱글) ?패드"], pdq: ["패드 ?\\(?(?:q|퀸)(?![a-z])\\)?", "(?:q|퀸) ?패드"],
      dfs: ["(?:이불 ?)?솜 ?\\(?(?:s|싱글)(?![a-z])\\)?", "(?:s|싱글) ?(?:이불 ?)?솜"], dfq: ["(?:이불 ?)?솜 ?\\(?(?:q|퀸)(?![a-z])\\)?", "(?:q|퀸) ?(?:이불 ?)?솜"]
    },
    stockTowel: ["수건", "타월", "towels?"],   // 묻는 글에서 "수건" = 바스 · 페이스 두 품목
    // 호수 뒤에 오면 호수가 아닌 단위(시각 · 수량 · 가격 · 층 등)
    // "분실물 · 시계"는 단위가 아님("본관 610 분실물" — 단톡 재생 2026-12-20)
    notRoomAfter: "(?:시(?!계)|분(?!실)|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천(?![장정])|롤(?!\\s*휴지)|세트|pcs|ml|kg|g\\b|매(?![가-힣])|통(?![가-힣]))"
  };
  // "물" + 새다 · 떨어지다 · 안 나오다 · 안 내려가다 · 차다 … = 생수가 아니라 하자(2026-12-22: "에어컨 물 떨어져요"가 생수 1병 불출이 됨). "물 세 병" · "차가운 물 2병"은 생수
  const WADV = "(?:이|도|은)? ?(?:(?:조금씩|계속|자꾸|뚝뚝|똑똑|많이|좀|막|가득|잘|또|너무) ?)*";
  const WLEAK = new RegExp("물" + WADV + "(?:흥건|튀|안 ?(?:멈|잠[기겨긴김깁])|새(?! ?(?:걸|것|거|로|병))|세(?! ?(?:병|개|박스|세트|셋트|통|트|팩|묶음))|샘|샙|샜|안 ?(?:나오|나옴|나옵|나와|내려|빠|뜨거|따뜻)|못 ?내려|뜨겁지|따뜻하지|미지근|차가워|차갑(?!게)|차(?=요|고|서|네|오|올| ?있|는|습)|찼|고여|고이|고임|고였|넘치|넘침|넘쳐|넘칩|흘러|흐르|역류)"
    + "|water.{0,15}(?:drip|not (?:coming|draining|running)|overflow)", "i");
  const WDROP = new RegExp("물" + WADV + "(?:다 ?)?떨어", "i"), WPLACE = /에어컨|천장|천정|벽|배관|파이프|세면대|싱크|수전|수도|샤워|욕실|화장실|변기|세탁기|스타일러|보일러|창문|실외기|환풍|전등|조명|aircon|ceiling/i, WADROP = /물(?:이|도|은)? ?(?:(?:많이|좀|막|또) ?)*(?:조금씩|계속|자꾸|뚝뚝|똑똑)|에서 ?물/;
  // "화장실 물 (필요 없이) 계속 나와요" = 안 잠기는 물 → 하자. "세면대 물"처럼 자리에 붙은 물은 수를 안 썼으면 생수로 짐작하지 않음(재검수 추가, 2026-12-23)
  const WRUN = /물(?:이|도|은)?[^.,!?\n]{0,10}?(?:계속|자꾸|멈추지 ?않고|안 ?멈추고) ?(?:나와|나옵|나옴|나온|나오(?!면)|내려|흐|흘)/i;
  const WAT = /(?:화분|꽃|화장실|세면대|변기|싱크대?|샤워기?|욕실|욕조|수전|수도|배수구|천장|천정|에어컨|세탁기|벽)(?:에서|에|의|쪽)? ?물/i;
  // 또 달라는 말(대표 결정 472 = 가): 같은 방 · 같은 물건이라도 새 불출. "더블 · 더러워 · 또는 · 추가 요금"은 아님
  const MORE = /(?<![가-힣])(?:(?:조금|좀|하나|한 ?개) ?)?더(?![가-힣])|(?:[병개장롤팩통매]|좀|하나|박스|세트) ?더(?![블러])|(?<![가-힣])더 ?(?:요|주|부탁|갖|가져|필요|넣|드|보내|있)|(?<![가-힣])또(?![는한가-힣])|(?<![가-힣])또 ?(?:주|부탁|갖|가져|필요|보내)|추가(?! ?(?:요금|비|결제|금액|차지|로 ?필요 ?없))|(?<!no )(?<![a-z])(?:more|extra|another|additional)(?![a-z])/i;
  const WOK = /물(?:이|도|은)? ?(?:(?:이제|이젠|다시|지금은?) ?)*(?:(?:이제|이젠|다시|잘) ?)(?:나와(?!야)|나옵|나옴|나온다?(?! ?더니))/;
  // "씩 · 각각 · each" = 방마다 그만큼(Ops 판단 2026-12-23). "조금씩 · 하나씩 확인"은 아님, 뒤에 "씩" 없는 수가 또 있으면("수건 2장씩 생수 1병") 모름
  const EACH = /(?:[0-9]|하나|둘|셋|넷|다섯|[병개장롤팩통매]|박스|세트|ea) ?씩/g, EACHW = /각각|각 ?방|방마다|(?<![a-z])(?:each|apiece|per room)(?![a-z])/;
  const isEach = s => { const t = lower(s); if (EACHW.test(t)) return true; let e = -1, m; EACH.lastIndex = 0; while ((m = EACH.exec(t))) e = m.index + m[0].length; return e >= 0 && !new RegExp("[0-9]|(?:" + KO1 + ") ?" + QUNIT).test(t.slice(e)); };
  const hasMore = s => MORE.test(lower(s));
  const WVAGUE = new RegExp("(?<![가-힣])" + WDROP.source + "|(?<![가-힣])물" + WADV + "(?:이제 ?)?(?:잘 ?)?(?:나와|나옵|나옴|나온)|(?<![가-힣])물" + WADV + "(?:쏟|엎|흘렸|흘림)", "i");   // "물 떨어졌어요"(다 마심? 샘?) · "물 쏟았어요" = 짐작하지 않고 「확인 필요」
  // "청소 안 했어요 · 청소가 안 돼 있어요" = 거절도 시설 하자도 아님(청소를 못 받았다는 말) → 「확인 필요」
  const NOTCANCEL = /(?:청소|정비)(?:를|는|은|도)? ?(?:취소|거부|거절)(?:가|는|건|한 ?(?:게|거|것))? ?(?:아니|말고|아님)/;   // "청소 취소 아니고 진행해 주세요" → 확인 필요
  const NOTCLEANED = /(?:청소|정비)(?:가|이|를|도|는|은)? ?(?:(?:아직|지금은?|오늘은?) ?)*(?:안|덜) ?(?:했|하셨|하고(?! ?싶|[^.\n]{0,20}만)|돼|되|된|됨|됐|해 ?(?:줬|주셨|놨|져))|(?:청소|정비)(?:를|도)? ?빼 ?먹/;
  //   "퇴실 안 됨 · 결제 안 돼요 · 주차 안 됩니다 · 문제 안 돼요" = 설비가 아니라 일 처리 · 안내, "손님이 (아직) 안 나와요" = 사람(물 · 온수 · TV처럼 물건이 있으면 하자) — 재검수 A9
  const NOTFAULT = /(?:퇴실|입실|체크 ?(?:인|아웃)|레이트|얼리|결제|예약|준비|확인|연락|통화|정리|세팅|정산|연장|할인|환불|취소|변경|주차|흡연|취사|출입|전달|배정|문제)(?:이|가|은|는|도)? ?(?:(?:아직|지금은?|오늘은?|더) ?)*(?:안|못) ?(?:돼|됨|됩|된|되)/g;
  const THING = "물|온수|냉수|티비|tv|화면|채널|영상|바람|소리|전기|불|신호|와이파이|wi-?fi|인터넷|에어컨|난방|히터|가스|샤워|수도|수압|water|제습|환풍";
  const PERSONOUT = /(?:손님|고객|게스트|투숙객|일행|분들?|guest|퇴실|체크 ?아웃|아직)(?:이|가|은|는|께서)? ?(?:(?:아직|방에서|객실에서|안에서|밖으로) ?)*안 ?나[가-힣]*/g, THINGOUT = new RegExp("(?:" + THING + ")(?:이|가|은|는|도)? ?(?:(?:아직|잘|아예|전혀|계속|하나도) ?)*안 ?나(?:와|왔|옴|옵|온|오(?!면|던))", "i");
  // 끝난 위험 · 고장(재검수 2026-12-23): "타는 냄새 확인했는데 이상 없습니다 · 침수됐던 물 다 뺐습니다" = 알리는 말, "연기 났다가 멈췄어요" = 확인 필요, "확인했는데 계속 나요 · 다시 고장" = 지금 나고 있음
  const ENDSURE = /이상 ?(?:은 ?|이 ?)?없(?!이)|문제 ?(?:는 ?|가 ?)?없(?!이)|정상(?! ?(?:이|은)? ?(?:아니|안))|해결|고쳤(?!으|다던|다는데|는데|던|지만)|(?:이제|이젠|지금)(?:은|는)? ?(?:다 ?)?괜찮(?!은지|나|을)|오작동(?:이었|이래)|(?:다|모두|전부) ?(?:뺐|빼 ?냈|치웠|닦|껐)|(?:교체|수리|조치|처리|배수) ?(?:다 ?)?(?:완료|했|마쳤|끝)|점검 ?(?:다 ?|이 ?|은 ?)?(?:완료|끝(?:났|냈|내|남|$)|마쳤)/g, ENDSOFT = /멈췄|멎었|사라졌|없어졌|괜찮아(?:졌|지셨)|(?:이제|지금은?) ?안 ?(?:나|새)/;
  const AGAIN = /(?:계속|지금도|아직도?|여전히|또|다시|재발)[^,.\n]{0,8}(?:나(?!았)|난|남|났|새|샌|고장|넘|안 ?되|안 ?돼|올라|울|막|발생|그대로)/;
  const endState = t => {   // "" = 지금 일 · "sure" = 끝남 · "soft" = 모름
    if (AGAIN.test(t)) return "";
    { const M = [].concat(...DICT.emerg.map(p => [...t.matchAll(new RegExp(p, "gi"))])); if (M.length && /어제|아까|그저께|그제|지난|전에/.test(t) && M.every(m => /^[가-힣]{0,3}던/.test(t.slice(m.index + m[0].length)) || /던$/.test(m[0]))) return "sure"; }   // "어제 1203 불났던 거 보고서 올렸어요" = 지난 일
    let last = -1; DICT.emerg.concat(DICT.defect).forEach(p => { for (const m of t.matchAll(new RegExp(p, "gi"))) last = Math.max(last, m.index); });
    for (const m of t.matchAll(ENDSURE)) if (m.index + m[0].length > last && !/^[가-힣]{0,3}(?:는데|지만|으나|더니|는지|나요|까요)/.test(t.slice(m.index + m[0].length))) return "sure";
    return any(t, DICT.emerg) && t.search(ENDSOFT) > Math.max(...DICT.emerg.map(p => Math.max(-1, ...[...t.matchAll(new RegExp(p, "gi"))].map(m => m.index + m[0].length - 1)))) ? "soft" : "";
  };
  // 사람 안전 종류(대표 결정 485 = 가): "fire" 불 · 연기 · 가스 · "person" 다침 · 쓰러짐 · 갇힘 · 위협 · "" 시설 긴급(누수 · 누전 · 무너짐). 이 기기 전용 칸 sos — 서버 해석 칸이 받을 때까지(DB 규칙 0103) 보내지 않음
  const SOSF = /불꽃|스파크|연기|타는|탄 ?내|탄 ?냄새|가스|녹|부풀|펑|그을|시커|뿌(?:예|옇)|alarm|detector|화재|경보|불길|불이야|매캐|폭발|(?<![가-힣])불(?:이)? ?(?:났|붙)|타(?:요|고|네|올)|탔|spark|smoke|burning|fire|gas |explo/, SOSP = /쓰러|의식|갇|(?<![가-힣])피(?:가|를)? ?|다(?:쳤|치셨|치신|침)|숨|호흡|발작|심정지|기절|실신|경련|질식|자해|자살|투신|뛰어 ?내리|감전|추락|떨어|가슴|심장|통증|미끄러|늘어졌|울면서|삼[켰킨키]|넘어|부딪|찧|깨워도|불러도|흔들어도|fell|fallen|hurt|injur|stuck|lift|elevator|계단|침대|엘리베이터|며칠|비상|파래|파랗|창백|약을?|박[혔힘]|매달려|말을?|나오|고열|열이|두드|두들|무섭|알레르기|부었|부어|굴러|구르|굴렀|베|찢어|데(?:였|었|이셨)|취한|모르는|낯선|수상한|일어나|깨어|움직|흉기|폭행|침입|도둑|칼|협박|비명|살려|싸(?:우|움|웁)|때(?:리|렸)|화상|부(?:수|숴|쉈)|119|구급차|앰뷸런스|엠뷸런스|응급|trapped|stuck|locked|passed|breath|bleed|ambulance|collaps|faint|unconscious|suicid/;
  const sosOf = t => { const M = DICT.emerg.map(p => new RegExp(p, "i").exec(t)).filter(Boolean).map(m => m[0]); return M.some(x => SOSF.test(x)) ? "fire" : M.some(x => SOSP.test(x)) ? "person" : ""; };
  const isDefectText = t0 => { const t = t0.replace(new RegExp(NOTCLEANED.source, "g"), " ").replace(NOTFAULT, " "); return THINGOUT.test(t) || isDefectOf(t.replace(PERSONOUT, " ")); };
  // 영어 하자(2026-12-28: "toilet is blocked" · "aircon no work" · "light off"처럼 관사 · 동사 빠진 쉬운 영어 113개 중 100개가 시설 업무로 안 만들어짐) — 낱말이 아니라 「설비 + 고장 상태」로 읽음
  //   설비 뒤에 상태(EB) · 상태 뒤에 설비(EC — "can't open door · broken chair"). "guest didn't open door · don't open the door · turn off the light"는 아님
  const EW = x => "(?<![a-z'])(?:" + x + ")(?![a-z])";
  const ET = EW("toilets?(?! ?(?:paper|roll|brush|tissue))|bidet|sinks?|basin|drains?|showers?(?: ?heads?)?|faucets?|taps?|bath ?tubs?|bath ?rooms?|pipes?|air ?-?con(?:ditioner|ditioning|d)?s?|a/?c|heaters?|heating|boiler|lights?(?! ?(?:blanket|weight|clean))(?: ?bulbs?)?|bulbs?|lamps?|power|electricity|outlets?|sockets?|switch(?:es)?|door ?locks?|doors?|locks?|windows?|curtains?|blinds?|shades?|tv|television|remotes?(?: ?controls?)?|wi-?fi|internet|fridges?|refrigerators?|freezer|washing ?machines?|washers?|dryers?|styler|microwave|induction|stove|kettle|vacuum|humidifier|intercom|fans?|vents?|chairs?|beds?(?! ?(?:sheets?|covers?|bugs?|linen))|tables?|desks?|sofas?|couch|mirrors?|glass|walls?|wall ?paper|ceilings?|closets?|drawers?|shelf|shelves|handles?|knobs?|elevators?|lifts?|hot water|keys?|key ?pads?|key ?cards?|card ?keys?");
  const ENV = "(?:be )?(?:work(?:ing|s)?|flush(?:ing)?|drain(?:ing)?|cold|cool(?:ing)?|hot|warm|heat(?:ing)?|turn(?:ing)?|on|open(?:ing|ed)?|clos(?:e|ing|ed)|shut(?:ting)?|lock(?:ing|ed)?|unlock|connect(?:ing|ed)?|charg(?:e|ing)|stop(?:ping)?|com(?:e|ing)|go(?:ing)?(?: down)?|dry(?:ing)?|spin(?:ning)?|start(?:ing)?|function(?:ing)?|respond(?:ing)?|show(?:ing)?|good)";
  const EBAD = "(?<!(?:no|not|isn'?t|without) )(?:block(?:ed|age)?|clog(?:ged|s)?|plugged up|stuck|jam(?:med)?|brok(?:en|e|ed)|crack(?:ed|s)?|loose|dead|damaged?|torn|overflow(?:ing|ed|s)?|leak(?:ing|s|y)?|drip(?:ping|s)?|error|nois[ey]|blinking|flicker(?:ing|s)?|weak|slow|beep(?:ing|s)?|out of order|burn(?:t|ed)? out|shaking|tripped)";
  const EB = EW(EBAD + "|(?:not|no|never) (?:(?:properly|really|any ?more|very|enough) )?" + ENV + "|(?:ca|does|did|do|is|are|wo|was|could)n'?t " + ENV + "|(?:cannot|can not|could not|does not|do not) " + ENV + "|(?:can'?t|cannot|can not) (?:be )?use|(?:no|low|weak|bad) (?:water )?(?:power|signal|sound|batter(?:y|ies)|picture|channels?|pressure|screen|response)|pressure (?:is )?(?:very |too )?(?:low|weak|bad)|batter(?:y|ies) (?:is |are )?(?:dead|low|empty|out)|(?:black|blue|blank) screen|keeps? (?:running|on|going|flushing|dripping|stopping)|(?:running|flushing) (?:non ?stop|all the time)|(?:fell|fall(?:s|ing|en)?|came|com(?:e|ing)|comes) (?:down|off)|stop(?:ped|s)?(?! by)|too (?:loud|noisy|weak|slow)") + "|(?<![a-z])no\\s*$";
  const EC = EW(EBAD.replace("(?:block(?:ed|age)?|", "(?:blocked|") + "|(?:can'?t|cannot|can not|couldn'?t|could not) (?:be )?(?:open|close|shut|turn (?:on|off)|lock|unlock|flush|connect|use|stop|watch|control)|unable to (?:open|close|turn|lock|flush|use)|no more working|strange noise|loud noise");
  const EM = EW("toilets?(?! ?(?:paper|roll|brush|tissue))|bidet|sinks?|drains?|showers?(?: ?heads?)?|faucets?|air ?-?con(?:ditioner|d)?s?|a/?c|heaters?|heating|boiler|lights?(?! ?(?:blanket|weight|clean))|lamps?|power|electricity|outlets?|door ?locks?|tv|television|remotes?(?: ?controls?)?|wi-?fi|internet|fridges?|refrigerators?|washing ?machines?|washers?|dryers?|styler|microwave|induction|kettle|humidifier|intercom|elevators?|hot water");
  // "light off" = 불이 안 들어옴. 청소를 마치며 껐다는 말("finish light off · aircon off, light off")은 아님
  const ELOFF = new RegExp(EW("(?:lights?|lamps?|bulbs?)(?: (?:is|are|was|went|go|goes|all))* (?:off|out)(?! (?:please|pls))"), "i"), EDONE = /(?<![a-z])(?:finish|done|complete|clean|check ?-?out|turn|switch|close|aircon off|ac off|tv off|power off|all off)/i;
  const EGAP = "[^,.!?\\n;/]{0,", EDEF = new RegExp([
    ET + EGAP + "24}?" + EB, EC + EGAP + "12}?(?:from |in |on )?" + ET,
    EW("(?:power|electricity)(?: (?:is|are|was|went|go|goes|all))* (?:off|out)(?! ?[a-z])"), EW("black ?out"), EW("(?:ceilings?|walls?) (?:is |are |so )?wet|wet (?:ceiling|wall)"),
    // 봐 달라 · 바꿔 달라("에어컨 봐 주세요 · 전구 교체"와 같게)
    EW("(?:please |pls |plz )?(?:check|fix|repair|look at)(?! ?(?:in|out)(?![a-z]))") + " (?:the |this |guest )?" + EM + "(?! ?(?:is |are )?(?:off|on|ok|cleaned|clean)(?![a-z]))", EM + " (?:need(?:s)? (?:to )?)?" + EW("check(?! ?(?:in|out|ed)(?![a-z]))|fix|repair|inspection") , EM + EGAP + "8}" + EW("(?<!no )(?:problems?|trouble|issues?)"), EW("(?:problems?|trouble|issues?|something wrong|wrong) (?:with|in|of)") + " (?:the )?" + EM,
    EW("(?:change|replace|new) (?:the |a )?(?:remote |door ?lock |light )?(?:bulbs?|batter(?:y|ies))"), EW("(?:bulbs?|batter(?:y|ies)) (?:need(?:s)? )?(?:change|replace|replacement)"), EW("(?:remote|door ?lock|key ?pad)(?: ?control)? batter(?:y|ies)|batter(?:y|ies) (?:change|for) (?:the )?(?:remote|door ?lock|key ?pad)"),
    EW("(?:fridge|refrigerator|freezer) (?:is |so |too )*(?:warm|hot)"), EW("(?:shower|water|sink|tap) (?:is |comes? |has )?only (?:cold|warm)"), "(?<!(?<![a-z])(?:no|any|more) )" + EW("rats?|mouse|mice|bees?|wasps?|lizards?") + " (?:in|on|from|inside)(?![a-z])",
    EW("no (?:power|electricity|wi-?fi|internet|heating|hot water|lights?)(?! ?(?:bulbs?|blanket|need|problem|please|pls))"), EW("(?:only|just) cold water(?! ?[0-9])"),
    EW("water (?:(?:is|are|still|always|keeps?|slowly|does|do|can) )*(?:(?:no|not|never) (?:hot|warm|come|coming|stop|stopping|go|going|drain|draining|run|running|flow)|(?:do|does|is|wo|ca)n'?t (?:hot|warm|come|coming|stop|go|going|drain|draining|run)|(?:drop|dropp|dripp|leak|overflow|flow)(?:ing|s|ed)?(?! off)|(?:com|fall|runn)(?:ing|es?|s) (?:down|out|from|through|up)|come (?:down|out|from|up))"),
    EW("(?:low|weak|no|bad) (?:water )?pressure|water pressure (?:is )?(?:very |too |so )?(?:low|weak|bad)"), EW("water") + EGAP + "8}from (?:the )?(?!fridge|refrigerator)" + ET, EW("hot water no(?! need)"),
    "(?<!(?<![a-z])(?:no|any|more) )" + EW("cockroach(?:es)?|roach(?:es)?|(?:bed ?)?bugs?|insects?|mosquito(?:e?s)?|ants|spiders?|centipedes?") + "(?! ?(?:spray|killer|net|repellent|cream))", "(?<!no )" + EW("mou?ld(?:y)?"), EW("(?:strange|loud|weird|big) (?:noise|sound)")
  ].join("|"), "i");
  const EASY = /[a-z]/;
  const isEnDefect = t => { if (!EASY.test(t)) return false; const x = t.replace(/[’`]/g, "'"); return (ELOFF.test(x) && !EDONE.test(x)) || EDEF.test(x) || EDEF.test(x.replace(/\s+(?:please|pls|plz|now|again|today|sir|help)[\s.!~]*$/i, "")); };
  const isDefectOf = t => any(t, DICT.emerg) || any(t, DICT.defect) || isEnDefect(t) || WLEAK.test(t) || WRUN.test(t) || (WDROP.test(t) && (WPLACE.test(t) || WADROP.test(t)));
  const NOKIND = " ?(?:교체|교환|갈이|수거|정리|커버)?(?:는|은|도|를|을)? ?(?:안 ?(?:하고|해도|하셔도|하구|함|갈아도|갈고|바꿔도|바꾸고|버려도)|말고|빼고|제외|필요 ?없|하지 ?(?:말|마|않)|그대로 ?두|괜찮)";
  // 묻는 글("청소 언제 되나요 · 청소 끝났나요 · 수건 언제 와요") = 요청이 아님 → 기록하지 않음. "언제든 · 해 주실 수 있나요 · 가능할까요 · 주세요"는 요청
  const QEND = "(?:나요|까요|가요|는지|는가|은가|은지|어요|해요|돼요|되요|와요|려요|[?？])", ASKWHEN = new RegExp("(?:언제(?!든|라도|나 )|몇 ?시(?!간)|얼마나|(?<![a-z])(?:when|what time)(?![a-z])).*(?:" + QEND + "|(?<![a-z])(?:be|is|will|are)(?![a-z]))", "i"),
    ASKDONE = new RegExp("(?:청소|정비)(?:는|가|이|도)? ?(?:다 ?)?(?:끝났|끝난|됐|되었|된|했|하셨|완료)[가-힣 ]{0,5}(?:나요|까요|가요|는지|건지|[?？])|(?:is|has|was) (?:the |my )?room (?:been )?(?:cleaned|ready)|did .{0,20}clean", "i"), REQW = /부탁|주세요|주십|주실|주시|주면|바랍|원하|원해|해 ?줘|갖다|가져다 ?(?:주|드)|please|(?:can|could|would) (?:you|we|i)/i;
  // "추가 요금 있나요 · 되는지 물어보세요"도 묻는 말 — 부탁 말이 붙어도 요청이 아님(재검수 N13 · N14)
  const ASKFEE = /(?:요금|비용|가격|추가금|유료|무료|얼마)[^,.\n]{0,8}(?:나요|까요|가요|는지|인지|이에요|예요|[?？])/i, ASKASK = /(?:는지|은지|인지|냐고|나고) ?(?:(?:좀|한 ?번) ?)*(?:물어|여쭤|문의|궁금|확인|알려|알 ?수|체크)/i;
  const ASKGIVEN = /(?:드림|완료|했음) ?[?？]|(?:드렸|줬|주셨|넣었|전달 ?(?:했|하셨)|놨|놓았|채웠|받으셨|왔|들어가도 ?(?:되|될|돼))[가-힣]{0,3}(?:나요|까요|가요|는지|은지|[?？])/;   // "수건 갖다드렸나요" = 묻는 말(완료 아님)
  const isAskOnly = t => !any(t, DICT.emerg) && (((ASKWHEN.test(t) || ASKDONE.test(t)) && !REQW.test(t)) || ASKFEE.test(t) || ASKASK.test(t) || ASKGIVEN.test(t) || (/(?:(?:었|았|했|셨|됐|였|갔|왔|있|없|되|시|오|가|주|쓰|드리|맞)나요|[은한인던]가요)[?？.!~\s]*$/.test(t) && !isDefectText(t) && !REQW.test(t) && !/가능|될까|되나|수 ?있/.test(t)));   // "~나요"로 끝나면 묻는 말 — "가능한가요 · 되나요 · 주실 수 있나요"는 부탁
  // 글 전체가 묻는 말인지: 따로 떨어진 요청 마디("수건 있는지 확인해 주시고 생수 2병 주세요"의 생수)가 있으면 아님
  const allAsk = t => { if (!isAskOnly(t)) return false; const L = t.split(CLAUSE).filter(Boolean), q = L.filter(isAskOnly); return !q.length || !L.some(x => !isAskOnly(x) && (new RegExp(ITEMW, "i").test(x) || CLEANW.test(x)) && (REQW.test(x) || ITEMN.test(x) || HASQ.test(x.replace(/[0-9]{3,4}/g, " ")))); };
  // 기록을 만드는 조건(Ops 판단 2026-12-23): 물건 말과 같은 토막에 달라는 말이나 수가 있거나, 호수 + 물건뿐인 짧은 글일 때만. 없으면 「확인 필요」, 직원이 알리는 말(REPORT)이면 기록 없음
  const BACKDONE = /(?:회수|수거|반납)(?:를|을|는)? ?(?:했(?!나|는지|어요 ?\?)|하였|함(?![가-힣])|완료|됐(?!나)|되었|받았|해 ?(?:왔|놨|뒀|놓))|돌려 ?받았|(?:회수|수거)[\s.!~]*$/;
  const WANT = /부탁|주세|주셔|주십|주실|주시|주면|줘(?!서)|줬으면|좋겠|주라|충분(?:하지|치) ?않|달라|달래|달랍|드려 ?(?:주|달)|바랍|바라|원하|원해|필요|부족|모자|요청|추가|교체|교환|바꿔|갈아|리필|보충|불출|갖다|가져다|가져와|올려(?! ?(?:놨|뒀|둠|놓))|보내|갖고 ?와|가지고 ?와|들고 ?와|쓰신|쓰시겠|덮으신|덮으시|받고 ?싶|깔아|넣어 ?(?:주|달)|채워|챙겨 ?(?:주|달)|빌려|없대|없다|없어|없습|없음|없는|없네|없으|없고|(?:안|못) ?(?:왔|받|주|줬|갖)|떨어(?:졌|져|짐|진)|다 ?(?:썼|쓰셨|쓰신|마셨|드셨|씀)|(?:거|것|걸)(?:로|으로)? ?(?:하나|둘|셋|[0-9]+)(?![가-힣]{2})|더|또|한 ?번|있을까|있나|있어요 ?[?]|될까|되나|가능|수거|회수|가져 ?가|내놨|찾으|찾아|급|어디|언제|please|pls|plz|need|want|bring|send|give|get|more|lots|many|extra|another|additional|some|request|ask|no |not? |out of|can |could |refill|replace|change|collect/i;
  const REPORT = /(?:가지고|갖고|들고|챙겨서?) ?(?:(?:지금|바로|곧|금방) ?)*(?:올라|내려|가(?!져)|갑|갈|이동)|(?:올라|내려|들어|가지러|갖다 ?주러|가져다 ?주러) ?(?:갑니다|갈게|가요|가겠|가는 ?중|간다)|(?:갑|왔습|갔습|했습|뺐습|놓았습|받았습|회수했|정리했|치웠|확인했|챙겼|준비했|세팅했)(?:니다)?|(?:하|치우|정리하|준비하|세는|채우)는 ?중|겠습니다|할게요|갈게요/;
  function unasked(t, its, rooms) {   // "" = 달라는 글 · "report" = 알리는 말 · "check" = 달라는 말인지 모름
    const t1 = t.replace(new RegExp("(?<![0-9])(?:" + (rooms.join("|") || "-") + ")(?![0-9])\\s*호?", "g"), m => " ".repeat(m.length)); let rep = false, unk = false, want = false;
    const L = t1.split(CLAUSE).filter(x => x && x.trim()), II = new RegExp(ITEMW, "i"), hit = L.filter(x => II.test(x)); if (!hit.length || its.some(x => x.unit === "세트")) return "";
    let at = 0; const pos = new Map(); L.forEach(x => { const i = t1.indexOf(x, at); pos.set(x, [i, i + x.length]); at = i + x.length; });
    hit.forEach(x => {
      if (/(?:갖다|가져다|올려|채워|넣어|전달해?) ?(?:드리겠|드릴게|놓겠|놓을게)|(?:해 ?드리|갈아 ?드리|바꿔 ?드리|채워 ?드리|드리)고 ?(?:왔|나왔|내려왔)|(?:지금|곧|바로|이따) ?가져 ?(?:가요|갑니다|갈게)|사용(?:하셨|했)(?:습니다|어요)/.test(x) || (/(?:마쳤|완료|끝냈|끝났|확인|이상 ?무|찾았|(?<!못 ?)받으셨|끝)(?:습니다|어요|했습니다|했어요|함|요)?[\s.!~]*$/.test(x) && !/부탁|주세|요청|달/.test(x))) { rep = true; return; }
      if (/(?:드리|하)고$/.test(x.trim()) && /^\s*(?:왔|나왔|내려왔)/.test(L[L.indexOf(x) + 1] || "")) { rep = true; return; }   // "이불 교체해드리고 왔습니다"
      if (WANT.test(x)) { want = true; return; }
      if (REPORT.test(x)) { rep = true; return; }
      { const [a, b] = pos.get(x); if (its.some(i => i.tok && i.at >= a && i.at < b)) { want = true; return; } }
      const n = L.indexOf(x) + 1, y = x.replace(new RegExp(ITEMW, "gi"), " ").replace(/[0-9]+ ?시(?: ?[0-9]+ ?분)?(?:까지|에|쯤|전)?/g, " ").replace(SIZE, " ").replace(/(?<![a-z])(?:main|new|annex|building)(?![a-z])/g, " ").replace(/본관|신관|(?<![가-힣])(?:이?랑|하고|와|과|및|도|만|을|를|은|는|이|가|좀(?:요|여)?|요|이?요|여|이여|문고리|문 ?앞|문앞에?|벨|노크|새|새로|큰|작은|흰|차가운|시원한|따뜻한|지금|빨리|바로|오늘|손님|고객님?|객실|방|호|교체|네|넵|본인|본|신)(?![가-힣])/g, " ").replace(/[^가-힣a-z]/g, "");
      if (y.length <= 1 || (L[n] && WANT.test(L[n]) && !II.test(L[n]) && !lnounRest(L[n]))) return;
      unk = true;
    });
    return rep && !want ? "report" : unk ? "check" : "";
  }
  const lnounRest = x => x.split(/[^가-힣]+/).some(lnoun);
  const CLGOING = /(?:청소|정비)(?:를|는|은|도)? ?(?:(?:지금|이제|곧|바로|먼저) ?)*(?:하러 ?(?:가|갑|왔)|들어(?:갑|갈게|가요|가겠|왔)|시작(?:합|했|할게|하겠|함(?![가-힣]))|(?:진행 ?)?중(?:입|이에|이라|이에요|임|이요)|하고 ?있|할게|하겠)/;   // "청소 들어갑니다" = 직원이 알리는 말
  const DELAY = /(?:청소|정비)[^,.\n]{0,12}(?:연기(?!가| ?나)|미뤄|미루|늦춰|늦추|나중에)|(?:늦게|나중에)[^,.\n]{0,6}(?:청소|정비)/;   // "청소 연기해 달래요" = 언제인지 모름 → 확인 필요
  const CLDONEONLY = /(?:청소|정비)(?:는|은|도|를)? ?(?:(?:다|이미|방금) ?)*(?:끝냈|끝났|했)(?:어요|습니다|음|슴다|네요)[\s.!~]*$/;   // "청소 다 했어요" = 알리는 말(요청 아님)
  // 청소가 늦음 · 오래 걸림 · 밀림 · 아직 안 끝남 · 하고 있음 = 직원이 상태를 알리는 말(2026-12-28 대표가 본 "1111호 청소 오래걸려요" — 청소 요청으로 잘못 읽던 것). "늦어도 3시까지"는 부탁
  const CLSLOW = new RegExp("(?:청소|정비)(?:가|는|은|이|도|를)? ?(?:시간(?:이|은|도)? ?)?(?:(?:지금|아직도?|좀|조금|많이|너무|계속|자꾸|생각보다|더|다) ?)*(?:오래 ?걸|(?:시간 ?)?걸(?:려|리|릴)|늦(?:어(?!도)|네|습|을|었|음)|밀(?:려|렸|리|림|린)|지연|안 ?(?:끝|마)|덜 ?(?:끝|됐|되)|(?:하|진행하)고 ?있|하는 ?중|진행 ?중)|(?:아직|지금)도? ?(?:청소|정비) ?(?:하고 ?있|하는 ?중|중)"
    + "|(?:clean(?:ing)?|housekeeping|make ?up)(?: ?(?:is|are|will be|still|a bit|a little|running|taking|going|too|so|very))* ?(?:late|long(?:er)?|delayed|behind|slow|in progress|not (?:yet )?(?:done|finished))(?![a-z])|(?:still|now) cleaning", "i");
  const NOTDONECL = /(?:청소|정비)(?:를|은|는|도|가)? ?(?:(?:아직|오늘은?) ?)*못 ?(?:했|하였|함|해 ?드|들어)/;   // "방해금지라 청소 못 했어요" = 알리는 말(재검수 N9)
  const ROOM_ONLY = /^\s*(?:본관|신관|본|신|main|new|annex)?\s*-?\s*[0-9]{3,4}\s*호?\s*(?:입니다|이에요|예요|요)?[\s.!~]*$/i;
  const TASK_IDS = ["trash", "swap", "collect"];   // 수량이 아니라 할 일(OPS.Desk.TASKS)
  const KNUM = { "하나": 1, "한": 1, "둘": 2, "두": 2, "셋": 3, "세": 3, "넷": 4, "네": 4, "다섯": 5, "여섯": 6, "일곱": 7, "여덟": 8, "아홉": 9, "열": 10,
                 one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  // ---- 품목 수량(2026-12-22 고침: 예전에는 두 자리까지만 읽고 못 읽으면 조용히 1 — "생수 100병"이 1병으로 기록됨) ----
  // 불출 수 상한은 여기 한 곳(원칙 4): QMAX = 글만 보고 바로 기록하는 가장 큰 수, QCAP = 사람이 1번 확인하면 기록하는 가장 큰 수(대표 결정 465 = 가)
  //   QCAP을 쓰는 곳: web/chat-data.js · js/desk.js(불출 저장 · 입력 칸) · chat-ai-core는 QMAX. 서버 = DB 규칙 0097 chat_parse_one(999) — 바꾸면 같이
  const QMAX = 99, QCAP = 999;
  const QUNIT = "(?:개(?!월)|병|장|롤(?!\\s*휴지)|세트|셋트|박스|통(?!화)|매(?![가-힣]*(?:트|일))|팩|묶음|ea(?![a-z])|pcs|bottles?|rolls?|pieces?|sheets?|sets?(?![a-z]))";
  const KT = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 };
  const KO1 = Object.keys(KNUM).filter(k => /[가-힣]/.test(k) && k !== "열").sort((a, b) => b.length - a.length).join("|"), EN1 = Object.keys(KNUM).filter(k => /[a-z]/.test(k)).join("|");
  const KEND = "(?=\\s*" + QUNIT + "|(?:만|씩|도|더)?(?:이?요)?(?![가-힣a-z])|$)";   // 한글 수 뒤 = 단위 · 띄어쓰기 · 끝("세병" · "세 병")
  // 수처럼 보이는 것 하나하나(앞의 꼴이 먼저). v(m) = 수 | null(숫자 같은데 못 읽음) | undefined(수량이 아님 — 시각 · 층 · 값 · 날짜)
  const QT = [
    ["[0-9]+(?:\\.[0-9]+)?\\s*(?:~|-|–)\\s*[0-9]+\\s*" + QUNIT, () => null],   // "2~3병"
    ["[0-9]+\\.[0-9]+\\s*" + QUNIT, () => null],
    ["[0-9]+\\s*\\+\\s*[0-9]+(?=\\s*(?:" + QUNIT + "|[^0-9]|$))", () => null], ["(?:한두|두어|두세|서너|너댓|네댓|네다섯|대여섯|예닐곱)(?=\\s*" + QUNIT + ")", () => null], ["석(?=\\s*장)", () => 3], ["넉(?=\\s*장)", () => 4],
    ["(?:몇|여러|수십|수백|수천)(?=\\s*" + QUNIT + ")", () => null],
    ["(?:(?:a|" + EN1 + ")\\s+)?(?:hundreds?|thousands?|dozens?|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|several)(?![a-z])", () => null],
    ["(?:[0-9]*[일이삼사오육칠팔구]?[십백천만])+[0-9일이삼사오육칠팔구]?" + KEND, m => /^[십백천만]$/.test(m) ? undefined : stockNum(m)],
    ["[일이삼사오육칠팔구](?=\\s*(?:병|장|롤|박스|통|개(?!월)|세트))", m => KD[m]],
    ["(?:" + Object.keys(KT).join("|") + ")(?:" + KO1 + ")?" + KEND, m => { const k = Object.keys(KT).find(x => m.startsWith(x)); return KT[k] + (KNUM[m.slice(k.length)] || 0); }],
    ["(?:" + KO1 + ")" + KEND, m => KNUM[m]],
    ["(?:" + EN1 + ")(?![a-z])", m => KNUM[m]],
    ["(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?![0-9])", m => +m.replace(/,/g, "")]
  ].map(x => [new RegExp(x[0], "iy"), x[1]]);
  // 바로 뒤가 이것이면 수량이 아님(시각 · 층 · 값 · 날짜 · 번호). "시트 · 시계 · 분실 · 호텔"은 낱말이라 빼 줌
  const NOTQ = /^(?:\s?개월|\s?시(?!트|계|설|작)|분(?!실)|호(?!텔)|층|원|%|일(?!회)|월|년|박|[.:/][0-9]|\s*[~\-–]\s*[0-9]|\s?(?:am|pm)(?![a-z]))/i;
  const SIZE = /[0-9]+(?:\.[0-9]+)?\s*(?:(?:ml|l|cc|kg|g|oz|cm)(?![a-z])|리터|인치|미리)(?:짜리)?/gi;   // "500ml 생수 2병"의 500은 크기
  // ends = 품목 낱말이 끝나는 자리("생수백병"처럼 붙여 쓴 한글 수는 품목 바로 뒤일 때만)
  function qtyTokens(t, rooms, ends) {
    const L = [];
    for (let i = 0; i < t.length; i++) {
      const pv = t[i - 1] || "", dig = /[0-9]/.test(t[i]);
      if (dig ? /[0-9]/.test(pv) || /[0-9][.,:/\-–~]$/.test(t.slice(0, i)) : !/[가-힣a-z]/.test(t[i]) || (/[0-9가-힣a-z]/.test(pv) && !ends.includes(i))) continue;
      for (const [re, val] of QT) {
        re.lastIndex = i; const m = re.exec(t); if (!m) continue;
        const end0 = i + m[0].length, u = new RegExp("^\\s*(" + QUNIT + ")", "i").exec(t.slice(end0));
        let n = val(m[0]);
        if (n === undefined && u) n = stockNum(m[0]);   // "백 병" · "천 장" — 혼자 쓴 "천" · "만"은 단위가 있을 때만 수
        const room = rooms.includes(m[0]) && (!u || m[0] === rooms[0]);   // 둘째부터 단위가 붙은 수("1317 205 bottles water")는 호수로 넘기지 않고 큰 수로 봄 → 확인 필요
        const end = u ? end0 + u[0].length : end0;
        if (n !== undefined && !room && !(dig && !u && NOTQ.test(t.slice(end0)))) L.push({ at: i, end, n, unit: u ? u[1] : "", raw: t.slice(i, end).trim(), used: false });
        i = end - 1; break;
      }
    }
    return L;
  }
  // 품목(at · end · pat이 있는 것)마다 수를 붙임: 바로 뒤("생수 3병" · "water x3") 또는 바로 앞("3병 생수" · "3 water"). 글이 수로 시작하면 앞의 수가 먼저("3장 수건 2병 생수")
  //   수가 없으면 1. 다만 단위까지 쓴 수가 어느 품목에도 안 붙고 남았으면("생수 차가운 걸로 100병") 1로 짐작하지 않고 못 읽음(n null)
  const JA = /^\s*(?:(?:을|를|은|는|도|만|좀|총|약)(?![가-힣]))?\s*(?:(?:조금 ?|좀 ?)?(?:더|또|추가(?:로)?|요청)(?![가-힣]))?\s*(?:(?:각각|각자|각 ?방에?|방마다|방 ?당|새 ?거(?:로)?|새 ?것(?:으로)?|새로)(?![가-힣])|each(?![a-z]))?[\s:=(]*(?:[x×*]\s*)?$/, JB = /^\s*(?:(?:of|짜리|의|(?:more|extra|additional)(?![a-z]))\s*)?(?:[x×*]\s*)?$/;
  function setQty(t, its, rooms, taken) {
    const occ = its.map(x => { const L = [], re = new RegExp(x.pat, "gi"); let m; while ((m = re.exec(t))) { if (!m[0].length) { re.lastIndex++; continue; } const e = m.index + m[0].length; if (!taken.some(([a, b]) => m.index < b && e > a && !(m.index >= x.at && e <= x.end)) || m.index === x.at) L.push([m.index, e]); } return L; });
    t = t.replace(SIZE, m => " ".repeat(m.length));   // 자리는 그대로
    const toks = qtyTokens(t, rooms, [].concat(...occ).map(o => o[1])).filter(k => !taken.some(([a, b]) => k.at < b && k.end > a));
    const after = o => toks.find(k => !k.used && k.at >= o[1] && JA.test(t.slice(o[1], k.at))), before = o => toks.slice().reverse().find(k => !k.used && k.end <= o[0] && JB.test(t.slice(k.end, o[0])));
    const order = its.map((x, i) => i).sort((a, b) => its[a].at - its[b].at);
    const o0 = order.length ? occ[order[0]][0] : null, b0 = o0 && before(o0), lead = b0 && !(b0.n > QMAX && !b0.unit && after(o0));   // "내선 5000 생수 2"의 5000은 수량이 아님
    for (const f of lead ? [before, after] : [after, before]) order.forEach(i => {
      if (its[i].tok) return;
      for (const o of occ[i]) { const k = f(o); if (k) { k.used = true; its[i].tok = k; return; } }
    });
    const left = toks.find(k => !k.used && k.unit);
    its.forEach(x => { const k = x.tok || (left ? { n: null, unit: "", raw: left.raw } : null); x.qty = k && k.n ? k.n : 1; x.unit = k ? k.unit : ""; if (k && !k.n) x.bad = { id: x.id, n: null, unit: "", raw: k.raw }; });
  }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const any = (t, L) => L.some(p => new RegExp(p, "i").test(t));
  const lower = s => String(s || "").toLowerCase();

  // ---- 물건 거절(2026-12-23 재검수 A3): "생수 필요없대요" · "수건 2장 그만 주세요" · "생수랑 수건은 괜찮대요" · "생수 말고 수건 2장" · "no need water" ----
  //   거절한 물건 말을 같은 길이의 빈칸으로 지우고 나머지를 읽는다 → { t, n(거절 수), swap("말고 · 빼고 · 대신"이 있음), unsure(어디까지 거절인지 모름) }
  //   받지 못했다는 말("수건 안 주셨대요" · "수건이 없대요")은 거절이 아니라 요청이라 건드리지 않는다
  const ITEMW = "(?:" + [].concat(...Object.keys(DICT.items).map(k => DICT.items[k]), DICT.towelFallback, DICT.stockItems.pc, DICT.stockItems.dc).sort((a, b) => b.length - a.length).join("|") + ")";
  const WITHTR = new RegExp("(?:" + ITEMW + ")(?:이?랑|하고|과|와|도|,)? ?(?:쓰레기(?! ?봉투)|분리 ?수거)|(?:쓰레기|분리 ?수거)(?:이?랑|하고|와|도|,) ?" + ITEMW, "i");
  const RETRIEVE = new RegExp("(?!수건|타월|바스|페이스|큰|작은|쓰레기)" + ITEMW + "(?:\\s*(?:[0-9]{1,3}|한|두|세|네)\\s*(?:장|개|매|병))?(?:을|를|은|도|좀|만)? ?(?:(?:좀|다|모두|전부) ?)*(?:회수|수거|걷어|가져 ?가 ?(?:주|달))", "i");
  const OUTSIDE = new RegExp(ITEMW + "[^,.\\n]{0,10}(?:내놨|내놓|내다 ?놨|내어 ?놨)", "i");
  const SWAP = "말고|말구|아니고|아니라|빼고|제외|대신(?! ?(?:전달|갖다|가져다|넣|했|드렸|제가|내가))";
  const REFUSE = "필요 ?(?:가 ?|는 ?|도 ?)?(?:없(?!이 ?(?:계속|자꾸|그냥))|x(?![a-z])|no(?![a-z]))|없이(?! ?(?:계속|자꾸|그냥))|필요 ?(?:하지|하진|치) ?않|안 ?필요|그만(?!큼|한|두)|" + NOTHX + "|안 ?(?:부족|모자라|모자람)|(?:부족하|모자라)지(?:는|도)? ?않|충분(?:하(?!지|게|진)|해|합|함|히 ?있)|넉넉(?:하(?!지|게|진)|해|합|함|히 ?있)|(?:아직 ?)?많(?:대|다고|다 ?하|이 ?있|아요|습)|됐(?:대|다고|다 ?하|다시|고(?! ?싶))|사양|거절|거부|싫|생략|패스|빼 ?(?:주|달|도|셔)"
    + "|안 ?(?:쓰(?:신|셔|시|겠)|쓴|받(?:으|겠|는|아도)|원하|(?:갖다 ?|가져다 ?|넣어 ?|채워 ?|해 ?)?(?:주셔도|줘도|드려도)|하셔도|해도|바꾸|바꿔도|갈아도|넣으셔도|넣어도|채우|두셔도)"
    + "|(?:넣|주|드리|두|놓|보내|올리|채우|바꾸|갈|가져오|하)지 ?(?:는 ?)?(?:마|말|않아도)|(?:is |are )?not (?:needed|necessary|required)|(?:is |are )?no need";
  const RQTY = "(?:\\s*(?:[x×*] ?)?[0-9]{1,4}(?![0-9:~]|\\s*시)\\s*(?:" + QUNIT + ")?|\\s*(?:" + KO1 + ")\\s*" + QUNIT + ")?";
  const RPOST = new RegExp(ITEMW + RQTY + "(?: ?(?:교체|추가|리필|보충|불출))?\\s*(은|는|이|가|을|를|도|만)?\\s*(?:다 |모두 |둘 ?다 |전부 )?(?:[0-9]{3,4} ?호?(?:는|은)? ?)?(?:(?:더 ?이상|더는|더|이제|이젠|굳이|지금은?|오늘은?|따로|추가로?|아예) ?)*(?:(" + SWAP + ")|" + REFUSE + ")[가-힣]*(?: ?(?:주[세셔시]|달라|돼|됩|된|되|하세|하셔|해 ?주|않)[가-힣]*)*", "gi");
  const RPRE = new RegExp("(?<![a-z])(?:no more|no need(?: for| of)?|(?:do not|don'?t|does not|doesn'?t) (?:need|want|bring)|without|(instead of)|no(?=\\s+" + ITEMW + " ?(?:needed|need|necessary|required)(?![a-z])))\\s+(?:any |more |the |extra |[0-9]{1,2} )*" + ITEMW + "(?: ?(?:needed|need|necessary|required)(?![a-z]))?(?: ?please)?", "gi");
  const RJOIN = new RegExp(ITEMW + "\\s?(?:이?랑|하고|와|과|및|and|·|&|\\+)?\\s?$", "i");   // "생수랑 수건 필요없대요"의 생수 — 앞으로 하나씩 넓힘(반복 정규식은 긴 글에서 느려짐)
  const RNEXT = new RegExp("^\\s?(?:,|and|or|&)\\s?(?:any |more |the |extra )?" + ITEMW, "i");   // "don't need water and towels"의 towels
  const RASK = new RegExp("[요고]\\s|주(?:시고|세요|고)|부탁|갖다|가져다|please|[0-9]\\s*" + QUNIT + "?\\s*[,.\\n]");
  const NOTGIVEN = /(?:안|못) ?(?:갖다|가져다|넣어|채워) ?(?:줬|주셨|준)/;   // "안 갖다 줬대요" = 아직 못 받음 → 완료가 아니라 요청
  function blankRefuse(t0) {
    const spans = [], add = (re, pre) => { re.lastIndex = 0; let m; while ((m = re.exec(t0))) { if (!m[0].length) { re.lastIndex++; continue; } if (!spans.some(x => m.index < x.end && m.index + m[0].length > x.at)) spans.push({ at: m.index, end: m.index + m[0].length, topic: !pre && /^[은는]$/.test(m[1] || ""), swap: !!(pre ? m[1] : m[2]), pre: !!pre }); } };
    add(RPOST); add(RPRE, true);
    spans.forEach(x => { if (x.pre) { for (let i = 0, m; !x.swap && i < 12 && (m = RNEXT.exec(t0.slice(x.end, x.end + 40))); i++) x.end += m[0].length; return; } for (let i = 0, m; i < 12 && (m = RJOIN.exec(t0.slice(Math.max(0, x.at - 24), x.at))); i++) x.at -= m[0].length; });
    if (!spans.length) return { t: t0, n: 0, swap: false, unsure: false };
    let t = t0; spans.forEach(x => { t = t.slice(0, x.at) + " ".repeat(x.end - x.at) + t.slice(x.end); });
    const has = x => new RegExp(ITEMW, "i").test(x);
    // 앞에 다른 물건이 나란히 있으면("생수 2병 수건 필요없대요") 그것까지 거절인지 모름 → 확인 필요. "수건은" · "…주시고"처럼 갈라 말했으면 분명함
    const unsure = spans.some(x => { const pre = t.slice(0, x.at); if (!has(pre) || (x.swap && (x.pre || has(t.slice(x.end))))) return false; return !(RASK.test(pre) || (x.topic && (/[0-9]/.test(pre.replace(/[0-9]{3,4}/g, "")) || !/,\s*$/.test(pre)))); });
    return { t, n: spans.length, swap: spans.some(x => x.swap), unsure };
  }
  // 물건 말 뒤에 남은 거절 말("수건 2장 문 앞에 둘 필요 없대요") = 무엇을 거절하는지 모름 → 확인 필요
  const LEFTREF = /필요 ?(?:가 ?|는 ?)?없(?!이)|필요 ?하지 ?않|안 ?필요|거절|거부|사양|그만 ?(?:주|넣)|no need|don'?t need/i;
  // "안 넣었어요 · 못 드렸어요" = 한 일이 아님(331의 반대)
  const NOTDONE = /(?:안|못) ?(?:넣(?!어 ?(?:줬|주셨|준))|남겼|드렸|드림|걸|채웠|채워 ?(?:드|놨|뒀)|(?:갖|가져)다 ?(?:드|놨|뒀)|전달|놓고|두고|놔)/;

  // 호수: 3~4자리 숫자 중 객실 목록에 있는 것(앞뒤 숫자 · 쉼표 · 점 · 쌍점 아님, 뒤에 단위 아님). 서버 0074 chat_rooms와 같은 규칙
  function roomHits(text, roomIds) {   // 나온 자리마다 { no, at, end }
    const re = new RegExp("(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9]|[,.:][0-9])(?!\\s*" + DICT.notRoomAfter + ")", "g");   // 뒤 쉼표 · 점은 숫자가 이어질 때만 막음("1,203" · "12.50") — "1203, 1507"은 호수(결정 350)
    const L = [], ids = roomIds || [], ok = no => !ids.length || ids.some(id => String(id).split("-").slice(1).join("-") === no); let m;
    while ((m = re.exec(text))) { const end = m.index + m[0].length; if (ok(m[1])) L.push({ no: m[1], at: end - m[1].length, end }); }
    return L;
  }
  function findRooms(text, roomIds) {
    const ids = roomIds || [];
    return [...new Set(roomHits(text, ids).map(o => o.no))].map(n => ({ no: n, ids: ids.filter(id => String(id).split("-").slice(1).join("-") === n) }));
  }
  // 글에 쓴 동: 호수(no) 바로 앞에서 가장 가까운 동 낱말 → 없으면 글 전체에 한 동만 나오면 그 동 → 없으면 ""
  function textBld(t, no) {
    const hits = [];
    Object.keys(DICT.bld).forEach(b => DICT.bld[b].forEach(p => { const re = new RegExp(p, "gi"); let m; while ((m = re.exec(t))) { hits.push([m.index, b]); if (!m[0].length) re.lastIndex++; } }));
    if (!hits.length) return "";
    const at = no ? t.search(new RegExp("(?<![0-9])" + no + "(?![0-9])")) : -1;
    const before = at >= 0 ? hits.filter(h => h[0] < at).sort((a, b) => b[0] - a[0]) : [];
    if (before.length) return before[0][1];
    const kinds = [...new Set(hits.map(h => h[1]))];
    return kinds.length === 1 ? kinds[0] : "";
  }
  // 시각(결정 326 + 2026-12-23 재검수 A4): "11~15" · "11:00~18:00" · "11시부터 15시까지" · "오후 2~4시" = 둘 다 · "15~" · "15시부터" · "3시 이후" · "after 3pm" = from만
  //   시각 하나("14:00" · "오후 2시" · "2시 반에") = from만(결정 326 "15~"와 같은 방식) · "15시 전까지" · "3시까지" · "by 3pm" = to만
  //   돌려줌 { from, to, pm(1~7시를 오후로 봄 — 오전 · 오후를 안 썼을 때만), k: "range"|"from"|"to"|"at" } | { bad:true }(시각 말은 있는데 못 읽음 · 둘 이상) | null(시각 말 없음)
  const TAP = "오전|오후|아침|낮|저녁|밤";
  const TTOK = new RegExp("(?:(" + TAP + ")에?\\s*)?(?<![0-9.,:/~\\-–]|월\\s?)([0-9]{1,2})(?![0-9]|[.,/][0-9]|\\s*(?:/|월|일(?!찍)|층|명|인|박|실|번|원|%|회|분|시간|" + QUNIT + "))(?::([0-9]{2})(?![0-9])|\\s*시(?:\\s*(반|[0-9]{1,2}(?=\\s*분)|[0-9]{2}(?![0-9]|\\s*" + QUNIT + ")))?(?:\\s*분)?)?(?:\\s*(am|pm)(?![a-z]))?", "gi");
  const TTOK2 = new RegExp(TTOK.source.replace("(?<![0-9.,:/~\\-–]|월\\s?)", ""), "iy");   // 범위의 뒤쪽 시각("11~15"의 15)
  const TVAGUE = /오전|오후|아침|저녁|밤에|점심|정오|이따|나중|[0-9]+ ?(?:시간|분) ?(?:뒤|후|있다|내|이내|안)|(?:한|두|세|네) ?시(?:간 ?(?:뒤|후|있다)|에|쯤|부터|까지|반| )|[0-9]{1,2} ?시(?!간)|[0-9]\s*~|~\s*[0-9]|[0-9]:[0-9]|[0-9] ?[ap]m(?![a-z])|morning|afternoon|evening|(?<![a-z])noon|later/i;
  const NORET = "20:00";   // "복귀 모름" 저장 끝 시각 — js/svc.js NORET_TO와 같은 값
  function cleanTime(t0) {
    const t = lower(t0).replace(new RegExp("[0-9]+\\s*[~\\-–]\\s*[0-9]+\\s*" + QUNIT, "gi"), m => " ".repeat(m.length));   // "생수 2~3병"은 시각이 아님
    const tok = m => { const ap = m[1] || m[5] || "", h = +m[2], mi = m[4] === "반" ? 30 : +(m[3] || m[4] || 0); return { at: m.index, end: m.index + m[0].length, h, mi, ap: !ap ? "" : /오전|아침|am/.test(ap) ? "a" : ap === "낮" && h >= 10 ? "a" : "p", mark: m[0].length > m[2].length }; };
    const val = (x, ap) => { let h = x.h, pm = false; if (h > 24 || x.mi > 59) return null; if (ap === "a") { if (h === 12 && x.ap === "a" && !/낮/.test(t)) h = 0; } else if (ap === "p") { if (h < 12) h += 12; } else if (h >= 1 && h <= 7) { h += 12; pm = true; } return { v: String(h).padStart(2, "0") + ":" + String(x.mi).padStart(2, "0"), pm }; };
    const L = []; let m; TTOK.lastIndex = 0;
    while ((m = TTOK.exec(t))) {
      const a = tok(m), rest = t.slice(a.end), bef = t.slice(0, a.at);
      const c = /^\s*(?:쯤|경)?\s*(?:~|-|–|부터|에서|to(?![a-z]))\s*/.exec(rest);
      if (c) { TTOK2.lastIndex = a.end + c[0].length; const n = TTOK2.exec(t);
        if (n) { const b = tok(n); TTOK.lastIndex = b.end;
          let x = val(a, a.ap), y = val(b, b.ap || (a.ap === "p" ? "p" : "")); if (x && !a.ap && b.ap === "p" && a.h + 12 < +(y ? y.v.slice(0, 2) : 0) + (y && y.v.slice(3) > "00" ? 1 : 0) && a.h < 12) x = val(a, "p");
          L.push(x && y && y.v > x.v ? { k: "range", from: x.v, to: y.v, pm: x.pm || y.pm } : { bad: true }); continue; } }
      const x = val(a, a.ap), k = /^\s*(?:쯤|경|정도)?\s*(?:이전|전(?!체)|까지|안으로|안에|내로|복귀|돌아오|들어오)/.test(rest) || /(?:by|before|until|till|복귀는?)\s*$/.test(bef) ? "to"
        : /^\s*(?:쯤|경|정도)?\s*(?:~(?!\s*[0-9])|부터|이후|넘어|지나|after)/.test(rest) || /(?:after|from|since)\s*$/.test(bef) ? "from" : a.mark ? "at" : "";
      if (!k) continue;
      if (k === "at" && (/^\s*(?:에|쯤|경)?\s*(?:체크|입실|퇴실|레이트|얼리|도착|check|c\/)/.test(rest) || /(?:체크 ?인|체크 ?아웃|입실|퇴실|레이트|도착|check ?(?:in|out))\s*(?:은|는|이|가|시간)?\s*$/.test(bef))) { L.push({ bad: true }); continue; }   // "3시 입실이라 청소"의 3시는 청소 시각이 아닐 수 있음
      L.push(x ? { k, from: k === "to" ? "" : x.v, to: k === "to" ? x.v : "", pm: x.pm } : { bad: true });
    }
    if (!L.length) return TVAGUE.test(t) ? { bad: true } : null;
    if (L.some(x => x.bad)) return { bad: true };
    if (L.length === 1) return L[0];
    const f = L.find(x => x.k === "from" || x.k === "at"), e = L.find(x => x.k === "to");
    return L.length === 2 && f && e && e.to > f.from ? { k: "range", from: f.from, to: e.to, pm: f.pm || e.pm } : { bad: true };
  }
  // 오늘은 이미 지난 청소 시간인지(재검수 A11). now = "HH:MM"(한국). from만 = 복귀 모름(~20:00). 시간 없는 요청 · 수건만 · 청소 안 함은 보지 않음
  const cleanPast = (p, now) => { const end = !p || p.only || !now ? "" : p.to || (p.from ? NORET : ""); return !!end && end <= now; };
  // 오늘이 아닌 날을 쓴 글인지(결정 326 "오늘 날짜만" · 2026-12-23 PR 3). today = "YYYY-MM-DD"(모르면 날짜를 쓴 글은 모두 오늘이 아닌 것으로)
  //   "내일 · 모레"(DICT.clean.notToday)는 늘 다른 날. 날짜 · 요일은 오늘과 같으면 괜찮고, "24일 퇴실 · 24일까지 연박"의 날짜와 "오늘"을 함께 쓴 글은 봐 줌
  const WD = "일월화수목금토", WDE = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], MOE = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
  const NOWW = /오늘|지금|금일|today|tonight|right now/i;
  const DCTX = "(?!\\s*(?:에|날|자)?\\s*(?:퇴실|체크|입실|c\\/|check|까지 ?(?:연박|투숙|숙박|계시|있|묵|연장)))";
  // 이름으로 부르는 날(2026-12-23): 날짜가 정해진 것만 [이름, 월, 일], 음력 명절은 날짜를 몰라 늘 확인 필요. "크리스마스 장식"처럼 물건은 아님
  const NDAY = [["크리스마스 ?이브|성탄 ?전야|christmas ?eve|x-?mas ?eve", 12, 24], ["크리스마스(?! ?이브)|성탄절|christmas(?! ?eve)|x-?mas(?! ?eve)", 12, 25], ["신정|새해 ?첫 ?날|new year'?s day", 1, 1], ["new year'?s eve", 12, 31],
    ["삼일절|3\\.1절", 3, 1], ["어린이날", 5, 5], ["현충일", 6, 6], ["광복절", 8, 15], ["개천절", 10, 3], ["한글날", 10, 9], ["설날|구정|추석|한가위", 0, 0]];
  const NTHING = "(?!\\s*(?:장식|트리|선물|카드|파티|케이크|tree|gift|card|party|decor))";
  function otherDay(text, today) {
    const t = lower(text), T = /^\d{4}-\d{2}-\d{2}$/.test(today || "") ? today.split("-").map(Number) : null;
    if (any(t, DICT.clean.notToday)) return true;
    if (NOWW.test(t)) return false;
    const each = (src, f) => { const re = new RegExp(src, "gi"); let m; while ((m = re.exec(t))) if (f(m)) return true; return false; };
    const no = (mo, d) => mo <= 12 && mo >= 1 && d >= 1 && d <= 31 && !(T && T[1] === mo && T[2] === d);
    if (NDAY.some(([p, mo, d]) => each("(?:" + p + ")" + NTHING + DCTX, () => !(T && T[1] === mo && T[2] === d)))) return true;
    return each("(?<![0-9./:~\\-])([0-9]{1,2})\\s?/\\s?([0-9]{1,2})(?![0-9/])\\s*일?" + DCTX, m => no(+m[1], +m[2]))
      || each("(?<![0-9./:~\\-])([0-9]{1,2})\\.([0-9]{2})(?![0-9.])(?!\\s*[~\\-–])\\s*일?" + DCTX, m => no(+m[1], +m[2]))
      || each("(?<![0-9])([0-9]{1,2})\\s?월\\s?([0-9]{1,2})\\s?일" + DCTX, m => no(+m[1], +m[2]))
      || each("(?<![0-9]|월\\s?|[/.])([0-9]{1,2})\\s?일(?!\\s*(?:째|차|마다|간|동안|연박|정도|에 ?한|치|찍))" + DCTX, m => +m[1] >= 1 && +m[1] <= 31 && !(T && T[2] === +m[1]))
      || each("(?<![a-z])(" + MOE + ")[a-z]*\\.? ?([0-9]{1,2})(?:st|nd|rd|th)?(?![0-9:])" + DCTX, m => no(MOE.split("|").indexOf(m[1].toLowerCase()) + 1, +m[2]))
      || each("([" + WD + "])요일" + DCTX, m => !T || new Date(Date.UTC(T[0], T[1] - 1, T[2])).getUTCDay() !== WD.indexOf(m[1]))
      || each("(?<![a-z])(sunday|monday|tuesday|wednesday|thursday|friday|saturday)" + DCTX, m => !T || new Date(Date.UTC(T[0], T[1] - 1, T[2])).getUTCDay() !== WDE.indexOf(m[1].slice(0, 3)));
  }
  // 시각을 안 쓴 청소 요청이 정비가 끝난 시각(20:00) 뒤에 왔는지 — 오늘 것인지 내일 것인지 모름. "오늘 · 지금"을 썼으면 오늘
  const cleanLate = (p, now, text) => !!(p && now && now >= NORET && !p.from && !p.to && !NOWW.test(String(text || "")));
  // 이 호수에 쓴 동이 분명한지(D1): 호수 바로 앞에 붙여 썼거나, 글에 호수가 하나뿐일 때 — 여러 방 글의 다른 방에서 물려받은 동은 분명하지 않음
  // (2026-12-23 Ops) 글에 한 동만 썼으면 동을 안 쓴 다른 방도 그 동 — 그 동에 없는 호수면 확인 필요
  const sureBld = (text, no) => { const L = roomBlds(text, no); return L.length ? (L.length === 1 ? L[0] : "") : (String(text || "").match(/(?<![0-9])[0-9]{3,4}(?![0-9])/g) || []).filter(x => x !== String(no)).length ? textBld(lower(text).replace(/\s+/g, " "), "") : textBld(lower(text).replace(/\s+/g, " "), String(no)); };
  // 글에 호수(no)마다 붙여 쓴 동 — 나온 순서, 겹침 하나("본관 1203 … 신관 1203" → ["main","annex"])
  function roomBlds(text, no) {
    const t = lower(text), L = [], re = new RegExp("(?<![0-9])" + no + "(?![0-9])", "g"); let m;
    while ((m = re.exec(t))) { const b = leadAt(t, m.index); if (b && !L.includes(b)) L.push(b); }
    return L;
  }
  // 수건 세트(대표 결정 411 = 가, 2026-12-21): 1세트 = 바스 1 + 페이스 1. "수건 2셋 · 수건 2세트 · 수건 두 세트 · towel 2 sets · 2 sets of towels"
  //   → { n, at, end, amb }. "수건 셋"처럼 숫자 없이 "셋"만 쓰면 3개인지 3세트(또는 1세트)인지 애매 → amb(지금처럼 바스 3 + 「확인 필요」)
  //   숫자 없는 "수건 세트"는 1세트. 세트 없이 "수건"만 쓰면 지금처럼 바스(towelFallback) — 이 함수는 null
  const SETN = "([0-9]{1,5}(?![0-9])|하나|한|둘|두|세|넷|네|다섯|여섯|일곱|여덟|아홉|열|one|two|three|four|five|six|seven|eight|nine|ten)";
  const TSET = [
    new RegExp("(?:수건|타월|towels?)\\s*(?:x|×)?\\s*" + SETN + "?\\s*(세트|셋트|sets?|셋)(?![a-z])", "i"),
    new RegExp("(?<![0-9a-z])" + SETN + "\\s*sets?\\s*(?:of\\s*)?towels?", "i")
  ];
  function towelSet(t) {
    for (const re of TSET) {
      const m = re.exec(t); if (!m) continue;
      const w = m[1], unit = lower(m[2] || "set");
      if (!w && unit === "셋") return { n: 3, at: m.index, end: m.index + m[0].length, amb: true };
      const n = !w ? 1 : /^[0-9]+$/.test(w) ? +w : KNUM[lower(w)] || 1;
      return { n, at: m.index, end: m.index + m[0].length, amb: false };
    }
    return null;
  }

  // ---- 재고(결정 389 · 390~397) ----------------------------------------------------------------
  //   한글 수: "천" 1000 · "7백" 700 · "1천2백" 1200 · "천오백" 1500 · "1만" 10000 · "1,000" 1000. 못 읽으면 null
  const KD = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }, KU = { 십: 10, 백: 100, 천: 1000 };
  function stockNum(w) {
    const s = String(w || "").replace(/[,\s]/g, "");
    if (/^[0-9]+$/.test(s)) return +s;
    if (!/^[0-9일이삼사오육칠팔구십백천만]+$/.test(s) || !/[십백천만]/.test(s)) return null;
    let total = 0, part = 0, cur = null, m;
    const re = /([0-9]+|[일이삼사오육칠팔구])|([십백천])|(만)/g;
    while ((m = re.exec(s))) {
      if (m[1]) cur = /[0-9]/.test(m[1]) ? +m[1] : KD[m[1]];
      else if (m[2]) { part += (cur == null ? 1 : cur) * KU[m[2]]; cur = null; }
      else { total += ((part + (cur || 0)) || 1) * 10000; part = 0; cur = null; }
    }
    const n = total + part + (cur || 0);
    return n > 0 && n <= 99999 ? n : null;
  }
  const SUNIT = "(장|개|병|롤|박스|통|세트|셋트|셋|sets?|ea|pcs)";
  const SNUM = new RegExp("(?<![0-9가-힣a-z])((?:(?:[0-9]+|[일이삼사오육칠팔구])?[십백천만])+(?:[0-9]+|[일이삼사오육칠팔구])?|(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,5})(?![0-9]))\\s*" + SUNIT + "?", "gi");   // 한글 단위 수가 먼저("7백" · "1천2백")
  function stockNums(t) { const L = []; let m; SNUM.lastIndex = 0; while ((m = SNUM.exec(t))) { const n = stockNum(m[1]); if (n != null && !(!m[2] && /^[십백천만]$/.test(m[1])) && !/^\s*(호|시|분|층|원|%)/.test(t.slice(m.index + m[0].length))) L.push({ at: m.index, end: m.index + m[0].length, n, unit: /^(셋트|셋|sets?)$/i.test(m[2] || "") ? "세트" : m[2] || "" }); } return L; }   // 셋 · set = 세트(0092 단위 목록)
  function stockItemsIn(t, ctx) {
    const pats = [];
    Object.keys(DICT.stockItems).forEach(id => DICT.stockItems[id].forEach(p => pats.push([id, p])));
    (ctx.stockItems || []).forEach(x => { if (x && x.id && x.name) pats.push([x.id, esc(lower(x.name))]); });
    pats.sort((a, b) => b[1].length - a[1].length);
    const on11 = (ctx.stockIds || []).includes("mcq"), MAP = on11 ? { mq: "mcq", tq: "mcq", ms: "mcs", ts: "mcs" } : {};   // 침대 · 토퍼 커버 = 매트 커버 한 품목
    if (on11) pats.unshift(...[].concat(...Object.keys(DICT.stockItems11).map(id => DICT.stockItems11[id].map(p => [id, p]))));
    const L = [];
    pats.forEach(([id, p]) => { const re = new RegExp(p, "gi"); let m; while ((m = re.exec(t))) { if (!m[0].length) { re.lastIndex++; continue; }
      if (L.some(x => m.index < x.end && m.index + m[0].length > x.at)) continue; L.push({ id: MAP[id] || id, at: m.index, end: m.index + m[0].length }); } });
    return L.sort((a, b) => a.at - b.at);
  }
  // 재고 글이면 결과, 아니면 null. ctx.replyTo = 답장한 글의 해석(묻는 글이면 그 품목 순서로 짝짓기)
  function stockOf(t, ctx) {
    const ask0 = ctx.replyTo && ctx.replyTo.kind === "stock" && ctx.replyTo.ask ? ctx.replyTo : null;
    if (!any(t, DICT.stock) && !ask0) return null;
    let its = stockItemsIn(t, ctx);
    const on11 = (ctx.stockIds || []).includes("mcq");
    const nums = stockNums(t).filter(n => !its.some(i => n.at < i.end && n.end > i.at));
    const towel = DICT.stockTowel.some(p => new RegExp(p, "i").test(t)) && !its.some(i => i.id === "large" || i.id === "small");
    const bb = textBld(t, "") || "", b = bb || ctx.bld || ctx.home || "";
    const out = lines => Object.assign({ kind: "stock", b: b === "main" || b === "annex" ? b : "", lines }, b === "main" || b === "annex" ? {} : { need: "bld" });
    if (!nums.length) {   // 묻는 글: 재고 낱말 + 물음 낱말, 수 없음
      if (!any(t, DICT.stock) || !any(t, DICT.stockAsk)) return null;
      const ids = [].concat(...its.map(i => (i.id === "dc" && on11 ? ["dcs", "dcq"] : [i.id]))).concat(towel ? ["large", "small"] : []).filter((x, i, a) => a.indexOf(x) === i);
      return { kind: "stock", ask: true, b: b === "main" || b === "annex" ? b : "", lines: ids.slice(0, 12).map(id => ({ id })) };
    }
    let lines = [], need = "";
    if (its.length) {   // 품목마다 바로 뒤(다음 품목 전)의 수, 없으면 바로 앞의 수
      const used = new Set();
      its.forEach((it, k) => {
        const nx = its[k + 1] ? its[k + 1].at : Infinity;
        let n = nums.find(x => !used.has(x) && x.at >= it.end && x.at < nx);
        if (!n) n = nums.filter(x => !used.has(x) && x.end <= it.at).pop();
        if (n) { used.add(n); lines.push(Object.assign({ id: it.id, qty: n.n }, n.unit ? { unit: n.unit } : {})); }
      });
      if (on11) { lines = lines.filter((l, i) => { const f = lines.findIndex(x => x.id === l.id); if (f === i) return true; lines[f].qty += l.qty; return false; }); if (lines.some(l => l.id === "dc")) need = "check"; }   // 침대 + 토퍼 커버를 함께 쓰면 더함 · 이불 커버 S/Q 모름 = 사람이 고름
      if (towel) need = "check";
    } else if (ask0 && ask0.lines && ask0.lines.length) {   // 답장: 묻는 글의 품목 순서로
      if (nums.length !== ask0.lines.length) need = "check";
      lines = ask0.lines.slice(0, nums.length).map((l, i) => Object.assign({ id: l.id, qty: nums[i].n }, nums[i].unit ? { unit: nums[i].unit } : {}));
    } else if (towel && nums[0].unit === "세트") { lines = [{ id: "large", qty: nums[0].n, unit: "세트" }, { id: "small", qty: nums[0].n, unit: "세트" }]; }   // 수건 n세트 = 바스 n + 페이스 n(결정 411)
    else if (towel) { lines = [Object.assign({ id: "large", qty: nums[0].n }, nums[0].unit ? { unit: nums[0].unit } : {})]; need = "check"; }
    else return null;
    if (!lines.length) return null;
    const o = out(lines.slice(0, 12));
    if (need && !o.need) o.need = need;
    return o;
  }

  function parse(text, ctx) {
    ctx = ctx || {};
    const t0 = String(text || ""), tAll = lower(t0).replace(/\s+/g, " ");
    const ref = blankRefuse(tAll), t = ref.t;   // 거절한 물건은 빈칸(재검수 A3) — 아래는 남은 말만 읽음
    const lang = /[가-힣]/.test(t0) ? "ko" : /[a-z]{2,}/i.test(t0) ? "en" : "";
    const out = { ok: true, src: "rule", kind: "none", room: "", rid: "", items: [], item: "", qty: 0, how: "", lang, ko: "", en: "", urgent: any(t, DICT.urgent) };
    if (!t.trim()) return out;
    if (any(t, DICT.emerg) && !endState(t)) { out.urgent = true; const k = sosOf(t); if (k) out.sos = k; }
    // 사람이 더한 사전(chat_dict, DB 규칙 0078)은 기본 사전 앞에 붙인다: ctx.extra = [{phrase, kind, item}]
    const extra = (ctx.extra || []).filter(x => x && x.phrase && t.includes(lower(x.phrase)));
    const danger = any(t, DICT.emerg), ended = danger ? endState(t) : "", neg = !(danger && !ended) && any(t, DICT.negate) && !(AGAIN.test(t) && isDefectText(t));
    // 호수
    const rs = findRooms(t, ctx.rooms);
    let room = "", rid = "", nobld = "";
    if (rs.length) {
      room = rs[0].no;
      const ids = rs[0].ids;
      // 두 동에 같은 호수: 글에 쓴 동(신관 · 본관 · 신 1405 · new 914 — 단톡 대조 2026-12-19, 여러 건 글은 ctx.txtBld) → 쓴 사람 근무 동(ctx.bld) → 소속 동(ctx.home) → 못 정하면 need "bld"(결과 줄 [본관 | 신관] 1번, Ops 10기 2026-12-18)
      const pick = b => b && ids.find(id => String(id).split("-")[0] === b);
      const own = textBld(t, room) || ctx.ownBld || "", said = own || ctx.txtBld || "";
      rid = pick(said) || (said ? "" : ids.length === 1 ? ids[0] : (pick(ctx.bld) || pick(ctx.home) || "")); if (said && !rid) nobld = said;   // 글에 쓴 동에 그 호수가 없으면 다른 동으로 넘기지 않음(재검수 D1) → 확인 필요
    }
    // 호수만 쓴 글("신 1210" · "본관 613호" · "1714입니다" — 사진 앞 한 줄, 단톡 재생 F6 2026-12-20) = 대화(사진 설명). AI · 「확인 필요」에 보내지 않는다
    if (rs.length === 1 && ROOM_ONLY.test(tAll)) return Object.assign(out, { kind: "chat", room, rid });
    if (ended) {   // 끝난 위험 말과 따로 떨어진 요청("… 이상 없습니다 생수 2병 주세요")은 그것만 다시 읽음
      const R = t.split(CLAUSE).filter(x => x && !isDefectText(x) && !x.match(ENDSURE) && !ENDSOFT.test(x) && (new RegExp(ITEMW, "i").test(x) || CLEANW.test(x)) && (REQW.test(x) || HASQ.test(x.replace(/[0-9]{3,4}/g, " "))));
      if (R.length) return Object.assign(parse(room + " " + R.join(", "), Object.assign({}, ctx, { txtBld: nobld || String(rid).split("-")[0] || ctx.txtBld || "", ownBld: nobld || ctx.ownBld || "", noStock: true })), { lang });
    }
    if (ended) return Object.assign(out, { kind: ended === "sure" ? "chat" : "none", room, rid, ended }, ended === "soft" ? { need: room ? "check" : "room" } : {});
    // 재고(결정 389): 호수 없는 재고 글 · 재고 물음에 단 답장. 하자 · 분실물 낱말이 있으면 그쪽
    //   호수처럼 보이는 수("바스 1000")가 모두 재고 수량으로 쓰였으면 재고
    if (!ctx.noStock && !isDefectText(t) && !any(t, DICT.lost)) { const sk = stockOf(tAll.replace(new RegExp("(?:본관|신관) ?[0-9]{3,4}(?![0-9]|\\s*" + QUNIT + ")", "g"), m => " ".repeat(m.length)), ctx);   // noStock = 서버에 0092가 없음(부르는 쪽이 정함)
      if (sk && (!rs.length || (ctx.replyTo && ctx.replyTo.kind === "stock") || (any(t, DICT.stock) && rs.every(r => sk.lines.some(l => l.qty === +r.no))))) return Object.assign(out, sk); }
    const nb = nobld ? { need: "check", nobld } : room && !rid ? { need: "bld" } : {};
    // 품목(사전 + 부르는 쪽이 준 품목 이름)
    const names = {};
    Object.keys(DICT.items).forEach(id => { names[id] = (ITEMX[id] || []).concat(DICT.items[id]); });
    (ctx.items || []).forEach(x => { if (!x || !x.id) return; names[x.id] = (names[x.id] || []).concat([x.ko, x.en].filter(Boolean).map(s => esc(lower(s)))); });
    const items = [], near = [];   // near = 글에서 수를 찾아 붙일 품목(할 일 · 수건 세트는 아님)
    const taken = [];
    // 긴 말부터(“수건 교체”가 “수건”보다 먼저)
    const pairs = [];
    Object.keys(names).forEach(id => names[id].forEach(p => pairs.push([id, p])));
    pairs.sort((a, b) => b[1].length - a[1].length);
    pairs.forEach(([id, p]) => {
      if (items.some(x => x.id === id)) return;
      const m = id === "topper" ? [...t.matchAll(new RegExp(p, "gi"))].find(m => !taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) : new RegExp(p, "i").exec(t);   // "토퍼 세트 1개랑 토퍼 2개"
      if (!m) return;
      if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return;   // 이미 잡힌 말의 일부
      taken.push([m.index, m.index + m[0].length]);
      const x = { id, qty: 1 }; items.push(x);
      if (!TASK_IDS.includes(id)) near.push(Object.assign(x, { pat: names[id].slice().sort((a, b) => b.length - a.length).join("|"), at: m.index, end: m.index + m[0].length }));
    });
    // 수건 n세트(결정 411) = 바스 n + 페이스 n. "바스 타월 2세트"처럼 이미 잡힌 말과 겹치면 건너뜀. "수건 셋"(숫자 없음)은 바스 3 + 「확인 필요」
    let setNeed = ""; const setAt = [];
    const ts = towelSet(t);
    if (ts && !taken.some(([a, b]) => ts.at < b && ts.end > a)) {
      taken.push([ts.at, ts.end]);
      if (ts.amb) { if (!items.some(x => x.id === "big")) items.push({ id: "big", qty: ts.n }); setNeed = "check"; }
      else ["big", "small"].forEach(id => { const x = items.find(i => i.id === id); if (x) setAt.push([x, ts.n]); else items.push({ id, qty: ts.n, unit: "세트" }); });
    }
    // "수건"만 말하면 바스 타월(이미 잡힌 말 · 바스 타월이 있으면 건너뜀)
    if (!items.some(x => x.id === "big")) DICT.towelFallback.some(p => {
      const m = [...t.matchAll(new RegExp(p, "gi"))].find(m => !taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)); if (!m) return false;
      const x = { id: "big", qty: 1, pat: p, at: m.index, end: m.index + m[0].length, towel: true }; items.push(x); near.push(x); return true;
    });
    extra.forEach(x => { if (x.kind === "deliv" && x.item && !items.some(i => i.id === x.item)) { const p = esc(lower(x.phrase)), at = t.indexOf(lower(x.phrase)), y = { id: x.item, qty: 1 }; items.push(y); if (!TASK_IDS.includes(x.item)) near.push(Object.assign(y, { pat: p, at, end: at + x.phrase.length })); } });
    setQty(t, near, rs.map(r => r.no), taken);
    if (/씩/.test(t)) { const O = near.slice().sort((a, b) => a.at - b.at); for (let i = O.length - 1; i > 0; i--) { const x = O[i], p = O[i - 1]; if (x.tok && !x.bad && !p.tok && /^\s?(?:이?랑|하고|과|와|및|,|·)?\s?$/.test(t.slice(p.end, x.at)) && (x.each || /^\s?씩/.test(t.slice(x.tok.end)))) { p.tok = x.tok; p.qty = x.qty; p.unit = x.unit; p.each = true; } } }   // "베개랑 이불 두 개씩" = 둘 다 2
    { const tw = items.find(x => x.towel && x.tok && /^(세트|셋트|sets?)$/i.test(x.unit)); if (tw && !items.some(x => x.id === "small")) items.push({ id: "small", qty: tw.qty, unit: tw.unit, bad: tw.bad && Object.assign({}, tw.bad, { id: "small" }) }); }   // "수건 1,000세트" · "수건 열두 세트"도 바스 + 페이스(411)
    // 토퍼 · 침구 세트 n(결정 561) → 토퍼 n · 이불 n · 베개 n. "토퍼 2세트"도 같음. 따로 수를 쓴 품목("베개 2개 더")은 더하고, 수 없이 나란히 쓴 것("세트(이불 베개 포함)")은 세트 안의 것으로 봄
    //   수 없이 쓴 말에 "더 · 추가 · 도"가 붙으면 세트 안인지 더 달라는 말인지 모름 → 확인 필요
    { const i = items.findIndex(x => x.id === "bset"), j = items.findIndex(x => x.id === "topper" && x.tok && /^(?:세트|셋트|sets?)$/i.test(x.unit)), b = items[i >= 0 ? i : j];
      if (b) { const rest = items.filter(x => x !== b), L = BSET.map(id => { const o = rest.find(x => x.id === id), y = Object.assign({}, b, { id, bad: b.bad && Object.assign({}, b.bad, { id }) });
          if (o && o.tok) { y.qty += o.qty; if (o.bad) y.bad = o.bad; } else if (o && new RegExp("(?:" + DICT.items[id].join("|") + ")(?:도|만| ?더| ?추가)", "i").test(t)) setNeed = "check"; return y; });
        items.splice(0, items.length, ...L, ...rest.filter(x => !BSET.includes(x.id))); } }
    setAt.forEach(([x, n]) => { x.qty += n; });
    // 99를 넘거나 못 읽은 수: 자동으로 기록하지 않음(줄이지도 않음) — 읽은 수는 qx로 결과 줄에
    if (WOK.test(t)) { const i = items.findIndex(x => x.id === "water" && !x.tok), j = near.findIndex(x => x.id === "water"); if (i >= 0) { items.splice(i, 1); if (j >= 0) near.splice(j, 1); } }   // "물 이제 잘 나옵니다" = 고쳐졌다는 말 — 생수가 아님
    if ((WVAGUE.test(t) || WAT.test(t) || /(?<![a-z])no water(?! ?(?:need|please|pls))|(?<![a-z])water no(?![a-z])/i.test(t)) && items.some(x => x.id === "water" && !x.tok)) setNeed = "check";
    if (/[0-9가-힣] ?(?:개|병|장|롤|세트|박스|통)?(?:이?요)?[,.]? ?(?:아니(?:다|야|고|요)?|아 ?참)[,.]? ?(?:[0-9]|하나|둘|셋|넷|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)/.test(t) && /아니|아 ?참/.test(t)) setNeed = "check";   // "물 다섯병이요 아니 여섯병"
    if (LCOMPL.test(t) && !LACK.test(t) && items.length && near.length && !near.some(x => x.tok) && !REQW.test(t) && !any(t, DICT.request)) setNeed = "check";   // "이불도 얼룩 있어요" = 갖다 달라는 말인지 모름
    if (OUTSIDE.test(t) && items.some(x => !TASK_IDS.includes(x.id) && !x.tok)) setNeed = "check";   // "수건 문 앞에 내놨대요" = 갖다 달라는 말이 아님
    // 이미 거둔 물건("1203 토퍼 회수했습니다", 558) = 새 불출이 아님 → 대화로 두고 back(이 기기에서만 쓰는 칸)으로 결과 줄 [회수함]을 보인다. 수건 · 할 일은 예전 그대로
    { const bk = items.map(x => x.id).filter(id => !TASK_IDS.includes(id)); if (bk.length && !bk.some(id => id === "big" || id === "small") && BACKDONE.test(t) && !WANT.test(t.replace(/회수|수거/g, " ")) && !isDefectText(t)) return Object.assign(out, { kind: "chat", room, rid, back: bk }); }
    if (RETRIEVE.test(t)) setNeed = "check";   // "이불 회수해 주세요" = 갖다주는 불출이 아님 — 회수 할 일은 수건만 있어 확인 필요(재검수 N8)
    near.forEach(x => { const b = x.id !== "tissue" && !x.bad && ((x.tok && /^(?:박스|상자|묶음)$/.test(x.unit) && x.tok.raw) || (t.slice(x.end).match(/^ ?(?:[0-9]+|반|한|두|세|네) ?(?:상자|박스|묶음)|^ ?(?:박스|상자)(?:로|째)/) || [])[0]); if (b) x.bad = { id: x.id, n: null, unit: "", raw: String(b).trim() }; });   // 한 박스가 몇 개인지 모름 → 사람이 수를 적음
    if (near.length && new RegExp("(?:[0-9]|" + KO1 + ") ?(?:" + QUNIT + ")? ?(?:에서|→|⇒|[-=~]+>) ?(?:[0-9]|" + KO1 + ")").test(t)) setNeed = "check";   // "베개 2개 → 3개로 변경"
    if (/(?:매일|날마다|하루에)[^,.\n]{0,8}[0-9가-힣]/.test(t) && near.length) setNeed = "check";   // "물 매일 2병씩" = 오늘만인지 모름
    const ua = near.length || items.length ? (any(t, DICT.doneDeliv) || NOTDONE.test(t)) ? "" : unasked(t, items, rs.map(r => r.no)) : ""; if (ua === "check") setNeed = "check";
    const qx = items.map(x => x.bad || (x.qty > QMAX ? { id: x.id, n: x.qty, unit: x.unit || "", raw: "" } : null)).filter(Boolean);
    const nq = [...new Set(near.filter(x => !x.tok).flatMap(x => x.id === "bset" ? BSET : [x.id]))].filter(id => !setAt.some(([x]) => x.id === id));   // 수를 안 쓴 품목(1로 읽음) — 이미 있는 불출에 연결할지 볼 때만 씀(472)
    const items0 = items.slice(); items.forEach((x, i) => { items[i] = { id: x.id, qty: x.qty }; });
    const xk = k => extra.some(x => x.kind === k);
    const how = Object.keys(DICT.how).find(k => any(t, DICT.how[k])) || "";
    const isDefect = isDefectText(t) || xk("defect"), isLost = any(t, DICT.lost) || xk("lost") || (any(t, DICT.lostThings) && /(두고|놓고|있어요|있습니다|발견|found|left)/.test(t)), isHand = any(t, DICT.hand) || xk("hand");
    // 대화: 호수 · 품목 · 하자 · 분실물 · 요청 낱말이 없고(이것들이 먼저), 인사 · 짧은 답이거나 아주 짧은 글(5자 이하, 숫자 없음)
    const plain = !rs.length && !items.length && !isDefect && !isLost && !isHand && !any(t, DICT.request);
    if (plain && (xk("chat") || DICT.chat.some(p => new RegExp("^[\\s.!~,·]*" + p + "[\\s.!~,·^]*$", "i").test(t) || new RegExp("(^|\\s)" + p + "($|[\\s.!~,])", "i").test(t) && t.length <= 20) || (t.replace(/\s/g, "").length <= 5 && !/[0-9]/.test(t))))
      return Object.assign(out, { kind: "chat" });
    const notDone = items.length > 0 && NOTDONE.test(t), doneD = items.length > 0 && !isDefect && !notDone && !NOTGIVEN.test(t) && !ASKGIVEN.test(t) && any(t, DICT.doneDeliv);   // 이미 한 불출(331) — "드렸어요"는 부정 낱말이기도 해서 먼저 본다
    if (items.length && (ref.unsure || notDone || (() => { const at = Math.min(...items0.map(x => x.at)); return isFinite(at) && LEFTREF.test(t.slice(at)); })())) setNeed = "check";
    const C = DICT.clean, notCleaned = !!room && (NOTCLEANED.test(t) || (NOTDONECL.test(t) && (REQW.test(t) || any(t, DICT.request))) || NOTCANCEL.test(t)) && !isDefect && !isLost;
    if (room && near.length && !isDefect && !isLost && !doneD && /취소(?!했다가)/.test(t) && !/다시|취소 ?(?:는 ?|가 ?)?(?:아니|말고|하지 ?마|안)/.test(t) && !REQW.test(t.replace(/취소[^,.]*/, " "))) return Object.assign(out, { room, rid, need: "check", cxl: [...new Set(near.flatMap(x => x.id === "bset" ? BSET : [x.id]))], left: tAll.replace(new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + room + "(?![0-9])\\s*호?"), " ").replace(/\s+/g, " ").trim() });   // "1203 생수 취소요" = 말없이 지나가지 않게 — 사람이 [불출 취소] 1번
    if (room && ref.n && !near.length && /취소/.test(tAll)) { const ids = Object.keys(DICT.items).filter(k => !TASK_IDS.includes(k) && any(tAll, DICT.items[k].concat(ITEMX[k] || []))).concat(any(tAll, DICT.towelFallback) ? ["big"] : []), z = tAll.match(new RegExp(ITEMW, "i")); if (!ids.length && z && /물/.test(z[0])) ids.push("water"); if (!ids.length && /(?<![가-힣])물/.test(tAll)) ids.push("water"); if (ids.length) return Object.assign(out, { room, rid, need: "check", cxl: [...new Set(ids.flatMap(k => k === "bset" ? BSET : [k]))], left: tAll.replace(new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + room + "(?![0-9])\\s*호?"), " ").replace(/\s+/g, " ").trim() }); }   // "아까 물 필요 없대요 취소요"
    if (room && !items.length && !isDefect && !isLost && /(?:청소|정비|재실)(?:는|은|를|도)? ?취소(?!했다가|는? ?아니)/.test(t) && !NOTCANCEL.test(t)) return Object.assign(out, { room, rid, need: "check", left: "청소 취소" });
    if (neg && !doneD && !notDone && !notCleaned) return out;
    // 청소 요청(결정 326): 호수 + 청소 낱말이 있으면 불출보다 먼저(“재실정비 + 쓰레기 수거” · “수건만”이 불출로 가지 않게). 하자 낱말이 있으면 하자
    //   "청소 안 하셔도 돼요 · 정비 거부" = 청소 안 함. 거절 말을 지운 나머지(tc)에 "수건만"이 있으면 수건만, 청소 말이 또 있거나 시각이 있으면 말라는 뜻인지 모름 → 확인 필요
    if (room && !isDefect && !isLost && near.length && allAsk(t) && /(?:쓸 ?수 ?있|빌릴 ?수 ?있|있|되|가능하)냐고 ?(?:물어|여쭤|문의|하)/.test(t)) return Object.assign(out, { kind: "deliv", room, rid, items: items.slice(0, 10), item: items[0].id, qty: items[0].qty, how, need: "check" });   // "다리미 쓸 수 있냐고 여쭤보세요" = 말없이 지나가지 않게
    if (room && !isDefect && !isLost && !notCleaned && !doneD && (allAsk(t) || (CLGOING.test(t) && !items.length && !any(t, DICT.request)) || (CLSLOW.test(t) && !items.length && !REQW.test(t) && !any(t, DICT.request)) || (CLDONEONLY.test(t) && !items.length && !NOTCLEANED.test(t) && !any(t, DICT.request)) || (NOTDONECL.test(t) && !REQW.test(t) && !any(t, DICT.request))) && (items.length || any(t, C.stay) || any(t, C.full))) return Object.assign(out, { kind: "chat", room, rid });
    if (room && !isDefect && !isLost && CLDONE.test(t) && !NOTCLEANED.test(t) && !WANT.test(t) && !items0.some(x => x.tok) && t.split(CLAUSE).filter(x => x && x.trim()).every(x => CLDONE.test(x) || LDONE.test(x) || REPORT.test(x) || /뺐|버렸|비웠/.test(x) || !/[가-힣]{2}/.test(x.replace(/본관|신관/g, "")))) return Object.assign(out, { kind: "chat", room, rid });   // "청소 마무리했고 쓰레기도 뺐습니다"
    const tc = C.none.reduce((x, p) => x.replace(new RegExp(p, "gi"), m => " ".repeat(m.length)), t), no = tc !== t, only = any(tc, C.towelOnly) ? "towel" : no ? "none" : "";
    // "수건만 2장"처럼 장수를 쓰고 청소 말이 없으면 청소표가 아니라 불출(2026-12-23) — 청소표에는 장수를 남길 곳이 없음. "청소 말고 수건만 2장"은 그대로 청소(수건만)
    const towelQty = only === "towel" && !no && !any(t, C.stay) && !any(t, C.full) && !any(t, C.towel) && !/교체|교환|바꿔|갈아/.test(t) && items0.some(x => (x.id === "big" || x.id === "small") && x.tok && x.tok.n && x.tok.unit);
    const slowOnly = items.length > 0 && !only && CLSLOW.test(t) && (x => !any(x, C.stay) && !any(x, C.full))(t.replace(CLSLOW, " "));   // "청소 늦어지니 생수 먼저 주세요" = 불출만
    if (room && !isDefect && !isLost && !towelQty && !slowOnly && (only || any(t.replace(CONDCL, " "), C.full) || any(t.replace(CONDCL, " "), C.stay) || new RegExp(BEDREQ, "i").test(t.replace(new RegExp("(?:" + BEDREQ + ")" + NOKIND, "gi"), " ")))) {
      const kinds = [];
      // 안 하겠다는 종류는 뺌("침구 교체 안 하고 수건만" = 수건만) — "침구 안 갈아 줬어요"(불만)는 그대로
      const ask = L => any(L.reduce((x, p) => x.replace(new RegExp("(?:" + p + ")" + NOKIND, "gi"), m => " ".repeat(m.length)), t), L);
      if (ask(C.full)) kinds.push("전체 정비"); else if (any(t, C.stay) && !only) kinds.push("정비");
      if (ask(C.trash)) kinds.push("쓰레기 수거");
      if (ask(C.towel)) kinds.push("수건 교체");
      if (ask(C.bed)) kinds.push("침구 교체");
      // "청소 안 하고 수건이랑 쓰레기만" = 수건 교체도, "휴지랑 쓰레기만"처럼 다른 물건이 묶이면 한 칸에 못 담음 → 확인 필요(빠뜨리지 않음)
      const wt = only === "none" ? (tc.match(WITHTR) || [""])[0] : "", mixItem = !!wt && !/수건|타월|towel/.test(wt); if (wt && !mixItem && !kinds.includes("수건 교체")) kinds.push("수건 교체");
      const tm0 = cleanTime(t), tm = only || !tm0 || tm0.bad ? null : tm0;
      const c = { kind: "clean", room, rid, from: tm ? tm.from : "", to: tm ? tm.to : "", kinds: only === "none" ? kinds.filter(k => k !== "전체 정비") : kinds, only };   // "청소는 필요없고 쓰레기만 수거" = 청소 안 함 + 쓰레기 수거
      if (tm && tm.pm) c.pm = true;
      // "청소 말고 수건만 2장"의 장수 → 청소표 요청 글에 남김(이 기기에서만 쓰는 칸, 서버로 보내지 않음 — web/chat-data.js applyClean)
      if (only === "towel") { const q = items0.filter(x => (x.id === "big" || x.id === "small") && x.tok && x.tok.n && x.tok.n <= QMAX); if (q.length) c.tq = q.length === 1 && q[0].towel ? "수건만 " + q[0].qty + "장" : "수건만 " + q.map(x => (x.id === "big" ? "바스 " : "페이스 ") + x.qty).join(" · "); }
      const at1 = tm && tm.k === "at" && ctx.now ? String(+tm.from.slice(0, 2) + 1).padStart(2, "0") + tm.from.slice(2) : "";   // 시각 하나는 1시간 지나면 지난 것
      const why = otherDay(t, ctx.today) ? "day" : !only && !tm && DELAY.test(t) ? "delay" : notCleaned || mixItem || (only === "none" && (tm0 || /청소|정비|clean/.test(tc))) || (!only && /괜찮/.test(t)) ? "mixed" : !only && tm0 && tm0.bad ? "time" : cleanPast(c, ctx.now) || (at1 && at1 <= ctx.now) ? "past" : !tm0 && cleanLate(c, ctx.now, t) ? "late" : "";
      if (nobld) { c.need = "check"; c.why = "nobld"; c.nobld = nobld; } else if (why) { c.need = "check"; c.why = why; }
      return Object.assign(out, c, c.need ? {} : nb);   // 확인 필요가 동 고르기보다 먼저 — 동을 골라도 넣을 수 없음
    }
    if (ua === "report" && room && items.length && !isDefect && !isLost && !doneD && !notDone) return Object.assign(out, { kind: "chat", room, rid });
    if (items.length && !isDefect) {
      if (!room) return Object.assign(out, { need: "room" }, doneD ? { done: true } : {});
      return Object.assign(out, { kind: "deliv", room, rid, items: items.slice(0, 10), item: items[0].id, qty: items[0].qty, how }, doneD ? { done: true } : {}, nb, nobld && (setNeed || qx.length) ? { nbx: true } : {}, setNeed && !nb.need ? { need: setNeed } : {}, qx.length ? { need: "check", qx } : {}, !doneD && nq.length ? { nq } : {}, !doneD && MORE.test(t) ? { more: true } : {});   // 수가 문제면 동 고르기(bld)보다 먼저 — 동을 골라도 기록을 만들 수 없음
    }
    if (isDefect) return room ? Object.assign(out, { kind: "defect", room, rid }, nb) : Object.assign(out, { need: "room" });
    if (isLost) return room ? Object.assign(out, { kind: "lost", room, rid }, nb) : Object.assign(out, { need: "room" });
    if (isHand) return Object.assign(out, { kind: "hand", room, rid });
    // 거절뿐인 글("1203 생수 필요없대요") = 대화(기록 없음). "말고 다른 거" · 다른 요청 말이 남으면 확인 필요
    if (ref.n) return ref.swap || any(t, DICT.request) || HASQ.test(t.replace(new RegExp("(?<![0-9])" + (room || "-") + "(?![0-9])", "g"), " ")) ? Object.assign(out, { room, rid, need: room ? "check" : "room" }) : Object.assign(out, { kind: "chat", room, rid });
    return out;
  }
  // ---- 한 글에 요청 여러 개(대표 결정 350 = 가, 2026-12-19, DB 규칙 0088) ----------------------------------------
  //   방 번호 기준으로 글을 나눠 건마다 parse(). 호수가 둘 이상 나올 때만 — 하나뿐이면 parse()와 똑같다(지금 모양 그대로).
  //   조각 = 쉼표 · 줄바꿈 · ; · / · "그리고" · "and" · 마침표 뒤 띄어쓰기로 자른 것.
  //   · 호수 있는 조각 → 새 건. 같은 호수가 다시 나오면 그 건에 붙임(같은 방 여러 품목 = 1건)
  //   · 호수 없는 조각에 요청 낱말(품목 · 하자 · 분실물 · 청소)이 있으면 앞 건에 붙임(앞 건이 없으면 다음 건) — "1203 생수 2병, 수건 3장"
  //   · 호수 없는 조각이 "급해요" · "11~15"처럼 누구 것인지 모르는 말이면 → 모든 건에 「확인 필요」(need check), 급함은 글 전체(urgent)
  //   · 호수만 있고 요청이 없는 건("1203 퇴실, …") → kind none + need check. 쉼표로 나란한 호수("1203, 1204 생수 2병")는 아래 나란한 호수와 같음
  //   · 한 방 글에 하자 + 물건 요청 → 두 건(하자 · 불출, withRest)
  //   · 쉼표 없이 한 조각에 호수가 둘 이상(2026-12-22 — 1204 수건이 1203으로 가던 오류) → cutRooms: 호수마다 건을 나눔("1203 생수 2병 1204 수건 3장").
  //     호수가 나란하거나("1203 1204 생수 2병") 어느 방 것인지 모르면 그 방들 모두 같은 요청 + need check + amb(이 기기 표시용 칸, 서버로 보내지 않음) — 기록 안 만듦
  //   · 최대 10건, 넘으면 over = 남은 건 수(화면이 "나눠 보내 주세요")
  //   결과: { ok, src:"rule", kind:"multi", list:[parse 결과 + frag(그 조각 글 — 화면 안에서만, 서버로 보내지 않음)], urgent, lang, over? }
  const SPLIT = /\s*(?:,(?![0-9]{3}\s*(?:개|병|장|롤|세트|매|통|박스|ea|pcs|bottles?|rolls?|pieces?)|[0-9]00(?![0-9]|\s*호))|[\n;/，、]|\s그리고\s|\sand\s|\.(?=\s)|\s+\+\s+)\s*/i;
  const BLDW = "(?:본관|신관|(?<![가-힣])[본신]|(?<![a-z])(?:main|new)(?: ?building)?|(?<![a-z])annex)";
  const LEAD = new RegExp(BLDW + "\\s*-?\\s*$", "i");   // 호수 바로 앞 동 낱말은 그 호수 것
  const JOIN = new RegExp("^(?:\\s|호(?!텔)|실|하고|이?랑|[와과및&~\\-–+→>·(),]|에서|방|둘 ?다|to(?![a-z])|" + BLDW + ")*$", "i");   // 호수와 호수 사이가 이것뿐이면 나란한 호수
  const MOVE = /^\s*(?:호(?!텔))?\s*(?:으로|로|에(?!어))(?![가-힣])/;   // "1203 수건 1204로 갖다 주세요"
  // 한 조각 안의 호수마다 나눔 → [{ no, txt, amb? }]. req = 요청 낱말이 있는지
  function cutRooms(sg, occ, req) {
    const at = occ.map((o, i) => { const L = LEAD.exec(sg.slice(i ? occ[i - 1].end : 0, o.at)); return { no: o.no, end: o.end, from: L ? o.at - L[0].length : o.at }; });
    const head = sg.slice(0, at[0].from), n = at.length;
    const c = at.map((o, i) => { const to = i < n - 1 ? at[i + 1].from : sg.length; return { no: o.no, name: sg.slice(o.from, o.end), rest: sg.slice(o.end, to) }; });
    c.forEach(x => { x.req = req(x.rest); x.bare = !x.req && JOIN.test(x.rest); });
    if (req(head)) {   // 요청이 호수보다 먼저: "생수 2병 1203 수건 3장 1204"처럼 마지막 호수 뒤에만 요청이 없을 때만 짝이 맞음
      if (!c[n - 1].req && c.slice(0, -1).every(x => x.req)) return c.map((x, i) => ({ no: x.no, txt: (i ? c[i - 1].rest : head).trim() + " " + x.name + (i === n - 1 ? x.rest : "") }));
      return c.map(x => ({ no: x.no, txt: x.name + " " + head.trim() + x.rest, amb: true }));   // "생수 2병 1203 1204" · "수건 1203 2장 1204 3장"
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      let j = i; while (j < n - 1 && c[j].bare) j++;
      if (j > i && c[j].req) { for (let k = i; k <= j; k++) out.push({ no: c[k].no, txt: c[k].name + " " + c[j].rest.trim(), amb: true }); }
      else if (j > i) for (let k = i; k <= j; k++) out.push({ no: c[k].no, txt: c[k].name + (k === j ? c[k].rest : ""), run: true });
      else if (i === n - 1 && i && !c[i].req && c[i - 1].req && (c[i].bare || (MOVE.test(c[i].rest) && !isDefectText(lower(c[i - 1].rest))))) { const w = c[i - 1].rest; out[out.length - 1].amb = true; out.push({ no: c[i].no, txt: c[i].name + " " + w.trim(), amb: true }); }   // "1203 생수 2병 1204" · "1203 수건 1204로": 어느 방?
      else out.push({ no: c[i].no, txt: c[i].name + c[i].rest });
      i = j;
    }
    if (head.trim()) out.forEach(x => { x.txt = head.trim() + " " + x.txt; });
    const last = out[n - 1], tail = x => { const t = lower(x.txt); return any(t, DICT.negate) || any(t, DICT.doneDeliv); };
    if (tail(last)) out.forEach(x => { if (!tail(x)) x.chk = true; });   // "… 드렸어요" · "… 취소"가 앞 방에도 걸리는 말인지 모름
    return out;
  }
  // 한 방 글에 다른 종류 요청이 같이 있으면 빠뜨리지 않음(2026-12-22 — "물이 안 나와요 생수 2병도 주세요"의 생수가 표시 없이 빠지던 것).
  //   원칙 8 한 곳: 글에 있는 품목 · 분실물 · 청소 말이 만든 건(p)에 쓰이지 않고 남으면 반드시 건 하나를 더 돌려준다
  //   · 다른 말과 따로 떨어진 마디의 분명한 요청(물건은 수 · 요청 말이 있을 때, 청소 글의 "생수 2병도") = 기록할 건
  //   · 한 마디에 섞였거나 이미 한 일("수건 갖다 놨어요")이면 짐작하지 않고 need check = 결과 줄에 "기록 안 만듦"
  //   · 물건 이름만 있고 수 · 요청 말이 없으면("다리미 고장 났어요 교체해 주세요") 고장 난 물건으로 봄 · "문 앞에 두고 가 주세요"는 분실물이 아님
  const CLAUSE = /(?<=[요음함됨네]|(?<!비)데|(?<!두|놓|냉장|창|참|차|최|재|갖|가지|(?<!만)들|냐)고|(?<!갖|져|\s)다|(?<!에)서|(?:두|놓)고 ?감)\s+(?!(?:개|병|장|롤|통|박스|세트|매)(?![가-힣]))|[\n,;/，、.!?]+\s*(?![0-9])|\s그리고\s|\s+and\s+/i;
  const LOSTW = /(?:두고|놓고) ?나?(?:감(?!사)|갔|가셨|가신|가심|간 )|분실|습득|잃어버|left behind/i, LOSTSURE = new RegExp("분실|습득|잃어버|" + DICT.lostThings.join("|"), "i");
  const CONDCL = /(?:방 ?)?(?:청소|정비)(?:가|는)? ?(?:아직이면|전이면|안 ?했으면|(?:하실|할|하는) ?(?:때|김에)|하시?면서)/g;
  const CLEANW = new RegExp(DICT.clean.full.concat(DICT.clean.towelOnly, DICT.clean.none, ["재실 ?(?:정비|청소)", "청소(?!기)", "make ?up"]).join("|"), "i");
  // "수건 2장이랑 청소 1시에" · "수건 두개 추가 베개 하나 교체 전구 깜빡거림": 수까지 쓴 물건 뒤에서 마디를 끊음
  const QJ = "(" + ITEMW + "\\s*(?:[0-9]{1,3}|" + KO1 + ")\\s*" + QUNIT + "|" + ITEMW + "\\s*(?:하나|둘|셋))", OJ1 = new RegExp(QJ + "(?:이?랑|하고|과|와)\\s+(?=(?:방 ?|객실 ?)?(?:청소|정비)|(?:(?!" + ITEMW + ")[가-힣a-z ]){1,16}?(?:고장|안 ?(?:돼|되|켜|나|열|닫|잠)|깨|막[혔힘]|새요|깜빡))", "gi"), OJ2 = new RegExp("((?:" + QJ.slice(1, -1) + ")\\s*(?:추가|교체|요청|필요))\\s+(?=[가-힣]{2})(?!부탁|요청|필요|해|드|달|주|바랍|원|하)", "gi"), OJ3 = /((?:청소|정비))(?:이?랑|하고|와)\s+(?=[가-힣a-z ]{1,8}(?:[0-9]|한|두|세|네|하나))/gi;
  const openJoin = b => b.replace(OJ1, "$1, ").replace(OJ2, "$1, ").replace(OJ3, "$1, ");
  function withRest(p, body, ctx) {
    if (!p.room || !["deliv", "defect", "lost", "clean"].includes(p.kind)) return [p];
    body = body.replace(/필요 ?없이(?= ?(?:계속|자꾸))/g, m => " ".repeat(m.length));   // "물 필요없이 계속 나와요"는 한 마디(하자)
    const lb = lower(body); if (lb.length === body.length) { const bl = blankRefuse(lb).t; if (bl !== lb) body = body.split("").map((c, i) => bl[i] === " " ? " " : c).join(""); }   // 거절한 물건("생수는 필요없대요")은 남은 요청이 아님
    body = openJoin(body);
    const t = lower(body).replace(/\s+/g, " "), one = Object.assign({}, ctx, { txtBld: textBld(t, p.room) || ctx.txtBld || "", ownBld: textBld(t, p.room) || ctx.ownBld || "", noStock: true }), read = x => parse(p.room + " " + x, one);
    const L = body.split(CLAUSE).map(x => (x || "").replace(new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + p.room + "(?![0-9])\\s*호?", "gi"), " ").trim()).filter(Boolean);
    const out = [], used = new Set();
    const add = (kind, x, d, sure) => out.push(Object.assign(d.kind === kind ? d : Object.assign(d, { kind, items: [], item: "", qty: 0 }), { room: p.room, rid: p.rid, urgent: kind === "defect" ? p.urgent : any(t, DICT.urgent), frag: x }, p.amb ? { amb: true } : {}, !sure ? { need: "check" } : p.need && !p.qx && !d.qx && (p.need !== "check" || p.nobld || p.kind === "clean") ? Object.assign({ need: p.need }, p.nobld ? { nobld: p.nobld } : {}) : {}));
    const pick = (kind, ok, whole) => {   // 분명한 마디가 있으면 그것, 없으면 whole(need check)
      const M = L.filter(ok); if (M.length) { const f = M.join(", "), d = read(f); if (d.kind === kind) { M.forEach(x => used.add(x)); add(kind, f, d, true); return; } }
      if (whole) add(kind, body, read(whole), false);
    };
    if (p.kind === "defect" || p.kind === "clean") {
      const C = DICT.clean, inClean = x => p.kind === "clean" && (p.only !== "none" ? (any(x, C.trash) || any(x, C.towel) || any(x, C.bed) || any(x, C.stay) || any(x, C.full) || any(x, C.towelOnly)) : any(x, C.none) || any(x, C.trash) || any(x, C.bed) || any(x, C.towel));   // 청소 요청의 종류로 이미 들어감
      const m = t.match(MIXED), done = any(t, DICT.doneDeliv);
      const isAsk = x => { const l = lower(x); if (isDefectText(l) || inClean(l)) return false; const d = read(x); return d.kind === "deliv" && !d.done && (HASQ.test(l) || ITEMN.test(l) || REQW.test(l) || any(l, DICT.request) || LACK.test(l) || /좀|도(?![가-힣])|please|need/.test(l) || x.length <= 6); };
      const clear = L.some(isAsk), its = !clear && done && L.filter(x => !inClean(lower(x)) && !isDefectText(lower(x))).find(x => { const d = read(x); return d.items.length && DICT.doneDeliv.some(q => new RegExp(q, "i").test(t)); });
      if (clear || !m || done) pick("deliv", isAsk, its || (done && m ? m.join(", ") : ""));
      else { const d = read(m.join(", ").replace(/(?:지금|바로|빨리|먼저|우선|오늘) ?(?=[^,]*[0-9])/g, "")); if (d.kind === "deliv") add("deliv", m.join(", "), d, p.kind === "clean"); }
    }
    if (p.kind !== "lost" && LOSTW.test(t)) pick("lost", x => LOSTW.test(x) && LOSTSURE.test(x) && !isDefectText(lower(x)) && read(x).kind === "lost", "분실물");
    if ((p.kind === "defect" || p.kind === "lost") && CLEANW.test((REQW.test(t) ? t : t.replace(CLSLOW, " ")).replace(CONDCL, " "))) pick("clean", x => { const l0 = lower(x).replace(CONDCL, " "), l = REQW.test(l0.replace(CLSLOW, " ")) ? l0 : l0.replace(CLSLOW, " "); return CLEANW.test(l) && !isDefectText(l) && !LOSTW.test(l); }, "청소");
    if (used.size && !p.amb) p = Object.assign({}, p, { frag: L.filter(x => !used.has(x)).join(", ") || body });
    return [p].concat(out);
  }
  const HASQ = new RegExp("[0-9]+(?!\\s*(?:시|분|층|호))|(?:" + KO1 + ")\\s*" + QUNIT, "i");
  // 한 마디에 섞인 물건: 수 + 단위 또는 요청 말이 바로 붙어 있는 것만("생수 2병 에어컨 고장" · "세탁기 고장 세제 필요")
  const ITEMN = new RegExp(ITEMW + "\\s*(?:" + KO1 + "|[0-9])", "i");   // 물건 바로 뒤에 수
  const LACK = /부족|모자라|모자람|떨어졌|(?<!필요 ?)없(?:대|어요|습니다|다고|고(?! ?싶))/;
  const MIXED = new RegExp("(?:" + DICT.items.water.concat(["big", "small", "roll", "tissue", "pillow", "blanket", "bset", "topper", "detergent", "bag", "hanger", "iron"].flatMap(k => DICT.items[k]), DICT.towelFallback).join("|") + ")(?:(?:은|는|도|을|를)?\\s*(?:(?:지금|바로|빨리|먼저|우선|오늘) ?)*(?:[0-9]{1,5}|" + KO1 + ")\\s*" + QUNIT + "|(?:도|좀|을|를)?\\s*(?:좀\\s*)?(?:필요|주세요|부탁|갖다 ?주|가져다 ?주))", "gi");
  // ---- 기록에 안 쓰인 요청 말(재검수 2026-12-23 N3 · N6 · N7) --------------------------------------
  //   한 글에서 일부만 기록되면 나머지가 말없이 사라지고 해석이 있는 글은 AI로도 안 감 → 남은 요청 토막을 건 하나로 더함(kind none + need check + left).
  //   서버에는 "호수만 있고 요청을 못 읽은 건"과 같은 모양(0088)이라 「확인 필요」 숫자에도 잡힘. 화면은 「이 부분은 기록 안 됨: ○○」 + [불출로 · 시설로 · 그냥 대화]
  //   인사 · 이미 한 일 · 거절 · 묻는 말 · 전달 방법("문 앞에 놔 주세요")에는 뜨지 않게: 아는 말(LSTOP)을 지우고 이름이 남을 때만
  const LCOMPL = /묻(?:어|었|은)|더럽|더러|얼룩|찢어|젖어|젖었|지저분|피 ?자국|머리카락|(?<![가-힣])(?:춥|추워|덥|더워)|떨어졌/;   // 불만 · 상태 말
  const LFORCE = /(?<![가-힣])화(?:가|를)? ?(?:나|났|내|냈)|컴플레인|불만|항의|환불|보상|매니저|책임자|경찰|(?<![0-9])119(?![0-9])|구급|아프(?:시|세|다|대)|다치|다쳤|쓰러/;   // 사람이 꼭 봐야 하는 말
  const LASK = /부탁|주세요|주셔|주십|주실|주시|해 ?주|줘(?![가-힣])|달래|달라|없대|없어요|없습니다|없다고|없고|없음|부족|모자라|심해|심하|안 ?돼|안 ?되|안 ?됨|필요|원하|원해|바꿔|갈아|빌려|느려|추가|요청|이상해|불편/;
  const LSTOP = new RegExp("^(?:" + "셋트 풀세트 풀셋트 부탁 주세 주셔 주시 주십 주실 달래 달라 드려 드리 드릴 요청 필요 원하 원해 추가 감사 고맙 고마 수고 죄송 안녕 확인 체크 연락 알려 말씀 전화 답장 답변 회신 공유 보고 문의 물어 여쭤 궁금 지금 바로 빨리 얼른 긴급 오늘 이따 잠시 나중 아직 먼저 우선 가능 최대한 되도록 조금 다시 계속 자꾸 너무 많이 아주 정말 진짜 모두 전부 전체 각각 같이 함께 그리고 그런데 근데 혹시 그냥 일단 이제 아까 방금 어제 내일 모레 매일 하루 이번 오전 오후 아침 점심 저녁 새벽 시간 까지 부터 이후 이전 정도 대략 하나 다섯 여섯 세트 박스 손님 고객 게스트 투숙 여성 남성 어른 가족 일행 께서 직원 프론트 키핑 시설 하우스 메이드 객실 본관 신관 아래 문고리 고리 현관 입구 초인종 노크 직접 전달 갖다 가져 갖고 가지 놔 놓 놨 두고 두시 두면 둬 걸어 넣어 올려 보내 채워 비치 준비 챙겨 들어 오시 오셔 가서 가셔 가시 올라 내려 방문 부재 외출 계시 계신 계세 복귀 퇴실 입실 체크인 연박 있 없 하 해 했 되 돼 된 될 않 못 때문 이라 이고 이에 이신 입니다 예요 인데 으로 작은 새로 깨끗 여분 여유 기본 종류 사이즈 수량 개수 봐 봐서 고쳐 고치 수리 점검 조치 처리 해결 교체 교환 바꿔 갈아 부족 모자라 심하 심해 불편 이상 문제 상태 부분 이랑 하고 저희 우리 제가 여기 거기 이거 그거 이것 그것 말고 대신 빼고 괜찮 됩니다 됐 걸로 것으로 차가 따뜻 시원 미지근 끝내 끝나 진행 아니 취소 치워 버려 수거 비워 회수 시까지 시부터 시쯤 시에 시경 시반 분까지 분뒤 와서 와주 와요 오면 와야 가주 정비 청소 재실 한테 때문 들러 맞춰 해달 빠르 신속 조심 천천 조용 최소 이상한 정상 나가 나오 나와 들어 받 아무 그대로 별도 따로 특별 개인 사용 이용 쓰실 쓰신 쓴다 그쪽 이쪽 저쪽 걸어 걸려 맡아 맡겨".split(" ").concat(["바스", "페이스", "큰거", "큰것", "작은거", "작은것", "누르", "말아", "보관", "환기", "뿌려", "사진", "영상", "나머지", "대로", "인스펙", "특이", "켤레", "묻어", "묻었", "묻은", "만족", "전해", "리터", "다음", "급해", "급합", "급하", "쓰레기", "분이세", "분이에", "분이요", "사이", "바랍", "바라", "뵙", "덕분", "떨어졌", "떨어진"]).join("|") + ")|^(?:줘|급|좀|더|또|각|총|합|밤|뒤|후|전|쯤|경|한|두|둘|세|셋|네|넷|개|병|장|롤|분|방|룸|호|층|문|앞|안|밖|옆|위|벨|와|수|것|거|게|때|중|만|도|은|는|이|가|을|를|에|의|큰|새|양|쪽|씩|랑|과|및|넵|아|어|음|그|저|좋|걸|곳|끝|말|날|뭐|왜|잘|꼭|막|늘|몇|명|인)(?:은|는|이|가|을|를|도|만|의|에|로|으로|씩|요|서|에서|께서|들|까지|부터|이랑|랑|과|와|하고|이라|이고|라|쯤|정도)*$");
  const LBABY = /^(?:아기|아이)(?:가|도|는|랑|이랑|들|용)?$/;
  const LONE = /^(?:물|짐|컵|빗|칼|책|솜|끈|자|솥|잔|죽|김|차|얼음)(?:도|을|를|이|은|만|좀)?$/, LPART = /(?:이랑|랑|하고|으로|로|에서|에게|한테|이요|요|도|을|를|이|가|은|는|만|좀|과|와|의|에)$/;
  const lnoun = w => { const x = w.replace(/[^가-힣]/g, ""); return !!x && (LONE.test(x) || (x.length >= 2 && !LSTOP.test(x) && !LBABY.test(x) && !/님(?:께|이|은|한테|께서)?$/.test(x) && x.replace(LPART, "").length >= 1 && !new RegExp(ITEMW, "i").test(x))); };
  const LDONE = /이제 ?(?:잘 ?)?(?:나와|나옵|돼|됩|되)|(?:다친|아픈|불편한) ?(?:데|곳)(?:는|은)? ?없|갈았|뚫었|닦았|치웠|고쳤|(?:는|하) ?중(?:인|입|이|$)|끝났|끝냈|됐(?:어|습|음)|옮겼|옮김|드렸|드림|완료|처리 ?(?:했|함)|전달 ?(?:했|함)|넣었|넣어 ?(?:둠|뒀|놨)|놨|뒀|했(?:어요|습니다|음|고)|하였|고쳤|해결|맡겼|찾아 ?가|가져 ?가셨/, LQUES = /(?:나요|까요|가요|는지|은지|인지|냐|[?？])[\s.!~]*$/;
  const LJOIN = new RegExp("^\\s*(?:하나|둘|셋|넷)?\\s*(?:(?:이랑|랑|하고|과|와|및|그리고|도)\\s+|[,&+]\\s*)([가-힣]+)"), LPRE = /([가-힣]+?)(?: ?(?:하나|둘|셋|[0-9]+ ?(?:개|병|장)))?(?:이랑|랑|하고|과|와| 및)\s*$/, LQN = new RegExp("([가-힣]+)\\s*(?:[0-9]{1,3}|한|두|세|네|다섯)\\s*(?:개|병|장|통|세트|박스|켤레|짝|벌|쌍|자루|권|캔|잔|컵|봉지|팩)", "g");
  // 요청이 아니라 사정을 알리는 말
  const LCTX = /온대|온답|(?:신|셨|시)(?:대|다고|답니다)(?!.*싶)|(?:거|쪽)(?:예요|이에요|래요|이래요)|고생|왔대|자고|(?:은|는) 있(?:어요|습니다)|들어온|기다리|주무|잠을|자고 ?있|주무셨|추우|더우|비어|비워|계세요|계셔|계신|계십|나가셨|나가신|나가세|나가심|나가시|외출|들어오|들어가셨|도착|오신대|오셨|만족|똑같|회의|미팅|빨래|까신다|아니고|급한|늦어도|놀라|불편해|내놨|내놓|밖에|드셔야|받을게|받으신|쏟|재부팅|돌아오|복귀|때문|해서요|이라서|라서요|있어서|아파서|괜찮|잠깐|퇴실|입실|인스펙|체크인|체크아웃|했대|했어|했습|하셨|갔습|갔어|왔어|왔습|봤|가져왔|찾았|드릴게|갈게|할게|하겠|예정|중입|중이|잘 ?(?:나|되|돼|작동)|알겠|확인했/;
  const LMOVE = /(?:방|객실|룸)(?:을|를|도|좀)? ?(?:바꿔|변경|이동|옮)/, LTIME = /(?:체크 ?아웃|퇴실|레이트|체크 ?인|입실|얼리)[^,.\n]{0,12}(?:해 ?주|부탁|가능|연장|미뤄|늦[춰춘추]|당겨|늦게|일찍|달래|요청|원하|[0-9] ?시)/;
  const askDo = l => /[왔됐었있]는지 ?(?:좀 ?)?확인 ?(?:부탁|해 ?(?:주|달))/.test(l) && !/퇴실|입실|청소|정비/.test(l) && !known0(l) && !isDefectText(l);
  const known0 = l => new RegExp(ITEMW, "i").test(l) && !/택배/.test(l);
  function leftover(L, body, room, ctx) {   // L = 이 방에서 이미 만든 건들 → 남은 토막 글 또는 ""
    if (!/[가-힣]/.test(body)) return "";   // 한글 없는 글은 AI가 늘 읽음(294)
    const C = DICT.clean, one = Object.assign({}, ctx, { noStock: true }), rm = new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + room + "(?![0-9])\\s*호?", "gi");
    const has = k => L.some(q => q.kind === k), ids = new Set([].concat(...L.map(q => (q.items || []).map(i => i.id).concat((q.qx || []).map(i => i.id))))), cl = L.filter(q => q.kind === "clean");
    { const lb = lower(body); if (lb.length === body.length) { const bl = blankRefuse(lb).t; body = body.split("").map((c, i) => bl[i] === " " ? " " : c).join(""); } }
    const X = body.split(CLAUSE).map(x => (x || "").replace(rm, " ").trim()).filter(Boolean), out = [], ask = LASK.test(lower(body)) || LCOMPL.test(lower(body)) || HASQ.test(lower(body).replace(rm, " "));
    X.forEach(x0 => {
      const l0 = lower(x0), x = x0; if ((ctx.extra || []).some(e => e && e.kind === "chat" && e.phrase && l0.includes(lower(e.phrase)))) return;
      let l = blankRefuse(l0).t; let cut = false; C.none.forEach(p => { const y = l.replace(new RegExp("(?:" + p + ")[가-힣]*", "gi"), " "); if (y !== l) { cut = true; l = y; } });
      if (cut && cl.length && !LASK.test(l) && !HASQ.test(l)) return;
      if (l0.match(ENDSURE) && !AGAIN.test(l0) && !REQW.test(l0)) return;
      { const ph = (ctx.extra || []).filter(e => e && e.phrase && l0.includes(lower(e.phrase))); if (ph.length && L.length && !lower(ph.reduce((y, e) => y.split(lower(e.phrase)).join(" "), l0)).split(/[^가-힣]+/).some(lnoun)) return; }   // 사람이 더한 사전 낱말은 이미 읽힘
      if (/필요 ?(?:가 ?|는 ?|도 ?)?없(?!이)|필요 ?(?:하지|치) ?않|안 ?필요|괜찮(?:대|다|아요|습)|안 ?(?:주셔도|줘도|하셔도|해도)|됐(?:대|다고)/.test(l0) && !/(?:말고|대신|지만|는데) /.test(l0)) return;   // 모르는 물건을 거절한 말("샴푸는 필요없대요")
      { const m = /([가-힣]{2,}?)(?:이|가|도|은|는)? ?있(?:나요|을까요|냐고)/.exec(l); if (m && lnoun(m[1]) && !new RegExp(ITEMW, "i").test(l) && !/재고|문제|이상|사람|손님|시간|연락|위치|계획|예약|빈방|자리|어디|언제|누가|누구|무슨|하고|가고|수$/.test(m[1] + (/어디|언제|누가/.exec(l) || [""])[0])) { out.push(x); return; } }   // "가습기 있나요" = 모르는 물건을 찾는 말
      if ((CLSLOW.test(l) || /^\s*(?:(?:좀|조금|많이|더|너무) ?)*(?:오래 ?걸|늦(?:어(?!도)|을|습)|지연|밀렸)/.test(l)) && !REQW.test(l) && !new RegExp(ITEMW, "i").test(l) && !isDefectText(l)) return;   // "청소가 생각보다 오래 걸릴 것 같습니다" = 알리는 말
      if (askDo(l)) { out.push(x); return; }   // "택배 왔는지 확인 부탁" = 사람이 할 일
      if (!l.trim() || isAskOnly(l) || (LQUES.test(l) && !REQW.test(l)) || (LDONE.test(l) && !REQW.test(l))) return;
      if (isDefectText(l) && has("defect")) return;
      if (LFORCE.test(l) && !LDONE.test(l)) { out.push(x); return; }
      if (LMOVE.test(l) || (LTIME.test(l) && !isDefectText(l) && !CLEANW.test(l) && !new RegExp(ITEMW, "i").test(l))) { out.push(x); return; }   // 방 바꾸기 · 퇴실 시각 = OPS가 자동으로 만들 기록이 없음
      if (isDefectText(l)) { if (!has("defect")) out.push(x); return; }
      const d = parse(room + " " + l, one), known = d.kind === "deliv" ? d.items : [];
      const miss = known.filter(i => !ids.has(i.id) && !(cl.length && (["trash", "swap"].includes(i.id) || (i.id === "big" && cl.some(q => q.only === "towel" || (q.kinds || []).includes("수건 교체"))))));
      if (miss.length && !d.done && (HASQ.test(l) || LASK.test(l))) { out.push(x); return; }
      if (d.kind === "lost" || any(l, DICT.lost)) return;
      const cw = cl.length && (CLEANW.test(l) || any(l, C.trash) || any(l, C.bed)), ks = known.length ? [...l.matchAll(new RegExp(ITEMW + RQTY, "gi"))] : [];
      if (ks.length || cw) {   // 아는 물건 · 청소와 나란히 묶인 모르는 이름만("수건 두 장이랑 슬리퍼")
        const w = []; ks.forEach(m => { const a = LJOIN.exec(l.slice(m.index + m[0].length)), b = LPRE.exec(l.slice(0, m.index)); if (a) w.push(a[1]); if (b) w.push(b[1]); });
        for (const m of l.matchAll(LQN)) w.push(m[1]);
        { const m = /((?:[가-힣]+ ){0,2}[가-힣]+) ?문의/.exec(l); if (m && !new RegExp(ITEMW, "i").test(m[1])) { out.push(m[0]); return; } }
        for (const m of l.matchAll(/([가-힣]+) ?(?:하나|둘|셋)(?=요|만|도|씩|더|[^가-힣]|$)/g)) w.push(m[1]);
        if (/(?:이랑|랑|하고) /.test(l)) l.split(/[^가-힣]+/).forEach(y => w.push(y));   // "이불 1개랑 컵이랑 슬리퍼 2켤레"
        [...new Set(w.map(y => y.replace(/(?:이랑|랑|하고)$/, "")))].filter(y => lnoun(y) && !LCOMPL.test(y) && !(/^침구류?$/.test(y) && (BSET.every(k => ids.has(k)) || cl.some(q => (q.kinds || []).includes("침구 교체")))) && !/^물(?:도|이|을|만|은)?$/.test(y)).forEach(n => { const base = n.replace(/(?:도|을|를|좀)$/, "") || n, m = new RegExp(n + "\\s*(?:[0-9]{1,3}|한|두|세|네|다섯)\\s*(?:개|병|장|통|세트|박스|켤레|짝|벌|쌍|자루|권|캔|잔|컵|봉지|팩)").exec(l); out.push(m ? m[0] : base); }); return;
      }
      if (d.kind === "clean" || d.kind === "hand" || any(l, DICT.hand)) return;
      const nouns = l.replace(/[0-9]+ ?(?:시|분|일|월|층|호|박|명|인|원)[가-힣]*/g, " ").split(/[^가-힣]+/).filter(lnoun), qn = [...l.matchAll(LQN)].some(m => lnoun(m[1])) || /[가-힣] (?:하나|둘|셋)(?:요|만|더|만요| 더)?[\s.!~]*$/.test(l);
      if (nouns.length && (LASK.test(l) || (LCOMPL.test(l) && !has("defect") && !cl.length) || /도 ?(?:다 ?)?떨어졌/.test(l) || qn || (ask && nouns.length === 1 && l.trim().split(/\s+/).length === 1 && l.trim().length <= 8 && !/[요다음함]$/.test(l.trim())) || (!LCTX.test(l) && !(has("defect") && LCOMPL.test(l)) && nouns.some(y => !/(?:요|다|고|서|게|며|면|지만|는데)$/.test(y))))) out.push(x);   // 기록에 쓰이지 않은 토막은 인사 · 끝난 말 · 질문 · 사정 설명이 아니면 모두 보임(Ops · 재검수 ① 2026-12-23)
    });
    return out.join(", ").slice(0, 120);
  }
  // 이미 한 일 · 묻는 말 마디를 따로 떼고 나머지 요청을 읽음(재검수 N11 · N12): "생수 드렸고 에어컨 봐주세요" = 한 불출 + 시설, "수건 2장 줬는데 베개도 달래요" = 베개만, "지갑 두고 가셨고 청소 완료했어요" = 분실물
  const BGDONE = /(?:줬|드렸|갖다 ?놨|넣어 ?(?:놨|뒀))(?:는데|지만)/, CLDONE = /(?:청소|정비|세팅)(?:는|은|도|를)? ?(?:다 ?|이미 ?)?(?:완료|끝냈|끝났|마쳤|마무리 ?(?:했|됐|완료)|했(?:어요|습니다|음|고))/;
  function splitDone(p, body, ctx) {
    const t = lower(body).replace(/\s+/g, " "), rs = findRooms(t, ctx.rooms), room = p.room || (rs[0] && rs[0].no) || ""; if (!room || p.amb || p.kind === "stock" || p.kind === "multi") return null;
    const one = Object.assign({}, ctx, { txtBld: textBld(t, room) || ctx.txtBld || "", ownBld: textBld(t, room) || ctx.ownBld || "", noStock: true }), read = x => parse(room + " " + x, one);
    const X = body.split(CLAUSE).map(x => (x || "").replace(new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + room + "(?![0-9])\\s*호?", "gi"), " ").trim()).filter(Boolean); if (X.length < 2) return null;
    const done = [], rest = []; let bg = false, cut = false, cd = false, bgw = null;
    X.forEach(x => { const l = lower(x), it = new RegExp(ITEMW, "i").test(l);
      if (it && BGDONE.test(l)) bgw = bgw === null ? (l.match(new RegExp(ITEMW, "gi")) || []).filter((w, i, L) => L.indexOf(w) === i) : [];
      if (it && (BGDONE.test(l) || (OUTSIDE.test(l) && !REQW.test(l) && X.some(y => y !== x && new RegExp(ITEMW, "i").test(y) && HASQ.test(y))))) { bg = cut = true; return; }
      if (!askDo(l) && isAskOnly(l) || (CLDONE.test(l) && !NOTCLEANED.test(l) && !NOTDONECL.test(l) && !REQW.test(l))) { cut = true; if (!isAskOnly(l)) cd = true; return; }
      const d = it && !isDefectText(l) ? read(x) : null; if (d && d.done && d.kind === "deliv") { done.push(Object.assign(d, { frag: x })); cut = true; } else rest.push(x); });
    if (cut && !rest.length && p.kind === "clean" && cd && done.length) return done;   // "청소 끝났고 생수 2병 채워놨어요" = 한 불출만
    if (!cut || !rest.length) return null;
    if (p.kind === "clean" && cd && !any(lower(rest.join(", ")), DICT.clean.stay) && !CLEANW.test(lower(rest.join(", ")))) { const x = read(rest.join(", ")); if (x.kind === "none") return [Object.assign({}, p, { kind: "chat", kinds: [], from: "", to: "", only: "" })]; }   // "청소 다 했어요 인스펙 부탁드려요" = 청소 요청이 아님
    if (bg && bgw && bgw.length === 1 && rest.length === 1 && !new RegExp(ITEMW, "i").test(lower(rest[0])) && !isDefectText(lower(rest[0])) && /^\s*(?:[0-9]{1,2}|하나|둘|셋|한|두|세|네)\s*(?:개|병|장|롤)? ?더/.test(rest[0])) rest[0] = bgw[0] + " " + rest[0];   // "수건 2장 줬는데 하나 더 달래요" = 수건 1
    const rb = rest.join(", "), q = read(rb), left = ["deliv", "defect", "lost", "clean"].includes(q.kind) ? "" : leftover([], rb, room, one);
    if (!left && !["deliv", "defect", "lost", "clean"].includes(q.kind)) { if (bg && !done.length && p.kind === "deliv" && LASK.test(lower(rb))) return [Object.assign({}, p, { need: "check" })]; return null; }   // "수건 2장 줬는데 하나 더 달래요" — 무엇을 몇 개인지 모름
    if (p.need && !q.need && p.need !== "check") q.need = p.need;
    return ((A, B) => A.concat(B))(pieces(Object.assign(q, { room, rid: q.rid || p.rid, urgent: q.urgent || p.urgent, frag: rb }), rb, one), done);
  }
  // "생수 취소하고 수건 2장 주세요" = 취소 한 건 + 불출 한 건(재검수 X4) — 취소 마디를 떼고 나머지를 읽음. 돌려줌 = null(나눌 것 없음) | { rest, cx }
  function cutCancel(body, room, ctx) {
    if (!room || !/취소/.test(body)) return null; const II = new RegExp(ITEMW, "i"), rm = new RegExp("(?:" + BLDW + "\\s*-?\\s*)?(?<![0-9])" + room + "(?![0-9])\\s*호?", "gi");
    const X = body.split(CLAUSE).map(x => (x || "").replace(rm, " ").trim()).filter(Boolean), isC = x => /취소(?!했다가)/.test(x) && !/취소 ?(?:는 ?|가 ?)?(?:아니|말고|하지 ?마|안)/.test(x) && II.test(x), C = X.filter(isC), R = X.filter(x => !isC(x));
    if (!C.length || !R.some(x => { const l = lower(x); return II.test(l) || isDefectText(l) || CLEANW.test(l) || LOSTW.test(l); })) return null;
    const b = textBld(lower(body), room), pre = (b ? (b === "main" ? "본관 " : "신관 ") : "") + room + " ", q = parse(pre + C.join(", ").replace(/취소[^,]*/g, "취소요"), Object.assign({}, ctx, { noStock: true })); if (!q.cxl) return null;
    return { rest: pre + R.join(", "), cx: Object.assign(q, { frag: C.join(", ") }) };
  }
  function pieces(p, body, ctx) {
    const sp = splitDone(p, body, ctx); if (sp) return sp;
    const L = withRest(p, body, ctx); if (p.amb || !p.room || !["deliv", "defect", "lost", "clean", "none", "chat"].includes(p.kind) || p.need === "room") return L;
    if (p.ended === "sure") return L;
    if (p.cxl || (p.kind === "none" && p.left)) return L;
    if (p.kind === "none" && !p.need && /^\s*(?:쓰레기|분리 ?수거|재활용)[\s.!~]*$/.test(lower(body).replace(new RegExp("(?:" + BLDW + "\\s*-?\\s*)?" + p.room + "\\s*호?"), " "))) return [Object.assign({}, p, { need: "check", left: "쓰레기" })];
    const x = leftover(p.kind === "none" || p.kind === "chat" ? [] : L, body, p.room, ctx); if (!x) return L;
    if (p.kind === "none" && !p.need) return [Object.assign({}, p, { left: x })];   // 규칙이 통째로 못 알아본 글: AI가 읽음(서버로는 지금처럼 해석 없이). 화면은 기다리지 않고 「확인 필요」를 보임
    if (p.kind === "none" || p.kind === "chat") return [Object.assign({}, p, { kind: "none", items: [], need: "check", left: x })];
    return L.concat([{ ok: true, src: "rule", kind: "none", room: p.room, rid: p.rid, items: [], item: "", qty: 0, how: "", lang: p.lang, ko: "", en: "", urgent: false, need: "check", left: x, frag: x }].map(q => p.nobld ? Object.assign(q, { nobld: p.nobld }) : q));
  }
  function single(t0, ctx) {
    { const rs = findRooms(lower(t0).replace(/\s+/g, " "), ctx.rooms), c = rs.length ? cutCancel(t0, rs[0].no, ctx) : null; if (c) { const g = single(c.rest, ctx), L = g.kind === "multi" ? g.list : [Object.assign({ frag: c.rest }, g)]; return { ok: true, src: "rule", kind: "multi", list: L.concat([c.cx]), urgent: any(lower(t0), DICT.urgent), lang: g.lang, ko: "", en: "", room: "", rid: "", items: [], ...(g.sos ? { sos: g.sos } : {}) }; } }
    const p0 = parse(t0, ctx), p = p0.room || p0.need || p0.kind !== "none" ? p0 : Object.assign({}, p0, roomOnly(t0, ctx)); let list = pieces(p, t0, ctx); if (p !== p0 && list.length === 1 && list[0].kind === "none" && !list[0].left) list = [p0];
    const sos = (list.find(q => q.sos) || {}).sos;
    return list.length < 2 ? (list[0] === p || list[0] === p0 ? list[0] : Object.assign(list[0], { lang: p.lang })) : { ok: true, src: "rule", kind: "multi", list: list.map(q => Object.assign({ frag: t0 }, q)), urgent: any(lower(t0), DICT.urgent), lang: p.lang, ko: "", en: "", room: "", rid: "", items: [], ...(sos ? { sos } : {}) };
  }
  // 못 읽은 글의 호수(화면의 「확인 필요」 단추용) — 근무 동으로 못 정하면 rid 빈칸
  function roomOnly(t0, ctx) { const t = lower(t0).replace(/\s+/g, " "), rs = findRooms(t, ctx.rooms); if (!rs.length) return {}; const x = parse(rs[0].no + " 생수 1병", Object.assign({}, ctx, { txtBld: textBld(t, rs[0].no) || ctx.txtBld || "", ownBld: textBld(t, rs[0].no) || ctx.ownBld || "", noStock: true })); return { room: rs[0].no, rid: x.rid || "" }; }
  // "302,304,305 생수"처럼 쉼표 뒤를 붙여 쓴 호수(재검수 A10): 이어진 수가 모두 객실 목록에 있고 뒤에 단위(원 · 개 …)가 없을 때만 쉼표 뒤를 띄어 읽음 — 호수 찾기 규칙(roomHits)은 서버 chat_rooms(0098)와 같게 그대로 둠
  function openCommas(x, rooms) {
    if (!(rooms || []).length) return x;
    const known = new Set(rooms.map(id => String(id).split("-").slice(1).join("-")));
    return x.replace(new RegExp("(?<![0-9,.:])[0-9]{3,4}(?:,[0-9]{3,4})+(?![0-9,.:]*[0-9])(?!\\s*" + DICT.notRoomAfter + ")", "g"), m => m.split(",").every(n => known.has(n)) ? m.split(",").join(", ") : m)
      .replace(new RegExp("(?<=[^0-9\\s]),([0-9]{3,4})(?![0-9]|[,.:][0-9])(?!\\s*" + DICT.notRoomAfter + ")", "g"), (m, n) => known.has(n) ? ", " + n : m);   // "302 생수 2병,304 수건 1장"
  }
  const leadAt = (x, at) => { const m = LEAD.exec(x.slice(Math.max(0, at - 16), at)); return m ? textBld(lower(m[0]) + " 1000", "1000") : ""; };   // 호수 바로 앞에 쓴 동("신관 1203" → annex), 없으면 ""
  function parseMany(text, ctx) {
    ctx = ctx || {};
    const t0 = openCommas(String(text || ""), ctx.rooms).replace(/ ?(?:있는지|되는지|가능한지|있냐고|되냐고) ?(?:물어|여쭤|문의)[가-힣]*(?:서|니까|는데)(?=\s)/g, "");   // "가습기 있는지 물어보셔서 하나 올려주세요" = 달라는 말
    // 둘째부터 단위가 붙은 수("1317 205 bottles water")는 호수로 나누지 않음
    const QU = new RegExp("^\\s*" + QUNIT, "i"), occOf = x => { const L = roomHits(x, ctx.rooms); return L.filter((o, i) => !i || !QU.test(x.slice(o.end))); };
    const tb0 = textBld(lower(t0), ""), all = [...new Set(occOf(lower(t0)).map(o => o.no + "|" + (leadAt(lower(t0), o.at) || tb0)))];   // 같은 호수라도 본관 1203 · 신관 1203은 두 방(재검수 A10)
    if (all.length < 2) return single(t0, ctx);
    if (any(lower(t0), DICT.stock)) { const p = parse(t0, ctx); if (p.kind === "stock" && all.every(no => (p.lines || []).some(l => l.qty === parseInt(no, 10)))) return p; }   // "재고 바스 1203 페이스 1204"
    // 글 전체에 한 동만 쓰였으면("신관 1203, 1204 생수") 동 낱말이 없는 조각에도 그 동(조각에 동 낱말이 있으면 그것이 먼저)
    const tb = tb0; if (tb) ctx = Object.assign({}, ctx, { txtBld: tb });
    const segs = [], bareSeg = x => { const o = occOf(lower(x)); return o.length > 0 && JOIN.test(x.split(new RegExp(o.map(k => k.no).join("|"))).join(" ")); };
    // 쉼표 · 줄바꿈으로 나란한 호수("1203, 1204 생수 2병" · "1203 생수 2병, 1204")도 빈칸으로 쓴 것과 같게(Ops 11기 판단 — 한 방만 기록하면 다른 방이 빠짐)
    t0.split(SPLIT).map(x => x.trim()).filter(Boolean).forEach((x, i, L) => {
      const k = segs.length - 1, has = findRooms(lower(x), ctx.rooms).length > 0;
      if (k >= 0 && has && (bareSeg(segs[k]) || (bareSeg(x) && i === L.length - 1 && findRooms(lower(segs[k]), ctx.rooms).length))) segs[k] += " " + x; else segs.push(x);
    });
    const groups = []; let shared = false, sharedT = false, sharedUrg = false, run = []; const pend = [];
    const reqWords = x => { const t = lower(x); return isDefectText(t) || any(t, DICT.lost) || any(t, DICT.clean.stay) || any(t, DICT.clean.full) || any(t, DICT.clean.towelOnly)
      || any(t, DICT.clean.none) || new RegExp(BEDREQ, "i").test(t) || DICT.towelFallback.some(p => new RegExp(p, "i").test(t)) || Object.keys(DICT.items).some(id => any(t, DICT.items[id].concat(ITEMX[id] || [])))
      || (ctx.items || []).some(it => it && [it.ko, it.en].filter(Boolean).some(n => t.includes(lower(n)))) || (ctx.extra || []).some(e => e && e.phrase && t.includes(lower(e.phrase))); };
    const share = x => { const t = lower(x), u = any(t, DICT.urgent); const tm = cleanTime(t); if (tm && !u && !(tm.k === "range" || tm.k === "from")) sharedT = true; else if (u || tm) { shared = true; if (u) sharedUrg = true; } };
    segs.forEach(sg => {
      const lw = lower(sg), src = lw.length === sg.length ? sg : lw, occ = occOf(lw);
      if (occ.length) {
        const L = occ.length > 1 ? cutRooms(src, occ, reqWords) : [{ no: occ[0].no, txt: sg }];
        if (occ.length > 1) { const h = src.slice(0, occ[0].at); if (!reqWords(h)) share(h); }   // "긴급 1203 … 1204 …"
        run = [];
        L.forEach(r => {
          const tx = lower(r.txt), b = leadAt(tx, tx.search(new RegExp("(?<![0-9])" + r.no + "(?![0-9])"))) || tb; let g = groups.find(x => x.no === r.no && x.b === b) || (b ? null : groups.filter(x => x.no === r.no).pop());   // 동을 안 쓴 같은 호수 = 바로 앞에 말한 그 방
          if (g) g.txt.push(r.txt); else groups.push(g = { no: r.no, b, txt: pend.splice(0).concat([r.txt]) });
          if (r.amb) g.amb = true; if (r.chk) g.chk = true; if (r.run) run.push(g);
        });
      } else if (reqWords(sg)) {
        if (run.length) run.forEach(g => { g.txt.push(sg); g.amb = true; });   // "1203 1204, 생수 2병"
        else if (groups.length) groups[groups.length - 1].txt.push(sg); else pend.push(sg);
      } else if (groups.length && !run.length && leftover([], sg, "0", ctx)) groups[groups.length - 1].txt.push(sg);   // "1203 생수 2병, 샴푸도 주세요, 1204 …"의 샴푸 — 표시 없이 빠지지 않게
      else share(sg);
      // 그 밖("부탁해요" · "감사합니다")은 건에 붙이지 않는다
    });
    if (pend.length && groups.length) groups[0].txt = pend.concat(groups[0].txt);
    if (groups.length < 2) return single(t0, ctx);
    const dayAll = otherDay(t0, ctx.today);
    const full = [].concat(...groups.map(g => {
      let frag = g.txt.join(", "); const cc = g.amb ? null : cutCancel(frag, g.no, g.b ? Object.assign({}, ctx, { txtBld: g.b }) : ctx); if (cc) frag = cc.rest;
      let p = parse(frag, ctx);
      if (p.kind === "chat") p = Object.assign(p, { kind: "none" });
      if (p.kind === "none" && !p.need) p = Object.assign(p, { room: p.room || g.no, need: "check" });   // 호수만 있고 요청을 못 읽음
      if (g.amb && !(p.kind === "deliv" && p.items.length && isEach(frag))) { p.need = "check"; p.amb = true; }   // "302, 304 생수 2병씩" = 방마다 2병(뜻이 하나)
      if (p.kind === "clean" && dayAll && !NOWW.test(frag)) { p.need = "check"; p.why = "day"; }   // "내일 1203 청소, 1204 청소" — 앞에 쓴 날짜는 모든 건에
      if ((shared || g.chk || (sharedT && p.kind === "clean")) && !p.need) { p.need = "check"; if (p.kind === "clean") p.why = "time"; }   // "1203 재실, 1204 재실, 14시까지": 누구 시각인지 모름
      if (sharedUrg) p.urgent = true;   // 건 안의 "급해요"는 그 건만(parse가 봄), 따로 떨어진 "급해요"는 모든 건
      const out1 = g.chk ? withRest(Object.assign(p, { frag }), frag, ctx) : pieces(Object.assign(p, { frag }), frag, ctx).map(x => Object.assign({ frag }, x, x.left && !x.rid ? { rid: roomOnly(g.no, Object.assign({}, ctx, g.b ? { txtBld: g.b } : {}, { ownBld: textBld(lower(frag), g.no) })).rid || "" } : {}));
      return cc ? out1.concat([cc.cx]) : out1;
    })), list = full.slice(0, 10);
    const lang = /[가-힣]/.test(t0) ? "ko" : /[a-z]{2,}/i.test(t0) ? "en" : "";
    const out = { ok: true, src: "rule", kind: "multi", list, urgent: sharedUrg, lang, ko: "", en: "", room: "", rid: "", items: [] };
    { const q = full.find(x => x.sos); if (q) out.sos = q.sos; }
    if (full.length > 10) out.over = full.length - 10;
    return out;
  }
  const NAME = { stock: "재고", clean: "청소 요청", deliv: "키핑 불출", defect: "시설 하자", lost: "분실물", hand: "인수인계", chat: "대화", multi: "여러 건", none: "" };
  const doneSay = s => { const t = lower(s); return LDONE.test(t) && !LASK.test(t) && !LCOMPL.test(t) && !LFORCE.test(t) && !isDefectText(t); };
  OPS.ChatParse = { doneSay, sureBld, QMAX, QCAP, hasMore, parse, parseMany, findRooms, cleanTime, cleanPast, cleanLate, otherDay, roomBlds, textBld, stockNum, stockOf, DICT, NAME };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.ChatParse;
})(typeof window !== "undefined" ? window : globalThis);
