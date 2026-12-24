/* 예약표 → 월 매출(플랫폼별 객실 매출 + 기타 결제) — 관리자 월정산용(2026-12-02)
   - 시트 "YYYY(본관)"·"YYYY(신관)"의 날짜 칸 금액을 칸이 시작하는 날의 달로 더한다.
     시트 하단 합계 수식(sumBGColoredCells)·사람이 만든 정산 보고서와 같은 기준(월을 넘는 예약은 달별로 나눠 적는 규칙).
   - 플랫폼 = 칸 색(하단 합계 수식이 쓰는 색표) → 칸 색이 플랫폼 색이 아니면 코멘트의 채널 줄 → 둘 다 없으면 "미확인".
   - 기타 결제 = "매출 반영" 줄부터 "매출 미반영" 줄 앞까지의 금액. 그중 플랫폼 색 칸(예: 아고다 취소 수수료)은 그 플랫폼 매출.
   - 저장하는 것은 금액 합계·칸 수·특이사항(호수·날짜·금액)뿐. 이름·연락처·카드·예약번호·코멘트 원문은 저장하지 않는다.
   화면과 분리한 순수 계산(시험 가능). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const EPOCH = Date.UTC(1899, 11, 30);
  const isoOf = n => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);
  const s = v => (v === null || v === undefined ? "" : String(v)).trim();
  const r2 = n => Math.round(n * 100) / 100;
  const r6 = n => Math.round(n * 1e6) / 1e6;   // 합계는 소수까지 더하고 보일 때 한 번만 반올림(시트와 같게) — 여기서는 끝자리 오차만 다듬는다

  // 채널 이름 통일
  const CH_STD = [[/트립토파즈/, "트립토파즈"], [/아고다|고다/, "아고다"], [/부킹/, "부킹닷컴"], [/익스/, "익스피디아"], [/트립|씨트립/, "트립닷컴"],
    [/디다|다트래블|다트레블/, "디다트래블"], [/웹베즈/, "웹베즈"], [/트래블로카/, "트래블로카"], [/에어비|비엔비/, "에어비앤비"], [/야놀자/, "야놀자"],
    [/여기어때/, "여기어때"], [/네이버/, "네이버"], [/스테이션|station/i, "스테이션"], [/링크페이/, "링크페이"], [/현장/, "현장결제"], [/직접결제/, "직접결제"],
    [/올마이투어/, "올마이투어"], [/고코투어/, "고코투어"], [/b2b/i, "B2B"]];
  const std = t => { const x = CH_STD.find(([re]) => re.test(String(t || ""))); return x ? x[1] : ""; };
  // 나이트 오딧과 같은 색표(시트 하단 합계 수식의 색). 3D85C6 = 기타 결제(파랑)
  const COLOR = { EA9999: "아고다", "6D9EEB": "부킹닷컴", "45818E": "트립닷컴", F6B26B: "익스피디아", C9DAF8: "트래블로카", "6AA84F": "네이버", FFFF00: "야놀자",
    EAD1DC: "여기어때", "00FFFF": "스테이션", "8E7CC3": "디다트래블", FF00FF: "웹베즈", "9900FF": "B2B", B6D7A8: "에어비앤비" };
  const MISC_COLOR = "3D85C6";
  // 코멘트의 채널 줄: "아고다 - 지훈" 같은 줄(나이트 오딧과 같은 규칙)
  const KW = "트립토파즈|아고다|고다|트립닷컴|씨트립|트립|익스피디아|익스|부킹닷컴|부킹|야놀자|여기어때|스테이션|디다트래블|디다트레블|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B";
  const LINE_RE = new RegExp("^\\s*[\\\\>*<\\d]*\\s*(?:\\*?연장\\s*건?\\*?\\s*)?(" + KW + ")\\s*[-–]", "m");
  const ANY_RE = new RegExp("(" + KW + ")");
  const chOfComment = cm => { const c = s(cm); if (!c) return ""; const m = c.match(LINE_RE) || c.match(ANY_RE); return m ? std(m[1]) : ""; };
  const FX_RE = /^\s*=?\s*sum(BG|Font)Colou?redCells\(\s*\$?([A-Z]+)\$?(\d+)\s*:\s*\$?([A-Z]+)\$?(\d+)\s*,\s*\$?([A-Z]+)\$?(\d+)\s*\)/i;
  const fillHex = x => x && x.s && x.s.patternType === "solid" && x.s.fgColor && x.s.fgColor.rgb ? String(x.s.fgColor.rgb).slice(-6).toUpperCase() : "";

  // 기타 결제 분류(코멘트 첫 내용 기준, 앞에 있는 것 우선)
  const CATS = [["취소 수수료", /취소\s*수수료|노쇼|no[\s-]?show/i], ["객실 예약 건", cm => !!chOfComment(cm) && /예약\s*번호|투숙\s*기간|확정된\s*예약|투숙\s*$|투숙\s|체크인/.test(cm)],
    ["객실 변경·업그레이드", /객실\s*타입\s*변경|타입\s*변경|객실\s*변경|객실\s*이동|룸\s*up|업그레이드|upgrade/i], ["카드키 분실", /카드\s*키|카드\s*분실|키\s*분실|카드키/],
    ["레이트 체크아웃", /레이트|lco|late/i], ["얼리 체크인", /얼리|eci|early/i], ["파손·오염·패널티", /파손|오염|훼손|얼룩|흡연|담배|패널티|penalty/i],
    ["인원·침구 추가", /인원|이불|침구|베개|퓨톤|funton|futon|토퍼|엑스트라|추가\s*베드|세팅비/i], ["짐 보관", /러기지|luggage|짐\s*보관|수하물/i], ["주차", /주차/],
    ["물품 판매", /칫솔|변압기|어댑터|어답터|어뎁터|면도|일회용|생수|충전기|물품|우산|슬리퍼|치약|프린트|인쇄/], ["객실료 차액·연장", /연장|차액|객실료/], ["보상·입금", /사례금|보상|입금/]];
  const catOf = cm => { const t = s(cm); const hit = CATS.find(([, re]) => typeof re === "function" ? re(t) : re.test(t)); return hit ? hit[0] : "기타"; };


  // 예약표 월 집계표 수식(달성매출 · 판매가능 객실 · 판매완료 객실). 시트에 계산돼 있는 값을 그대로 읽는다(예약표 기준 OCC·ADR·RevPAR)
  const BOOK_RE = /^\s*=?\s*counta\(\s*\$?[A-Z]+\$?(\d+)\s*:\s*\$?[A-Z]+\$?(\d+)\s*\)\s*\*\s*[A-Z0-9$]+\s*-\s*SUMPRODUCT\(\s*COUNTIF\(\s*\$?([A-Z]+)\$?(\d+)\s*:\s*\$?([A-Z]+)\$?(\d+)\s*,\s*\{([^}]*)\}/i;
  const SUM_RE = /^\s*=?\s*sum\(\s*\$?([A-Z]+)\$?(\d+)\s*:\s*\$?([A-Z]+)\$?(\d+)\s*\)\s*$/i;
  const TXT_AMT = /^\s*-?\d[\d,]{3,}(\.\d+)?\s*원?\s*$/;   // 글자로 적힌 금액("150,000", "150000원")
  const blankB = () => ({ rooms: {}, misc: { total: 0, n: 0, cats: {} }, miscPlat: {}, zero: { n: 0, w: 0 }, neg: { n: 0, amt: 0 }, fx: { m: "", d: "" }, book: null,
    flags: { mism: { n: 0, amt: 0, ex: [] }, unk: { n: 0, amt: 0, ex: [] }, byText: { n: 0, amt: 0, ex: [] }, cross: { n: 0, amt: 0, ex: [] }, outF: { n: 0, amt: 0 }, outD: { n: 0, amt: 0 },
      txt: { n: 0, amt: 0, ex: [] }, noRoom: { n: 0, amt: 0, ex: [] }, vmerge: { n: 0, amt: 0, ex: [] } } });
  const addEx = (f, e) => { if (f.ex.length < 6) f.ex.push(e); };
  const topOf = o => { const t = Object.entries(o || {}).sort((a, b2) => b2[1] - a[1])[0]; return t ? t[0].split("~").map(Number) : null; };

  function readSheet(ws, X, b, out, opts) {
    if (!ws || !ws["!ref"]) return false;
    const R = X.utils.decode_range(ws["!ref"]);
    const g = (r, c) => ws[X.utils.encode_cell({ r, c })];
    // 날짜 줄: 날짜 숫자가 가장 많은 줄(위 13줄 안)
    let dateRow = -1, best = 0;
    for (let r = 0; r <= Math.min(R.e.r, 12); r++) {
      let n = 0;
      for (let c = 0; c <= R.e.c; c += 7) { const x = g(r, c); if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) n++; }
      if (n > best) { best = n; dateRow = r; }
    }
    if (dateRow < 0) return false;
    const dc = {};
    for (let c = 0; c <= R.e.c; c++) { const x = g(dateRow, c); if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) dc[c] = isoOf(x.v); }
    let roomCol = -1;
    for (let r = Math.max(0, dateRow - 2); r <= dateRow + 1 && roomCol < 0; r++) for (let c = 0; c < 20; c++) if (s((g(r, c) || {}).v) === "호수") { roomCol = c; break; }
    if (roomCol < 0) return false;
    const cols = Object.keys(dc).map(Number).sort((a, b2) => a - b2);
    // 병합: 날짜 칸 몇 개를 덮는지 · 마지막 날짜. 세로 병합(두 줄 이상)은 따로 모아 알린다
    const span = {}, covered = {}, vms = [];
    (ws["!merges"] || []).forEach(m => {
      if (dc[m.s.c] === undefined) return;
      if (m.s.r !== m.e.r) { vms.push(m); return; }
      let w = 0, end = dc[m.s.c];
      for (let c = m.s.c; c <= m.e.c; c++) if (dc[c] !== undefined) { w++; end = dc[c]; }
      span[m.s.r + "|" + m.s.c] = { w, end };
      for (let c = m.s.c + 1; c <= m.e.c; c++) covered[m.s.r + "|" + c] = 1;
    });
    // 합계 수식: 색표(채널 이름 칸의 색)와 더하는 행 범위. 일별 줄(한 열만 더함)과 월 집계표(그 달 열 전체)를 따로 본다 — 범위가 서로 다를 수 있다
    //   + 월 집계표의 달성매출·판매가능·판매완료 값(시트에 계산돼 있는 값)
    const colorMap = Object.assign({}, COLOR), rngD = {}, rngM = {}, book = {};
    const colOf = a => X.utils.decode_col(String(a).toUpperCase());
    const keep = (ym, k, rows, v, warn) => { const B0 = book[ym] || (book[ym] = {}); if (!B0[k] || rows > B0[k].rows) B0[k] = { rows, v, warn }; };
    for (const c of cols) for (let r = dateRow + 1; r <= R.e.r; r++) {   // 수식이 있는 날짜 열만(첫 몇 주는 수식이 없을 수 있음)
      const x = g(r, c); if (!x || !x.f) continue;
      const f = String(x.f), m = f.match(FX_RE);
      if (m) {
        if (m[1].toUpperCase() !== "BG") continue;
        const ref = g(+m[7] - 1, colOf(m[6]));
        const hex = fillHex(ref), nm = std(s(ref && ref.v));
        if (hex && nm && !colorMap[hex] && hex !== MISC_COLOR) colorMap[hex] = nm;
        const c1 = colOf(m[2]), c2 = colOf(m[4]), k = m[3] + "~" + m[5];
        if (c1 === c2) rngD[k] = (rngD[k] || 0) + 1;
        else if (dc[c1] !== undefined) { const M = rngM[dc[c1].slice(0, 7)] || (rngM[dc[c1].slice(0, 7)] = {}); M[k] = (M[k] || 0) + 1; }
        continue;
      }
      if (x.t !== "n" || typeof x.v !== "number") continue;
      const q = f.match(BOOK_RE);
      if (q) {
        const c1 = colOf(q[3]), c2 = colOf(q[5]);
        if (dc[c1] === undefined || dc[c2] === undefined || c2 - c1 < 20) continue;
        keep(dc[c1].slice(0, 7), /"none"/i.test(q[7]) ? "sold" : "avail", +q[2] - +q[1], x.v, q[1] !== q[4] || q[2] !== q[6]);
        continue;
      }
      const u = f.match(SUM_RE);
      if (u) { const c1 = colOf(u[1]), c2 = colOf(u[3]); if (dc[c1] !== undefined && dc[c2] !== undefined && c2 - c1 >= 20) keep(dc[c1].slice(0, 7), "rev", +u[4] - +u[2], x.v, false); }
    }
    const fxD = topOf(rngD);   // 1부터 세는 행 번호
    // 기타 결제 줄 범위
    let ms = null, me = null;
    for (let r = 0; r <= Math.min(R.e.r, 400) && (ms === null || me === null); r++) for (let c = 0; c <= Math.min(R.e.c, 20); c++) {
      const x = g(r, c); if (!x || typeof x.v !== "string") continue;
      if (ms === null && x.v.includes("매출 반영") && !x.v.includes("매출 미반영")) ms = r;
      if (me === null && x.v.includes("매출 미반영")) me = r;
    }
    const bucket = ym => {
      const M = out.months[ym] || (out.months[ym] = {});
      if (M[b]) return M[b];
      const B = M[b] = blankB(), fm = topOf(rngM[ym]), bk = book[ym];
      B.fx = { m: fm ? fm.join("~") : "", d: fxD ? fxD.join("~") : "" };
      if (bk && bk.sold && bk.avail) B.book = { sold: bk.sold.v, avail: bk.avail.v, rev: bk.rev ? r2(bk.rev.v) : null, warn: !!(bk.sold.warn || bk.avail.warn) };
      return B;
    };
    const roomRows = [], isRoom = {};
    let minRR = -1, maxRR = -1;
    for (let r = dateRow + 1; r <= R.e.r; r++) {
      const rv = s((g(r, roomCol) || {}).v);
      if (/^\d{3,4}$/.test(rv)) { roomRows.push(r); isRoom[r] = 1; if (minRR < 0) minRR = r; maxRR = r; }
    }
    // [web] 2026-12-04 숨긴 행(본사 사용 등 판매하지 않는 호수)은 매출 · 판매 박 수에 넣지 않는다(대표 결정). 뺀 금액은 달마다 따로 적어 특이사항에 보인다.
    //       예약표의 달성매출 수식은 숨긴 행도 더한다 → 그만큼 다르게 나오는 것이 정상(아래 month()에서 그 차이는 경고하지 않는다)
    //       믿을 수 없는 숨김은 빼지 않는다: 필터가 켜진 채 저장한 시트 · 숨김 표시를 읽지 못한 파일(올리는 쪽이 noHid로 알려 줌) · 객실 줄의 20% 넘게 숨긴 시트
    const rowsMeta = ws["!rows"] || [], hidN = roomRows.filter(r => rowsMeta[r] && rowsMeta[r].hidden).length;
    const hidSkip = !hidN ? "" : (opts && opts.noHid && opts.noHid[b]) || (hidN > roomRows.length * 0.2 ? "many" : "");
    const hidRow = r => !hidSkip && !!(rowsMeta[r] && rowsMeta[r].hidden);
    roomRows.forEach(r => {
      const room = String(+s(g(r, roomCol).v)), hid = hidRow(r);
      for (const c of cols) {
        if (covered[r + "|" + c]) continue;
        const x = g(r, c);
        if (!x) continue;
        const d0 = dc[c], sp = span[r + "|" + c] || { w: 1, end: d0 }, ym = d0.slice(0, 7);
        if (hid) {
          if (x.t !== "n") continue;
          const B = bucket(ym), H = B.hid || (B.hid = { n: 0, amt: 0, w: 0, rooms: [] });
          if (x.v) { H.n++; H.amt += x.v; } if (x.v >= 0) H.w += sp.w;
          if (x.v && !H.rooms.includes(room)) H.rooms.push(room);   // 금액이 적힌 호수만(특이사항 · 올리기 결과에 "N원 제외(○·○호)"로 보인다)
          continue;
        }
        if (x.t !== "n") {   // 글자로 적힌 금액은 더하지 못한다 → 알린다(상태 표기 none·Miss 등은 그대로 건너뜀)
          if (typeof x.v === "string" && TXT_AMT.test(x.v)) { const F = bucket(ym).flags.txt, a = Number(x.v.replace(/[^\d.\-]/g, "")) || 0; F.n++; F.amt += a; addEx(F, { room, d: d0, a }); }
          continue;
        }
        const B = bucket(ym), v = x.v;
        const hex = fillHex(x), colorCh = colorMap[hex] || "", cm = (x.c || []).map(k => k.t || "").join("\n"), textCh = chOfComment(cm);
        const ch = colorCh || textCh || "미확인";
        const o = B.rooms[ch] || (B.rooms[ch] = [0, 0, 0]);
        if (!v) { o[2] += sp.w; B.zero.n++; B.zero.w += sp.w; continue; }   // 0원 칸(연박 뒤쪽을 0으로 적은 칸 등): 금액은 없지만 판매한 밤이다(예약표 "판매완료 객실"과 같은 기준)
        o[0] += v; o[1]++;
        if (v > 0) o[2] += sp.w; else { B.neg.n++; B.neg.amt += v; }   // 음수(환불·차감) 칸은 금액만 빼고 박 수는 늘리지 않는다
        const ex = { room, d: d0, a: r2(v) };
        if (colorCh && textCh && colorCh !== textCh) { B.flags.mism.n++; B.flags.mism.amt += v; addEx(B.flags.mism, Object.assign(ex, { color: colorCh, text: textCh })); }
        else if (!colorCh && textCh) { B.flags.byText.n++; B.flags.byText.amt += v; addEx(B.flags.byText, Object.assign({}, ex, { text: textCh, hex })); }
        if (ch === "미확인") { B.flags.unk.n++; B.flags.unk.amt += v; addEx(B.flags.unk, ex); }
        if (sp.end.slice(0, 7) !== ym) { B.flags.cross.n++; B.flags.cross.amt += v; addEx(B.flags.cross, Object.assign({}, ex, { end: sp.end })); }
        const fm = B.fx.m ? B.fx.m.split("~").map(Number) : null;
        if (fm && (r + 1 < fm[0] || r + 1 > fm[1])) { B.flags.outF.n++; B.flags.outF.amt += v; }
        if (fxD && (r + 1 < fxD[0] || r + 1 > fxD[1])) { B.flags.outD.n++; B.flags.outD.amt += v; }
      }
    });
    // 객실 줄 사이·아래(기타 결제 줄 앞)에 있는 "호수가 없는 줄"의 금액: 어디에도 더해지지 않는다 → 알린다
    if (minRR >= 0) for (let r = minRR; r < (ms !== null && ms > maxRR ? ms : maxRR + 1); r++) {
      if (isRoom[r]) continue;
      for (const c of cols) {
        if (covered[r + "|" + c]) continue;
        const x = g(r, c); if (!x || x.t !== "n" || !x.v) continue;
        const F = bucket(dc[c].slice(0, 7)).flags.noRoom; F.n++; F.amt += x.v; addEx(F, { row: r + 1, d: dc[c], a: r2(x.v), no: s((g(r, roomCol) || {}).v) });
      }
    }
    // 세로 병합(두 객실을 한 칸으로): 병합으로 보지 않고 머리 칸 1박으로만 셌다 → 알린다
    vms.forEach(m => {
      if (!isRoom[m.s.r] || hidRow(m.s.r)) return;
      const x = g(m.s.r, m.s.c); if (!x || x.t !== "n" || !x.v) return;
      const F = bucket(dc[m.s.c].slice(0, 7)).flags.vmerge; F.n++; F.amt += x.v; addEx(F, { room: String(+s(g(m.s.r, roomCol).v)), d: dc[m.s.c], a: r2(x.v), rows: m.e.r - m.s.r + 1 });
    });
    if (ms !== null && me !== null && me > ms) for (let r = ms; r < me; r++) for (const c of cols) {
      if (covered[r + "|" + c]) continue;
      const x = g(r, c); if (!x) continue;
      if (x.t !== "n") { if (typeof x.v === "string" && TXT_AMT.test(x.v)) { const F = bucket(dc[c].slice(0, 7)).flags.txt, a = Number(x.v.replace(/[^\d.\-]/g, "")) || 0; F.n++; F.amt += a; addEx(F, { room: "기타 결제 줄", d: dc[c], a }); } continue; }
      if (!x.v) continue;
      const B = bucket(dc[c].slice(0, 7)), hex = fillHex(x), plat = colorMap[hex] || "", cm = (x.c || []).map(k => k.t || "").join("\n");
      if (plat) {   // 플랫폼으로 받은 돈(예: 아고다 취소 수수료) = 그 플랫폼 매출
        const o = B.rooms[plat] || (B.rooms[plat] = [0, 0, 0]); o[0] += x.v; o[1]++;
        const k = plat + " · " + catOf(cm); B.miscPlat[k] = r2((B.miscPlat[k] || 0) + x.v);
        continue;
      }
      const k = catOf(cm), o = B.misc.cats[k] || (B.misc.cats[k] = [0, 0]);
      o[0] += x.v; o[1]++; B.misc.total += x.v; B.misc.n++;
    }
    // 날짜 줄 사이에 날짜가 아닌 칸(글자로 적힌 날짜 등): 그 열의 금액은 어느 달에도 못 넣는다 → 알린다
    const bad = { n: 0, cells: 0, amt: 0 };
    for (let c = cols[0] + 1; c < cols[cols.length - 1]; c++) {
      if (dc[c] !== undefined) continue;
      let n = 0, a = 0;
      roomRows.forEach(r => { const x = g(r, c); if (x && x.t === "n" && x.v) { n++; a += x.v; } });
      if (n) { bad.n++; bad.cells += n; bad.amt += a; }
    }
    out.sheets.push(ws.__name || "");
    out.info[b] = { fx: fxD ? fxD.join("~") : "", rooms: minRR >= 0 ? (minRR + 1) + "~" + (maxRR + 1) : "", misc: ms !== null && me !== null ? (ms + 1) + "~" + me : "", from: dc[cols[0]], to: dc[cols[cols.length - 1]],
      badCols: bad.n ? { n: bad.n, cells: bad.cells, amt: r2(bad.amt) } : null, hidSkip: hidSkip ? { why: hidSkip, n: hidN } : null };
    return true;
  }

  // 예약표 통합문서 → { blds: ["main","annex"], info, months: { "2026-11": { main: B, annex: B } } }
  function fromWorkbook(wb, X, opts) {
    const out = { sheets: [], info: {}, months: {}, blds: [] };
    const year = {}, years = {};
    wb.SheetNames.forEach(n => { const m = String(n).trim().match(/^(\d{4})\((본관|신관)\)$/); if (m && wb.Sheets[n]) { const b = m[2] === "본관" ? "main" : "annex"; (years[b] || (years[b] = [])).push(m[1]); if (!year[b] || m[1] > year[b].y) year[b] = { y: m[1], n }; } });
    Object.entries(year).forEach(([b, { y, n }]) => {
      const ws = wb.Sheets[n]; ws.__name = n;
      if (!readSheet(ws, X, b, out, opts)) return;
      out.blds.push(b);
      const others = years[b].filter(v => v !== y).sort();
      if (others.length) out.info[b].otherYears = { read: y, skipped: others };   // 연도 시트가 여럿이면 가장 최근 해만 읽었다 → 알린다
    });
    // 숫자 정리(소수점 둘째 자리)
    Object.values(out.months).forEach(M => Object.values(M).forEach(B => {
      Object.values(B.rooms).forEach(o => { o[0] = r6(o[0]); });
      Object.values(B.misc.cats).forEach(o => { o[0] = r6(o[0]); });
      B.misc.total = r6(B.misc.total); B.neg.amt = r2(B.neg.amt);
      if (B.hid) { B.hid.amt = r2(B.hid.amt); B.hid.rooms.sort((a, c) => +a - +c); }
      Object.values(B.flags).forEach(f => { f.amt = r2(f.amt); });
    }));
    return out;
  }

  // ---------- 예약표 연동 자료(DB 규칙 0072) → 저장된 달과 같은 모양 ----------
  // 2026-12-24 대표 지적("12월 금액 월정산 출력되는거 시트랑 너무달라"): 이 화면은 예약표 파일을 올릴 때만 바뀌는 자료를 읽어, 옛 숫자를 지금 값처럼 보였다.
  //   금액은 정산 「월 정산」과 같은 함수(settle/sheet-mode.js amounts) 하나로만 더한다. 판매가능 · 판매완료 · 달성매출은 시트 월 집계표 칸 값(payload.book) 그대로.
  //   parts = [{ ym, bld, payload, synced }]. 칸이 있는 동만. 자료가 없으면 null
  function fromSync(parts, ym, now) {
    const Q = G.SettleSheet; if (!Q) return null;
    const P = (parts || []).filter(p => p.ym === ym && ((p.payload.cells || []).length || (p.payload.nights || []).length)); if (!P.length) return null;
    const F = Q.fresh({ parts: P }, [ym], "all", now), D = { id: ym, ym, src: "sync", at: F.at, old: !!F.old.length, warn: F.text, miss: F.miss };
    let sum = 0;
    P.forEach(p => {
      const b = p.bld, A = Q.amounts(P, ym, b), bk = ((p.payload.book || {}).months || {})[ym] || {}, rooms = {};
      A.rows.forEach(r => { rooms[r.ch] = [r.total, r.nights, r.nights]; });
      D[b] = { rooms, misc: { total: A.misc.total, n: 0, cats: {} }, flags: {}, src: "sync", file: "예약표 연동", at: p.synced, by: "",
        book: bk.sold > 0 && bk.avail > 0 ? { sold: bk.sold, avail: bk.avail } : null, target: bk.target > 0 ? bk.target : null, hid: { amt: A.hid.amt, w: A.hid.nights, rooms: A.hid.rooms, state: Q.hidOf(p).state, why: Q.hidOf(p).why || "", n: Q.hidOf(p).n }, chk: sheetGap(p.payload, ym, bk.rev, A.total, A.hid.amt, Q.hidOf(p).rooms) };
      sum += A.total;
    });
    const none = r6(Q.amounts(P, ym, "all").total - sum); if (none) D.miscNone = none;   // 동을 나누지 못한 기타 결제(settle/bld.js) — 합계에는 들어감. 소수 끝자리만 남은 것은 총액만 맞추고 알리지 않는다(month)
    return D;
  }
  // 시트 「달성매출」 − 숨긴 객실 줄(결정 497)과 우리 합계가 왜 다른지: 차이 = 플랫폼을 모르는 칸 + 달을 넘는 칸 + 시트 수식 범위 + 남은 것. 맞추려고 더하는 값은 없다
  function sheetGap(P, ym, rev, total, hidAmt, hidRooms) {
    if (typeof rev !== "number") return { rev: null };
    let hb = 0, hbN = 0, out = 0, inn = 0, crossN = 0, txt = 0; const G2 = {}, days0 = {};
    (P.spans || []).forEach(s => (s[4] || [s[0]]).forEach(r => { days0[r + "|" + s[1]] = s[2]; }));   // 합친 칸이 덮는 날 수(세로로 합친 칸은 방마다)
    (P.nights || []).forEach(n => {
      const a = Number(n[3]) || 0, H = !!(hidRooms && hidRooms.has(String(+n[1] || n[1]))); if (n[2] === "txt" && H) return; if (n[2] === "txt") { txt++; return; } if (!a) return;
      const k = n[1] + "|" + n[6], g = G2[k] || (G2[k] = { a, n: days0[k] || (P.spans ? 1 : Number(n[7]) || 1), here: 0, ad: String(n[6] || n[0]), hb: n[2] === "hb" && !H }); g.here++;
      if (n[2] === "hb" && !H) hb += a;
    });
    Object.values(G2).forEach(g => { if (g.hb) hbN++; if (g.ad.slice(0, 7) !== ym) { inn += g.a * g.here; crossN++; } else if (g.n > g.here) { out += g.a * (g.n - g.here); crossN++; } });
    const days = (P.book || {}).days || {}, cells = (P.cells || []).reduce((s, c) => s + (Number(c[2]) || 0), 0) + Object.values(days).reduce((s, d) => s + (Number(d && d.misc) || 0), 0);
    const gap = r6(rev - (hidAmt || 0) - total), range = r6(rev - cells);
    return { rev, gap, hb: r6(hb), hbN, cross: r6(out - inn), crossN, range, rest: r6(gap - hb - (out - inn) - range), txt };
  }

  // ---------- 한 달 요약(본관+신관) ----------
  const won = n => Math.round(Math.abs(n || 0)).toLocaleString("ko-KR");
  const BN = { main: "본관", annex: "신관" };
  const HID_WHY = { filter: "걸러 보기(필터)가 켜져 있어 일시적으로 가린 줄일 수 있습니다. 시트의 필터를 꺼 주세요.", many: "객실 줄의 20% 넘게 숨겨져 있어 판매하지 않는 객실 표시로 보기 어렵습니다. 숨긴 줄을 확인해 주세요.", unread: "숨김 표시를 확인하지 못했습니다." };
  const mdOf = iso => iso ? (+iso.slice(5, 7)) + "/" + (+iso.slice(8, 10)) : "";
  function month(doc, ym, today) {
    if (!doc) return null;
    const blds = ["main", "annex"].filter(b => doc[b]);
    const ch = {};
    let rooms = 0, nights = 0, misc = 0, miscN = 0, zeroW = 0;
    const cats = {};
    blds.forEach(b => {
      const B = doc[b];
      Object.entries(B.rooms || {}).forEach(([k, o]) => { const x = ch[k] || (ch[k] = { k, main: 0, annex: 0, n: 0, nights: 0 }); x[b] += o[0]; x.n += o[1]; x.nights += o[2] || 0; rooms += o[0]; nights += o[2] || 0; });
      misc += (B.misc && B.misc.total) || 0; miscN += (B.misc && B.misc.n) || 0; zeroW += (B.zero && B.zero.w) || 0;
      Object.entries((B.misc && B.misc.cats) || {}).forEach(([k, o]) => { const x = cats[k] || (cats[k] = { k, amt: 0, n: 0, main: 0, annex: 0 }); x.amt += o[0]; x.n += o[1]; x[b] += o[0]; });
    });
    const rows = Object.values(ch).map(x => Object.assign(x, { tot: x.main + x.annex })).filter(x => Math.round(x.tot)).sort((a, b) => b.tot - a.tot);
    if (doc.miscNone) misc += doc.miscNone;
    rooms = r6(rooms); misc = r6(misc);
    const total = r6(rooms + misc), sync = doc.src === "sync";
    rows.forEach(x => { x.share = rooms ? x.tot / rooms : 0; });
    // 예약표 기준 지표: 올린 동 모두에 월 집계표 값이 있을 때만(한쪽만 있으면 섞지 않는다). ADR = 총 매출(객실 + 기타 결제) ÷ 판매완료, RevPAR = 총 매출 ÷ 판매가능 — 예약표 수식과 같은 식
    const bks = blds.map(b => doc[b].book).filter(k => k && k.sold > 0 && k.avail > 0);
    const book = blds.length && bks.length === blds.length ? (() => { const sold = bks.reduce((a, k) => a + k.sold, 0), avail = bks.reduce((a, k) => a + k.avail, 0); return { sold, avail, occ: sold / avail, adr: total / sold, revpar: total / avail }; })() : null;
    // 특이사항(무엇 · 얼마 · 어떻게)
    const notes = [];
    if (today && today.slice(0, 7) <= ym) notes.push({ lv: "info", t: `${+ym.slice(5, 7)}월은 아직 끝나지 않았습니다 — ${sync ? "예약표" : "올린 예약표"}에 지금 잡힌 예약 기준이라 앞으로 바뀝니다.` });
    if (sync) {
      if (doc.warn) notes.push({ lv: doc.miss.length ? "hot" : "warn", t: doc.warn });
      if (Math.abs(doc.miscNone || 0) >= 0.5) notes.push({ lv: "warn", t: `본관 · 신관을 나누지 못한 기타 결제 ${won(doc.miscNone)}원 — 합계에는 들어 있습니다.` });
      const syncNotes = b => {
        const c = doc[b].chk || {}, sg = n => (n < 0 ? "−" : "+") + won(n) + "원";
        if (c.txt) notes.push({ lv: "hot", t: `${BN[b]} 글자로 적힌 금액 ${c.txt}칸 — 숫자가 아니라 합계에 들어가지 않습니다. 예약표 칸을 숫자로 고쳐 주세요.` });
        const h = doc[b].hid || {}, hl = () => (h.rooms || []).map(r => (+r >= 3000 ? +r - 3000 : r) + "호").join(" · ");
        if (h.state === "ok" && Math.abs(h.amt) >= 0.5) notes.push({ lv: "info", t: `${BN[b]} 예약표 숨긴 객실 줄 ${won(h.amt)}원 제외(${hl()}) — 숨긴 줄은 판매하지 않는 객실이라 매출에서 뺐습니다. 시트 달성매출 칸은 숨긴 줄도 더하므로 그만큼 큽니다.` });
        if (h.state === "wait") notes.push({ lv: "info", top: 1, t: `${BN[b]} 숨긴 객실 줄 확인 전 — 숨긴 줄 표시를 아직 받지 못했습니다. 숨긴 줄에 금액이 있으면 지금은 합계에 들어 있습니다.` });
        if (h.state === "skip") notes.push({ lv: "warn", t: `${BN[b]} 시트에 숨긴 객실 줄 ${h.n}개가 있지만 매출에서 빼지 않았습니다 — ${HID_WHY[h.why] || HID_WHY.unread}` });
        if (c.rev == null) { notes.push({ lv: "warn", t: `${BN[b]} 시트 달성매출 칸을 읽지 못했습니다 — 시트 월 집계표에서 직접 확인해 주세요.` }); return; }
        if (Math.abs(c.gap) < 0.5 && !c.hbN && !c.crossN) return;
        const why = [Math.abs(c.hb) >= 0.5 ? `플랫폼을 알 수 없는 칸 ${c.hbN}개 ${sg(c.hb)}(칸 색이나 메모를 넣으면 들어옴)` : "", Math.abs(c.cross) >= 0.5 ? `달을 넘는 칸 ${c.crossN}개 ${sg(c.cross)}(시트는 시작한 달에 전부, 여기는 묵은 밤대로)` : "",
          Math.abs(c.range) >= 0.5 ? `시트 수식 범위 ${sg(c.range)}(달성매출 수식이 더하는 칸이 다름)` : "", Math.abs(c.rest) >= 0.5 ? `설명 안 됨 ${sg(c.rest)}` : ""].filter(Boolean);
        if (Math.abs(c.gap) >= 0.5 || why.length) notes.push({ lv: Math.abs(c.gap) >= 0.5 ? "hot" : "warn", t: `${BN[b]} 시트 달성매출 ${won(c.rev)}원${Math.abs(h.amt || 0) >= 0.5 ? `에서 숨긴 줄 ${won(h.amt)}원을 뺀 값` : ""}과 ${Math.abs(c.gap) >= 0.5 ? `${sg(c.gap)} 다릅니다` : "합계는 같습니다"} — ${why.join(" · ") || "1원 미만 반올림"}` });
      };
      blds.forEach(b => { const n0 = notes.length; syncNotes(b); notes.slice(n0).forEach(n => { n.b = b; }); });   // n.b = 어느 동 것인지(월 정산이 고른 동만 보임)
    }
    blds.forEach(b => {
      if (sync) return;
      const B = doc[b], F = B.flags || {}, I = B.info || {}, fx = B.fx;
      const exL = (f, fn) => `${(f.ex || []).map(fn).join(", ")}${f.n > (f.ex || []).length ? " 외" : ""}`;
      if (I.badCols) notes.push({ lv: "hot", t: `${BN[b]} 날짜 줄에 날짜가 아닌 칸 ${I.badCols.n}개 — 그 열에 적힌 금액 ${I.badCols.cells}칸 ${won(I.badCols.amt)}원은 어느 달에도 넣지 못했습니다. 날짜 줄의 그 칸을 날짜 형식으로 고쳐 주세요.` });
      if (I.hidSkip) notes.push({ lv: "warn", t: `${BN[b]} 시트에 숨긴 객실 줄 ${I.hidSkip.n}개가 있지만 매출에서 빼지 않았습니다 — ${I.hidSkip.why === "filter" ? "걸러 보기(필터)가 켜진 채 저장된 파일이라 일시적으로 가린 줄일 수 있습니다. 필터를 끄고 저장한 파일을 다시 올려 주세요." : I.hidSkip.why === "many" ? "객실 줄의 20% 넘게 숨겨져 있어 판매하지 않는 객실 표시로 보기 어렵습니다. 숨긴 행을 확인해 주세요." : "숨김 표시를 확인하지 못했습니다. 다시 올려 주세요."}` });
      if (I.otherYears) notes.push({ lv: "warn", t: `${BN[b]} 시트가 여러 해 있습니다 — 가장 최근 해(${I.otherYears.read})만 읽었습니다. 읽지 않은 해: ${I.otherYears.skipped.join(", ")}` });
      if (F.txt && F.txt.n) notes.push({ lv: "hot", t: `${BN[b]} 글자로 적힌 금액 ${F.txt.n}칸 ${won(F.txt.amt)}원 — 숫자가 아니라 매출에 더하지 못했습니다. 칸을 숫자로 다시 적어 주세요: ${exL(F.txt, e => `${/^\d/.test(e.room) ? e.room + "호" : e.room} ${mdOf(e.d)}`)}` });
      if (F.noRoom && F.noRoom.n) notes.push({ lv: "hot", t: `${BN[b]} 호수가 없는 줄의 금액 ${F.noRoom.n}칸 ${won(F.noRoom.amt)}원 — 객실 줄이 아니라 매출에 더하지 못했습니다. 호수 칸(숫자 3~4자리)을 확인해 주세요: ${exL(F.noRoom, e => `${e.row}행${e.no ? `("${e.no}")` : ""} ${mdOf(e.d)}`)}` });
      if (!fx) {   // 예전에 저장된 달(수식 종류를 나누기 전)
        if (F.outF && F.outF.n) notes.push({ lv: "hot", t: `${BN[b]} 시트 하단 합계 수식(${I.fx}행)이 객실 행(${I.rooms}행)을 다 더하지 않습니다 — 이 달 ${F.outF.n}칸 ${won(F.outF.amt)}원이 시트 합계에서 빠짐. 수식 범위를 객실 행에 맞춰 주세요. (위 숫자는 모든 객실 행 기준)` });
      } else {
        if (F.outF && F.outF.n) notes.push({ lv: "hot", t: `${BN[b]} 월 집계표의 플랫폼별 수식(${fx.m}행)이 객실 행(${I.rooms}행)을 다 더하지 않습니다 — 이 달 ${F.outF.n}칸 ${won(F.outF.amt)}원이 시트의 플랫폼별 매출액에서 빠짐. 수식 범위를 객실 행에 맞춰 주세요. (위 숫자는 모든 객실 행 기준)` });
        else if (F.outD && F.outD.n) notes.push(fx.m
          ? { lv: "info", t: `${BN[b]} 일별 색 합계 줄(${fx.d}행)은 객실 ${F.outD.n}칸 ${won(F.outD.amt)}원을 더하지 않습니다 — 월 집계표 수식(${fx.m}행)은 정상이라 월 매출은 맞습니다. 시트의 일별 숫자만 작게 보입니다.` }
          : { lv: "warn", t: `${BN[b]} 일별 색 합계 줄(${fx.d}행)이 객실 행(${I.rooms}행)을 다 더하지 않습니다 — 이 달 ${F.outD.n}칸 ${won(F.outD.amt)}원. 이 달의 월 집계표 수식은 찾지 못했습니다. (위 숫자는 모든 객실 행 기준)` });
      }
      if (F.unk && F.unk.n) notes.push({ lv: "hot", t: `${BN[b]} 플랫폼을 알 수 없는 칸 ${F.unk.n}칸 ${won(F.unk.amt)}원 — 칸 색·코멘트 채널 줄 확인: ${F.unk.ex.map(e => `${e.room}호 ${mdOf(e.d)}`).join(", ")}${F.unk.n > F.unk.ex.length ? " 외" : ""}` });
      if (F.mism && F.mism.n) notes.push({ lv: "warn", t: `${BN[b]} 칸 색과 코멘트 채널이 다른 칸 ${F.mism.n}칸 ${won(F.mism.amt)}원 — 칸 색 기준으로 셌습니다: ${F.mism.ex.map(e => `${e.room}호 ${mdOf(e.d)}(색 ${e.color}·코멘트 ${e.text})`).join(", ")}${F.mism.n > F.mism.ex.length ? " 외" : ""}` });
      if (F.cross && F.cross.n) notes.push({ lv: "warn", t: `${BN[b]} 한 칸이 다음 달까지 이어진 예약 ${F.cross.n}칸 ${won(F.cross.amt)}원 — 달별로 나눠 적어야 월 매출이 맞습니다: ${F.cross.ex.map(e => `${e.room}호 ${mdOf(e.d)}~${mdOf(e.end)}`).join(", ")}` });
      if (F.vmerge && F.vmerge.n) notes.push({ lv: "warn", t: `${BN[b]} 두 객실 이상을 세로로 합친 칸 ${F.vmerge.n}칸 ${won(F.vmerge.amt)}원 — 위 객실 1칸·1박으로만 셌습니다. 객실마다 따로 적어 주세요: ${exL(F.vmerge, e => `${e.room}호 ${mdOf(e.d)}(${e.rows}줄)`)}` });
      if (F.byText && F.byText.n) notes.push({ lv: "warn", t: `${BN[b]} 칸 색이 플랫폼 색이 아니어서 코멘트로 플랫폼을 정한 칸 ${F.byText.n}칸 ${won(F.byText.amt)}원 — 시트 하단 합계에는 안 들어가는 칸입니다. 칸 색 확인: ${(F.byText.ex || []).map(e => `${e.room}호 ${mdOf(e.d)}(${e.hex ? "색 #" + e.hex : "색 없음"}·코멘트 ${e.text})`).join(", ")}${F.byText.n > (F.byText.ex || []).length ? " 외" : ""}` });
      const K = B.book, mine = Object.values(B.rooms || {}).reduce((a, o) => a + o[0], 0) + ((B.misc && B.misc.total) || 0);
      const H = B.hid && (B.hid.n || B.hid.w) ? B.hid : null, hidAmt = H ? H.amt : 0;   // [web] 2026-12-04 숨긴 행에서 뺀 금액(예약표 달성매출 수식에는 들어 있다)
      if (H && Math.abs(H.amt) >= 1) notes.push({ lv: "info", t: `${BN[b]} 예약표 숨긴 행 금액 ${won(H.amt)}원 제외(${H.rooms.join("·")}호) — ${H.n}칸 · ${H.w}박을 매출과 판매 박 수에서 뺐습니다(숨긴 행 = 판매하지 않는 객실). 예약표의 달성매출 수식은 숨긴 행도 더하므로 예약표 숫자보다 그만큼 작습니다.` });   // 금액이 0이면 적지 않는다
      if (K && K.rev != null && Math.abs(K.rev - mine - hidAmt) >= 1) notes.push({ lv: "warn", t: `${BN[b]} 예약표 달성매출 수식 값 ${won(K.rev)}원과 칸 합계 ${won(mine)}원이 다릅니다 — 차이 ${won(K.rev - mine - hidAmt)}원${H ? "(숨긴 행 금액은 뺀 차이)" : ""}. 달성매출 수식의 범위를 확인해 주세요.` });
      if (K && K.warn) notes.push({ lv: "warn", t: `${BN[b]} 판매가능·판매완료 객실 수식의 객실 수 범위와 세는 범위가 서로 다릅니다 — 예약표 기준 OCC·ADR이 틀릴 수 있습니다. 월 집계표 수식을 확인해 주세요.` });
      const bk = ((B.misc && B.misc.cats) || {})["객실 예약 건"];
      if (bk) notes.push({ lv: "warn", t: `${BN[b]} 기타 결제 줄에 플랫폼 예약 ${bk[1]}건 ${won(bk[0])}원(코멘트에 예약 정보, 다른 동 투숙 등) — 칸 색이 플랫폼 색이 아니라 기타 결제로 셌습니다. 객실 매출로 볼 건이면 칸 색을 플랫폼 색으로 바꿔 주세요.` });
      if (B.neg && B.neg.n) notes.push({ lv: "info", t: `${BN[b]} 음수 금액 ${B.neg.n}칸 −${won(B.neg.amt)}원(환불·차감) — 매출에서 뺐고 판매 박 수에는 넣지 않았습니다.` });
      const mp = Object.entries(B.miscPlat || {});
      if (mp.length) notes.push({ lv: "info", t: `${BN[b]} 기타 결제 줄에 플랫폼 색으로 적힌 금액은 그 플랫폼 매출에 넣었습니다: ${mp.map(([k, a]) => `${k} ${won(a)}원`).join(", ")}` });
    });
    const RANK = { hot: 0, warn: 1, info: 2 };
    notes.sort((a, b) => RANK[a.lv] - RANK[b.lv]);
    return { ym, src: doc.src || "file", at: sync ? doc.at : Math.min(...blds.map(b => doc[b].at || 0)) || 0, blds, rows, rooms, nights, zeroW, misc, miscN, total, book, cats: Object.values(cats).sort((a, b) => b.amt - a.amt), notes,
      byB: Object.fromEntries(blds.map(b => [b, { rooms: Object.values(doc[b].rooms || {}).reduce((a, o) => a + o[0], 0), misc: (doc[b].misc && doc[b].misc.total) || 0, book: doc[b].book || null, chk: doc[b].chk || null, hid: doc[b].hid || null, target: doc[b].target || null, rev: doc[b].chk ? doc[b].chk.rev : ((doc[b].book || {}).rev ?? null), file: doc[b].file, at: doc[b].at, by: doc[b].by }])) };
  }
  function headline(S) {
    const m = +S.ym.slice(5, 7);
    return `${m}월 총 매출 ${won(S.total)}원 · 객실 ${won(S.rooms)}원 · 기타 결제 ${won(S.misc)}원`;
  }
  // 동별 지표(2026-12-03): 예약표가 본관·신관 시트로 나뉘어 있으므로 각 시트의 월 집계표와 같은 식으로 따로 낸다. 월 집계표 값이 없는 동은 sold 0(화면에서 "—")
  function bldKpi(S, b) {
    const B = (S && S.byB && S.byB[b]) || {}, total = r6((B.rooms || 0) + (B.misc || 0)), k = B.book && B.book.sold > 0 && B.book.avail > 0 ? B.book : null;
    return k ? { total, sold: k.sold, avail: k.avail, occ: k.sold / k.avail, adr: total / k.sold, revpar: total / k.avail } : { total, sold: 0, avail: 0, occ: 0, adr: 0, revpar: 0 };
  }
  // 「월 정산」 맨 위 월 매출 칸(결정 319 = 월 매출은 월 정산 하나) — b = "all" | "main" | "annex"
  //   target · book은 고른 동 모두에 시트 칸 값이 있을 때만(한 동만 있으면 섞지 않음). gap = 시트 달성매출 − 숨긴 줄 − 우리 합계(하나라도 못 읽으면 null)
  function kpi(S, b) {
    if (!S) return null;
    const bs = b === "all" ? S.blds : S.blds.filter(x => x === b); if (!bs.length) return null;
    const B = bs.map(x => S.byB[x]), sum = f => B.reduce((a, x) => a + f(x), 0), all = f => B.every(f);
    const total = b === "all" ? S.total : bldKpi(S, b).total, bk = all(x => x.book) ? { sold: sum(x => x.book.sold), avail: sum(x => x.book.avail) } : null, target = all(x => x.target) ? sum(x => x.target) : null;
    return { b, blds: bs, total, target, rate: target ? total / target : null, book: bk, occ: bk ? bk.sold / bk.avail : null, adr: bk ? total / bk.sold : null, revpar: bk ? total / bk.avail : null,
      gaps: B.map(x => (x.chk && x.chk.rev != null ? x.chk.gap : null)), hid: r2(sum(x => (x.hid && x.hid.amt) || 0)), hidNights: sum(x => (x.hid && x.hid.w) || 0) };
  }
  // 숨긴 객실 줄(결정 497): 동마다 한 줄 — 「월 정산」과 보관함이 같이 씀. → [{ b, w(확인할 것), t, sub }]
  function hidLines(S, b) {
    const sync = S.src === "sync", rn = r => (+r >= 3000 ? +r - 3000 : r) + "호", sg = n => (n > 0 ? "+" : n < 0 ? "−" : "") + won(n);
    return S.blds.filter(x => !b || b === "all" || x === b).map(k => {
      const B = S.byB[k], h = B.hid || {}, n = (h.rooms || []).length, ops = B.rooms + B.misc, amt = h.amt || 0;
      if (sync && h.state !== "ok") return { b: k, w: 1, t: h.state === "skip" ? `숨긴 객실 줄 ${h.n}개를 빼지 않음 — 아래 까닭` : "숨긴 객실 줄 확인 전 — 숨긴 줄에 금액이 있으면 합계에 들어 있음" };
      if (Math.abs(amt) < 0.5) return sync ? { b: k, t: "숨긴 객실 줄에 금액 없음" } : null;
      const rest = B.rev == null ? null : B.rev - amt - ops;
      return { b: k, has: 1, t: `숨긴 객실 줄 제외 ${n}실(${h.rooms.map(rn).join(" · ")}) ${won(amt)}원`, sub: rest == null ? "" : `시트 ${won(B.rev)} − 숨긴 줄 ${won(amt)} = ${won(B.rev - amt)}원 · ${Math.abs(rest) < 0.5 ? "OPS와 나머지 0원" : `OPS와 나머지 ${sg(rest)}원`}` };
    }).filter(Boolean);
  }
  // basis(선택) = 정산 마감 기준 한 줄(화면이 만들어 넘긴다 — 동별 차수). 요약 문장 바로 아래에 둔다
  function reportText(S, basis) {
    if (!S) return "";
    const lines = [`[월 매출 · ${S.ym}] ${headline(S)}`].concat(basis ? [basis] : [], [""]);
    lines.push(["플랫폼", "본관", "신관", "합계", "비중"].join("\t"));
    S.rows.forEach(x => lines.push([x.k, won(x.main), won(x.annex), won(x.tot), (x.share * 100).toFixed(1) + "%"].join("\t")));
    lines.push(["객실 합계", won(S.byB.main ? S.byB.main.rooms : 0), won(S.byB.annex ? S.byB.annex.rooms : 0), won(S.rooms), ""].join("\t"));
    lines.push(["기타 결제", won(S.byB.main ? S.byB.main.misc : 0), won(S.byB.annex ? S.byB.annex.misc : 0), won(S.misc), ""].join("\t"));
    lines.push(["총 매출", won(S.byB.main ? S.byB.main.rooms + S.byB.main.misc : 0), won(S.byB.annex ? S.byB.annex.rooms + S.byB.annex.misc : 0), won(S.total), ""].join("\t"));
    if (S.book) lines.push("", `판매완료 ${S.book.sold.toLocaleString("ko-KR")}박 · 판매가능 ${S.book.avail.toLocaleString("ko-KR")}박 · OCC ${(S.book.occ * 100).toFixed(1)}% · ADR ${won(S.book.adr)}원 · RevPAR ${won(S.book.revpar)}원 (예약표 월 집계표 기준)`);
    else if (S.nights) lines.push("", `판매 ${S.nights.toLocaleString("ko-KR")}박 · 1박 평균 ${won(S.total / S.nights)}원 (금액 칸 기준)`);
    if (S.blds.length > 1) S.blds.forEach(b => { const k = bldKpi(S, b); if (k.sold) lines.push(`${BN[b]}: 총 매출 ${won(k.total)}원 · 판매완료 ${k.sold.toLocaleString("ko-KR")}박 · 판매가능 ${k.avail.toLocaleString("ko-KR")}박 · OCC ${(k.occ * 100).toFixed(1)}% · ADR ${won(k.adr)}원 · RevPAR ${won(k.revpar)}원`); });
    if (S.cats.length) { lines.push("", "■ 기타 결제 내역"); S.cats.forEach(c => lines.push([c.k, c.n + "건", won(c.amt)].join("\t"))); }
    if (S.notes.length) { lines.push("", "■ 특이사항"); S.notes.forEach(n => lines.push("- " + n.t)); }
    return lines.join("\n");
  }

  // 큰 금액은 억·만 단위로(정확한 원 단위는 표에)
  function short(n) {
    const man = Math.round(Math.abs(n || 0) / 1e4), eok = Math.floor(man / 1e4), rest = man % 1e4, sg = n < 0 ? "−" : "";
    if (eok) return sg + eok.toLocaleString("ko-KR") + "억" + (rest ? " " + rest.toLocaleString("ko-KR") + "만" : "");
    if (man) return sg + man.toLocaleString("ko-KR") + "만";
    return sg + won(n);
  }
  // 플랫폼 색 = 예약표 칸 색 그대로(2026-12-03 — 직원이 예약표에서 보던 색과 같게). 자리 순서는 색표 순서(고정 — 순위가 바뀌어도 같은 자리), 색표에 없는 이름은 0(회색 "그 밖")
  const HEX_OF = Object.fromEntries(Object.entries(COLOR).map(([h, k]) => [k, h])), CH_ORDER = Object.values(COLOR);
  const slotOf = k => CH_ORDER.indexOf(k) + 1;
  const colorOf = k => HEX_OF[k] ? "#" + HEX_OF[k] : "";
  // 색 위에 글자를 얹을 때: 밝은 색이면 어두운 글자(WCAG 상대 휘도 0.179 기준)
  const lightBg = hex => { const c = [1, 3, 5].map(i => parseInt(String(hex).replace("#", "").padStart(6, "0").substr(i - 1, 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.179; };
  // ---------- 정산 마감(2026-12-03): 마감한 때의 숫자를 따로 보관하고, 그 뒤 바뀐 것을 보여 준다 ----------
  // 보관하는 것은 합계뿐(플랫폼별 본관·신관 금액 · 기타 결제 · 판매완료/판매가능 · 올린 파일 이름과 시각). 차수 = 0차, 1차, 2차 …
  const tot1 = B => Object.values((B && B.rooms) || {}).reduce((a, o) => a + o[0], 0) + ((B && B.misc && B.misc.total) || 0);   // 한 동의 총 매출
  // 2026-12-03: 마감은 동별로 따로(예약표가 본관·신관 시트로 나뉘어 관리됨). snapOf(S, b) = 그 동만의 숫자. b 없이 부르면 두 동 합(예전 방식 — 예전 기록을 읽을 때만)
  function snapOf(S, b) {
    if (!S) return null;
    if (b) {
      const B = S.byB[b]; if (!B) return null;
      const k = bldKpi(S, b), o = b === "main" ? "annex" : "main";
      return { ym: S.ym, bld: b, blds: [b], total: r2(B.rooms + B.misc), rooms: r2(B.rooms), misc: r2(B.misc), rows: S.rows.filter(x => Math.abs(x[b]) >= 0.005).map(x => ({ k: x.k, [b]: r2(x[b]), [o]: 0 })),
        miscB: { [b]: r2(B.misc) }, book: k.sold ? { sold: k.sold, avail: k.avail } : null, files: { [b]: { file: B.file || "", at: B.at || 0, by: B.by || "" } } };
    }
    const files = {}; S.blds.forEach(b => { const x = S.byB[b] || {}; files[b] = { file: x.file || "", at: x.at || 0, by: x.by || "" }; });
    return { ym: S.ym, blds: S.blds.slice(), total: r2(S.total), rooms: r2(S.rooms), misc: r2(S.misc), rows: S.rows.map(x => ({ k: x.k, main: r2(x.main), annex: r2(x.annex) })),
      miscB: Object.fromEntries(S.blds.map(b => [b, r2((S.byB[b] || {}).misc || 0)])), book: S.book ? { sold: S.book.sold, avail: S.book.avail } : null, files };
  }
  // 두 스냅샷의 차이(a = 기준, b = 지금). 1원 미만은 같은 것으로 본다. rows = 차이가 있는 항목만(큰 것부터)
  function diff(a, b) {
    if (!a || !b) return null;
    const A = {}, Bm = {};
    (a.rows || []).forEach(x => { A[x.k] = (x.main || 0) + (x.annex || 0); }); (b.rows || []).forEach(x => { Bm[x.k] = (x.main || 0) + (x.annex || 0); });
    A["기타 결제"] = a.misc || 0; Bm["기타 결제"] = b.misc || 0;
    const rows = [...new Set(Object.keys(A).concat(Object.keys(Bm)))].map(k => ({ k, a: A[k] || 0, b: Bm[k] || 0, d: (Bm[k] || 0) - (A[k] || 0) })).filter(x => Math.abs(x.d) >= 1).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    const d = (b.total || 0) - (a.total || 0), sold = a.book && b.book ? b.book.sold - a.book.sold : 0;
    const blds = (a.blds || []).join() !== (b.blds || []).join();
    return { d: Math.abs(d) >= 1 ? d : 0, rows, sold, blds, same: Math.abs(d) < 1 && !rows.length && !sold && !blds };
  }
  // 예전(두 동 함께 마감) 스냅샷에서 한 동만 꺼낸다. 판매완료·판매가능은 합쳐서만 보관돼 있어 나눌 수 없다 → 없음
  function snapB(snap, b) {
    if (!snap) return null;
    if (snap.bld) return snap.bld === b ? snap : null;
    if (!(snap.blds || []).includes(b)) return null;
    const o = b === "main" ? "annex" : "main", rows = (snap.rows || []).filter(x => Math.abs(x[b] || 0) >= 0.005).map(x => ({ k: x.k, [b]: x[b], [o]: 0 }));
    const rooms = r2(rows.reduce((a, x) => a + x[b], 0)), misc = (snap.miscB || {})[b] || 0;
    return { ym: snap.ym, bld: b, blds: [b], total: r2(rooms + misc), rooms, misc, rows, miscB: { [b]: misc }, book: null, files: { [b]: (snap.files || {})[b] || {} }, joint: true };
  }
  const closeId = (ym, n, b) => b ? ym + "_" + b + "_c" + n : ym + "_c" + n;
  OPS.Sales = { COL: "salesMonth", CLOSE: "salesClose", fromWorkbook, fromSync, month, headline, reportText, catOf, chOfComment, won, short, slotOf, colorOf, lightBg, bldKpi, kpi, hidLines, MISC_HEX: "#" + MISC_COLOR, BN, snapOf, snapB, diff, closeId, tot1 };
})(typeof window !== "undefined" ? window : globalThis);
