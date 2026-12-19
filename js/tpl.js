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
  // ----- 노션 내보내기 zip(Markdown & CSV, 하위 페이지 포함) → 템플릿 후보(2026-12-09 대표 결정 114 = 가, docs/템플릿-노션zip-가져오기.md) -----
  //   계산만: 파일 목록 [{ path, text }] → 후보 [{ id, title, cat, body, path, flags, ... }]. zip 풀기는 화면(app.js)이 JSZip으로
  //   원문은 이 기기 안에서만 읽는다. 저장되는 것은 사람이 고른 템플릿 문서뿐
  const NZ_ID = /[\s_-]*([0-9a-f]{32})$/i;
  const nzBase = p => String(p || "").split("/").pop().replace(/\.(md|csv)$/i, "");
  const nzStrip = s => String(s || "").normalize("NFC").replace(/_all$/i, "").replace(NZ_ID, "").trim();
  const nzIdOf = s => ((String(s || "").replace(/_all$/i, "").match(NZ_ID) || [])[1] || "").toLowerCase();
  const nzHash = s => { let h = 5381; for (const c of String(s)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
  const nzUnent = s => String(s).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
  // 마크다운 → 글자만(토글·콜아웃·표·사진 등 노션 전용 모양은 버림)
  function mdPlain(md) {
    return nzUnent(String(md || "").replace(/\r\n?/g, "\n").split("\n").filter(l => !/^\s*(```|\$\$)/.test(l)).map(l => {
      if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l)) return null;                 // 표 구분 줄
      if (/^\s*\|.*\|\s*$/.test(l)) l = l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()).filter(Boolean).join(" · ");
      return l.replace(/<\/?[a-z][^>]*>/gi, "")
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, (m, t, u) => /^https?:/i.test(u) ? (t && t !== u ? `${t} (${u})` : u) : nzStrip(decodeURIComponent(t.replace(/%(?![0-9a-f]{2})/gi, "%25"))))
        .replace(/^\s*#{1,6}\s+/, "").replace(/^\s*>\s?/, "")
        .replace(/^(\s*)[-*+]\s+\[[ xX]\]\s+/, "$1- ").replace(/^(\s*)[*+]\s+/, "$1- ")
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (m, a, b) => a || b).replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2").replace(/~~(.+?)~~/g, "$1").replace(/`([^`]*)`/g, "$1")
        .replace(/[ \t]+$/, "");
    }).filter(l => l != null).join("\n")).replace(/\n{3,}/g, "\n\n").trim();
  }
  // 언어 구분 제목: "## English" · "**[EN]**" · "🇯🇵 日本語:" 같은 한 줄
  const NZ_LANG = [["ko", /^(한국어|한글|국문|korean|kor|ko|kr|🇰🇷)$/i], ["en", /^(영어|영문|english|eng|en|🇺🇸|🇬🇧)$/i], ["ja", /^(일본어|일어|일문|japanese|日本語|jp|ja|jpn|🇯🇵)$/i], ["zh", /^(중국어|중문|chinese|中文|简体中文|繁體中文|繁体中文|cn|zh|chn|🇨🇳|🇹🇼)$/i]];
  const langHead = line => {
    const s = String(line).replace(/^\s*#{1,6}\s+/, "").replace(/[*_`]/g, "").replace(/[\[\]()【】:：\-–—]/g, " ").trim();
    const ws = s.split(/\s+/).filter(Boolean); if (!ws.length || ws.length > 3 || s.length > 24) return "";
    for (const [k, re] of NZ_LANG) if (ws.some(w => re.test(w)) && ws.every(w => NZ_LANG.some(([, r]) => r.test(w)) || /^\p{Extended_Pictographic}|^[\u{1F1E6}-\u{1F1FF}]+$/u.test(w))) return k;
    return "";
  };
  // 글자 종류로 언어 한 개 판별(번역은 하지 않음): 한글 → 한, 가나 → 일, 한자만 → 중, 로마자만 → 영
  const scriptLang = s => /[가-힣]/.test(s) ? "ko" : /[぀-ヿ]/.test(s) ? "ja" : /[一-鿿]/.test(s) ? "zh" : /[a-z]/i.test(s) ? "en" : "ko";
  function splitLangs(md) {
    const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n"), hits = [];
    lines.forEach((l, i) => { const k = langHead(l); if (k) hits.push([i, k]); });
    const ks = uniq(hits.map(h => h[1]));
    if (ks.length >= 2) {
      const out = {}; let pre = lines.slice(0, hits[0][0]).join("\n").trim();
      hits.forEach(([i, k], j) => { const t = mdPlain(lines.slice(i + 1, j + 1 < hits.length ? hits[j + 1][0] : lines.length).join("\n")); if (t) out[k] = out[k] ? out[k] + "\n\n" + t : t; });
      pre = mdPlain(pre);
      if (pre) { const f = Object.keys(out)[0]; if (f) out[f] = pre + "\n\n" + out[f]; }
      return { body: out, split: true, pre: !!pre };
    }
    const t = mdPlain(md); return { body: t ? { [scriptLang(t)]: t } : {}, split: false, pre: false };
  }
  // 분류 추측: 표의 분류 칸 → 제목·노션 경로 낱말 → 문의 답변
  const NZ_CAT = [["예약 안내", /예약|booking|reservation|결제|취소|환불|입금/i], ["입실", /체크\s?인|입실|check.?in|도어락|door|얼리|레이트|체크\s?아웃|퇴실|check.?out/i], ["투어", /투어|tour|관광|여행/i], ["부가 서비스", /주차|택배|세탁|조식|짐|보관|parking|laundry|luggage|breakfast|부가|서비스|대여|렌탈/i]];
  function catGuess(prop, title, path) {
    const p = String(prop || "").trim();
    if (p) { const c = CATS.find(c => p.includes(c) || c.includes(p)) || (NZ_CAT.find(([, re]) => re.test(p)) || [])[0]; if (c) return { cat: c, how: "표" }; }
    const t = (NZ_CAT.find(([, re]) => re.test(title)) || NZ_CAT.find(([, re]) => re.test(path)) || [])[0];
    return t ? { cat: t, how: "낱말" } : { cat: CATS[2], how: "기본" };
  }
  // 개인정보 점검: 카드·비밀번호 형태 = OPS.mask로 가림(자동) · 전화·이메일·계좌·이름 = "확인 필요"(자동으로 바꾸지 않음)
  const NZ_STOP = /^(고객|손님|회원|여러분|예약자|투숙객|담당자|담당|직원|매니저|프런트|프론트|사장|대표|선생|기사|게스트|호스트|모두|관리자|고객센터|이용객|방문객|팀장|실장|부장|과장|주임|님)$/;
  const NZ_REP = { phone: "{{대표 전화번호}}", email: "{{대표 이메일}}", acct: "{{입금 계좌}}", name: "{예약자명}" };
  const NZ_FLAG = { phone: "전화번호", email: "이메일", acct: "계좌번호", name: "이름" };
  function scanPrivate(text) {
    const s = String(text || "").replace(VAR_RE, " ").replace(SLOT_RE, " "), F = [], add = (k, m) => { m = m.trim(); if (m && !F.some(f => f.k === k && f.m === m)) F.push({ k, m, label: NZ_FLAG[k], rep: NZ_REP[k] }); };
    const ph = /(?<![\w+])(?:\+\d{1,3}[\s.-]?\(?0?\d{1,2}\)?|\(?0\d{1,2}\)?)[\s.-]?\d{3,4}[\s.-]?\d{4}(?!\d)|(?<!\d)1[5-9]\d{2}-\d{4}(?!\d)/g;
    const phones = s.match(ph) || []; phones.forEach(m => add("phone", m));
    const rest = phones.reduce((a, m) => a.split(m).join(" "), s);
    (rest.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach(m => add("email", m));
    (rest.match(/(?<![\d-])\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,3})?(?![\d-])|(?<!\d)\d{10,16}(?!\d)/g) || []).filter(m => m.replace(/\D/g, "").length >= 10).forEach(m => add("acct", m));
    let m; const kn = /([가-힣]{2,4})\s?(?:고객님|님|씨)(?![가-힣])/g;
    while ((m = kn.exec(s))) if (!NZ_STOP.test(m[1]) && !/^(고객|손님|회원)/.test(m[1])) add("name", m[1]);
    const lab = /(?:예약자\s?명?|성함|이름|투숙객|guest\s?name|name)\s*[:：]\s*([가-힣]{2,4}|[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/gi;
    while ((m = lab.exec(s))) add("name", m[1]);
    const en = /\b(?:Dear|Mr\.?|Mrs\.?|Ms\.?|Miss)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)/g;
    while ((m = en.exec(s))) if (!/^(Guest|Guests|Customer|Sir|Madam|Valued)\b/.test(m[1])) add("name", m[1]);
    return F;
  }
  // 본문의 같은 글을 자리표시로 바꾸기(한 번 누름). 모든 언어 칸에서
  function replaceIn(body, from, to) {
    const o = {}; Object.entries(body || {}).forEach(([b, g]) => { o[b] = {}; Object.entries(g).forEach(([l, s]) => { o[b][l] = String(s).split(from).join(to); }); });
    return o;
  }
  // CSV(노션 표): 따옴표·줄바꿈·BOM 처리
  function csvRows(text) {
    const s = String(text || "").replace(/^﻿/, ""), R = []; let row = [], cur = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cur); R.push(row); row = []; cur = ""; } else cur += c;
    }
    if (cur || row.length) { row.push(cur); R.push(row); }
    return R.filter(r => r.some(x => String(x).trim()));
  }
  const NZ_COL_CAT = /^(분류|카테고리|category|종류|구분|type|유형|tags?|태그)$/i, NZ_COL_TXT = /^(내용|본문|템플릿|문구|안내\s?문구|답변|text|content|message|body|template)$/i;
  // 굵은 글씨만 있는 줄("**체크인 안내**" · "__Wi-Fi__:" · "- **주차**") = 템플릿 제목. 2개 미만이면 null(나누지 않음)
  const NZ_BOLD = /^\s*(?:[-*+]\s+)?(?:\*\*|__)\s*([^*_\n][^*\n]*?)\s*(?:\*\*|__)\s*[:：]?\s*$/;
  function boldSecs(md) {
    const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n"), heads = [];
    lines.forEach((l, i) => { const m = l.match(NZ_BOLD); if (m && !langHead(l) && m[1].length <= 60) heads.push([i, nzUnent(m[1]).replace(/[:：]\s*$/, "").trim()]); });
    if (heads.length < 2) return null;
    return { pre: lines.slice(0, heads[0][0]).join("\n"), list: heads.map(([i, t], j) => ({ title: t, md: lines.slice(i + 1, j + 1 < heads.length ? heads[j + 1][0] : lines.length).join("\n") })) };
  }
  // [2026-12-19 Ops 10기 전달 — 노션 템플릿 페이지 내보내기 .md 한 파일] "## 🇰🇷 국문" 같은 언어 제목 아래에
  //   맨 앞 칸 "- 제목" 한 줄 + 그 아래 들여 쓴 본문(노션 토글 목록)이 템플릿 하나. 언어 제목이 없거나 템플릿이 2개 미만이면 null
  const NZ_TOG = /^[-*+]\s+(.+?)\s*$/;
  function toggleSecs(md) {
    const lines = String(md || "").replace(/\r\n?/g, "\n").split("\n"), items = []; let lang = "", cur = null;
    let end = false;
    lines.forEach(l => {
      if (end) return;
      if (/^-{3,}\s*$/.test(l)) { if (lang && items.length) end = true; cur = null; return; }   // 맨 앞 칸 --- 뒤(맨 끝 머리말 등)는 템플릿 아님
      if (/^#{1,6}\s/.test(l)) { const k = langHead(l); if (k) { lang = k; cur = null; return; } }
      if (!lang) return;
      const m = l.match(NZ_TOG);
      if (m) { const t = mdPlain(m[1]).replace(/[:：]\s*$/, "").trim(); if (t) { cur = { lang, title: cut(t, 60).trim(), lines: [] }; items.push(cur); return; } }
      if (cur) cur.lines.push(l.replace(/^(?: {4}|\t| {2,3}(?! ))/, ""));
    });
    if (items.length < 2) return null;
    return items.map(x => ({ lang: x.lang, title: x.title, text: mdPlain(x.lines.join("\n")) })).filter(x => x.text);
  }
  // 같은 제목 비교: 괄호 안 글 · 공백은 빼고("1차 (체크인전)" = "1차", "공항 리무진" = "공항리무진" — 2026-12-19 Ops 10기 실제 파일 확인)
  const tKey = t => String(t || "").normalize("NFC").replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, "").replace(/\s+/g, "").toLowerCase() || String(t || "").replace(/\s+/g, "");
  // 같은 언어 안에 같은 제목이 두 번이면(본관 · 신관 세트, 사이 구분 줄 없음 · 본문으로 안 갈림): 나온 순서로 첫째 = 본관 · 둘째 = 신관(Ops 판단 —
  //   화면에 "본관 · 신관 자동 판정 — 확인 필요", 넣은 것은 "검토 전"), 셋째부터는 "제목 (3)"
  function toggleGroups(list) {
    const occ = {}, G = new Map();
    list.forEach(x => {
      const k0 = tKey(x.title), ok = x.lang + "|" + k0, n = occ[ok] = (occ[ok] || 0) + 1, key = k0 + "#" + n;
      if (!G.has(key)) G.set(key, { title: x.title, base: k0, n, body: {} });
      const g = G.get(key); g.body[x.lang] = g.body[x.lang] ? g.body[x.lang] + "\n\n" + x.text : x.text;
    });
    const out = [], done = new Set();
    G.forEach((g, key) => {
      if (done.has(key)) return;
      const g2 = g.n === 1 ? G.get(g.base + "#2") : null;
      if (g2) { done.add(key); done.add(g.base + "#2"); out.push({ title: g.title, key: g.base, bodyB: { main: g.body, annex: g2.body }, bldAuto: true }); return; }
      done.add(key); out.push({ title: g.n > 1 ? g.title + " (" + g.n + ")" : g.title, key, body: g.body });
    });
    return out;
  }
  // files: [{ path, text }] (zip 안의 .md · .csv). have: 이미 있는 문서 id 목록
  function fromNotion(files, have) {
    const F = (files || []).map(f => ({ path: String(f.path || "").normalize("NFC").replace(/^\/+/, ""), text: String(f.text || "") })).filter(f => /\.(md|csv)$/i.test(f.path) && !/(^|\/)__MACOSX\//.test(f.path));
    const dirKey = p => p.split("/").slice(0, -1).map(nzStrip).join("/");
    const pageKey = p => dirKey(p) + "/" + nzStrip(nzBase(p));
    // 표: 같은 이름의 _all.csv가 있으면 그것(보기 필터와 상관없이 모든 줄)
    const csvs = F.filter(f => /\.csv$/i.test(f.path)), dbs = {};
    csvs.forEach(f => { const k = pageKey(f.path), all = /_all\.csv$/i.test(f.path); if (!dbs[k] || all) dbs[k] = f; });
    const used = new Set(), out = [], skipped = [];
    const mdOf = {}; F.filter(f => /\.md$/i.test(f.path)).forEach(f => { mdOf[f.path] = f; });
    const parseMd = (f, inDb) => {
      let lines = f.text.replace(/\r\n?/g, "\n").split("\n"), title = nzStrip(nzBase(f.path));
      while (lines.length && !lines[0].trim()) lines.shift();
      if (/^#\s+/.test(lines[0] || "")) { title = nzUnent(lines.shift().replace(/^#\s+/, "").trim()) || title; }
      const props = {};
      if (inDb) { while (lines.length && !lines[0].trim()) lines.shift(); while (lines.length && /^[^:\n]{1,30}:\s/.test(lines[0]) && lines[0].length < 300) { const l = lines.shift(), i = l.indexOf(":"); props[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } }
      return { title, props, md: lines.join("\n") };
    };
    const push = (o) => {
      // 하위 페이지 링크만 있는 묶음 페이지(노션 부모 페이지)는 템플릿이 아님 → 건너뜀
      const ls = String(o.md || "").split("\n").filter(l => l.trim());
      if (!o.split && ls.length && ls.every(l => /^\s*[-*]?\s*\[[^\]]*\]\([^)]*\.(md|csv)\)\s*$/i.test(l))) { skipped.push(o.title || o.path); return; }
      const sp = o.split || splitLangs(o.md), raw = o.bodyB || { all: sp.body };
      const masked = {}; let maskHit = false;
      Object.entries(raw).forEach(([b, g]) => { masked[b] = {}; Object.entries(g).forEach(([l, t]) => { const m = OPS.mask ? OPS.mask(t) : t; if (m !== t) maskHit = true; masked[b][l] = m; }); });
      const all = Object.values(masked).flatMap(g => Object.values(g)), c = catGuess(o.catProp, o.title, o.path), text = all.join("\n");
      if (!text.trim()) { skipped.push(o.title || o.path); return; }
      const id = "nz_" + (o.nid || nzHash(o.path + "|" + o.title));
      out.push({ id, title: cut(o.title, 60).trim() || "(제목 없음)", cat: c.cat, catHow: c.how, body: masked, path: o.path.split("/").slice(0, -1).map(x => nzStrip(x.replace(/\.(md|csv)$/i, ""))).filter(Boolean).join(" › "),
        bldAuto: !!o.bldAuto, chars: [...text].length, langs: LANGS.map(([k]) => k).filter(k => Object.values(masked).some(g => g[k])), blds: o.bodyB ? Object.keys(masked) : [], split: sp.split, pre: sp.pre, masked: maskHit, long: all.some(t => t.length > 3000),
        flags: scanPrivate(text), exists: (have || []).includes(id), on: !(have || []).includes(id) });
    };
    Object.entries(dbs).forEach(([k, f]) => {
      const R = csvRows(f.text); if (R.length < 2) return;
      const H = R[0].map(h => String(h).trim()), dbId = nzIdOf(nzBase(f.path)) || nzHash(f.path);
      const ti = Math.max(0, H.findIndex(h => /^(name|title|이름|제목|상황|템플릿\s?이름)$/i.test(h))), ci = H.findIndex(h => NZ_COL_CAT.test(h));
      const langCols = H.map((h, i) => [langHead(h), i]).filter(x => x[0]), txtCols = H.map((h, i) => NZ_COL_TXT.test(h) ? i : -1).filter(i => i >= 0);
      const folder = k;   // 표의 줄 페이지는 "표 이름/" 폴더에
      const rowMds = F.filter(x => /\.md$/i.test(x.path) && dirKey(x.path) === folder);
      const seen = {};
      R.slice(1).forEach(r => {
        const title = String(r[ti] || "").trim(); if (!title) return;
        const md = rowMds.find(x => !used.has(x.path) && parseMd(x, true).title === title);
        const catProp = ci >= 0 ? r[ci] : "";
        if (md) { used.add(md.path); const p = parseMd(md, true); push({ title, md: p.md, catProp: catProp || Object.entries(p.props).find(([h]) => NZ_COL_CAT.test(h))?.[1], path: md.path, nid: nzIdOf(nzBase(md.path)) }); return; }
        let split = null;
        if (langCols.length) { const b = {}; langCols.forEach(([l, i]) => { const t = mdPlain(r[i] || ""); if (t) b[l] = b[l] ? b[l] + "\n\n" + t : t; }); if (Object.keys(b).length) split = { body: b, split: langCols.length > 1, pre: false }; }
        const md2 = txtCols.map(i => r[i] || "").filter(Boolean).join("\n\n");
        push({ title, md: md2, split, catProp, path: f.path + "/" + title, nid: dbId.slice(0, 16) + "_" + nzHash(title + "#" + (seen[title] = (seen[title] || 0) + 1)) });
      });
    });
    const loose = F.filter(f => /\.md$/i.test(f.path) && !used.has(f.path));
    const oneMd = F.filter(f => /\.md$/i.test(f.path)).length === 1;
    loose.forEach(f => {
      const inDb = !!dbs[dirKey(f.path)], p = parseMd(f, inDb), nid = nzIdOf(nzBase(f.path));
      // [2026-12-12 대표 "템플릿도 완성시켜줘"] 노션 "블록 내보내기"처럼 .md 하나에 템플릿 여러 개가 굵은 글씨 제목 줄로 나뉜 파일:
      //   zip 안 .md가 1개이고 굵은 글씨만 있는 줄이 2개 넘으면 그 줄마다 템플릿 하나(제목 = 굵은 글씨, 본문 = 다음 제목 전까지).
      //   언어 제목 줄(**[EN]** 등)은 제목이 아니라 본문 안 언어 나눔(splitLangs). 첫 제목 앞 글이 있으면 페이지 제목으로 한 개 더
      const tog = !inDb && oneMd ? toggleSecs(p.md) : null;
      if (tog && tog.length) {   // 언어 제목 + 토글 목록 .md(노션 템플릿 페이지 내보내기): 같은 제목의 언어별 판 = 한 템플릿의 언어
        const base = nid || nzHash(f.path);
        toggleGroups(tog).forEach(g => push({ title: g.title, md: "", split: g.body ? { body: g.body, split: Object.keys(g.body).length > 1, pre: false } : { body: {}, split: true, pre: false }, bodyB: g.bodyB, bldAuto: g.bldAuto, catProp: "", path: f.path, nid: base + "_" + nzHash(g.key) }));
        return;
      }
      const sec = !inDb && oneMd ? boldSecs(p.md) : null;
      if (sec) {
        if (sec.pre.trim()) push({ title: p.title, md: sec.pre, catProp: "", path: f.path, nid: (nid || nzHash(f.path)) + "_0" });
        sec.list.forEach((x, i) => push({ title: x.title, md: x.md, catProp: "", path: f.path, nid: (nid || nzHash(f.path)) + "_" + nzHash(x.title + "#" + (i + 1)) }));
        return;
      }
      push({ title: p.title, md: p.md, catProp: Object.entries(p.props).find(([h]) => NZ_COL_CAT.test(h))?.[1], path: f.path, nid });
    });
    return { items: out, skipped };
  }
  OPS.Tpl = { COL, CATS, LANGS, BLDS, AUTO, MANUAL, LEGACY, SLOTS, DATE_SLOTS, PIN_MAX, HIST_MAX, KIND_NAME,
    hasBld, bodyOf, langsOf, bldsOf, slotsIn, varsIn, fmtDate, fill, pickStay, match, pinned, lint, cleanTpl, cleanVar, addHist, varVal,
    mdPlain, splitLangs, catGuess, scanPrivate, replaceIn, csvRows, fromNotion, nzStrip, boldSecs, toggleSecs };
})();
