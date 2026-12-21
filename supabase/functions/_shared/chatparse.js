/* 업무 채팅 글 해석 — 1차 낱말 규칙(대표 결정 293 = 가 · 294 = 라, 설계 docs/업무채팅-웹푸시-설계메모.md 4-2 · 4-4)
   - 순수 함수(화면 · 서버 함수 · 시험이 같은 파일을 씀). 서버 함수용 사본: supabase/functions/_shared/chatparse.js(같은 글자 — 시험 ui-chatparse가 비교)
   - 결과 모양(업무 채팅 C · chat-ai와 같음, 2026-12-18):
     { ok:true, src:"rule", kind:"deliv"|"defect"|"lost"|"hand"|"chat"|"none", room:"1713"|"", rid:"main-1713"|"", items:[{id,qty}], item, qty, how, lang, ko:"", en:"", urgent, need?, done?(이미 한 불출 — 331) }
     kind stock = 재고(결정 389 · 390~397, DB 규칙 0092): 재고 낱말 + 품목 + 큰 수("바스 1000 페이스 700" · "생수 3박스 남았어요") 또는 재고를 묻는 글에 단 답장("천 장 7백 장")
       → { ask?:true(묻는 글 — 수 없음), b:"main"|"annex"|"", lines:[{ id, qty?, unit? }], need?:"bld"|"check" } — 한글 수(천 · 7백 · 1천2백 · 만) 읽음, 호수 있는 불출 · 하자 · 청소가 먼저
     kind chat = 인사 · 짧은 답(대표 지시 2026-12-18 "자유 글 정리" 2) — AI · 「확인 필요」에 보내지 않는다
     kind clean = 청소 요청(대표 결정 326 = 가, 2026-12-18): 호수 + 청소 낱말(재실 · 정비 · 청소 · 수건만 · 청소 안 함 …)
       → { from:"HH:MM"|"", to:"HH:MM"|"", kinds:["정비"|"전체 정비"|"쓰레기 수거"|"수건 교체"|"침구 교체"], only:"towel"|"none"|"", pm:true(1~7시를 오후로 봄) }
       "11~15" · "11:00~18:00" = from · to, "15~" · "15시부터" = from만, 시간 없음 = 화면이 기본 정비 시간대(설정 한 곳). "내일" 등 오늘이 아니면 need "check"
     need = "room": 품목 · 하자 · 분실물 낱말은 있는데 호수가 없음 → 화면이 "호수를 넣으면 …으로 보냅니다" 한 줄
     need = "bld": 같은 호수가 본관 · 신관 둘 다 있고 ctx.bld(근무 동) · ctx.home(소속 동)으로 못 정함 → 결과 줄 [본관 | 신관] 1번(rid 빔)
     need = "check": AI가 확실하지 않음(chat-ai가 씀 — 규칙은 쓰지 않음)
   - 엄격하게 시작(4-4): 호수 + 낱말 + 부정 · 해결 표현 없음일 때만. 한 글에 하나(불출 > 하자 > 분실물). 인수인계는 호수가 없어도 됨(기록을 만들지 않음).
   - 낱말 사전은 아래 DICT 한 곳(원칙 4). 품목 id = OPS.Desk.ITEMS · TASKS id 그대로, 부르는 쪽이 ctx.items로 넘기면 그 이름(ko · en)도 낱말로 씀.
   - 손님 정보: 글을 해석만 하고 저장 · 전송하지 않는다(결과에 원문 없음). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const DICT = {
    items: {   // 품목 id → 다른 말(정규식 조각, 소문자 비교)
      // "물" 앞이 한글이면 생수가 아님(분실물 · 세탁물 · 음식물 · 우편물 · 건물 — 단톡 재생 F1, 2026-12-20), 뒤가 "건 · 품 · 들"이어도 아님(물건 · 물품 · 물들다)
      water: ["생수", "(?<![가-힣])물(?![건품들])", "water", "bottled water", "mineral water"],
      // 현장 줄임(단톡 대조 2026-12-19): "큰2 · 큰수 2 · 작수 · 작 3 · 페이스2장 · 바스 2장 · big 2 · 2large · 4small" — 숫자가 붙은 "큰 · 작 · 바스 · 페이스 · big · large · small"만(혼자 쓴 "big!"은 대화)
      big: ["바스 ?타월", "바스 ?수건", "큰 ?수건", "대 ?수건", "bath ?towels?", "large towels?", "big towels?", "큰 ?수(?![가-힣])", "큰(?= ?[0-9])", "바스(?= ?[0-9])", "(?<![a-z])big(?= ?[0-9])", "(?<=[0-9] ?)big(?![a-z])", "(?<![a-z])large(?= ?[0-9])", "(?<=[0-9] ?)large(?![a-z])"],
      small: ["페이스 ?타월", "페이스 ?수건", "작은 ?수건", "소 ?수건", "핸드 ?타월", "face ?towels?", "hand ?towels?", "small towels?", "작 ?수(?![가-힣])", "작(?= ?[0-9])", "페이스(?= ?[0-9])", "(?<![a-z])small(?= ?[0-9])", "(?<=[0-9] ?)small(?![a-z])"],
      roll: ["롤 ?휴지", "두루마리", "화장지", "휴지(?!통)", "toilet ?paper", "toilet ?roll"],
      tissue: ["각 ?티슈", "티슈", "tissues?"],
      pillow: ["베개", "pillows?"],
      blanket: ["이불", "담요", "duvet", "blankets?"],
      topper: ["토퍼", "toppers?"],
      detergent: ["세제", "detergent"],
      bag: ["쓰레기 ?봉투", "봉투", "trash ?bags?", "garbage ?bags?"],
      hanger: ["옷걸이", "hangers?"],
      iron: ["다리미", "스팀 ?다리미", "iron"],
      trash: ["쓰레기 ?수거", "쓰레기 ?버려", "쓰레기 ?치워", "collect trash", "take out (the )?trash"],
      swap: ["수건 ?교체", "수건 ?바꿔", "replace towels?", "change towels?"],
      collect: ["수건 ?수거", "사용 ?수건", "collect (used )?towels?"]
    },
    // 수건만 말하면 바스 타월로 본다(가장 흔한 요청). 결과 줄에서 1번 고칠 수 있음
    towelFallback: ["수건", "타월", "towels?"],
    defect: ["고장", "안 ?돼", "안 ?됨", "안 ?나와", "안 ?나옴", "안 ?켜", "안 ?꺼", "안 ?열려", "안 ?잠겨", "누수", "물이? ?(조금씩 ?)?(새|세)", "안 ?내려(가|갑|감)", "안 ?빠져", "넘쳐", "새요", "샌다", "막힘", "막혔", "역류", "깨짐", "깨졌", "파손", "곰팡이", "냄새", "소음", "고쳐", "수리", "점검 ?필요",
             "broken", "leak", "not working", "doesn'?t work", "won'?t", "clogged", "no hot water", "smell", "noisy", "repair"],
    lost: ["두고 ?감", "두고 ?가", "놓고 ?감", "놓고 ?가", "분실", "습득", "잃어버", "lost", "left behind", "forgot", "found (a |an |the )?"],
    lostThings: ["지갑", "여권", "충전기", "휴대폰", "핸드폰", "안경", "시계", "반지", "목걸이", "귀걸이", "카드", "wallet", "passport", "charger", "phone", "glasses", "watch", "ring"],
    hand: ["다음 ?근무", "인수인계", "야간에", "주간에", "내일 ?아침", "handover", "next shift"],
    negate: ["아님", "아니에요", "아닙니다", "고쳤", "해결", "됐어요", "되었습니다", "됐습니다", "취소", "안 ?주셔도", "진행 ?안 ?(주|하)셔도", "드렸어요", "드렸습니다", "완료했", "전달했", "갖다 ?드렸", "넣어 ?드렸", "켜 ?드렸",
             "fixed", "solved", "resolved", "cancel", "never ?mind", "delivered", "done"],
    how: { hangbell: ["문고리.{0,3}(벨|노크)", "hang.{0,6}(ring|bell|knock)"], hang: ["문고리", "door ?handle", "hang"], hand: ["직접", "벨 ?누르", "벨링", "hand (it )?to", "in person"],
           enter: ["부재", "외출", "안 ?계시", "guest (is )?out"], front: ["프론트로", "프론트에 ?(두|맡)", "to (the )?front"] },
    urgent: ["긴급", "급해요", "급합니다", "급함", "빨리", "urgent", "asap", "right now"],
    // 인사 · 짧은 답(대표 지시 2026-12-18 "자유 글 정리" 2): 호수 · 요청 낱말이 없으면 "대화"(kind chat) — AI · 「확인 필요」에 보내지 않음
    chat: ["감사합니다", "감사해요", "고맙습니다", "고마워요", "수고하세요", "수고하셨습니다", "수고 많으셨", "안녕하세요", "네+", "넵+", "넹", "예", "알겠습니다", "알겠어요", "확인(했습니다|했어요)?", "ㅇㅋ", "ㅇㅇ", "오케이", "좋아요", "좋습니다",
           "👍", "🙏", "👌", "ㅎ+", "ㅋ+", "thank you", "thanks", "thx", "ok(ay)?", "noted", "got it", "good (morning|night|job)", "hello", "hi", "bye", "xie ?xie", "谢谢", "好的", "ありがとう"],
    // 이미 한 불출(결정 331 = 가, 2026-12-19): "남겼어 · 놓고 왔어 · 넣어 둠"처럼 한 일을 쓴 글 = 바로 「완료」 기록(키핑 할 일에 안 올림). 요청 말투("넣어 주세요")는 걸리지 않음
    doneDeliv: ["남겼", "남겨 ?(놨|뒀|둠|놓았|드렸)", "놓고 ?왔", "놔 ?(뒀|둠|놨|드렸)", "넣어 ?(둠|뒀|놨|놓았|드렸)", "넣었", "(갖|가져)다 ?(놨|뒀|둠|드렸|줬)", "걸어 ?(놨|뒀|둠|드렸)", "걸었",
                "두고 ?왔", "채워 ?(놨|뒀|둠|드렸)", "채웠", "전달 ?(했|함|완료)", "드렸", "delivered", "dropped (it |them )?off", "left (it |them )?(at|on|in|by)", "put (it |them )?in"],
    request: ["부탁", "주세요", "필요", "해 ?주", "갖다", "가져다", "please", "need", "bring", "can you"],
    // 청소 요청(결정 326): 호수와 함께 있을 때만. kinds = OPS.Svc.REQ_KINDS 이름 그대로
    clean: { full: ["전체 ?재실", "전체 ?정비", "전체 ?청소", "full clean"], stay: ["재실 ?정비", "재실 ?청소", "정비", "청소", "재실", "make ?up", "clean(ing)?(?! ?x)", "housekeeping"],
             trash: ["쓰레기"], towel: ["수건 ?교체", "수건 ?바꿔"], bed: ["침구", "시트 ?교체", "이불 ?교체"],
             towelOnly: ["수건만", "타월만", "towels? only"], none: ["청소 ?(x|엑스|안 ?함|안 ?해|안 ?해도|필요 ?없|no)", "노 ?청소", "no clean(ing)?", "do not disturb", "dnd"],
             notToday: ["내일", "모레", "tomorrow"] },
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
      pc: ["베개 ?커버", "pillow ?cases?"], dc: ["이불 ?커버", "duvet ?covers?"],
      water: ["생수", "water"], roll: ["롤 ?휴지", "두루마리", "화장지", "toilet ?paper"], tissue: ["각 ?티슈", "티슈"], pillow: ["베개(?! ?커버)"], blanket: ["이불(?! ?커버)", "담요"],
      topper: ["토퍼(?! ?커버)"], detergent: ["세제"], bag: ["쓰레기 ?봉투", "봉투"], hanger: ["옷걸이"], iron: ["다리미"]
    },
    stockTowel: ["수건", "타월", "towels?"],   // 묻는 글에서 "수건" = 바스 · 페이스 두 품목
    // 호수 뒤에 오면 호수가 아닌 단위(시각 · 수량 · 가격 · 층 등)
    // "분실물 · 시계"는 단위가 아님("본관 610 분실물" — 단톡 재생 2026-12-20)
    notRoomAfter: "(?:시(?!계)|분(?!실)|개|병|원|명|박|장|층|일|월|년|%|번째|회|만|천|롤(?!\\s*휴지)|세트|pcs|ml|kg|g\\b)"
  };
  const ROOM_ONLY = /^\s*(?:본관|신관|본|신|main|new|annex)?\s*-?\s*[0-9]{3,4}\s*호?\s*(?:입니다|이에요|예요|요)?[\s.!~]*$/i;
  const TASK_IDS = ["trash", "swap", "collect"];   // 수량이 아니라 할 일(OPS.Desk.TASKS)
  const KNUM = { "하나": 1, "한": 1, "둘": 2, "두": 2, "셋": 3, "세": 3, "넷": 4, "네": 4, "다섯": 5, "여섯": 6, "일곱": 7, "여덟": 8, "아홉": 9, "열": 10,
                 one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const UNIT = "(?:\\s*(?:개|병|장|롤|세트|박스|통|매|ea|pcs|bottles?|rolls?|pieces?))?";
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const any = (t, L) => L.some(p => new RegExp(p, "i").test(t));
  const lower = s => String(s || "").toLowerCase();

  // 호수: 3~4자리 숫자 중 객실 목록에 있는 것(앞뒤 숫자 · 쉼표 · 점 · 쌍점 아님, 뒤에 단위 아님). 서버 0074 chat_rooms와 같은 규칙
  function findRooms(text, roomIds) {
    const re = new RegExp("(?:^|[^0-9,.:])([0-9]{3,4})(?![0-9]|[,.:][0-9])(?!\\s*" + DICT.notRoomAfter + ")", "g");   // 뒤 쉼표 · 점은 숫자가 이어질 때만 막음("1,203" · "12.50") — "1203, 1507"은 호수(결정 350)
    const nums = []; let m;
    while ((m = re.exec(text))) { if (!nums.includes(m[1])) nums.push(m[1]); }
    const ids = roomIds || [];
    return nums.map(n => ({ no: n, ids: ids.filter(id => String(id).split("-").slice(1).join("-") === n) })).filter(x => x.ids.length || !ids.length);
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
  function qtyNear(t, pat) {
    // "생수 3병" · "생수 세 병" · "3병 생수" · "water x3" · "3 water"
    const p = "(?:" + pat + ")";
    const after = new RegExp(p + "\\s*(?:x|×)?\\s*([0-9]{1,2}(?![0-9])|(?:" + Object.keys(KNUM).join("|") + ")(?![가-힣a-z]))" + UNIT, "i").exec(t);
    if (after) return toNum(after[1]);
    const before = new RegExp("(?<![0-9가-힣a-z])([0-9]{1,2}|" + Object.keys(KNUM).join("|") + ")" + UNIT + "\\s*(?:x|×)?\\s*" + p, "i").exec(t);
    if (before) return toNum(before[1]);
    return 1;
  }
  // 시각: "11~15" · "11:00~18:00" · "11시~15시" · "15~" · "15시부터" · "3시 이후"(1~7시는 오후로 봄 — 청소 시간대 10~18시, pm 표시)
  function cleanTime(t) {
    const H = "([0-9]{1,2})(?:[:시]\\s*([0-9]{2}))?\\s*(?:시|분)?";
    const hm = (h, m) => { h = +h; m = m ? +m : 0; if (!(h >= 0 && h <= 24 && m >= 0 && m < 60)) return null; let pm = false; if (h >= 1 && h <= 7) { h += 12; pm = true; } return { v: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"), pm }; };
    const ex = (i, len) => /[0-9]/.test(t[i - 1] || "") || /[0-9]/.test(t[i + len] || "");
    let m = new RegExp("(?:^|[^0-9])" + H + "\\s*(?:~|-|–|부터|에서)\\s*" + H + "(?![0-9])").exec(t);
    if (m) { const a = hm(m[1], m[2]), b = hm(m[3], m[4]); if (a && b && b.v > a.v) return { from: a.v, to: b.v, pm: a.pm || b.pm }; }
    m = new RegExp("(?:^|[^0-9])" + H + "\\s*(?:~|부터|이후|이후로|after)(?![0-9])").exec(t);
    if (m) { const a = hm(m[1], m[2]); if (a) return { from: a.v, to: "", pm: a.pm }; }
    return null;
  }
  const toNum = v => { const n = /^[0-9]+$/.test(v) ? +v : KNUM[lower(v)] || 1; return Math.max(1, Math.min(99, n)); };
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
    const L = [];
    pats.forEach(([id, p]) => { const re = new RegExp(p, "gi"); let m; while ((m = re.exec(t))) { if (!m[0].length) { re.lastIndex++; continue; }
      if (L.some(x => m.index < x.end && m.index + m[0].length > x.at)) continue; L.push({ id, at: m.index, end: m.index + m[0].length }); } });
    return L.sort((a, b) => a.at - b.at);
  }
  // 재고 글이면 결과, 아니면 null. ctx.replyTo = 답장한 글의 해석(묻는 글이면 그 품목 순서로 짝짓기)
  function stockOf(t, ctx) {
    const ask0 = ctx.replyTo && ctx.replyTo.kind === "stock" && ctx.replyTo.ask ? ctx.replyTo : null;
    if (!any(t, DICT.stock) && !ask0) return null;
    let its = stockItemsIn(t, ctx);
    const nums = stockNums(t).filter(n => !its.some(i => n.at < i.end && n.end > i.at));
    const towel = DICT.stockTowel.some(p => new RegExp(p, "i").test(t)) && !its.some(i => i.id === "large" || i.id === "small");
    const bb = textBld(t, "") || "", b = bb || ctx.bld || ctx.home || "";
    const out = lines => Object.assign({ kind: "stock", b: b === "main" || b === "annex" ? b : "", lines }, b === "main" || b === "annex" ? {} : { need: "bld" });
    if (!nums.length) {   // 묻는 글: 재고 낱말 + 물음 낱말, 수 없음
      if (!any(t, DICT.stock) || !any(t, DICT.stockAsk)) return null;
      const ids = its.map(i => i.id).concat(towel ? ["large", "small"] : []).filter((x, i, a) => a.indexOf(x) === i);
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
    const t0 = String(text || ""), t = lower(t0).replace(/\s+/g, " ");
    const lang = /[가-힣]/.test(t0) ? "ko" : /[a-z]{2,}/i.test(t0) ? "en" : "";
    const out = { ok: true, src: "rule", kind: "none", room: "", rid: "", items: [], item: "", qty: 0, how: "", lang, ko: "", en: "", urgent: any(t, DICT.urgent) };
    if (!t.trim()) return out;
    // 사람이 더한 사전(chat_dict, DB 규칙 0078)은 기본 사전 앞에 붙인다: ctx.extra = [{phrase, kind, item}]
    const extra = (ctx.extra || []).filter(x => x && x.phrase && t.includes(lower(x.phrase)));
    const neg = any(t, DICT.negate);
    // 호수
    const rs = findRooms(t, ctx.rooms);
    let room = "", rid = "";
    if (rs.length) {
      room = rs[0].no;
      const ids = rs[0].ids;
      // 두 동에 같은 호수: 글에 쓴 동(신관 · 본관 · 신 1405 · new 914 — 단톡 대조 2026-12-19, 여러 건 글은 ctx.txtBld) → 쓴 사람 근무 동(ctx.bld) → 소속 동(ctx.home) → 못 정하면 need "bld"(결과 줄 [본관 | 신관] 1번, Ops 10기 2026-12-18)
      const pick = b => b && ids.find(id => String(id).split("-")[0] === b);
      const said = textBld(t, room) || ctx.txtBld || "";
      rid = pick(said) || (ids.length === 1 ? ids[0] : (pick(ctx.bld) || pick(ctx.home) || ""));
    }
    // 호수만 쓴 글("신 1210" · "본관 613호" · "1714입니다" — 사진 앞 한 줄, 단톡 재생 F6 2026-12-20) = 대화(사진 설명). AI · 「확인 필요」에 보내지 않는다
    if (rs.length === 1 && ROOM_ONLY.test(t)) return Object.assign(out, { kind: "chat", room, rid });
    // 재고(결정 389): 호수 없는 재고 글 · 재고 물음에 단 답장. 하자 · 분실물 낱말이 있으면 그쪽
    //   호수처럼 보이는 수("바스 1000")가 모두 재고 수량으로 쓰였으면 재고
    if (!ctx.noStock && !any(t, DICT.defect) && !any(t, DICT.lost)) { const sk = stockOf(t, ctx);   // noStock = 서버에 0092가 없음(부르는 쪽이 정함)
      if (sk && (!rs.length || (ctx.replyTo && ctx.replyTo.kind === "stock") || (any(t, DICT.stock) && rs.every(r => sk.lines.some(l => l.qty === +r.no))))) return Object.assign(out, sk); }
    const nb = room && !rid ? { need: "bld" } : {};
    // 품목(사전 + 부르는 쪽이 준 품목 이름)
    const names = {};
    Object.keys(DICT.items).forEach(id => { names[id] = DICT.items[id].slice(); });
    (ctx.items || []).forEach(x => { if (!x || !x.id) return; names[x.id] = (names[x.id] || []).concat([x.ko, x.en].filter(Boolean).map(s => esc(lower(s)))); });
    const items = [];
    const taken = [];
    // 긴 말부터(“수건 교체”가 “수건”보다 먼저)
    const pairs = [];
    Object.keys(names).forEach(id => names[id].forEach(p => pairs.push([id, p])));
    pairs.sort((a, b) => b[1].length - a[1].length);
    pairs.forEach(([id, p]) => {
      if (items.some(x => x.id === id)) return;
      const m = new RegExp(p, "i").exec(t);
      if (!m) return;
      if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return;   // 이미 잡힌 말의 일부
      taken.push([m.index, m.index + m[0].length]);
      items.push({ id, qty: TASK_IDS.includes(id) ? 1 : qtyNear(t, p) });
    });
    // 수건 n세트(결정 411) = 바스 n + 페이스 n. "바스 타월 2세트"처럼 이미 잡힌 말과 겹치면 건너뜀. "수건 셋"(숫자 없음)은 바스 3 + 「확인 필요」
    let setNeed = "";
    const ts = towelSet(t);
    if (ts && !taken.some(([a, b]) => ts.at < b && ts.end > a)) {
      taken.push([ts.at, ts.end]);
      const q = Math.max(1, Math.min(99, ts.n));
      if (ts.amb) { if (!items.some(x => x.id === "big")) items.push({ id: "big", qty: q }); setNeed = "check"; }
      else ["big", "small"].forEach(id => { const x = items.find(i => i.id === id); if (x) x.qty = Math.min(99, x.qty + q); else items.push({ id, qty: q }); });
    }
    // "수건"만 말하면 바스 타월(이미 잡힌 말 · 바스 타월이 있으면 건너뜀)
    if (!items.some(x => x.id === "big")) DICT.towelFallback.some(p => {
      const m = new RegExp(p, "i").exec(t);
      if (!m || taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return false;
      items.push({ id: "big", qty: qtyNear(t, p) }); return true;
    });
    extra.forEach(x => { if (x.kind === "deliv" && x.item && !items.some(i => i.id === x.item)) items.push({ id: x.item, qty: qtyNear(t, esc(lower(x.phrase))) }); });
    const xk = k => extra.some(x => x.kind === k);
    const how = Object.keys(DICT.how).find(k => any(t, DICT.how[k])) || "";
    const isDefect = any(t, DICT.defect) || xk("defect"), isLost = any(t, DICT.lost) || xk("lost") || (any(t, DICT.lostThings) && /(두고|놓고|있어요|있습니다|발견|found|left)/.test(t)), isHand = any(t, DICT.hand) || xk("hand");
    // 대화: 호수 · 품목 · 하자 · 분실물 · 요청 낱말이 없고(이것들이 먼저), 인사 · 짧은 답이거나 아주 짧은 글(5자 이하, 숫자 없음)
    const plain = !rs.length && !items.length && !isDefect && !isLost && !isHand && !any(t, DICT.request);
    if (plain && (xk("chat") || DICT.chat.some(p => new RegExp("^[\\s.!~,·]*" + p + "[\\s.!~,·^]*$", "i").test(t) || new RegExp("(^|\\s)" + p + "($|[\\s.!~,])", "i").test(t) && t.length <= 20) || (t.replace(/\s/g, "").length <= 5 && !/[0-9]/.test(t))))
      return Object.assign(out, { kind: "chat" });
    const doneD = items.length > 0 && !isDefect && any(t, DICT.doneDeliv);   // 이미 한 불출(331) — "드렸어요"는 부정 낱말이기도 해서 먼저 본다
    if (neg && !doneD) return out;
    // 청소 요청(결정 326): 호수 + 청소 낱말이 있으면 불출보다 먼저(“재실정비 + 쓰레기 수거” · “수건만”이 불출로 가지 않게). 하자 낱말이 있으면 하자
    const C = DICT.clean, only = any(t, C.none) ? "none" : any(t, C.towelOnly) ? "towel" : "";
    if (room && !isDefect && !isLost && (only || any(t, C.full) || any(t, C.stay))) {
      const kinds = [];
      if (any(t, C.full)) kinds.push("전체 정비"); else if (any(t, C.stay) && !only) kinds.push("정비");
      if (any(t, C.trash)) kinds.push("쓰레기 수거");
      if (any(t, C.towel)) kinds.push("수건 교체");
      if (any(t, C.bed)) kinds.push("침구 교체");
      const tm = only === "none" ? null : cleanTime(t);
      const c = { kind: "clean", room, rid, from: tm ? tm.from : "", to: tm ? tm.to : "", kinds: only === "none" ? [] : kinds, only };
      if (tm && tm.pm) c.pm = true;
      if (any(t, C.notToday)) c.need = "check";
      return Object.assign(out, c, nb);
    }
    if (items.length && !isDefect) {
      if (!room) return Object.assign(out, { need: "room" }, doneD ? { done: true } : {});
      return Object.assign(out, { kind: "deliv", room, rid, items: items.slice(0, 10), item: items[0].id, qty: items[0].qty, how }, doneD ? { done: true } : {}, nb, setNeed && !nb.need ? { need: setNeed } : {});
    }
    if (isDefect) return room ? Object.assign(out, { kind: "defect", room, rid }, nb) : Object.assign(out, { need: "room" });
    if (isLost) return room ? Object.assign(out, { kind: "lost", room, rid }, nb) : Object.assign(out, { need: "room" });
    if (isHand) return Object.assign(out, { kind: "hand", room, rid });
    return out;
  }
  // ---- 한 글에 요청 여러 개(대표 결정 350 = 가, 2026-12-19, DB 규칙 0088) ----------------------------------------
  //   방 번호 기준으로 글을 나눠 건마다 parse(). 호수가 둘 이상 나올 때만 — 하나뿐이면 parse()와 똑같다(지금 모양 그대로).
  //   조각 = 쉼표 · 줄바꿈 · ; · / · "그리고" · "and" · 마침표 뒤 띄어쓰기로 자른 것.
  //   · 호수 있는 조각 → 새 건. 같은 호수가 다시 나오면 그 건에 붙임(같은 방 여러 품목 = 1건)
  //   · 호수 없는 조각에 요청 낱말(품목 · 하자 · 분실물 · 청소)이 있으면 앞 건에 붙임(앞 건이 없으면 다음 건) — "1203 생수 2병, 수건 3장"
  //   · 호수 없는 조각이 "급해요" · "11~15"처럼 누구 것인지 모르는 말이면 → 모든 건에 「확인 필요」(need check), 급함은 글 전체(urgent)
  //   · 호수만 있고 요청이 없는 건("1203, 1204 생수 2병"의 1203) → kind none + need check(옆 건을 짐작해 붙이지 않음 — 원칙 8)
  //   · 최대 10건, 넘으면 over = 남은 건 수(화면이 "나눠 보내 주세요")
  //   결과: { ok, src:"rule", kind:"multi", list:[parse 결과 + frag(그 조각 글 — 화면 안에서만, 서버로 보내지 않음)], urgent, lang, over? }
  const SPLIT = /\s*(?:[,\n;/，、]|\s그리고\s|\sand\s|\.(?=\s)|\s+\+\s+)\s*/i;
  function parseMany(text, ctx) {
    ctx = ctx || {};
    const t0 = String(text || "");
    const all = findRooms(lower(t0), ctx.rooms);
    if (all.length < 2) return parse(t0, ctx);
    // 글 전체에 한 동만 쓰였으면("신관 1203, 1204 생수") 동 낱말이 없는 조각에도 그 동(조각에 동 낱말이 있으면 그것이 먼저)
    const tb = textBld(lower(t0), ""); if (tb) ctx = Object.assign({}, ctx, { txtBld: tb });
    const segs = t0.split(SPLIT).map(x => x.trim()).filter(Boolean);
    const groups = []; let shared = false, sharedUrg = false; const pend = [];
    const reqWords = x => { const t = lower(x); return any(t, DICT.defect) || any(t, DICT.lost) || any(t, DICT.clean.stay) || any(t, DICT.clean.full) || any(t, DICT.clean.towelOnly)
      || any(t, DICT.clean.none) || DICT.towelFallback.some(p => new RegExp(p, "i").test(t)) || Object.keys(DICT.items).some(id => any(t, DICT.items[id]))
      || (ctx.items || []).some(it => it && [it.ko, it.en].filter(Boolean).some(n => t.includes(lower(n)))); };
    segs.forEach(sg => {
      const rs = findRooms(lower(sg), ctx.rooms);
      if (rs.length) {
        // 조각 하나에 호수 둘 이상("1203 1204 생수") — 앞 호수들은 요청 없는 건(확인 필요), 마지막 호수가 조각 글을 가짐
        rs.forEach((r, i) => {
          const txt = i === rs.length - 1 ? sg : r.no;
          const g = groups.find(x => x.no === r.no);
          if (g) g.txt.push(txt); else groups.push({ no: r.no, txt: pend.splice(0).concat([txt]) });
        });
      } else if (reqWords(sg)) {
        if (groups.length) groups[groups.length - 1].txt.push(sg); else pend.push(sg);
      } else if (any(lower(sg), DICT.urgent) || cleanTime(lower(sg))) { shared = true; if (any(lower(sg), DICT.urgent)) sharedUrg = true; }
      // 그 밖("부탁해요" · "감사합니다")은 건에 붙이지 않는다
    });
    if (pend.length && groups.length) groups[0].txt = pend.concat(groups[0].txt);
    if (groups.length < 2) return parse(t0, ctx);
    const list = groups.slice(0, 10).map(g => {
      const frag = g.txt.join(", ");
      let p = parse(frag, ctx);
      if (p.kind === "chat") p = Object.assign(p, { kind: "none" });
      if (p.kind === "none" && !p.need) p = Object.assign(p, { room: p.room || g.no, need: "check" });   // 호수만 있고 요청을 못 읽음
      if (shared && !p.need) p.need = "check";
      if (sharedUrg) p.urgent = true;   // 건 안의 "급해요"는 그 건만(parse가 봄), 따로 떨어진 "급해요"는 모든 건
      return Object.assign(p, { frag });
    });
    const lang = /[가-힣]/.test(t0) ? "ko" : /[a-z]{2,}/i.test(t0) ? "en" : "";
    const out = { ok: true, src: "rule", kind: "multi", list, urgent: sharedUrg, lang, ko: "", en: "", room: "", rid: "", items: [] };
    if (groups.length > 10) out.over = groups.length - 10;
    return out;
  }
  const NAME = { stock: "재고", clean: "청소 요청", deliv: "키핑 불출", defect: "시설 하자", lost: "분실물", hand: "인수인계", chat: "대화", multi: "여러 건", none: "" };
  OPS.ChatParse = { parse, parseMany, findRooms, cleanTime, textBld, stockNum, stockOf, DICT, NAME };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.ChatParse;
})(typeof window !== "undefined" ? window : globalThis);
