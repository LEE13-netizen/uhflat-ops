// 카카오톡 "대화 내보내기" 파서 + 가림(대표 결정 364 = 가, 2026-12-19) — 순수 함수, 저장소에 원문 · 결과를 넣지 않는다.
//   형식: ① PC(Windows) "--------------- 2026년 12월 1일 월요일 ---------------" + "[이름] [오후 3:12] 글"(다음 줄은 이어 붙임)
//         ② 안드로이드 "2026년 12월 1일 오후 3:12, 이름 : 글"  ③ 아이폰 "2026. 12. 1. 오후 3:12, 이름 : 글"  ④ 맥 CSV "2026-12-01 15:12:00,"이름","글""
//         영어 표기 "[Name] [3:12 PM]" · "Monday, December 1, 2026" 도 받음
//   가림: 전화 · 긴 번호(카드 · 예약번호) · 이메일 · 메신저 아이디 · 도어락/비번 숫자 · 손님 이름(님 · 고객 · 성함 · Mr. 등) → [가림 종류]
//         직원(보낸 사람) 이름 → 직원N(글 안에 나온 같은 이름 · 성 뺀 이름도). 호수(3~4자리) · 품목 · 수량 · 시각은 남김.
(function (G) {
  const pad = n => String(n).padStart(2, "0");
  const h24 = (ap, h) => { h = +h; if (/오후|PM/i.test(ap || "") && h < 12) h += 12; if (/오전|AM/i.test(ap || "") && h === 12) h = 0; return h; };
  const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const RE = {
    pcDay: /^-{5,}\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*-{5,}\s*$/,
    pcDayEn: /^-{5,}\s*[A-Za-z]+,\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\s*-{5,}\s*$/,
    pcMsg: /^\[([^\]]{1,40})\]\s*\[(오전|오후)\s*(\d{1,2}):(\d{2})\]\s?(.*)$/,
    pcMsgEn: /^\[([^\]]{1,40})\]\s*\[(\d{1,2}):(\d{2})\s*(AM|PM)\]\s?(.*)$/i,
    and: /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일\s*(오전|오후)\s*(\d{1,2}):(\d{2}),\s*([^:]{1,40}?)\s*:\s?(.*)$/,
    ios: /^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(오전|오후)\s*(\d{1,2}):(\d{2}),\s*([^:]{1,40}?)\s*:\s?(.*)$/,
    csv: /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?,"?([^",]{1,40})"?,(.*)$/,
    dayOnly: /^(\d{4})(?:년|\.)\s*(\d{1,2})(?:월|\.)\s*(\d{1,2})(?:일|\.)\s*(?:[가-힣]+요일)?\s*$/,
    sys: /(님이 들어왔습니다|님이 나갔습니다|님을 초대했습니다|님을 내보냈습니다|채팅방 관리자가|메시지가 삭제되었습니다|삭제된 메시지입니다|님과 카카오톡 대화|저장한 날짜)/
  };
  // 사진 · 이모티콘 등 표시(글 대신 들어가는 말)
  function media(t) {
    const s = t.trim();
    if (/^사진(\s*\d+장)?$|^photo(s)?$/i.test(s)) return "photo";
    if (/^(이모티콘|emoticon|sticker)$/i.test(s)) return "emoticon";
    if (/^(동영상|video)$/i.test(s)) return "video";
    if (/^파일[:：]|^file[:：]/i.test(s)) return "file";
    if (/^(음성메시지|voice)/i.test(s)) return "voice";
    return "";
  }
  // 맥 · PC CSV 내보내기(Date,User,Message — 글 안 줄바꿈 · "" 따옴표)
  function parseCsv(text, src) {
    const rows = []; let row = [], f = "", q = false;
    const T = String(text).replace(/^\uFEFF/, "");
    for (let i = 0; i < T.length; i++) {
      const c = T[i];
      if (q) { if (c === '"') { if (T[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && T[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
      else f += c;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    const out = [];
    for (const r of rows.slice(1)) {
      const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(r[0] || ""); if (!m || r.length < 3) continue;
      const body = r.slice(2).join(","), name = (r[1] || "").trim();
      if (RE.sys.test(body) && body.length < 120 && /님(이|을)/.test(body)) continue;
      out.push({ src: src || "", at: `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`, name, body });
    }
    return out.map(x => Object.assign(x, { media: media(x.body), body: x.body.trim() })).filter(x => x.body);
  }
  function parse(text, src) {
    if (/^\uFEFF?Date,User,Message/.test(String(text || ""))) return parseCsv(text, src);
    const out = []; let day = null, cur = null;
    const push = (y, m, d, hh, mm, name, body) => { cur = { src: src || "", at: `${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}`, name: name.trim(), body }; out.push(cur); };
    const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    for (const ln of lines) {
      let m;
      if ((m = RE.pcDay.exec(ln))) { day = [m[1], m[2], m[3]]; cur = null; continue; }
      if ((m = RE.pcDayEn.exec(ln))) { day = [m[3], MON[m[1].toLowerCase()] || 1, m[2]]; cur = null; continue; }
      if (day && (m = RE.pcMsg.exec(ln))) { push(day[0], day[1], day[2], h24(m[2], m[3]), m[4], m[1], m[5]); continue; }
      if (day && (m = RE.pcMsgEn.exec(ln))) { push(day[0], day[1], day[2], h24(m[4], m[2]), m[3], m[1], m[5]); continue; }
      if ((m = RE.and.exec(ln)) || (m = RE.ios.exec(ln))) { push(m[1], m[2], m[3], h24(m[4], m[5]), m[6], m[7], m[8]); continue; }
      if ((m = RE.csv.exec(ln))) { push(m[1], m[2], m[3], m[4], m[5], m[6], m[7].replace(/^"|"$/g, "").replace(/""/g, '"')); continue; }
      if (RE.dayOnly.test(ln) || /^(\d{4})년\s*\d{1,2}월\s*\d{1,2}일\s*(오전|오후)\s*\d{1,2}:\d{2}$/.test(ln.trim())) { cur = null; continue; }   // 모바일 날짜 머리 줄
      if (RE.sys.test(ln)) { cur = null; continue; }
      if (cur && ln.trim()) cur.body += "\n" + ln;   // 여러 줄 글
    }
    return out.map(x => Object.assign(x, { media: media(x.body), body: x.body.trim() })).filter(x => x.body);
  }

  // ---- 가림 ----
  const ROLE = new Set("총괄 앞쪽 뒤쪽 야간 주간 오전 오후 당일 금일 현장 담당 객실 신규 기존 직원 고객 손님 프론트 키핑 시설 매니저 부장 팀장 실장 과장 대리 주임 사원 메이드 하우스맨 부서장 대표 사장 기사 기사님 업체 투숙객 예약자 외국인 여사 사모 선생 선생님 이모 언니 형 누나 오빠 반장 소장 관리자 야간 주간 본관 신관 모든 전체 여러분 각 다른 해당 그 이 저 어느 다음 이전 전 앞 뒤 옆방 옆 고객님 손님들 신발장 이동중 청소중 정비중 확인중 작업중 대기중 사용중 수리중 점검중".split(" "));
  const MASK = s => "[" + s + "]";
  // 글 안에서 사람 이름 찾기(성 + 이름 3자, "○○○ 휴게 · 귀하 · 매니저 · 님 · 입니다" 꼴) — 보낸 사람 이름이 영문이어도 본문 실명을 가리려고
  const SUR = "김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부";
  function learnNames(msgs) {
    const c = {};
    const re = /(?<![가-힣])([가-힣]{3})(?=\s*(?:휴게|귀하|매니저|팀장|부장|실장|과장|대리|주임|님(?![이을])|씨|입니다|이에요|예요|출근|퇴근|복귀|사원|기사))/g;
    for (const x of msgs) { let m; const b = String(x.body || ""); while ((m = re.exec(b))) { const v = m[1]; if (SUR.includes(v[0]) && !ROLE.has(v) && !/(합니|습니|니다|세요|에요|해요|드림)$/.test(v)) c[v] = (c[v] || 0) + 1; } }
    // 2자 이름("○○ 팀장님")은 3자 이름의 끝 두 자이거나, 글 모음에서 직함 없이 거의 안 나오는 말만(청소 · 예정 같은 낱말 막음)
    const all = msgs.map(x => String(x.body || "")).join("\n"), three = Object.keys(c);
    const re2 = /(?<![가-힣])([가-힣]{2})(?=\s*(?:팀장|매니저|부장|실장|과장|대리|주임))/g; const c2 = {};
    for (const x of msgs) { let m; const b = String(x.body || ""); while ((m = re2.exec(b))) c2[m[1]] = (c2[m[1]] || 0) + 1; }
    for (const [v, k] of Object.entries(c2)) {
      if (ROLE.has(v)) continue;
      const total = all.split(v).length - 1;
      if (three.some(n => n.endsWith(v)) || total - k <= 1) c[v] = k;
    }
    return Object.keys(c);
  }
  function maskBody(body, staff, names) {
    let t = String(body || "");
    let n = 0; const hit = k => { n++; return MASK(k); };
    // 이메일 · 주소
    t = t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, () => hit("메일"));
    t = t.replace(/https?:\/\/\S+/g, () => hit("주소"));
    // 메신저 아이디: 키워드 뒤 낱말
    t = t.replace(/((?:라인|위챗|왓츠앱|카톡|인스타|텔레그램)[0-9]?\s*(?:아이디|id|ID)?\s*[:：=]?\s*|(?<![A-Za-z])(?:line|wechat|whatsapp|kakao|instagram|telegram|id)\s*(?:id)?\s*[:：=]\s*|아이디\s*[:：=]?\s*)(@?[A-Za-z0-9_.\-]{3,})/gi, (a, k, v) => /^\d{3,4}$/.test(v) ? a : k + hit("아이디"));
    t = t.replace(/(^|\s)@[A-Za-z0-9_.]{3,}/g, (a, s) => s + hit("아이디"));
    // 도어락 · 비번: 키워드 뒤 숫자(*#)
    t = t.replace(/((?:비번|비밀번호|도어락|도어 ?락|현관|pw|password|passcode|door ?code|code|코드|번호키)\s*(?:은|는|이|가|:|：|=)?\s*)([0-9*#][0-9*#\s-]{2,12}[0-9*#])/gi, (a, k) => k + hit("비번"));
    t = t.replace(/(?<![0-9])[0-9]{3,8}[*#](?![0-9])/g, () => hit("비번"));
    // 전화 · 카드 · 예약번호: 숫자(사이 공백 · 하이픈 · 점 허용) 합쳐 7자리 이상, 앞 + 허용
    t = t.replace(/\+?(?<![0-9])[0-9](?:[ \-.]?[0-9]){6,}(?![0-9])/g, m => hit(/^\+|^0[1-9]/.test(m) ? "전화" : "번호"));
    // 영문+숫자 섞인 예약 코드(6자 이상, 숫자 2개 이상)
    t = t.replace(/\b(?=[A-Za-z0-9]*[0-9][A-Za-z0-9]*[0-9])(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{6,}\b/g, () => hit("예약번호"));
    // 5~6자리 숫자(호수는 3~4자리) — 금액 "12000원"은 남김
    t = t.replace(/(?<![0-9,])(?<![0-9]\.)[0-9]{5,6}(?![0-9]|\s*원|,)/g, () => hit("번호"));   // "..24680가"처럼 마침표 뒤도(소수점만 남김)
    // 직원 이름(보낸 사람 표) — 긴 이름부터
    for (const [real, alias] of Object.entries(staff || {}).sort((a, b) => b[0].length - a[0].length)) {
      if (real.length < 2) continue;
      t = t.split(real).join(alias);
      const given = /^[가-힣]{3}$/.test(real) ? real.slice(1) : "";
      if (given) t = t.replace(new RegExp("(?<![가-힣])" + given + "(?=\\s*(?:씨|님|이|가|은|는|에게|한테|도|$|\\s|[.,!?]))", "g"), alias);
    }
    // 전화 바로 앞 이름("→ 홍길동 [전화]")
    t = t.replace(/(?<![가-힣])([가-힣]{3})(\s*[:：]?\s*)(?=\[전화\])/g, (a, v, s) => SUR.includes(v[0]) && !ROLE.has(v) ? hit("이름") + s : a);
    for (const v of names || []) if (t.includes(v)) t = t.split(v).join(hit("이름"));
    // 괄호가 붙은 사람 이름("홍가짜(친구)" · "홍가짜 (동생)")
    t = t.replace(/(?<![가-힣])([가-힣]{3})(?=\s*\()/g, (a, v) => SUR.includes(v[0]) && !ROLE.has(v) ? hit("이름") : a);
    // 괄호 안 이름("(홍가짜)") · "홍가짜 or 김가짜" · 글 맨 앞 이름 + 호수("홍가짜 신214 카드키")
    const W2 = /^(신관|본관|오늘|오전|오후|내일|어제|전체|지금|이번|전부|정비|이거|이것|저희|우리|추가|확인|방금|다음|금일|당일|주간|야간|객실|고객|손님|문의|정리|진행|변경|요청|전달|연장|노쇼|퇴실|입실|체크|청소|재실|수건|생수|이불|베개|화장|변기|전등|조명|냉장|에어|난방|보일|하자|분실|택배|우편|카드|도어|현관|비번|번호|연락|문자|전화|메일)/;
    const nm3 = (a, v) => SUR.includes(v[0]) && !ROLE.has(v) && !W2.test(v) ? hit("이름") : a;
    t = t.replace(/(?<=\(\s*)([가-힣]{3})(?=\s*\))/g, nm3);
    t = t.replace(/(?<![가-힣])([가-힣]{3})(?=\s*(?:or|또는|,|\/)\s*[가-힣]{3}(?![가-힣]))/g, nm3);
    t = t.replace(/(?<=(?:or|또는|,|\/)\s*)([가-힣]{3})(?![가-힣])/g, (a, v) => /\[이름\]\s*(?:or|또는|,|\/)\s*$/.test(t.slice(0, t.indexOf(a))) ? nm3(a, v) : a);
    t = t.replace(/(^|\n)([가-힣]{3})(?=\s+(?:신관|본관|신|본|new|main)?\s?[0-9]{3,4}(?![0-9]))/gi, (a, s, v) => s + nm3(v, v));
    // 손님 이름: "성함/예약자/이름/고객명 X" · "X 님/고객님/손님/씨/고객" · Mr./Ms. X · 영문 두 낱말 이름
    t = t.replace(/((?:성함|예약자(?:명)?|고객명|이름|투숙객|게스트|guest(?: name)?|name)\s*(?:은|는|이|:|：)?\s*)([가-힣]{2,4}|[A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){0,2})/g, (a, k, v) => ROLE.has(v) || /^직원\d+$/.test(v) ? a : k + hit("이름"));
    t = t.replace(/(?<![가-힣0-9])([가-힣]{2,4})([\s?.,]*)(고객님|손님|님|씨|고객)/g, (a, v, s, h) => ROLE.has(v) || /^직원\d*$/.test(v) || /(호|층|실|팀|장|객)$/.test(v) ? a : hit("이름") + s + h);
    t = t.replace(/\b(Mr|Mrs|Ms|Miss|Dr)\.?\s+[A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)?/g, (a, h) => h + " " + hit("이름"));
    t = t.replace(/\b[A-Z][a-z]{2,}\s+[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\b/g, a => /^(Bath|Face|Hand|Toilet|Room|Front|Check|Good|Thank|Hot|Cold|Clean|Please|Water|Late|Early|Extra|Make|Do|Not|Next|Main|New|Old)\b/.test(a) ? a : hit("이름"));
    return { text: t, n };
  }
  // 보낸 사람 → 직원N 표(나온 순서). 표는 저장소 밖 임시 폴더에만 둔다
  function staffMap(msgs, prev) {
    const m = Object.assign({}, prev || {}); let i = Object.keys(m).length;
    for (const x of msgs) if (!m[x.name]) m[x.name] = "직원" + (++i);
    return m;
  }
  // 가린 뒤에도 남은 위험 표시(사람이 표본으로 다시 봄)
  function residue(t) {
    const r = [];
    if (/[0-9][ \-.]?[0-9][ \-.]?[0-9][ \-.]?[0-9][ \-.]?[0-9][ \-.]?[0-9]/.test(t)) r.push("숫자6");
    if (/@/.test(t)) r.push("@");
    if (/[A-Z][a-z]+ [A-Z][a-z]+/.test(t)) r.push("영문이름?");
    return r;
  }
  G.KakaoReplay = { learnNames, parse, maskBody, staffMap, residue, media };
  if (typeof module !== "undefined") module.exports = G.KakaoReplay;
})(typeof globalThis !== "undefined" ? globalThis : this);
