/* 2026-12-29 결정 596 이어서: 청소표 메모의 자주 쓰는 말 → 영어(룸메이드 영어 화면). AI 없음 · 서버 없음, 원문 아래에 같이 보인다.
   한 토막(줄 · 쉼표 · 빗금으로 나눈 것)이 모두 아는 말일 때만 옮긴다 — 일부만 옮기면 "수건 교체 안 함"이 "Towel change"로 뒤집혀 보인다. 모르는 말이 있는 토막은 옮기지 않고 「한국어 더 있음」만 알린다.
   고칠 곳은 이 표 한 곳: [찾을 꼴, 영어]. 위에 있는 것이 먼저(긴 말 · 부정하는 말을 위에). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const W = [
    // 때 · 시각
    ["(\\d{1,2})\\s*시\\s*(\\d{1,2})\\s*분\\s*(?:이후|부터)", "from $1:$2"], ["(\\d{1,2})\\s*시\\s*(?:이후|부터)", "from $1:00"], ["(\\d{1,2})\\s*시\\s*(\\d{1,2})\\s*분\\s*(?:이전|전|까지)", "until $1:$2"], ["(\\d{1,2})\\s*시\\s*(?:이전|전|까지)", "until $1:00"],
    ["(\\d{1,2}:\\d{2})\\s*(?:이후|부터)", "from $1"], ["(\\d{1,2}:\\d{2})\\s*(?:이전|까지)", "until $1"], ["(\\d{1,2})\\s*시\\s*(\\d{1,2})\\s*분", "$1:$2"], ["(\\d{1,2})\\s*시\\s*반", "$1:30"], ["(\\d{1,2})\\s*시(?!트)", "$1:00"],
    ["(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일\\s*까지", "until $1/$2"], ["(\\d{1,2})\\s*/\\s*(\\d{1,2})\\s*까지", "until $1/$2"], ["(\\d{1,2})\\s*월\\s*(\\d{1,2})\\s*일", "$1/$2"], ["(\\d+)\\s*일에?\\s*(?:한\\s*번|1\\s*번|1\\s*회)", "every $1 days"], ["(\\d+)\\s*일\\s*마다", "every $1 days"],
    ["매일", "every day"], ["격일", "every other day"], ["오늘", "today"], ["내일", "tomorrow"], ["오전", "AM"], ["오후", "PM"], ["월요일", "Mon"], ["화요일", "Tue"], ["수요일", "Wed"], ["목요일", "Thu"], ["금요일", "Fri"], ["토요일", "Sat"], ["일요일", "Sun"],
    // 하지 말 것 · 이것만(먼저)
    ["방해\\s*금지", "do not disturb"], ["(?:수건|타월|타올)\\s*(?:교체|교환)\\s*(?:는|은)?\\s*(?:[xX×✕]|안\\s*함|필요\\s*없음|거절)", "do NOT change towels"], ["(?:청소|정비)\\s*하지\\s*(?:마세요|말\\s*것)", "do NOT clean"], ["(?:청소|정비)\\s*(?:는|은)?\\s*(?:[xX×✕]|안\\s*함|안\\s*해도\\s*됨|필요\\s*없음|필요\\s*없|불필요|거절|거부|생략|원치\\s*않음)", "NO cleaning"], ["(?:청소|정비)\\s*요청\\s*시에?만", "clean ONLY when asked"], ["요청\\s*시에?만", "ONLY when asked"], ["요청할\\s*때만", "ONLY when asked"],
    ["(?:수건|타월|타올)\\s*(?:교체|교환)?\\s*만", "towels ONLY"], ["쓰레기\\s*(?:수거|비움|비우기)?\\s*만", "trash ONLY"], ["생수\\s*만", "water ONLY"],
    ["(?:들어가지|입실하지)\\s*(?:마세요|말\\s*것)", "do NOT enter"], ["(?:만지지|건드리지)\\s*(?:마세요|말\\s*것)", "do NOT touch"], ["(?:치우지|버리지)\\s*(?:마세요|말\\s*것)", "do NOT throw away"],
    ["필요\\s*(?:없음|[xX×✕])", "NOT needed"], ["(?:교체|교환)\\s*(?:[xX×✕]|안\\s*함)", "do NOT change"],
    // 방 상태
    ["퇴실\\s*완료", "checked out"], ["퇴실\\s*예정", "check-out expected"], ["미\\s*퇴실", "NOT checked out yet"], ["체크\\s*아웃\\s*완료", "checked out"], ["얼리\\s*체크\\s*인", "early check-in"], ["레이트\\s*체크\\s*아웃", "late check-out"], ["레이트", "late check-out"], ["체크\\s*아웃", "check-out"], ["체크\\s*인", "check-in"], ["입실\\s*예정", "check-in expected"], ["객실\\s*이동", "room change"], ["룸\\s*체인지", "room change"], ["연장", "extended"], ["연박", "stay-over"], ["퇴실", "check-out"], ["입실", "check-in"],
    // 할 일
    ["전체\\s*재실", "full service"], ["전체\\s*청소", "full cleaning"], ["전체\\s*정비", "full cleaning"], ["재실\\s*청소", "stay-over cleaning"], ["재실\\s*정비", "stay-over cleaning"], ["침구\\s*(?:교체|교환)", "change bedding"], ["(?:이불\\s*커버)\\s*(?:교체|교환)", "change duvet cover"], ["(?:수건|타월|타올)\\s*(?:교체|교환)", "change towels"], ["쓰레기\\s*(?:수거|비우기|비움|비워)", "take out trash"], ["분리\\s*수거", "recycling"], ["문고리에?", "door handle"], ["문\\s*앞에?", "at the door"], ["걸어", "hang"],
    ["고정\\s*메모", "always"], ["고정", "always"], ["청소", "cleaning"], ["정비", "cleaning"], ["요청", "requested"], ["완료", "done"], ["필요", "needed"], ["추가", "extra"], ["교체", "change"], ["교환", "change"], ["수거", "collect"], ["전달", "deliver"], ["비치", "place"], ["확인", "check"], ["우선", "first"], ["먼저", "first"],
    // 물건
    ["바스\\s*(?:수건|타월|타올)?", "bath towel"], ["페이스\\s*(?:수건|타월|타올)?", "face towel"], ["수건", "towels"], ["타월", "towels"], ["타올", "towels"], ["생수", "water"], ["쓰레기\\s*봉투", "trash bags"], ["쓰레기", "trash"], ["롤\\s*휴지", "toilet paper"], ["화장지", "toilet paper"], ["각\\s*티슈", "tissue box"], ["티슈", "tissue"], ["휴지", "toilet paper"], ["이불\\s*커버", "duvet cover"], ["베개\\s*커버", "pillow cover"], ["매트\\s*커버", "mattress cover"], ["이불", "duvet"], ["베개", "pillow"], ["베게", "pillow"], ["침구", "bedding"], ["침대", "bed"], ["시트", "sheet"], ["커버", "cover"], ["토퍼", "topper"], ["발\\s*매트", "bath mat"], ["슬리퍼", "slippers"], ["세제", "detergent"], ["비품", "supplies"], ["화장실", "bathroom"], ["욕실", "bathroom"], ["주방", "kitchen"], ["바닥", "floor"], ["냄새", "smell"], ["환기", "open windows"], ["에어컨", "air conditioner"], ["아기", "baby"], ["손님", "guest"], ["고객님?", "guest"],
    ["\\(연락처\\)", "(phone hidden)"], ["\\(이메일\\)", "(email hidden)"], ["\\[가림\\]", "[hidden]"],
    // 세는 말
    ["(\\d+)\\s*(?:개|장|병|롤|매|통)", "×$1"], ["(\\d+)\\s*(?:세트|셋)", "$1 set(s)"], ["(\\d+)\\s*(?:명|인)", "$1 guest(s)"], ["(\\d+)\\s*박", "$1 night(s)"], ["(\\d+)\\s*번", "$1 time(s)"], ["세트", "set"],
    // 말끝(뜻을 바꾸지 않는 것만)
    ["(?:부탁\\s*드립니다|부탁드려요|부탁\\s*드려요|부탁|해\\s*주세요|주세요|해\\s*주십시오)", "please"]
  ];
  const HAN = /[가-힣]/, R = W.map(([a, b]) => [new RegExp(a, "g"), " " + b + " "]);
  const seg = t => String(t || "").split(/[\n,/·+|]|\s-\s/).map(s => s.trim()).filter(s => HAN.test(s));
  // 한 토막: 다 옮겨지면 영어, 하나라도 남으면 "". 조사(은 · 는 · 을 · 를 · 와 · 과 · 및)는 낱말 바로 뒤 · 홀로일 때만 지운다
  function one(s) {
    let t = s.replace(/(\d)\s*[~∼～]\s*(\d)/g, "$1-$2"); for (const [re, en] of R) t = t.replace(re, en);
    t = t.replace(/(^|[\s)\]])(?:은|는|을|를|와|과|및)(?=\s|$)/g, "$1 "); if (HAN.test(t)) return "";
    return t.replace(/[★☆※]+/g, " ").replace(/\s+/g, " ").replace(/\s+([).\]])/g, "$1").trim();
  }
  // → { en: "...", more: 옮기지 못한 토막이 있나 }. 한글이 없으면 null
  function en(text) {
    const L = seg(String(text || "").replace(/(\d{1,2})\/(\d{1,2})/g, "$1월$2일")); if (!L.length) return null;
    const out = [], seen = new Set(); let more = false; L.forEach(s => { const v = one(s); if (!v) more = true; else if (!seen.has(v)) { seen.add(v); out.push(v); } });
    return { en: out.join(" · "), more, n: L.length, ok: L.length - L.filter(s => !one(s)).length };
  }
  OPS.MemoWords = { W, seg, one, en };
})(typeof window !== "undefined" ? window : globalThis);
