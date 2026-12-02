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

  const blankB = () => ({ rooms: {}, misc: { total: 0, n: 0, cats: {} }, miscPlat: {}, flags: { mism: { n: 0, amt: 0, ex: [] }, unk: { n: 0, amt: 0, ex: [] }, byText: { n: 0, amt: 0, ex: [] }, cross: { n: 0, amt: 0, ex: [] }, outF: { n: 0, amt: 0 } } });
  const addEx = (f, e) => { if (f.ex.length < 6) f.ex.push(e); };

  function readSheet(ws, X, b, out) {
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
    // 병합: 날짜 칸 몇 개를 덮는지 · 마지막 날짜
    const span = {}, covered = {};
    (ws["!merges"] || []).forEach(m => {
      if (m.s.r !== m.e.r || dc[m.s.c] === undefined) return;
      let w = 0, end = dc[m.s.c];
      for (let c = m.s.c; c <= m.e.c; c++) if (dc[c] !== undefined) { w++; end = dc[c]; }
      span[m.s.r + "|" + m.s.c] = { w, end };
      for (let c = m.s.c + 1; c <= m.e.c; c++) covered[m.s.r + "|" + c] = 1;
    });
    // 하단 합계 수식: 색표(채널 이름 칸의 색)와 더하는 행 범위
    const colorMap = Object.assign({}, COLOR), rng = {};
    for (const c of cols) for (let r = dateRow + 1; r <= R.e.r; r++) {   // 수식이 있는 날짜 열만(첫 몇 주는 수식이 없을 수 있음)
      const x = g(r, c); if (!x || !x.f) continue;
      const m = String(x.f).match(FX_RE); if (!m || m[1].toUpperCase() !== "BG") continue;
      const ref = g(+m[7] - 1, X.utils.decode_col(m[6].toUpperCase()));
      const hex = fillHex(ref), nm = std(s(ref && ref.v));
      if (hex && nm && !colorMap[hex] && hex !== MISC_COLOR) colorMap[hex] = nm;
      const k = m[3] + "~" + m[5]; rng[k] = (rng[k] || 0) + 1;
    }
    const fxTop = Object.entries(rng).sort((a, b2) => b2[1] - a[1])[0];
    const fx = fxTop ? fxTop[0].split("~").map(Number) : null;   // 1부터 세는 행 번호
    // 기타 결제 줄 범위
    let ms = null, me = null;
    for (let r = 0; r <= Math.min(R.e.r, 400) && (ms === null || me === null); r++) for (let c = 0; c <= Math.min(R.e.c, 20); c++) {
      const x = g(r, c); if (!x || typeof x.v !== "string") continue;
      if (ms === null && x.v.includes("매출 반영") && !x.v.includes("매출 미반영")) ms = r;
      if (me === null && x.v.includes("매출 미반영")) me = r;
    }
    const bucket = ym => { const M = out.months[ym] || (out.months[ym] = {}); return M[b] || (M[b] = blankB()); };
    const roomRows = [];
    let minRR = -1, maxRR = -1;
    for (let r = dateRow + 1; r <= R.e.r; r++) {
      const rv = s((g(r, roomCol) || {}).v);
      if (/^\d{3,4}$/.test(rv)) { roomRows.push(r); if (minRR < 0) minRR = r; maxRR = r; }
    }
    roomRows.forEach(r => {
      const room = String(+s(g(r, roomCol).v));
      for (const c of cols) {
        if (covered[r + "|" + c]) continue;
        const x = g(r, c);
        if (!x || x.t !== "n" || !x.v) continue;
        const d0 = dc[c], sp = span[r + "|" + c] || { w: 1, end: d0 }, ym = d0.slice(0, 7), B = bucket(ym), v = x.v;
        const hex = fillHex(x), colorCh = colorMap[hex] || "", cm = (x.c || []).map(k => k.t || "").join("\n"), textCh = chOfComment(cm);
        const ch = colorCh || textCh || "미확인";
        const o = B.rooms[ch] || (B.rooms[ch] = [0, 0, 0]);
        o[0] += v; o[1]++; o[2] += sp.w;
        const ex = { room, d: d0, a: r2(v) };
        if (colorCh && textCh && colorCh !== textCh) { B.flags.mism.n++; B.flags.mism.amt += v; addEx(B.flags.mism, Object.assign(ex, { color: colorCh, text: textCh })); }
        else if (!colorCh && textCh) { B.flags.byText.n++; B.flags.byText.amt += v; addEx(B.flags.byText, Object.assign({}, ex, { text: textCh, hex })); }
        if (ch === "미확인") { B.flags.unk.n++; B.flags.unk.amt += v; addEx(B.flags.unk, ex); }
        if (sp.end.slice(0, 7) !== ym) { B.flags.cross.n++; B.flags.cross.amt += v; addEx(B.flags.cross, Object.assign({}, ex, { end: sp.end })); }
        if (fx && (r + 1 < fx[0] || r + 1 > fx[1])) { B.flags.outF.n++; B.flags.outF.amt += v; }
      }
    });
    if (ms !== null && me !== null && me > ms) for (let r = ms; r < me; r++) for (const c of cols) {
      if (covered[r + "|" + c]) continue;
      const x = g(r, c); if (!x || x.t !== "n" || !x.v) continue;
      const B = bucket(dc[c].slice(0, 7)), hex = fillHex(x), plat = colorMap[hex] || "", cm = (x.c || []).map(k => k.t || "").join("\n");
      if (plat) {   // 플랫폼으로 받은 돈(예: 아고다 취소 수수료) = 그 플랫폼 매출
        const o = B.rooms[plat] || (B.rooms[plat] = [0, 0, 0]); o[0] += x.v; o[1]++;
        const k = plat + " · " + catOf(cm); B.miscPlat[k] = r2((B.miscPlat[k] || 0) + x.v);
        continue;
      }
      const k = catOf(cm), o = B.misc.cats[k] || (B.misc.cats[k] = [0, 0]);
      o[0] += x.v; o[1]++; B.misc.total += x.v; B.misc.n++;
    }
    out.sheets.push(ws.__name || "");
    out.info[b] = { fx: fx ? fx.join("~") : "", rooms: minRR >= 0 ? (minRR + 1) + "~" + (maxRR + 1) : "", misc: ms !== null && me !== null ? (ms + 1) + "~" + me : "", from: dc[cols[0]], to: dc[cols[cols.length - 1]] };
    return true;
  }

  // 예약표 통합문서 → { blds: ["main","annex"], info, months: { "2026-11": { main: B, annex: B } } }
  function fromWorkbook(wb, X) {
    const out = { sheets: [], info: {}, months: {}, blds: [] };
    const year = {};
    wb.SheetNames.forEach(n => { const m = String(n).trim().match(/^(\d{4})\((본관|신관)\)$/); if (m && wb.Sheets[n]) { const b = m[2] === "본관" ? "main" : "annex"; if (!year[b] || m[1] > year[b].y) year[b] = { y: m[1], n }; } });
    Object.entries(year).forEach(([b, { n }]) => { const ws = wb.Sheets[n]; ws.__name = n; if (readSheet(ws, X, b, out)) out.blds.push(b); });
    // 숫자 정리(소수점 둘째 자리)
    Object.values(out.months).forEach(M => Object.values(M).forEach(B => {
      Object.values(B.rooms).forEach(o => { o[0] = r2(o[0]); });
      Object.values(B.misc.cats).forEach(o => { o[0] = r2(o[0]); });
      B.misc.total = r2(B.misc.total);
      Object.values(B.flags).forEach(f => { f.amt = r2(f.amt); });
    }));
    return out;
  }

  // ---------- 한 달 요약(본관+신관) ----------
  const won = n => Math.round(Math.abs(n || 0)).toLocaleString("ko-KR");
  const BN = { main: "본관", annex: "신관" };
  const mdOf = iso => iso ? (+iso.slice(5, 7)) + "/" + (+iso.slice(8, 10)) : "";
  function month(doc, ym, today) {
    if (!doc) return null;
    const blds = ["main", "annex"].filter(b => doc[b]);
    const ch = {};
    let rooms = 0, nights = 0, misc = 0, miscN = 0;
    const cats = {};
    blds.forEach(b => {
      const B = doc[b];
      Object.entries(B.rooms || {}).forEach(([k, o]) => { const x = ch[k] || (ch[k] = { k, main: 0, annex: 0, n: 0, nights: 0 }); x[b] += o[0]; x.n += o[1]; x.nights += o[2] || 0; rooms += o[0]; nights += o[2] || 0; });
      misc += (B.misc && B.misc.total) || 0; miscN += (B.misc && B.misc.n) || 0;
      Object.entries((B.misc && B.misc.cats) || {}).forEach(([k, o]) => { const x = cats[k] || (cats[k] = { k, amt: 0, n: 0, main: 0, annex: 0 }); x.amt += o[0]; x.n += o[1]; x[b] += o[0]; });
    });
    const rows = Object.values(ch).map(x => Object.assign(x, { tot: x.main + x.annex })).filter(x => Math.round(x.tot)).sort((a, b) => b.tot - a.tot);
    const total = rooms + misc;
    rows.forEach(x => { x.share = rooms ? x.tot / rooms : 0; });
    // 특이사항(무엇 · 얼마 · 어떻게)
    const notes = [];
    if (today && today.slice(0, 7) <= ym) notes.push({ lv: "info", t: `${+ym.slice(5, 7)}월은 아직 끝나지 않았습니다 — 올린 예약표에 지금 잡힌 예약 기준이라 앞으로 바뀝니다.` });
    blds.forEach(b => {
      const B = doc[b], F = B.flags || {}, I = B.info || {};
      if (F.outF && F.outF.n) notes.push({ lv: "hot", t: `${BN[b]} 시트 하단 합계 수식(${I.fx}행)이 객실 행(${I.rooms}행)을 다 더하지 않습니다 — 이 달 ${F.outF.n}칸 ${won(F.outF.amt)}원이 시트 합계에서 빠짐. 수식 범위를 객실 행에 맞춰 주세요. (위 숫자는 모든 객실 행 기준)` });
      if (F.unk && F.unk.n) notes.push({ lv: "hot", t: `${BN[b]} 플랫폼을 알 수 없는 칸 ${F.unk.n}칸 ${won(F.unk.amt)}원 — 칸 색·코멘트 채널 줄 확인: ${F.unk.ex.map(e => `${e.room}호 ${mdOf(e.d)}`).join(", ")}${F.unk.n > F.unk.ex.length ? " 외" : ""}` });
      if (F.mism && F.mism.n) notes.push({ lv: "warn", t: `${BN[b]} 칸 색과 코멘트 채널이 다른 칸 ${F.mism.n}칸 ${won(F.mism.amt)}원 — 칸 색 기준으로 셌습니다: ${F.mism.ex.map(e => `${e.room}호 ${mdOf(e.d)}(색 ${e.color}·코멘트 ${e.text})`).join(", ")}${F.mism.n > F.mism.ex.length ? " 외" : ""}` });
      if (F.cross && F.cross.n) notes.push({ lv: "warn", t: `${BN[b]} 한 칸이 다음 달까지 이어진 예약 ${F.cross.n}칸 ${won(F.cross.amt)}원 — 달별로 나눠 적어야 월 매출이 맞습니다: ${F.cross.ex.map(e => `${e.room}호 ${mdOf(e.d)}~${mdOf(e.end)}`).join(", ")}` });
      if (F.byText && F.byText.n) notes.push({ lv: "warn", t: `${BN[b]} 칸 색이 플랫폼 색이 아니어서 코멘트로 플랫폼을 정한 칸 ${F.byText.n}칸 ${won(F.byText.amt)}원 — 시트 하단 합계에는 안 들어가는 칸입니다. 칸 색 확인: ${(F.byText.ex || []).map(e => `${e.room}호 ${mdOf(e.d)}(${e.hex ? "색 #" + e.hex : "색 없음"}·코멘트 ${e.text})`).join(", ")}${F.byText.n > (F.byText.ex || []).length ? " 외" : ""}` });
      const bk = ((B.misc && B.misc.cats) || {})["객실 예약 건"];
      if (bk) notes.push({ lv: "warn", t: `${BN[b]} 기타 결제 줄에 플랫폼 예약 ${bk[1]}건 ${won(bk[0])}원(코멘트에 예약 정보, 다른 동 투숙 등) — 칸 색이 플랫폼 색이 아니라 기타 결제로 셌습니다. 객실 매출로 볼 건이면 칸 색을 플랫폼 색으로 바꿔 주세요.` });
      const mp = Object.entries(B.miscPlat || {});
      if (mp.length) notes.push({ lv: "info", t: `${BN[b]} 기타 결제 줄에 플랫폼 색으로 적힌 금액은 그 플랫폼 매출에 넣었습니다: ${mp.map(([k, a]) => `${k} ${won(a)}원`).join(", ")}` });
    });
    const RANK = { hot: 0, warn: 1, info: 2 };
    notes.sort((a, b) => RANK[a.lv] - RANK[b.lv]);
    return { ym, blds, rows, rooms, nights, misc, miscN, total, cats: Object.values(cats).sort((a, b) => b.amt - a.amt), notes,
      byB: Object.fromEntries(blds.map(b => [b, { rooms: Object.values(doc[b].rooms || {}).reduce((a, o) => a + o[0], 0), misc: (doc[b].misc && doc[b].misc.total) || 0, file: doc[b].file, at: doc[b].at, by: doc[b].by }])) };
  }
  function headline(S) {
    const m = +S.ym.slice(5, 7);
    return `${m}월 총 매출 ${won(S.total)}원 · 객실 ${won(S.rooms)}원 · 기타 결제 ${won(S.misc)}원`;
  }
  function reportText(S) {
    if (!S) return "";
    const lines = [`[월 매출 · ${S.ym}] ${headline(S)}`, ""];
    lines.push(["플랫폼", "본관", "신관", "합계", "비중"].join("\t"));
    S.rows.forEach(x => lines.push([x.k, won(x.main), won(x.annex), won(x.tot), (x.share * 100).toFixed(1) + "%"].join("\t")));
    lines.push(["객실 합계", won(S.byB.main ? S.byB.main.rooms : 0), won(S.byB.annex ? S.byB.annex.rooms : 0), won(S.rooms), ""].join("\t"));
    lines.push(["기타 결제", won(S.byB.main ? S.byB.main.misc : 0), won(S.byB.annex ? S.byB.annex.misc : 0), won(S.misc), ""].join("\t"));
    lines.push(["총 매출", "", "", won(S.total), ""].join("\t"));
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
  // 플랫폼 색 자리(고정 — 순위가 바뀌어도 같은 색). 색 순서는 색약 검증을 통과한 순서(파랑·주황·청록·노랑·분홍·초록·보라·빨강), 그 밖은 0(회색)
  const SLOT = { "부킹닷컴": 1, "익스피디아": 2, "트립닷컴": 3, "야놀자": 4, "웹베즈": 5, "스테이션": 6, "디다트래블": 7, "아고다": 8 };
  const slotOf = k => SLOT[k] || 0;
  OPS.Sales = { COL: "salesMonth", fromWorkbook, month, headline, reportText, catOf, chOfComment, won, short, slotOf, BN };
})(typeof window !== "undefined" ? window : globalThis);
