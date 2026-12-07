/* 청소 정산 계산 묶음 — 정산 재설계 ⑥ (docs/정산엔진-재설계.md 4-8)
   - 청소표 읽기 · 판정 · 금액 공식은 엔진(js/settle/clean.js = na/ 청소 정산 CL을 글자 그대로 옮긴 것)만 쓴다.
   - 여기 있는 것은 na/ 청소 정산 화면 쪽 규칙(na/index.html 19177~19470줄)을 같은 결과가 나오게 옮긴 것이다:
       하루 건수 = 판정 "정비 인정" 줄만 셈(직접 지정이 우선), 본관 배달은 D 재실에 더함, 배달 = 직접 입력 > 청소표 배달 칸,
       신관 배달 정산은 기본 꺼짐 · 본관은 기본 켜짐, 본관 · 신관 날짜가 다르면 파일 이름 날짜를 따름.
     AI 판정은 대표 결정 5로 뺐다(na/에도 기본 꺼짐).
   - 자료 출처: "청소표 파일"(지금) 또는 "OPS 청소 기록"(자동, opsDay). 화면은 늘 어느 쪽으로 셌는지 표시한다.
   - 화면 · 저장과 떨어진 계산이라 시험(tools/qa/ui-settle-clean.js)에서 na/ 원본과 숫자를 대조한다. */
