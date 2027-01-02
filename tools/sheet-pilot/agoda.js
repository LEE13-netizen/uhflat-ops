/* 아고다 예약 메일 읽기 · 예약표 메모 글 · 윙스에 적을 호수 목록(실험 사본 전용, 대표 지시 2027-01-02). 설계 docs/메일예약-자동배정-639-설계.md
   순수 함수 — 메일함이나 시트를 직접 부르지 않는다. 메일 모양이 조금이라도 다르면 읽은 척하지 않고 why(까닭)를 돌려준다 */
(function (G) {
  "use strict";
  const OPS = G.OPS = G.OPS || {}, p2 = n => String(n).padStart(2, "0"), day = s => Math.round(Date.parse(s + "T00:00:00Z") / 864e5), BLD = { main: "본관", annex: "신관" };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const NAT = [["대한민국", "south korea|korea, republic of|republic of korea|korea"], ["중국", "china|mainland china"], ["일본", "japan"], ["대만", "taiwan.*"], ["홍콩", "hong kong.*"], ["마카오", "maca[ou].*"], ["미국", "united states.*|usa"], ["싱가포르", "singapore"], ["태국", "thailand"], ["베트남", "viet ?nam"], ["필리핀", "philippines"], ["인도네시아", "indonesia"], ["말레이시아", "malaysia"], ["몽골", "mongolia"], ["호주", "australia"], ["뉴질랜드", "new zealand"], ["캐나다", "canada"], ["영국", "united kingdom|great britain"], ["프랑스", "france"], ["독일", "germany"], ["이탈리아", "italy"], ["스페인", "spain"], ["네덜란드", "netherlands"], ["러시아", "russia.*"], ["인도", "india"], ["카자흐스탄", "kazakhstan"], ["우즈베키스탄", "uzbekistan"], ["튀르키예", "turkey|t[uü]rkiye"], ["브라질", "brazil"], ["멕시코", "mexico"]];
  const nat = s => { s = String(s || "").trim(); const h = NAT.find(n => new RegExp("^(?:" + n[1] + ")$", "i").test(s)); return h ? h[0] : s; };
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'", apos: "'" };
  const text = h => String(h || "").replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/tr|\/td|\/th|\/li|\/h\d)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => ENT[e.toLowerCase()] || (/^#x/i.test(e) ? String.fromCodePoint(parseInt(e.slice(2), 16)) : /^#\d/.test(e) ? String.fromCodePoint(+e.slice(1)) : m));
  const flat = s => String(s || "").normalize("NFC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\*/g, " ").replace(/\s+/g, " ").trim();
  const ok = (y, m, d) => { const s = y + "-" + p2(m) + "-" + p2(d), t = new Date(s + "T00:00:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === s ? s : ""; };
  const date = s => { let m = /^\D{0,12}?(\d{4})\s*[년.\-\/]\s*(\d{1,2})\s*[월.\-\/]\s*(\d{1,2})/.exec(s); if (m) return ok(m[1], m[2], m[3]); m = /^\D{0,6}?([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s); if (m && MON[m[1].toLowerCase()]) return ok(m[3], MON[m[1].toLowerCase()], m[2]); m = /^\D{0,6}?(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*\.?,?[\s-]+(\d{4})/.exec(s); return m && MON[m[2].toLowerCase()] ? ok(m[3], MON[m[2].toLowerCase()], m[1]) : ""; };
  const won = s => { const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(String(s || "")); return m ? Math.round(parseFloat(m[1].replace(/,/g, "") + "." + (m[2] || 0))) : 0; };
  const fromAgoda = f => /(?:^|[<\s])[\w.+-]+@agoda\.com>?\s*$/i.test(String(f || ""));
  // msg = { id, from, subject, body(글), ms } → { kind: new | cancel | change | bad | skip, no, name, nat, ci, co, n, bld, room, rooms, guests, net, why }
  function parse(msg) {
    const sj = flat(msg.subject), b = flat(msg.body), r = { id: msg.id, ms: msg.ms, trash: !!msg.trash, star: !!msg.star, kind: "skip", no: "", why: "" }; if (!fromAgoda(msg.from)) return r;
    const sn = /(?:예약 ID|예약 번호|Booking ID|Booking)\s*[:#]?\s*(\d{6,12})(?!\d)/i.exec(sj), bn = /Booking ID\s*(?:예약 번호)?\s*[:#]?\s*(\d{6,12})(?!\d)/i.exec(b) || /예약 번호\s*[:#]?\s*(\d{6,12})(?!\d)/.exec(b); r.no = (sn || bn || [])[1] || "";
    const dt = () => { const ci = /Check-?in\s*(?:체크인)?\s*[:：]?\s*(.{6,40})/i.exec(b), co = /Check-?out\s*(?:체크아웃)?\s*[:：]?\s*(.{6,40})/i.exec(b); r.ci = ci ? date(ci[1]) : ""; r.co = co ? date(co[1]) : ""; r.n = r.ci && r.co ? day(r.co) - day(r.ci) : 0; };
    if (/취소|cancel|변경|수정|amend|modif|change/i.test(sj)) dt(); if (/취소|cancel/i.test(sj)) return Object.assign(r, { kind: "cancel" }); if (/변경|수정|amend|modif|change/i.test(sj)) return Object.assign(r, { kind: "change" });
    if (!r.no) return r; const bad = w => Object.assign(r, { kind: "bad", why: w }); if (!/확정|confirm/i.test(sj)) return bad("처음 보는 제목의 메일");
    if (!sn || !bn || sn[1] !== bn[1]) return bad("제목과 본문의 예약번호가 다르거나 없음");
    const val = (a, z) => { const m = new RegExp(a + "\\s*[:：]?\\s*(.{1,80}?)\\s*(?:" + z + ")", "i").exec(b); return m ? m[1].trim() : ""; };
    const fn = val("Customer First Name\\s*(?:고객 이름)?", "Customer Last Name"), ln = val("Customer Last Name\\s*(?:고객 성)?", "Country of Residence"); r.name = (fn + " " + ln).replace(/\s+/g, " ").trim(); r.nat = nat(val("Country of Residence\\s*(?:거주 국가)?", "Check-?in"));
    dt();
    const i = b.search(/Extra Bed/i), tail = i < 0 ? "" : b.slice(i + 9).replace(/^\s*(?:간이 ?침대 ?수?)?\s*[:：]?\s*/, ""), rm = /^(.{3,90}?)\s+(\d{1,2})\s+(\d{1,2})\s*Adults?(?:\s*,?\s*(\d{1,2})\s*Child(?:ren)?)?/i.exec(tail);
    if (rm) { r.room = rm[1].trim(); r.rooms = +rm[2]; r.guests = +rm[3] + (+rm[4] || 0); r.bld = /신관|new\s*wings?/i.test(r.room) ? "annex" : /본관|main\s*building/i.test(r.room) ? "main" : ""; r.room = r.room.replace(/\[?\s*(?:신관|본관|new\s*wings?|main\s*building)\s*\]?/gi, " ").replace(/\s+/g, " ").trim(); if ((tail.slice(rm[0].length).split(/요금제명|Rate ?Plan|Cancellation/i)[0].match(/\d+\s*Adults?/gi) || []).length) r.rooms += 1; }
    const nt = /Net rate.{0,60}?입금 금액.{0,40}?\s([A-Z]{3})\s*([\d,.]+)/i.exec(b) || /Net rate\s*(?:\([^)]*\))?\s*([A-Z]{3})\s*([\d,.]+)/i.exec(b), sl = /Reference sell rate.{0,110}?\s([A-Z]{3})\s*([\d,.]+)/i.exec(b); if (nt) { r.cur = nt[1]; r.net = won(nt[2].replace(/[.,]$/, "")); }
    if (!fn || !ln || /[:：@\d]/.test(r.name) || r.name.length > 60) return bad("손님 이름을 못 읽음"); if (!r.ci || !r.co || r.n < 1 || r.n > 60) return bad("날짜를 못 읽음"); if (!rm) return bad("객실 줄을 못 읽음"); if (!r.bld) return bad("본관 · 신관을 못 읽음"); if (!nt || !r.net) return bad("입금가를 못 읽음"); if (r.cur !== "KRW") return bad("입금가가 원화가 아님(" + r.cur + ")"); if (sl && sl[1] === "KRW" && won(sl[2].replace(/[.,]$/, "")) < r.net) return bad("입금가가 판매가보다 큼"); if (r.rooms !== 1) return bad("방이 여러 개인 예약 — 사람이 나눠 적어야 함");
    return Object.assign(r, { kind: "new" });
  }
  // 메일의 타입 이름(영어) → 예약표 타입. 이름이 똑같을 때만. 비슷한 것은 고르지 않는다
  const nm = s => String(s || "").toLowerCase().replace(/premiere/g, "premier").replace(/[^a-z]/g, "").replace(/room$/, ""), lab = t => { const m = /\]\s*([A-Za-z][A-Za-z ]*)/.exec(t); return nm(m ? m[1] : t); };
  const typeOf = (rows, room) => { const k = nm(room), h = [...new Set(rows.filter(q => !q.off).map(q => q.type))].filter(t => k && !/[가-힣\d]/.test(room) && lab(t) === k); return h.length === 1 ? h[0] : ""; };
  // 그 타입 줄의 메모에 가장 많이 적힌 객실 이름("본관 …"). 상품번호 괄호는 뺀다
  function koName(X, type) { const n = {}; X.segs.forEach(s => { if (!X.row[s.id] || X.row[s.id].type !== type) return; const m = /^\s*1\s*[xX×]\s+((?:본관|신관)\s[^\n(]{2,30}?)\s*\(\d{5,}\)\s*$/m.exec(s.note); if (m) { const k = m[1].replace(/\s+/g, " "); n[k] = (n[k] || 0) + 1; } }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ""; }
  const ko = s => { const [y, m, d] = s.split("-"); return y + "년 " + +m + "월 " + +d + "일 " + "일월화수목금토"[new Date(s + "T00:00:00Z").getUTCDay()] + "요일"; }, at = ms => { const t = new Date(ms + 7 * 36e5).toISOString(); return ko(t.slice(0, 10)) + ", " + t.slice(11, 16); }, one = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  // 지금 직원이 적는 아고다 기본 폼 그대로(대표 2027-01-02 "기본 폼만 유지되고 이름대신 아고다 - 자동배정"). 연락처 · 요청은 나중에 사람이 적는다
  const memo = r => ["아고다 - 자동배정", "", "예약 번호", one(r.no), "", "확정된 예약", "", "투숙객 이름", one(r.name), "", "투숙객 거주 국가", one(r.nat), "", "연락처 정보", "체크인", ko(r.ci) + ", 15:00", "", "체크아웃", ko(r.co) + ", 11:00", "", "", "예약 로그", "", "예약 생성일(방콕, UTC+7)", at(r.ms), "", "최종 변경:", at(r.ms), "", "", "객실 및 투숙 인원", "", "객실 종류 및 혜택", "1 X " + one(r.ko || BLD[r.bld] + " " + r.room), "", "KRW " + r.net.toLocaleString("en-US")].join("\n");
  // 자동 배정으로 넣은 칸인가(형광 테두리 — 칸 색은 그대로). 넣은 뒤 다른 방으로 옮겨져도 테두리가 따라간다
  const auto = b => /^아고다 - 자동배정\s*$/m.test(b.note || "");
  // 메일들 → 할 일. have = { 번호: { bld, room, s, e } }(예약표에 있는 것), was = { 번호: 1 }(전에 자동으로 넣은 것)
  function sort(list, have, was, rows, today) {
    const by = {}, o = { add: [], drop: [], hand: [], ask: [], had: 0, off: 0 }; list.forEach(r => { if (r.kind === "skip") return; const k = r.no || "?" + r.id; (by[k] = by[k] || []).push(r); });
    Object.keys(by).forEach(k => { const L = by[k].sort((a, b) => a.ms - b.ms || (a.kind === "cancel") - (b.kind === "cancel")), h = have[k], c = L.filter(r => r.kind === "cancel"), g = L.filter(r => r.kind === "change"), n = L.filter(r => r.kind === "new").pop(), b = L.filter(r => r.kind === "bad").pop();
      if (c.length || g.length) { const w = c.length ? "취소" : "변경", z = L[L.length - 1]; if (h && c.length) { const why = z.kind !== "cancel" ? "취소 메일 뒤에 다른 메일이 또 옴" : h.n > 1 ? "예약표에 같은 번호가 " + h.n + "칸" : h.ch && h.ch !== "아고다" ? "예약표에는 아고다가 아닌 예약" : h.s <= today ? "오늘 입실이거나 이미 묵는 예약" : z.ci && z.co && (z.ci !== h.s || z.co !== h.e) ? "메일 날짜가 예약표와 다름" : h.lock && !/메모에|분홍/.test(h.lock) ? h.lock : ""; if (!why) { o.drop.push({ no: k, h, name: h.name, mail: z.id, star: z.star, lock: h.lock || "", dated: !!(z.ci && z.co) }); return; } o.ask.push({ no: k, w, h, why, ci: z.ci, co: z.co }); return; } if (h || !r0(k)) o.ask.push({ no: k[0] === "?" ? "" : k, w, h, ci: z.ci, co: z.co }); else if (c.length) o.off++; else o.hand.push(Object.assign({}, n || b || g[0], { why: "변경 메일이 온 예약" })); return; }
      if (h) { o.had++; return; } const r = Object.assign({}, n || b); r.trash = L.filter(x => x.kind === r.kind).every(x => x.trash); r.star = L.some(x => x.kind === r.kind && x.star);   // 받은편지함에도 있으면 휴지통 표시를 하지 않는다
      if (!n) { o.hand.push(r); return; } r.type = typeOf(rows[r.bld] || [], r.room); const w = was[k] ? "전에 넣었는데 지금 예약표에 없음" : r.ci < today ? "이미 지난 입실일" : !r.type ? "예약표에 같은 이름의 타입이 없음" : ""; if (w) o.hand.push(Object.assign(r, { why: w })); else o.add.push(r); });
    o.drop.sort((a, b) => a.h.s < b.h.s ? -1 : 1); o.add.sort((a, b) => a.bld === b.bld ? a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0 : a.bld === "main" ? -1 : 1); return o;
  }
  const r0 = k => k[0] !== "?";
  // 윙스에 적을 것. rows = 목록 탭의 줄(넣은 순서) { id, bld, no, name, s, e, type, from, to, ok, back }. back = 되돌린 줄. 윙스에 지금 적혀 있을 방(w)과 예약표의 방(t)이 다른 것만 남는다
  function todo(rows, today) {
    const by = {}; rows.forEach(r => { const k = r.bld + "|" + (r.no || r.id); (by[k] = by[k] || []).push(r); }); const L = [], done = [];
    Object.values(by).forEach(g => { const live = g.filter(r => !r.back), z = live[live.length - 1] || g[g.length - 1]; if (z.e <= today) return; const s0 = g[0].from, ck = g.filter(r => r.ok), w = ck.length ? ck[ck.length - 1].to : s0, t = live.length ? z.to : s0, o = { ids: g.map(r => r.id), last: live.length ? z.id : "", bld: z.bld, no: z.no, name: z.name, s: z.s, e: z.e, type: z.type, w, t, at: (ck[ck.length - 1] || {}).at || "", can: live.length > 0 && !t, r: s0 || g.map(r => r.to).filter(x => x).pop() || "" }; if (w === t) { if (live.length && ck.length) done.push(o); return; } o.k = !t ? "off" : !w ? "new" : "move"; L.push(o); });
    // 방을 먼저 비워야 다음 예약이 들어간다 → 내 자리에 지금 있는 예약이 먼저
    const cut = (a, b) => a.s < b.e && b.s < a.e, out = [], left = L.slice(); while (left.length) { let i = left.findIndex(x => !left.some(y => y !== x && y.bld === x.bld && y.w && y.w === x.t && cut(x, y))); if (i < 0) { i = left.findIndex(x => x.k === "move"); if (i < 0) i = 0; left[i].swap = 1; } out.push(left.splice(i, 1)[0]); } const mv = out.filter(x => x.k !== "new"); return { move: mv, add: out.filter(x => x.k === "new"), done };
  }
  // 윙스에 적는 방 번호: 신관은 호수 앞에 3만(대표 2027-01-02 "0은 빼고 3812 1122호면 31122호 이런식"). 윙스 파일에는 30812 꼴도 있어 읽는 쪽(sdb decodeRoom)은 둘 다 812호로 읽는다
  const wingsNo = (bld, no) => (bld === "annex" ? "3" : "") + no;
  // 진단: 글자와 숫자를 가린 줄 모양만. 아는 이름표 글은 그대로
  const KEEP = /(Booking ID|Customer First Name|Customer Last Name|Country of Residence|Check-?in|Check-?out|Room Type|No\. of Rooms|Occupancy|No\. of Extra Bed|Adults?|Child(?:ren)?|Cancellation Policy|Reference Sell Rate|Net rate|incl\. taxes & fees|KRW|Main Building|New Wings?|Customer Notes|예약 번호|예약 ID|확정|취소|변경|고객 이름|고객 성|거주 국가|체크인|체크아웃|객실 종류|객실 수|인원 수|간이 침대 수|요금제명|취소 정책|입금 금액|세금 및 봉사료 포함|고객 관련 정보|고객 정보|전화 번호|이름)/gi;
  const mask = s => flat(s).split(KEEP).map((x, i) => i % 2 ? x : x.replace(/\d/g, "9").replace(/[가-힣]+/g, "가").replace(/\p{L}+/gu, m => m === "가" ? m : "x").replace(/(?:x[\s,.'&()\/-]*){3,}/g, "x… ")).join("").slice(0, 1500);
  OPS.Agoda = { parse, text, typeOf, koName, memo, auto, sort, todo, wingsNo, mask, nat, BLD };
})(typeof window !== "undefined" ? window : globalThis);
