/* [web] 2026-12-03 고객 응대 템플릿(노션 대체 1차) — 계산만(화면은 app.js "템플릿")
 * 설계: docs/노션-대체-설계.md 2장
 * - 템플릿 1개 = 상황 1개. 본문 = { all | main | annex: { ko, en, ja, zh } }. 빠진 언어는 "번역 없음"(자동 번역 안 함)
 * - 빈칸 {이름}: 보낼 때 채움. 입력값은 어디에도 저장하지 않는다(이 파일도 값을 들고 있지 않음)
 * - 공통 값 {{키}}: tplVar 모음에서 한 곳 관리. 값마다 확인됨/확인 필요
 * - 객실·체크인·체크아웃은 OPS가 가진 숙박 기간(예약표 stayIndex + 직접 추가 예약)으로 자동 채움 → pickStay
 */
(function () {
  const OPS = window.OPS = window.OPS || {};
  const COL = { tpl: "tpl", tplVar: "tplVar" };
  const CATS = ["예약 안내", "입실", "문의 답변", "부가 서비스", "투어"];
  const LANGS = [["ko", "한"], ["en", "영"], ["ja", "일"], ["zh", "중"]];
  const BLDS = [["main", "본관"], ["annex", "신관"]];
  // 빈칸: 자동(OPS가 가진 값) · 직접 입력(OPS가 저장하지 않는 값) · 예전 룸체인지 문구 칸
  const AUTO = ["객실", "체크인", "체크아웃", "호텔"];
  const MANUAL = ["예약자명", "도어락"];
  const LEGACY = ["기존", "새", "시간", "사유", "이름"];
  const SLOTS = AUTO.concat(MANUAL, LEGACY);
  const DATE_SLOTS = ["체크인", "체크아웃"];
  const SLOT_RE = /\{(?!\{)([^{}\n]{1,12})\}(?!\})/g, VAR_RE = /\{\{([^{}\n]{1,30})\}\}/g;
  const PIN_MAX = 10, HIST_MAX = 10;

  const isSlot = k => SLOTS.includes(k);
  const uniq = a => Array.from(new Set(a));
  // 템플릿의 건물 구분: 본관·신관 본문이 따로 있으면 건물을 고른다
  const hasBld = t => !!(t && t.body && (t.body.main || t.body.annex));
  const bodyOf = (t, b, lang) => {
    const B = (t && t.body) || {};
    const g = hasBld(t) ? (B[b] || {}) : (B.all || {});
    return String(g[lang] || "");
  };
  const langsOf = (t, b) => LANGS.map(([k]) => k).filter(k => bodyOf(t, b, k).trim());
  const bldsOf = t => hasBld(t) ? BLDS.map(([k]) => k).filter(k => LANGS.some(([l]) => bodyOf(t, k, l).trim())) : [];
  const slotsIn = text => uniq([...String(text).matchAll(SLOT_RE)].map(m => m[1]).filter(isSlot));
  const varsIn = text => uniq([...String(text).matchAll(VAR_RE)].map(m => m[1].trim()));
  // 날짜 표기: 언어마다(손님에게 나가는 글)
  const WD = { ko: ["일", "월", "화", "수", "목", "금", "토"], ja: ["日", "月", "火", "水", "木", "金", "土"], zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDate(iso, lang) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
    const d = new Date(iso + "T00:00:00Z"), m = d.getUTCMonth(), day = d.getUTCDate(), w = d.getUTCDay();
    if (lang === "en") return `${MON[m]} ${day} (${WD.en[w]})`;
    if (lang === "ja") return `${m + 1}月${day}日(${WD.ja[w]})`;
    if (lang === "zh") return `${m + 1}月${day}日(${WD.zh[w]})`;
    return `${m + 1}월 ${day}일(${WD.ko[w]})`;
  }
  const varVal = (v, lang) => { if (!v) return ""; const x = v.value; if (x && typeof x === "object") return String(x[lang] || x.ko || ""); return String(x == null ? "" : x); };
  // 채우기: 결과 글 + 조각(미리 보기에서 자동 값·공통 값·빈칸을 구분해 그리기)
  // vals: { 빈칸: 값 } (날짜 빈칸은 YYYY-MM-DD) · vars: { 키: tplVar 문서 }
  function fill(text, vals, vars, lang) {
    const parts = []; let last = 0; const src = String(text || "");
    const re = /\{\{([^{}\n]{1,30})\}\}|\{([^{}\n]{1,12})\}/g; let m;
    while ((m = re.exec(src))) {
      if (m.index > last) parts.push({ t: src.slice(last, m.index) });
      if (m[1] != null) { const k = m[1].trim(), v = (vars || {})[k], s = varVal(v, lang); parts.push(s ? { t: s, var: k, unconf: !(v && v.confirmed) } : { t: m[0], var: k, miss: true }); }
      else if (isSlot(m[2])) { const k = m[2], raw = String((vals || {})[k] == null ? "" : (vals || {})[k]).trim(), s = DATE_SLOTS.includes(k) ? fmtDate(raw, lang) : raw; parts.push(s ? { t: s, slot: k } : { t: m[0], slot: k, miss: true }); }
      else parts.push({ t: m[0] });
      last = re.lastIndex;
    }
    if (last < src.length) parts.push({ t: src.slice(last) });
    return { text: parts.map(p => p.t).join(""), parts, missSlots: uniq(parts.filter(p => p.slot && p.miss).map(p => p.slot)), missVars: uniq(parts.filter(p => p.var && p.miss).map(p => p.var)), unconfVars: uniq(parts.filter(p => p.var && p.unconf).map(p => p.var)) };
  }
  // 숙박 후보: spans = [{ start, co, mark, src }] (객실 화면 "투숙 기간"과 같은 목록). today = YYYY-MM-DD
  //   기본 순서: 오늘 입실 → 지금 투숙 중 → 7일 안 다음 입실. 오늘 퇴실 손님도 후보로(퇴실 안내용)
  //   예약표의 표기만 있는 칸(UHC·Miss 등, mark)은 예약이 아니므로 쓰지 않는다
  function pickStay(spans, today) {
    const N = iso => Math.round(Date.parse(iso + "T00:00:00Z") / 864e5), t = N(today);
    const L = (spans || []).filter(x => x && !x.mark && x.start && x.co);
    const arr = L.find(x => N(x.start) === t);
    const cur = L.find(x => N(x.start) < t && t < N(x.co));
    const nxt = L.filter(x => N(x.start) > t && N(x.start) - t <= 7).sort((a, b) => a.start.localeCompare(b.start))[0];
    const out = L.find(x => N(x.co) === t);
    const tag = (x, k) => x ? Object.assign({ kind: k }, x) : null;
    const cands = [tag(arr, "arr"), tag(cur, "cur"), tag(nxt, "next"), tag(out, "out")].filter(Boolean)
      .filter((x, i, a) => a.findIndex(y => y.start === x.start && y.co === x.co) === i);
    return { cands, def: cands[0] || null };
  }
  const KIND_NAME = { arr: "오늘 입실", cur: "투숙 중", next: "다음 입실", out: "오늘 퇴실" };
  // 검색: 제목 + 태그 + 모든 언어 본문(대소문자 무시)
  function match(t, q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return true;
    const B = (t && t.body) || {}, hay = [t.title || "", (t.tags || []).join(" "), t.cat || ""];
    ["all", "main", "annex"].forEach(b => { const g = B[b] || {}; LANGS.forEach(([l]) => hay.push(g[l] || "")); });
    const H = hay.join("\n").toLowerCase();
    return q.split(/\s+/).every(w => H.includes(w));
  }
  const pinned = list => (list || []).filter(t => t.pin && !t.hidden).sort((a, b) => (a.pin - b.pin) || String(a.title).localeCompare(String(b.title))).slice(0, PIN_MAX);
  // 가져오기 점검: 바꾼 결과에 남은 실제 값처럼 보이는 것(숫자 3자리 이상, 날짜, 09시 운영시간 표기) → 사람이 확인
  function lint(t) {
    const W = [], B = (t && t.body) || {};
    ["all", "main", "annex"].forEach(b => { const g = B[b] || {}; LANGS.forEach(([l, ln]) => {
      const s = String(g[l] || "").replace(VAR_RE, "").replace(SLOT_RE, ""), where = (b === "all" ? "" : (b === "main" ? "본관 " : "신관 ")) + ln;
      if (/\d{3,}/.test(s)) W.push(where + ": 숫자 3자리 이상이 남음(호수·비밀번호·전화번호일 수 있음)");
      if (/\d{1,2}\s*[\/.월-]\s*\d{1,2}\s*일?|\b\d{4}[-.]\d{1,2}[-.]\d{1,2}/.test(s)) W.push(where + ": 날짜처럼 보이는 글이 남음");
      if (/(^|[^\d])0?9\s*(시|:00|~|-)|24\s*시?\s*[~-]\s*0?9/.test(s)) W.push(where + ": 09시 운영시간 표기가 남음(신관 프런트 확정값 08~24 공통 값으로)");
      [...String(g[l] || "").matchAll(SLOT_RE)].forEach(m => { if (!isSlot(m[1])) W.push(where + `: 모르는 빈칸 {${m[1]}}`); });
    }); });
    return uniq(W);
  }
  // 저장 전 정리(길이 제한·모르는 칸 버림)
  const cut = (v, n) => String(v == null ? "" : v).slice(0, n);
  function cleanTpl(x) {
    const body = {}; const B = (x && x.body) || {};
    const ks = (B.main || B.annex) ? ["main", "annex"] : ["all"];
    ks.forEach(b => { const g = B[b] || {}, o = {}; LANGS.forEach(([l]) => { const s = cut(g[l], 3000).trim(); if (s) o[l] = s; }); if (Object.keys(o).length) body[b] = o; });
    const pin = Math.max(0, Math.min(PIN_MAX, parseInt(x.pin, 10) || 0)) || null;
    return { cat: CATS.includes(x.cat) ? x.cat : CATS[2], title: cut(x.title, 60).trim(), tags: (Array.isArray(x.tags) ? x.tags : String(x.tags || "").split(/[,\s]+/)).map(s => cut(s, 20).trim()).filter(Boolean).slice(0, 12), pin, body, hidden: !!x.hidden, reviewed: !!x.reviewed };
  }
  function cleanVar(x) {
    const v = x.value && typeof x.value === "object" ? LANGS.reduce((o, [l]) => { const s = cut(x.value[l], 500).trim(); if (s) o[l] = s; return o; }, {}) : cut(x.value, 500).trim();
    return { key: cut(x.key, 30).trim(), label: cut(x.label || x.key, 40).trim(), value: v, confirmed: !!x.confirmed };
  }
  const addHist = (old, entry) => [entry].concat(Array.isArray(old) ? old : []).slice(0, HIST_MAX);
  OPS.Tpl = { COL, CATS, LANGS, BLDS, AUTO, MANUAL, LEGACY, SLOTS, DATE_SLOTS, PIN_MAX, HIST_MAX, KIND_NAME,
    hasBld, bodyOf, langsOf, bldsOf, slotsIn, varsIn, fmtDate, fill, pickStay, match, pinned, lint, cleanTpl, cleanVar, addHist, varVal };
})();