(function (G) {
  "use strict";
  const CL = () => G.OPS.Settle.clean;
  const BL = ["main", "annex"], KINDS = ["청소", "전체", "재실"], DV_TYPE = "D";
  const ENGINE_VER = "clean-20261206";

  // ---------- 청소표 파일 → 하루 기록(na/ handleFiles와 같은 저장 모양) ----------
  //   book: 작업 장부 { days:{날짜:{main,annex}}, delivery:{날짜:{b:n}}, settle, prices, priceSrc, ovr:{}, delivOn:{main,annex} }
  function emptyBook() { return { days: {}, delivery: {}, settle: null, prices: null, priceSrc: "기본값", ovr: {}, delivOn: { main: true, annex: false } }; }
  // ---------- 개인정보 칸 버리기(2026-12-07 Ops: 실제 청소표에는 도어락 비밀번호 · 손님 연락처 칸이 있다) ----------
  //   엔진에 넘기기 전에 청소표(본관 · 신관)에서 엔진이 읽는 칸만 남기고 나머지 칸은 통째로 지운다.
  //   남기는 칸: 머리글 이름으로 찾은 호수 · 객실구분 · 청소 · 배달, 청소 바로 오른쪽 메모 · 완료(엔진 규칙), 그 오른쪽 3칸은 "추가"라고만 적힌 칸만,
  //   머리글 위 줄은 0~6열의 날짜만. 메모 글은 판정에만 쓰고 저장 · 화면에 내보내지 않는다. 정산 탭(건수 · 단가)은 그대로.
  const sv = v => (v === null || v === undefined ? "" : String(v)).trim();
  function scrub(wb) {
    const X = G.XLSX, out = { sheets: 0, dropped: 0 };
    wb.SheetNames.filter(n => /^청소표\s*\(\s*(본관|신관)\s*\)$/.test(String(n).trim())).forEach(n => {
      const ws = wb.Sheets[n]; if (!ws || !ws["!ref"]) return;
      const R = X.utils.decode_range(ws["!ref"]), at = (r, c) => ws[X.utils.encode_cell({ r, c })];
      let hr = -1, col = {};
      for (let r = 0; r <= Math.min(R.e.r, 40) && hr < 0; r++) {
        const f = {};
        for (let c = 0; c <= Math.min(R.e.c, 40); c++) { const v = sv(at(r, c) && at(r, c).v); if (v === "호수") f.room = c; else if (v === "객실구분") f.type = c; else if (v === "청소") f.kind = c; else if (v === "배달" || v === "배달(문앞)" || v === "배달 횟수") f.deliv = c; }
        if (f.room !== undefined && f.type !== undefined && f.kind !== undefined) { hr = r; col = f; }
      }
      out.sheets++;
      const keep = new Set([col.room, col.type, col.kind, col.deliv, col.kind + 1, col.kind + 2].filter(x => x !== undefined && x >= 0));
      const isDate = c => c && (c.t === "d" || c.t === "n" || /^\d{4}\s*[.\-/]\s*\d{1,2}\s*[.\-/]\s*\d{1,2}/.test(sv(c.v)));
      Object.keys(ws).forEach(k => {
        if (k[0] === "!") return;
        const a = X.utils.decode_cell(k), c = ws[k];
        let ok;
        if (hr < 0) ok = false;                                         // 머리글을 못 찾으면 엔진도 오류로 멈춘다 — 글자는 남기지 않음
        else if (a.r < hr) ok = a.c <= 6 && isDate(c);
        else if (a.r === hr) ok = keep.has(a.c);
        else ok = keep.has(a.c) || (a.c >= col.kind + 3 && a.c <= col.kind + 5 && /^\s*추가\s*(건|청소|정비|요청)?\s*$/.test(sv(c.v)));
        if (!ok) { delete ws[k]; out.dropped++; }
        else if (typeof c.v === "string" && (a.c === col.kind + 1 || a.c === col.kind)) {
          // 메모 · 청소 칸 안의 전화번호 · 메신저 ID처럼 보이는 것(숫자 8자리 이상 덩어리)은 판정 전에 "(연락처)"로 바꾼다. 시간(14:00 · 3시)은 그대로
          const nv = c.v.replace(/\+?\d[\d\- ().]{6,}\d/g, m => m.replace(/\D/g, "").length >= 8 ? "(연락처)" : m);
          if (nv !== c.v) { c.v = nv; out.masked = (out.masked || 0) + 1; }
          delete c.w; delete c.h; delete c.r;                           // 서식 글자 사본도 버림
        }
      });
      if (hr < 0) { ws["!ref"] = "A1:A1"; }
    });
    return out;
  }
  // 화면 · 기록에 나가는 안내 글의 긴 숫자(전화 · 비밀번호처럼 보이는 4자리 이상 숫자 덩어리, 호수 제외)를 가린다
  const maskNum = (s, room) => String(s || "").replace(/\+?\d[\d\- ]{2,}\d/g, m => (room && m.replace(/\D/g, "") === String(room)) ? m : (m.replace(/\D/g, "").length >= 4 ? "…" : m));

  function readFile(book, wb, fileName) {
    scrub(wb);
    const E = CL(), r = E.readWorkbook(wb), msgs = [], warn = [];
    let lastDay = null;
    const fm = String(fileName).match(/(?:^|\D)(0[1-9]|1[0-2])([0-3]\d)(?=\D|$)/);
    const yr = ((r.main && r.main.date) || (r.annex && r.annex.date) || "").slice(0, 4);
    const fileDay = fm && yr ? `${yr}-${fm[1]}-${fm[2]}` : null;
    const target = { main: r.main && r.main.date, annex: r.annex && r.annex.date };
    if (target.main && target.annex && target.main !== target.annex) {
      if (fileDay && (fileDay === target.main || fileDay === target.annex)) {
        const wrongB = fileDay === target.main ? "annex" : "main";
        warn.push(`${wrongB === "main" ? "본관" : "신관"} 시트 위 날짜(${target[wrongB]})가 파일 이름 날짜(${fileDay})와 달라 ${fileDay}로 넣었습니다 — 청소표 날짜 칸 갱신 누락으로 보입니다. 확인 필요`);
        target[wrongB] = fileDay;
      } else warn.push(`본관(${target.main}) · 신관(${target.annex}) 위 날짜가 달라 각 날짜로 따로 넣었습니다 — 한쪽 날짜 칸이 갱신되지 않았을 수 있습니다. 확인 필요`);
    }
    BL.forEach(b => {
      const d = r[b]; if (!d) return;
      const nm = b === "main" ? "본관" : "신관";
      if (d.error) { msgs.push(nm + ": " + d.error); return; }
      if (!d.date) { msgs.push(nm + ": 위쪽 날짜 칸을 찾지 못해 넣지 않았습니다"); return; }
      const dt = target[b];
      book.days[dt] = book.days[dt] || {};
      if (book.delivery[dt]) delete book.delivery[dt][b];
      book.days[dt][b] = { src: "file", file: String(fileName).slice(0, 200), counts: d.counts, noShow: d.noShow, skipped: d.skipped, list: d.list, hasDelivCol: !!d.hasDelivCol, delivSum: d.delivSum || 0, rows: d.rows, other: Object.fromEntries(Object.entries(d.other || {}).map(([k, v]) => [maskNum(k), v])),
        issues: d.issues.map(x => ({ code: x.code, room: x.room, row: x.row, text: maskNum(x.text, x.room), type: x.type, kind: x.kind, kw: x.kw ? maskNum(x.kw, x.room) : x.kw })) };   // 메모 원문은 넣지 않는다(na/와 같음)
      msgs.push(`${nm} ${dt} · ${d.rows}행`);
      lastDay = dt;
    });
    if (r.settle) {
      const maxDay = st => st ? [...Object.keys(st.days.main || {}), ...Object.keys(st.days.annex || {})].sort().pop() || "" : "";
      if (book.settle && book.settle.file !== fileName && maxDay(book.settle) > maxDay(r.settle)) msgs.push(`정산 탭: 이미 올린 ${book.settle.file}의 정산 탭이 더 최근(${maxDay(book.settle)})까지 적혀 있어 그대로 둠`);
      else {
        book.settle = { days: r.settle.days, prices: r.settle.prices, sheetAmount: r.settle.sheetAmount, sheetCounts: r.settle.sheetCounts, file: String(fileName).slice(0, 200) };
        const hasP = Object.keys(r.settle.prices.main).length || Object.keys(r.settle.prices.annex).length;
        if (hasP && book.priceSrc !== "직접 수정") { book.prices = CL().mergePrices(CL().DEFAULT_PRICES, r.settle.prices); book.priceSrc = "정산 탭 (" + fileName + ")"; }
        const nd = new Set([...Object.keys(r.settle.days.main), ...Object.keys(r.settle.days.annex)]).size;
        msgs.push(`정산 탭: 기입된 날 ${nd}일${hasP ? " · 단가표 읽음" : ""}`);
        if (!lastDay) lastDay = target.main || target.annex || null;
      }
    }
    if (!r.main && !r.annex && !r.settle) msgs.push("청소표(본관) · 청소표(신관) · 정산 탭을 찾지 못했습니다 — 날마다 쓰는 청소표 파일인지 확인해 주세요");
    return { msgs, warn, lastDay, ok: !!(r.main || r.annex || r.settle) };
  }

  // ---------- na/ 화면 규칙 그대로 ----------
  const rkey = (day, b, room) => day + "|" + b + "|" + room;
  const prices = book => book.prices || CL().DEFAULT_PRICES;
  function finalStatus(book, day, b, x) { const o = book.ovr[rkey(day, b, x.room)]; if (o) return o; return x.status === "noshow" ? "skip" : x.status; }
  const delivOn = (book, b) => b === "main" ? book.delivOn.main !== false : !!book.delivOn.annex;
  function delivery(book, day, b) {
    if (!delivOn(book, b)) return 0;
    const m = (book.delivery[day] || {})[b];
    if (m !== undefined && m !== null && m !== "") return +m || 0;
    const d = book.days[day] && book.days[day][b];
    return d && d.hasDelivCol ? d.delivSum || 0 : 0;
  }
  function dayCountsBase(book, day, b) {
    const d = book.days[day] && book.days[day][b]; if (!d) return null;
    const c = CL().emptyCounts(b);
    (d.list || []).forEach(x => { const st = finalStatus(book, day, b, x); if (!c[x.type] || !KINDS.includes(x.kind)) return; if (st === "count") c[x.type][x.kind]++; });
    return c;
  }
  function dayCounts(book, day, b) {
    const c = dayCountsBase(book, day, b);
    if (c && b === "main" && c[DV_TYPE]) { const dv = delivery(book, day, b); if (dv) c[DV_TYPE].재실 += dv; }
    return c;
  }
  // 금액: 엔진 dayAmount(본관 배달은 D 재실에 이미 더했으므로 배달 0, 신관은 배달 횟수 × 배달 단가) — na/ 열 복사와 같은 기준
  function dayAmount(book, day, b) {
    const c = dayCounts(book, day, b); if (!c) return null;
    return CL().dayAmount(b, c, b === "main" ? 0 : delivery(book, day, b), prices(book));
  }
  const settleDay = (book, b, day) => (book.settle && book.settle.days[b] && book.settle.days[b][day]) || null;
  function roomsOf(book, b, t) { let mx = 0; Object.values(book.days).forEach(D => { const L = D && D[b] && D[b].list; if (L) mx = Math.max(mx, L.filter(x => x.type === t).length); }); return mx; }
  function doneInfo(book, day, b) { const L = (((book.days[day] || {})[b] || {}).list || []).filter(x => KINDS.includes(x.kind)); const n = L.filter(x => x.done).length; return { n, all: L.length, low: L.length >= 20 && n / L.length < .3 }; }

  // 하루 비교(정산 탭과 다른 칸) — na/ renderDay와 같은 판정
  function dayDiff(book, day, b) {
    const c = dayCounts(book, day, b), sd = settleDay(book, b, day); if (!c || !sd) return { cells: [], over: [] };
    const cells = [], over = [];
    CL().BLDG[b].types.forEach(t => {
      KINDS.forEach(k => { const sv = sd[t + "|" + k] || 0; if (sv !== c[t][k]) cells.push({ t, k, tool: c[t][k], sheet: sv }); });
      const cap = roomsOf(book, b, t), sTot = KINDS.filter(k => !(b === "main" && t === DV_TYPE && k === "재실")).reduce((a, k) => a + (sd[t + "|" + k] || 0), 0);
      if (cap && sTot > cap) over.push({ t, sheet: sTot, cap });
    });
    if (b !== "main" && delivOn(book, b)) { const sdv = sd["배달"] || 0, dv = delivery(book, day, b); if (sdv !== dv) cells.push({ t: null, k: "배달", tool: dv, sheet: sdv }); }
    return { cells, over };
  }
  // 확인 필요(na/와 같은 묶음: 배달 후보 · 정비 미실시 설명은 따로)
  function needs(book, day) {
    return BL.flatMap(b => (((book.days[day] || {})[b] || {}).issues || []).filter(x => x.code !== "delivery" && x.code !== "skip" && !(x.code === "skipdone" && book.ovr[rkey(day, b, x.room)])).map(x => Object.assign({ b }, x)));
  }

  // 월 합계(청소비 = 날마다 엔진 dayAmount 합 + 관리비) · 정산 탭 검산(엔진 checkSettle)
  function month(book, ym) {
    const [Y, M] = ym.split("-").map(Number), n = new Date(Y, M, 0).getDate();
    const days = Array.from({ length: n }, (_, i) => ym + "-" + String(i + 1).padStart(2, "0"));
    const P = prices(book), out = {};
    BL.forEach(b => {
      let amt = 0, nd = 0, tot = 0, diffCells = 0;
      days.forEach(d => { const a = dayAmount(book, d, b); if (a === null) return; nd++; amt += a; const c = dayCounts(book, d, b); KINDS.forEach(k => CL().BLDG[b].types.forEach(t => { tot += c[t][k]; })); diffCells += dayDiff(book, d, b).cells.length; });
      out[b] = { days: nd, of: n, count: tot, amount: amt, mgmt: (P[b] || {}).관리비 || 0, total: amt + ((P[b] || {}).관리비 || 0), diffCells };
    });
    if (book.settle) { const chk = CL().checkSettle(book.settle, P); BL.forEach(b => { out[b].check = chk[b]; }); }
    out.days = days;
    return out;
  }

  G.SettleClean = { emptyBook, readFile, scrub, finalStatus, delivOn, delivery, dayCounts, dayCountsBase, dayAmount, settleDay, roomsOf, doneInfo, dayDiff, needs, month, rkey, prices, BL, KINDS, DV_TYPE, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
