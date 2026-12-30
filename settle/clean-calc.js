/* 청소 정산 계산 묶음 — 정산 재설계 ⑥ (docs/정산엔진-재설계.md 4-8)
   - 청소표 읽기 · 판정 · 금액 공식은 엔진(js/settle/clean.js = na/ 청소 정산 CL을 글자 그대로 옮긴 것)만 쓴다.
   - 여기 있는 것은 na/ 청소 정산 화면 쪽 규칙(na/index.html 19177~19470줄)을 같은 결과가 나오게 옮긴 것이다:
       하루 건수 = 판정 "정비 인정" 줄만 셈(직접 지정이 우선), 본관 배달은 D 재실에 더함, 배달 = 직접 입력 > 청소표 배달 칸,
       신관 배달 정산은 기본 꺼짐 · 본관은 기본 켜짐, 본관 · 신관 날짜가 다르면 파일 이름 날짜를 따름.
     AI 판정은 대표 결정 5로 뺐다(na/에도 기본 꺼짐).
   - 자료 출처: 구글 청소표(자동, fromSheet — 0102) · "OPS 청소 기록"(자동, fromOps) · "청소표 파일"(올리기, readFile). 화면은 늘 어느 쪽으로 셌는지 표시한다.
   - 화면 · 저장과 떨어진 계산이라 시험(tools/qa/ui-settle-clean.js)에서 na/ 원본과 숫자를 대조한다. */
(function (G) {
  "use strict";
  const CL = () => G.OPS.Settle.clean;
  const BL = ["main", "annex"], KINDS = ["청소", "전체", "재실"], DV_TYPE = "D";
  const ENGINE_VER = "clean-20261206+blank-20261226";   // 뒤쪽 = 대표 결정 525(완료 칸 빈칸인 재실 · 전체는 확인 전까지 뺌). 예전에 저장한 실행과 구분

  // ---------- 청소표 파일 → 하루 기록(na/ handleFiles와 같은 저장 모양) ----------
  //   book: 작업 장부 { days:{날짜:{main,annex}}, delivery:{날짜:{b:n}}, settle, prices, priceSrc, ovr:{}, delivOn:{main,annex} }
  // 배달 정산 기본값(저장된 값이 없을 때): 본관 · 신관 모두 켜짐 — 2026-12-08 대표 결정 73 = 가(신관 더티룸도 정산). 저장된 값(settle_config clean_prices.delivOn)이 있으면 그 값을 따른다
  //   OPS 자동 장부에만 쓴다(clean.html loadMonth). 청소표 파일 장부(emptyBook)는 na/ 원본 대조용이라 na/ 기본값(신관 꺼짐) 그대로 — "na/와 같음" 시험 기준
  const DELIV_DEFAULT = () => ({ main: true, annex: true });
  function emptyBook() { return { days: {}, delivery: {}, settle: null, prices: null, priceSrc: "기본값", ovr: {}, delivOn: { main: true, annex: false } }; }
  // ---------- 개인정보 칸 버리기(2026-12-07 Ops: 실제 청소표에는 도어락 비밀번호 · 손님 연락처 칸이 있다) ----------
  //   엔진에 넘기기 전에 청소표(본관 · 신관)에서 엔진이 읽는 칸만 남기고 나머지 칸은 통째로 지운다.
  //   남기는 칸: 머리글 이름으로 찾은 호수 · 객실구분 · 청소 · 배달, 청소 바로 오른쪽 메모 · 완료(엔진 규칙), 그 오른쪽 3칸은 "추가"라고만 적힌 칸만,
  //   머리글 위 줄은 0~6열의 날짜만. 메모 글은 판정에만 쓰고 저장 · 화면에 내보내지 않는다. 정산 탭(건수 · 단가)은 그대로.
  const sv = v => (v === null || v === undefined ? "" : String(v)).trim();
  // 전화번호 꼴 가리기 — 구글 자동(tools/gsheet-push/Settle.gs csMask_) · 청소표 연동(clean-adapter.js maskPhone)과 같은 식(시험 clean-settle-test ⑩이 대조)
  //   시간 범위 뒤에 호수가 띄어쓰기로 이어진 메모("13-21 1208")는 앞의 시간만 남기고 뒤는 그대로 가린다(2026-12-27)
  // 메모에 "11-15"만 적으면 시트가 11월 15일(날짜 값)로 바꿔 둔다 → 시간 범위로 되돌림(시작 8~12 · 끝 22 이하 · 시작 < 끝일 때만 — 진짜 날짜를 시간으로 읽지 않게). 구글 자동 csMd_와 같은 식
  const memoMd = v => { if (v !== Math.floor(v) || v < 4e4 || v > 6e4) return ""; const d = new Date((v - 25569) * 864e5), a = d.getUTCMonth() + 1, b = d.getUTCDate(); return a >= 8 && a < b && b <= 22 ? a + "-" + b : ""; };
  // 뒤 시각을 네 자리로 붙여 적은 "10-1630" → "10-16:30"(tools/gsheet-push/Settle.gs csHm4_와 같은 식)
  const memoHm = v => v.replace(/(^|[^\d\-~∼:.])(\d{1,2})\s*([-~∼])\s*(\d{2})([03]0)(?![\d\-:.])/, (m, p, a, t, b, n) => +a >= 7 && +a < +b && +b <= 23 ? p + a + t + b + ":" + n : m);
  const maskMemo = v => v.replace(/\+?\d[\d\- ().]{6,}\d/g, m => { if (m.replace(/\D/g, "").length < 8) return m; const t = /^(\d{1,2})\s*-\s*(\d{1,2})(?=\s+[1-9]\d{2,3}(?!\d))/.exec(m); return (t && +t[1] < +t[2] && +t[2] <= 24 ? t[0] + " " : "") + "(연락처)"; });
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
        else if (hr >= 0 && a.r > hr && a.c === col.kind + 1 && typeof c.v === "number" && c.v > 0 && c.v < 1) {
          // 메모에 글자가 아니라 시각 값을 넣은 방: 사람이 보는 대로 "14:00"으로 읽는다(구글 자동 csHm_와 같은 식, 2026-12-23 Ops)
          const m = Math.round(c.v * 1440) % 1440; ws[k] = { t: "s", v: String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0") };
        }
        else if (hr >= 0 && a.r > hr && a.c === col.kind + 1 && typeof c.v === "number" && memoMd(c.v)) { (out.md = out.md || {})[n + "|" + (a.r + 1)] = 1; ws[k] = { t: "s", v: memoMd(c.v) }; }
        else if (typeof c.v === "string" && (a.c === col.kind + 1 || a.c === col.kind)) {
          // 메모 · 청소 칸 안의 전화번호 · 메신저 ID처럼 보이는 것(숫자 8자리 이상 덩어리)은 판정 전에 "(연락처)"로 바꾼다. 시간(14:00 · 3시)은 그대로
          const nv = maskMemo(c.v);
          if (nv !== c.v) { c.v = nv; out.masked = (out.masked || 0) + 1; }
          if (a.c === col.kind + 1) c.v = memoHm(c.v);
          delete c.w; delete c.h; delete c.r;                           // 서식 글자 사본도 버림
        }
      });
      if (hr < 0) { ws["!ref"] = "A1:A1"; }
    });
    return out;
  }
  // 화면 · 기록에 나가는 안내 글의 긴 숫자(전화 · 비밀번호처럼 보이는 4자리 이상 숫자 덩어리, 호수 제외)를 가린다
  const maskNum = (s, room) => String(s || "").replace(/\+?\d[\d\- ]{2,}\d/g, m => (room && m.replace(/\D/g, "") === String(room)) ? m : (m.replace(/\D/g, "").length >= 4 ? "…" : m));

  // 대표 결정 525 = 가(2026-12-26 "확인 전엔 빼기"): 요청 시간이 있어 세던 재실 · 전체 중 완료 칸이 빈칸인 방은 확인 전까지 빼고 「확인 필요」로.
  //   엔진(na/ 원본)은 그대로 두고 그 결과에 얹는다 — na/ 계산과 다른 것은 이 결정 때문(515 · 518과 같은 갈래). 구글 · 파일 올리기가 이 함수 하나를 쓴다
  //   그대로 세는 것: 완료 대신 다른 글(mark), 객실청소, 시간 없는 「추가건」. 완료 칸 글을 모르는 옛 판(v1) 자료에는 쓰지 않는다
  const BLANK = { code: "blank", why: "완료 칸 빈칸", text: "완료 칸이 빈칸이라 청구에서 뺌" };
  function blankOff(rec, isToday) {
    const L = rec.list.filter(x => x.status === "count" && (x.kind === "재실" || x.kind === "전체") && !x.done && x.mark === 0 && x.reason !== SH_WHY.add);
    L.forEach(x => {
      x.status = "skip"; x.reason = BLANK.why; x.review = false;
      if (rec.counts[x.type]) { rec.counts[x.type][x.kind]--; rec.skipped[x.type][x.kind]++; }
      if (!isToday) rec.issues.push({ code: BLANK.code, room: x.room, row: x.row, type: x.type, kind: x.kind, text: BLANK.text });
    });
    if (!isToday) return;   // 오늘은 아직 적는 중 — 방마다 묻지 않고 한 줄로
    const t = "오늘 청소표는 아직 적는 중 — 끝난 뒤 다시 확인" + (L.length ? ` · 완료 안 적힌 재실 · 전체 ${L.length}실은 아직 안 셈` : ""), i = rec.issues.find(x => x.code === "today");
    if (i) i.text = t; else if (L.length) rec.issues.push({ code: "today", room: "", row: "", text: t });
  }

  // 날짜 값을 시간으로 되돌려 센 방은 「확인 필요」에 — 정말 날짜를 적은 메모면 판정 상세에서 제외하게(2026-12-27)
  function askMd(rec, has) { rec.list.filter(x => x.status === "count" && (x.kind === "재실" || x.kind === "전체") && has(x.row)).forEach(x => rec.issues.push({ code: "datetime", room: x.room, row: x.row, type: x.type, kind: x.kind, text: "메모의 \"11-15\" 같은 시간을 시트가 날짜로 바꿔 둔 방 — 시간으로 읽어 셌음. 정말 날짜를 적은 것이면 판정 상세에서 제외" })); }

  function readFile(book, wb, fileName) {
    const md = scrub(wb).md || {};
    const E = CL(), tn = wb.SheetNames.find(n => /^정산$/.test(String(n).trim()) && wb.Sheets[n]), pk = tn ? G.OPS.Settle.cleanTab.pick(wb.Sheets[tn], E, G.XLSX) : null;   // 같은 날짜 표가 두 벌인 정산 탭: 나눈 표 하나만(js/settle/clean-tab.js)
    if (pk) wb.Sheets[tn] = pk.ws;
    wb.SheetNames.filter(n => /^청소표\s*\(\s*신관\s*\)$/.test(String(n).trim())).forEach(n => G.OPS.Settle.cleanTab.names(wb.Sheets[n], "annex", G.XLSX));
    const r = E.readWorkbook(wb); BL.forEach(b => { const n = wb.SheetNames.find(x => new RegExp("^청소표\\s*\\(\\s*" + (b === "main" ? "본관" : "신관") + "\\s*\\)$").test(String(x).trim())); if (n) G.OPS.Settle.cleanTab.omit(wb.Sheets[n], r[b], G.XLSX); });   // 완료 칸 「누락」(결정 515)
    const msgs = [], warn = [];
    if (pk && (pk.odd.main.length || pk.odd.annex.length)) warn.push(`정산 탭 모양 확인: 청소 · 전체 · 재실을 나눈 표를 하나로 정하지 못한 날 ${new Set(pk.odd.main.concat(pk.odd.annex)).size}일은 정산 탭 숫자를 읽지 않았습니다`);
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
      const bn = wb.SheetNames.filter(n => n.includes(nm));
      blankOff(book.days[dt][b], dt === new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10)); askMd(book.days[dt][b], row => bn.some(n => md[n + "|" + row]));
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
  // 단가(대표 결정 12-07 "단가는 한 곳, 지난 날짜는 그날 단가"): book.priceHist = [{ from: "YYYY-MM-DD", prices }] 가 있으면
  //   그 날짜에 맞는 가장 최근 판(없으면 na/ 기본 단가 DEFAULT_PRICES). 없으면 예전처럼 book.prices(정산 탭 단가) → 기본값
  function prices(book, day) {
    const D = CL().DEFAULT_PRICES, H = book.priceHist;
    if (H && H.length) {
      const h = H.filter(x => x && x.from && (!day || x.from <= day)).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)).pop();
      return h ? CL().mergePrices(D, h.prices) : D;
    }
    return book.prices || D;
  }
  // 2026-12-22 재검수 C17: 그 날짜에 맞는 단가 판이 없어(첫 판보다 앞 날짜 · 판이 하나도 없음) 코드 기본 단가로 센 날. 금액이 있는 날만
  function priceGap(book, day) {
    const H = (book.priceHist || []).filter(x => x && x.from);
    if (H.length ? H.some(x => x.from <= day) : book.prices) return false;
    return BL.some(b => dayAmount(book, day, b));
  }
  // 2026-12-23 재검수 C18: [인정 · 제외] · 배달 직접 입력은 이 기기에만 저장된다 → 서버 기록은 손대지 않은 계산(rawBook)만, 화면은 바뀐 것을 밝힌다(localEdits)
  const rawBook = book => Object.assign({}, book, { ovr: {}, delivery: {} });
  // 고른 날짜들에서 계산을 실제로 바꾼 것만 → { n, raw, now(원, 관리비 빼고), list: [{ day, b, room, t }], keys: 저장 열쇠 }
  function localEdits(book, days, only) {
    const R = rawBook(book), o = { n: 0, raw: 0, now: 0, list: [] };
    days.forEach(day => (only ? [only] : BL).forEach(b => {
      const D = (book.days[day] || {})[b]; if (!D) return;
      o.raw += dayAmount(R, day, b) || 0; o.now += dayAmount(book, day, b) || 0;
      const seen = new Set();
      (D.list || []).forEach(x => { const k = rkey(day, b, x.room), f = finalStatus(book, day, b, x); if (seen.has(k) || f === finalStatus(R, day, b, x)) return; seen.add(k); o.list.push({ day, b, room: x.room, k, t: f === "count" ? "인정" : "제외" }); });
      const a = delivery(R, day, b), m = delivery(book, day, b); if (a !== m) o.list.push({ day, b, room: "", t: `배달 ${a} → ${m}회` });
    }));
    o.n = o.list.length; return o;
  }
  // 배달(문앞) 횟수가 어디서 왔나(재검수 C23 — 불출 완료는 정산 기준이 아님, 결정 49)
  function delivWhy(book, day) {
    const w = [...new Set(BL.filter(b => ((book.days[day] || {})[b])).map(b => {
      if (!delivOn(book, b)) return "꺼짐"; const m = (book.delivery[day] || {})[b], d = book.days[day][b];
      return m !== undefined && m !== null && m !== "" ? "직접 입력" : d.src === "ops" ? "더티룸 표시" : d.delivWait ? "다시 읽는 중" : d.delivNeg ? "◆ 다름" : d.delivSrc === "tab" ? (d.delivEst ? "정산 탭에서 계산(추정)" : "정산 탭") : d.hasDelivCol ? "청소표 배달 칸" : "미입력"; }))];
    const on = w.filter(x => x !== "꺼짐"); return on.length ? on.join(" + ") : w.length ? "배달 정산 꺼짐" : "기록 없음";
  }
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
    return CL().dayAmount(b, c, b === "main" ? 0 : delivery(book, day, b), prices(book, day));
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
  // 완료 칸 글(누락 · 청소취소 …) 때문에 뺀 방 수: 정산 탭과 다른 칸의 까닭으로 보인다. [인정]한 방은 빠짐
  const offs = () => CT().OMITS.concat(BLANK), isOm = x => x.status === "skip" && offs().some(o => o.why === x.reason);
  function omitted(book, day, b, t, k) { return (((book.days[day] || {})[b] || {}).list || []).filter(x => x.type === t && x.kind === k && isOm(x) && finalStatus(book, day, b, x) === "skip").length; }
  // 정산 탭과 다른 칸 옆에 보일 글: 완료 칸 때문에 뺀 방 · 빈칸인데 센 방(객실청소)의 호수. "이 방 때문"이라고 단정하지 않는다
  function cellNote(book, day, b, t, k, more) {   // more = 정산 탭이 더 많음 → 완료인데 뺀 방(시간 없음 등)도 후보로
    const L = (((book.days[day] || {})[b] || {}).list || []).filter(x => x.type === t && x.kind === k && !x.ready), fin = x => finalStatus(book, day, b, x), no = R => R.length ? ` ${R.length}실(${R.slice(0, 4).map(x => x.room + "호").join(" · ")}${R.length > 4 ? ` 외 ${R.length - 4}` : ""})` : "";
    const off = L.filter(x => isOm(x) && fin(x) === "skip"), bl = no(off.filter(x => x.reason === BLANK.why)), wd = no(off.filter(x => x.reason !== BLANK.why)), cn = no(L.filter(x => !x.done && x.mark === 0 && fin(x) === "count" && k === "청소"));
    const dn = more ? no(L.filter(x => x.done && !isOm(x) && fin(x) === "skip")) : "";
    return [bl && "완료 안 적혀 뺀 방" + bl, wd && "완료 칸 글로 뺀 방" + wd, dn && "완료인데 뺀 방" + dn, cn && "완료 안 적힌 방(셌음)" + cn].filter(Boolean).join(" · ");
  }
  // 확인 필요(na/와 같은 묶음: 배달 후보 · 정비 미실시 설명은 따로)
  //   완료 칸이 거의 통째로 빈 표(예: 하루 전체를 안 적은 날)는 방마다 묻지 않고 한 줄로 — 빼는 것은 같다(2026-12-26 타워 정리)
  function needs(book, day) {
    const all = needsAll(book, day);
    return BL.reduce((R, b) => {
      const m = x => x.b === b && x.code === BLANK.code, L = R.filter(m), i = doneInfo(book, day, b); if (!L.length || !i.low) return R;
      return R.filter(x => !m(x)).concat({ b, code: "blankday", room: "", row: "", text: `${+day.slice(5, 7)}/${+day.slice(8)}는 완료를 ${i.n ? "거의 " : ""}적지 않은 표 — 재실 · 전체 ${L.length}실 뺌, 청소표에 「완료」를 적으면 저절로 셈` });
    }, all);
  }
  function needsAll(book, day) {
    return BL.flatMap(b => (((book.days[day] || {})[b] || {}).issues || []).filter(x => x.code !== "delivery" && x.code !== "skip" && !((x.code === "nodeliv" || x.code === "reread") && (!delivOn(book, b) || ![undefined, null, ""].includes((book.delivery[day] || {})[b]))) && !((x.code === "skipdone" || x.code === "datetime" || offs().some(o => o.code === x.code)) && book.ovr[rkey(day, b, x.room)]) && !(x.code === "dlv" && ![undefined, null, ""].includes((book.delivery[day] || {})[b]))).map(x => Object.assign({ b }, x)).concat(((book.gaps || {})[day] || {})[b] ? [Object.assign({ b, code: "norecb", room: "", row: "" }, book.gaps[day][b])] : []));
  }
  // 확인 필요 "실 · 건" 수: 묶은 줄(호수 여러 개)은 방 수만큼 센다
  const needCount = list => (list || []).reduce((a, x) => a + (x.n || 1), 0);

  // 월 합계(청소비 = 날마다 엔진 dayAmount 합 + 관리비) · 정산 탭 검산(엔진 checkSettle)
  function month(book, ym) {
    const [Y, M] = ym.split("-").map(Number), n = new Date(Y, M, 0).getDate();
    const days = Array.from({ length: n }, (_, i) => ym + "-" + String(i + 1).padStart(2, "0"));
    const P = prices(book, days[days.length - 1]), out = {};   // 관리비 · 검산은 그 달 마지막 날 판
    BL.forEach(b => {
      let amt = 0, nd = 0, tot = 0, diffCells = 0;
      days.forEach(d => { const a = dayAmount(book, d, b); if (a === null) return; nd++; amt += a; const c = dayCounts(book, d, b); KINDS.forEach(k => CL().BLDG[b].types.forEach(t => { tot += c[t][k]; })); diffCells += dayDiff(book, d, b).cells.length; });
      out[b] = { days: nd, of: n, count: tot, amount: amt, mgmt: (P[b] || {}).관리비 || 0, total: amt + ((P[b] || {}).관리비 || 0), diffCells };
    });
    if (book.settle) { const chk = CL().checkSettle(book.settle, P); BL.forEach(b => { out[b].check = chk[b]; }); }
    out.days = days;
    return out;
  }

  // ---------- OPS 청소 완료 기록 → 하루 기록(대표 결정 12-07 "파일 올리기가 아니라 OPS 청소 기록으로 자동") ----------
  //   roomSvc(날짜__객실id) 완료 도장 안의 kind(청소 종류) · rtype(객실구분) — 작업 세션 A가 남김. 퇴실은 done 우선, 없으면 cleaned. 재실은 done.
  //   셈: 완료 도장 + 종류 + 객실구분이 있으면 정비 1회. 재실 청소 X(reply refuse) · 연장(ext, 완료 없음) · 무응답(reply none, 완료 없음)은 정비X. 연장한 방도 재실 청소를 완료했으면 1회(602).
  //   추측하지 않음: 종류 칸이 없는 완료(기록 형식 전) · 종류 "" · 객실구분을 정산 줄에 못 맞춤 · 완료 없이 끝난 퇴실 → 확인 필요.
  //   노쇼는 OPS에 기록이 없어(6단계 전) 셀 수 없음 → 화면에 확인 필요로 밝힘.
  //   배달(문앞): 대표 답(12-07) "불출 1건 = 1회"는 11월 정산 탭(신관 35건/월)과 크게 어긋나 대표 재확인 중 → 금액에 넣지 않고 불출 완료 건수는 참고(확인 필요)로만.
  const OPS_KIND = { "객실청소": "청소", "전체재실": "전체", "재실청소": "재실" };
  // 엔진 mapType과 같은 규칙(엔진은 이 함수를 밖에 내놓지 않아 같은 글을 옮김 — 시험에서 엔진 청소표 읽기와 대조)
  function mapType(b, raw) {
    const t = sv(raw); if (!t) return null; const B = CL().BLDG;
    if (b === "main") { const k = t.replace(/\(.*?\)/g, "").replace(/\s+/g, "").toUpperCase(); return B.main.types.includes(k) ? k : null; }
    const AC = { FS: "Family Suite", FT: "Family Twin", ST: "Standard Twin", SD: "Studio Double" };
    const code = (CT().sdName(t).match(/^[A-Za-z]{2}/) || [""])[0].toUpperCase(); if (AC[code]) return AC[code];
    return B.annex.types.find(x => t.replace(/\s+/g, "").toLowerCase().startsWith(x.replace(/\s+/g, "").toLowerCase())) || null;
  }
  function bOf(id, master) { const r = master && master.rooms && master.rooms[id]; const b = (r && r.b) || String(id || "").split("-")[0]; return b === "main" || b === "annex" ? b : null; }
  function noOf(id, master) { const r = master && master.rooms && master.rooms[id]; return String((r && r.no) || String(id || "").split("-").slice(1).join("-")); }
  // [2026-12-22 재검수 C5] 청소표(그날 cleanSheet)와 맞춰 보기 — 완료 기록만 세면 기록이 빠진 방은 아무 데도 안 나와 「정상 완료」가 됐다.
  //   해야 할 방 = 객실청소 + 요청 시간이 있는 재실 · 전체재실(시간이 없는 재실은 엔진 · 청소표 규칙대로 청소 없는 방 → 수만 따로, 확인 필요 아님). 준비완료(455)는 대상 아님
  //   ① 완료 없음 n실(호수) ② 종류 다름 · 청소표에 없는 방 n실 ③ 그 동 기록이 거의 없으면(0실, 또는 10실 이상 중 30% 미만) 방마다 대신 한 줄 ④ 오늘은 진행 중 한 줄 ⑤ 그 동 기록이 아예 없으면 book.gaps
  //   건수 · 금액에는 손대지 않는다(확인 필요만 더함)
  function checkSheet(book, day, b, R, seen, ctx) {
    const { sheet, reqs, svcBy, master, today } = ctx, short = { "객실청소": "퇴실", "전체재실": "전체", "재실청소": "재실" };
    const ids = Object.keys(sheet || {}).filter(id => bOf(id, master) === b), no = id => noOf(id, master), byNo = (x, y) => (+x.no || 0) - (+y.no || 0);
    const hasTime = id => { const q = reqs[id], s = svcBy[id]; return !!((q && (q.from || q.to)) || (s && (s.start || (s.reply && s.reply.type === "time")))); };
    const plan = ids.filter(id => OPS_KIND[sheet[id]]), due = plan.filter(id => sheet[id] === "객실청소" || hasTime(id) || (seen[id] && seen[id].done));
    const doneN = due.filter(id => seen[id] && seen[id].done).length, m = due.length;
    if (!R) {
      if (plan.length && !m) return;   // 청소표에도 할 청소가 없던 날(요청 없는 재실뿐)
      book.gaps[day] = book.gaps[day] || {};
      book.gaps[day][b] = { planned: m, text: m ? `이 날은 OPS 완료 기록이 없음(0/${m}실) — 청소표로 정산하세요` : "이 날은 OPS 완료 기록이 없음 — 청소가 없던 날인지 청소표로 확인" };
      return;
    }
    R.planned = m; R.noReq = plan.filter(id => !due.includes(id) && !seen[id]).length;
    if (ctx.unread) return;   // 청소표 자료를 아예 못 읽음(days = null) — 날마다 되풀이하지 않고 화면이 한 번 알린다
    const add = (code, text, rooms) => R.issues.push(Object.assign({ code, room: "", row: "", text }, rooms ? { rooms, n: rooms.length } : {}));
    if (!ids.length) { add("nosheet", "이 날 청소표 자료가 OPS에 없어 빠진 방이 있는지 맞춰 보지 못함 — 청소표로 확인"); return; }
    const miss = due.filter(id => !seen[id]), sparse = m > 0 && (doneN === 0 || (m >= 10 && doneN / m < .3)), left = due.filter(id => !seen[id] || seen[id].open).length;
    const dropOpen = () => { const s = new Set(due.map(no)); R.issues = R.issues.filter(x => !(x.code === "open" && s.has(x.room))); };
    if (day === today && left > 0) { dropOpen(); add("today", `오늘은 아직 진행 중 — 완료 ${doneN}/${m}실. 끝난 뒤 다시 확인`); }
    else if (sparse) { dropOpen(); add("sparse", `이 날은 OPS 완료 기록이 거의 없음(${doneN}/${m}실) — 청소표로 정산하세요`); }
    else if (miss.length) add("nodone", "청소표에 있는데 OPS 완료 기록이 없음 — 완료를 안 눌렀는지, 청소를 안 했는지 확인", miss.map(id => ({ no: no(id), t: short[sheet[id]] })).sort(byNo));
    const diff = Object.keys(seen).filter(id => seen[id].done && OPS_KIND[seen[id].kind] && seen[id].b === b && sheet[id] !== seen[id].kind);
    if (diff.length) add("kinddiff", "OPS 완료 기록과 청소표의 청소 종류가 다름 — 어느 쪽이 맞는지 확인(금액은 OPS 기록대로)", diff.map(id => ({ no: no(id), t: `OPS ${short[seen[id].kind]} / 청소표 ${short[sheet[id]] || sheet[id] || "없음"}` })).sort(byNo));
  }
  function fromOps(book, day, svc, dels, master, days, today) {
    const dayDoc = (days || []).find(x => x && x.id === day) || {}, seen = {}, svcBy = {};
    book.gaps = book.gaps || {}; if (book.gaps[day]) delete book.gaps[day];
    // 2026-12-22 대표 결정 455 = 가: 「준비완료」 방(오늘 입실만 · 어제 청소를 마친 방, 청소표 종류 = 준비완료)의 완료는 업체 청소비로 청구하지 않음 → 확인 필요에서 빼고 0원(정비X "준비완료 · 청구 없음")
    //   OPS 완료 도장에는 준비완료 종류가 없어(종류 "") 그날 청소표 연동 종류(roomDays[날짜].cleanSheet[객실])로 가려낸다. 못 읽으면 예전처럼 확인 필요
    const ready = id => { const dd = (days || []).find(x => x && x.id === day); return !!(dd && dd.cleanSheet && dd.cleanSheet[id] === "준비완료"); };
    const recs = { main: null, annex: null }, mk = b => recs[b] || (recs[b] = { src: "ops", ready: 0, counts: CL().emptyCounts(b), noShow: CL().emptyCounts(b), skipped: CL().emptyCounts(b), list: [], hasDelivCol: false, delivSum: 0, dirty: 0, rows: 0, other: {}, issues: [] });
    let unknownB = 0;
    // 613: 재실 청소를 끝낸 뒤 손님이 나가 퇴실 청소를 또 한 방 — 앞 청소는 was 칸에 있다. 두 건으로 센다(js/svc.js wasDocs와 같은 뜻, 이 화면은 svc.js를 싣지 않음)
    const two = d => { const L = [d]; for (let w = d.was; w; w = w.prev) if (w.done || w.cleaned) L.push(Object.assign({}, d, { co: null, start: w.start || null, cleaned: w.cleaned || null, done: w.done || null, was: null, old: true })); return L; };
    (svc || []).filter(d => d.date === day).flatMap(two).forEach(d => {
      const id = d.roomId || String(d.id || "").split("__")[1] || "", b = bOf(id, master);
      if (!b) { unknownB++; return; }
      if (!d.old) svcBy[id] = d;
      const R = mk(b), room = noOf(id, master), rt = master && master.rooms && master.rooms[id] && master.rooms[id].type;
      R.rows++;
      const st = d.done || d.cleaned || null;
      const issue = (code, text) => R.issues.push({ code, room, row: "", text });
      if (st) {
        if (!d.old || !(seen[id] && seen[id].done) || (dayDoc.cleanSheet || {})[id] === st.kind) seen[id] = { b, done: true, kind: st.kind };
        if (!("kind" in st)) { issue("nokind", "완료 기록에 청소 종류가 없음(기록 형식이 들어오기 전 완료) — 청소표로 확인"); return; }
        const kind = OPS_KIND[st.kind];
        const dirtyMark = !!((d.done && d.done.dirty === true) || (d.cleaned && d.cleaned.dirty === true));   // 준비완료인데 더티룸 표시 = 청구 판단을 사람이(아래 확인 필요로)
        if (!kind && ready(id) && !dirtyMark) { R.ready = (R.ready || 0) + 1; R.list.push({ room, row: "", type: mapType(b, st.rtype || rt) || "", kind: "", status: "skip", reason: "준비완료 · 청구 없음", review: false, opt: "", done: true, memo: false, deliv: 0, ready: true }); return; }
        if (!kind) { issue("nokind", "청소 대상 목록에 없던 객실을 완료함(종류 없음) — 종류 확인"); return; }
        const type = mapType(b, st.rtype || rt);
        if (!type) { issue("notype", `객실구분 "${sv(st.rtype || rt) || "(빈칸)"}"을 정산 줄에 맞추지 못함 — 객실 마스터 확인`); return; }
        // 더티룸(2026-12-08 대표 결정 43 · 49 = 가, 같은 날 대표 지시 "신관도 더티룸 추가 기능 필요"): 청소 완료 때 [더티룸] 표시(done.dirty) = 재실 청소 1 + 배달 1
        //   본관: 배달 1 → D 재실에 더함(= D 재실 단가 ×2) / 신관: 배달 1 → 신관 배달 단가(신관 배달 정산이 켜져 있을 때)
        //   2026-12-14 결정 231(②가 · ③가): 퇴실 정비에서 메이드가 [청소 완료](청소 끝) 때 체크 → 청소 끝 도장 cleaned.dirty도 읽는다. 금액 = 그 방 청소 1(자기 종류 · 객실구분 단가) + 배달 1 — 계산식 그대로
        const dirty = !!((d.done && d.done.dirty === true) || (d.cleaned && d.cleaned.dirty === true));
        if (dirty) R.dirty++;
        R.list.push({ room, row: "", type, kind, status: "count", reason: "OPS 완료 기록" + (dirty ? " · 더티룸" : ""), review: false, opt: "", done: true, memo: false, deliv: dirty ? 1 : 0 });
        return;
      }
      const type = mapType(b, rt);
      const skip = reason => { seen[id] = { b }; return R.list.push({ room, row: "", type: type || "", kind: "", status: "skip", reason, review: false, opt: "", done: false, memo: false, deliv: 0 }); };
      if (d.ext) return skip("연장(OPS)");
      if (d.reply && d.reply.type === "refuse") return skip("청소 X(OPS 손님 거부)");
      if (d.reply && d.reply.type === "none") return skip("무응답 · 완료 없음(OPS)");
      if (d.stillIn && d.stillIn.why === "deliv" && !d.start && !d.co) return skip("배달만 함(OPS) · 청소 아님");   // 결정 622
      if (d.co || d.start) seen[id] = { b, open: true };
      if (d.co || d.start) issue("open", "청소를 시작했거나 퇴실했는데 완료 기록이 없음 — 완료 누락인지 확인");
    });
    BL.forEach(b => checkSheet(book, day, b, recs[b], seen, { sheet: dayDoc.cleanSheet, reqs: dayDoc.requests || {}, svcBy, master, today, unread: days === null }));
    BL.forEach(b => {
      const R = recs[b]; if (!R) return;
      // 배달(문앞) = 더티룸 표시 건수(본관). 불출 완료는 정산 기준이 아님(12-08 대표 결정 49 — 더티룸은 청소표의 배달 기입과 같음). 직접 입력("실제")이 있으면 그것이 우선(delivery())
      R.hasDelivCol = true; R.delivSum = R.dirty; R.delivSrc = "dirty";
      if (b !== "main" && R.dirty && !delivOn(book, b)) R.issues.push({ code: "annexdirty", room: "", row: "", text: `신관 더티룸 ${R.dirty}실 — 신관 배달 정산이 꺼져 있어 금액에 들어가지 않음(배달 줄에서 [신관 배달 정산 켜기])` });
      R.list.forEach(x => { if (!x.type || !KINDS.includes(x.kind)) return; if (x.status === "count") R.counts[x.type][x.kind]++; });
      book.days[day] = book.days[day] || {};
      book.days[day][b] = R;
    });
    return { any: !!(recs.main || recs.annex), unknownB };
  }
  // ---------- 구글 청소표(자동, DB 규칙 0102) → 하루 기록 ----------
  //   R = settle_clean_read(달): { list: { days, dup, checked_at } | null, rows: [{ date, bld, payload, src_modified, code }] }. 판정은 구글 안에서 같은 엔진(clean.js 사본)이 이미 했다 — 여기서는 코드를 말로 바꿀 뿐 다시 판정하지 않는다
  //   메모 글은 오지 않는다. 준비완료(결정 455)는 0원 · 확인 필요 아님. 배달 칸이 없는 청소표는 OPS 더티룸 표시(결정 43 · 49 · 231)를 쓴다(opsDirty)
  const SH_TYPE = { FS: "Family Suite", FT: "Family Twin", ST: "Standard Twin", SD: "Studio Double" };
  const CT = () => G.OPS.Settle.cleanTab, OM = k => Object.fromEntries(CT().OMITS.map(x => [x.code, x[k]]));   // 완료 칸 글로 뺀 방(결정 515 · 518) — 낱말은 js/settle/clean-tab.js 한 곳
  const SH_WHY = { neg: "청소 안 함 표현", time: "시간 기입 없음", noshow: "노쇼", x: "정비X 표기", add: "추가건 표시(시간 없음)", part: "일부 공간만 청소 제외", nokind: "청소유형 없음", ...OM("why") };
  const SH_ISS = { dup: "같은 호수가 두 번 나옵니다", nokind: "청소유형 비어 있음 — 집계 제외", other: "정산 탭에 없는 청소유형 — 집계 제외", notype: "객실구분을 정산 줄에 연결하지 못함 — 집계 제외", skip: "정비 미실시 — 단가 제외", delivery: "메모에 이불 · 침구 전달 표기 — 배달 후보",
    ...OM("text"), skipdone: "완료 표시가 있는데 시간 기입이 없어 제외됨 — 실제로 정비했다면 판정 상세에서 인정하거나 청소표에 시간을 적어 주세요", xdone: "청소 칸은 정비X인데 완료 칸에 완료 — 어느 쪽이 맞는지 확인" };
  const SH_CODE = { tab: "청소표 탭을 찾지 못함", header: "청소표 머리글(12행)이 달라짐", gperm: "청소표를 읽을 권한 없음", shrink: "청소표 줄이 갑자기 절반 아래로 줄어 옛 자료를 그대로 둠" };
  function fromSheet(book, R, ym, days, opsDirty, today) {
    const list = R && R.list, has = new Set((list && list.days) || []), dup = new Set((list && list.dup) || []), by = {}; ((R && R.rows) || []).forEach(r => { by[r.date + "|" + r.bld] = r; });
    book.gaps = {}; book.src = {}; let tab = null, oldTab = "";
    days.forEach(day => BL.forEach(b => {
      const r = by[day + "|" + b], P = r && r.payload, gap = t => { (book.gaps[day] = book.gaps[day] || {})[b] = { text: t }; };
      if (dup.has(day) && !P) return gap("같은 이름의 청소표 파일이 2개라 읽지 않음 — 하나만 남기면 다음에 저절로 읽습니다");
      if (!P) return gap(r && r.code ? SH_CODE[r.code] + " — 청소표를 확인해 주세요" : !list ? "청소표를 아직 확인하지 않음" : has.has(day) ? "청소표를 아직 읽지 않음 — 다음 확인 때 저절로 들어옵니다" : "청소표 파일 없음");
      const L = P.list.map(x => ({ room: x[0], type: SH_TYPE[x[1]] || x[1] || null, kind: x[2], status: x[3] === 1 ? "count" : x[3] === 0 ? "skip" : "none", reason: SH_WHY[x[4]] || "", review: !!x[5], opt: "", done: x[6] === 1, mark: x[6] > 1 ? x[6] : 0, memo: false, deliv: x[7], row: x[8] }));
      const issues = P.iss.filter(x => x[0] !== "ready" && x[0] !== "timeval").map(x => ({ code: x[0], room: x[1], row: x[2], text: SH_ISS[x[0]] || x[0] }));
      P.iss.filter(x => x[0] === "ready").forEach(x => L.push({ room: x[1], row: x[2], type: "", kind: "", status: "skip", reason: "준비완료 · 청구 없음", review: false, opt: "", done: true, memo: false, deliv: 0, ready: true }));
      const add = (code, text) => issues.push({ code, room: "", row: "", text });
      if (day === today) add("today", "오늘 청소표는 아직 적는 중 — 끝난 뒤 다시 확인");
      if (P.dm) add("dmark", "청소표 위 날짜 칸이 파일 이름 날짜와 다름 — 파일 이름 날짜로 넣음. 전날 표를 복사만 한 것이 아닌지 확인");
      if (r.code) add("stale", SH_CODE[r.code] + " — 앞서 읽은 자료로 보이는 중");
      else if (dup.has(day)) add("stale", "같은 이름의 청소표 파일이 2개 — 앞서 읽은 자료로 보이는 중");
      else if (list && !has.has(day)) add("stale", "드라이브에서 이 날짜 청소표가 보이지 않음 — 앞서 읽은 자료로 보이는 중");
      const dirty = opsDirty ? opsDirty(day, b) || 0 : 0, rec = { src: "sheet", counts: CL().emptyCounts(b), noShow: CL().emptyCounts(b), skipped: CL().emptyCounts(b), list: L, hasDelivCol: !!P.dcol, delivSum: P.dcol ? P.dsum : 0, delivSrc: P.dcol ? "col" : "none", dirty, rows: P.rows, other: {}, issues, modified: r.src_modified, read: r.updated_at || "" };
      L.forEach(x => { if (x.type && KINDS.includes(x.kind) && x.status === "count") rec.counts[x.type][x.kind]++; else if (x.status === "count") issues.push({ code: "other", room: x.room, row: x.row, text: "모르는 종류 · 객실구분이라 세지 못함" }); });
      (book.days[day] = book.days[day] || {})[b] = rec;
      if (P.v >= 2) blankOff(rec, day === today);
      const tv = P.iss.filter(x => x[0] === "timeval").map(x => x[2]); askMd(rec, row => tv.indexOf(row) !== tv.lastIndexOf(row));
      if (!book.src[day] || book.src[day] < r.src_modified) book.src[day] = r.src_modified;
      // 판 1 자료의 탭 값은 쓰지 않는다: 같은 날짜 표 두 벌을 더한 값일 수 있다(2026-12-25). 고쳐 계산하지 않고 다시 읽을 때까지 「다시 읽는 중」
      if (!(P.v >= 2)) { if (day > oldTab) oldTab = day; return; }
      const last = Object.keys(P.tab || {}).sort().pop(); if (last && (!tab || last > tab.last || (last === tab.last && day > tab.day))) tab = { last, day };
    }));
    // 정산 탭: 가장 최근까지 적힌 파일의 것(파일 올리기 readFile과 같은 기준). 금액 · 단가는 오지 않아 검산 카드는 없음
    book.settle = null; const extra = [], odd = {};
    if (tab) { const T = { main: {}, annex: {} }; BL.forEach(b => { const P = (by[tab.day + "|" + b] || {}).payload; if (P && !(P.v >= 2)) return; Object.entries((P && P.tab) || {}).forEach(([d, o]) => { const m = Object.entries(o).filter(([k]) => k !== "extra"); if (o.extra) extra.push([d, b]); if (m.length) T[b][d] = Object.fromEntries(m.map(([k, v]) => { const [t, kd] = k.split("|"); return [kd ? (SH_TYPE[t] || t) + "|" + kd : t, v]; })); }); }); book.settle = { days: T, prices: { main: {}, annex: {} }, sheetAmount: {}, sheetCounts: { main: [], annex: [] }, file: tab.day.slice(5, 7) + tab.day.slice(8) + " 청소표", auto: true }; }
    // 어느 표인지 정하지 못한 날짜(판 2 odd): 고른 파일이나 그보다 새 파일이 그렇게 말하고, 고른 탭에도 값이 없는 날만
    ((R && R.rows) || []).forEach(x => { const P = x.payload; if (P && P.v >= 2 && P.odd && (!tab || x.date >= tab.day)) P.odd.forEach(d => { if (!(book.settle && book.settle.days[x.bld][d])) odd[d + x.bld] = 1; }); });
    // 배달(2026-12-23 Ops 판단): 「정산」 탭에 사람이 적은 수. 그 날 탭이 비어 있으면 0으로 정하지 않고 「배달 안 적힘」 — OPS 더티룸 표시는 참고로만 보이고 더하지 않는다.
    //   청소표에 배달 칸이 있으면 그 칸이 먼저, 직접 입력은 늘 맨 앞(delivery)
    //   완료 칸 글로 뺀 방(518)은 사람이 탭에 세었을 수 있다 — 그 몫(om)을 배달로 지어내지 않고 ◆로 남긴다
    //   본관은 사람이 배달을 따로 적지 않고 D 재실에 합쳐 적는다(결정 49) → 탭 D 재실 − 방별로 센 D 재실 = 계산한 값(추정 delivEst). 탭이 더 적으면 셈할 수 없음(delivNeg) → ◆ 다름
    days.forEach(day => BL.forEach(b => {
      const r = (book.days[day] || {})[b]; if (!r) return;
      const add = (code, text) => r.issues.push({ code, room: "", row: "", text }), t = book.settle && book.settle.days[b][day];
      if (extra.some(x => x[0] === day && x[1] === b)) add("extra", "정산 탭의 「나이트」 · 「청소 차감」 줄에 값이 있음 — 계산에 안 들어간 줄(결정 484)");
      if (odd[day + b]) add("tabshape", "정산 탭 모양 확인 — 청소 · 전체 · 재실을 나눈 표를 하나로 정하지 못해 이 날짜의 탭 숫자를 읽지 않음" + (r.delivSrc === "col" ? "" : ". 「배달」 칸에 횟수 넣기(없던 날은 0)"));
      if (r.delivSrc === "col") return;
      const ref = r.dirty ? ` · OPS 더티룸 표시 ${r.dirty}(참고)` : "";
      if (odd[day + b]) return;
      if (!t && oldTab && (!tab || oldTab > tab.day)) { r.delivWait = true; return add("reread", "정산 탭을 다시 읽는 중 — 배달은 아직 넣지 않았고 정산 탭과의 비교도 쉼" + ref); }
      if (t) {
        r.delivSrc = "tab";
        if (b === "main" && !t["배달"]) { r.delivEst = { tab: t["D|재실"] || 0, rooms: r.counts.D.재실, om: r.list.filter(x => x.type === DV_TYPE && x.kind === "재실" && isOm(x)).length }; r.delivSum = r.delivEst.tab - r.delivEst.rooms; if (r.delivSum > 0) r.delivSum = Math.max(0, r.delivSum - r.delivEst.om); } else r.delivSum = t["배달"] || 0;
        if (r.delivSum < 0) { r.delivSum = 0; r.delivNeg = true; return add("delivdiff", `배달을 셀 수 없음 — 정산 탭 D 재실이 방별보다 ${r.delivEst.rooms - r.delivEst.tab} 적음(탭 ${r.delivEst.tab} · 방별 ${r.delivEst.rooms})${ref}`); }
        r.hasDelivCol = true; if (r.dirty && r.dirty !== r.delivSum) add("delivdiff", `배달: 정산 탭 ${r.delivSum}${r.delivEst ? "(추정)" : ""}${ref} — 정산 탭 값으로 계산`);
      } else if (day !== today) add("nodeliv", `배달 안 적힘 — 정산 탭의 이 날짜가 비어 있음${ref}. 「배달」 칸에 횟수 넣기(없던 날은 0)`);
    }));
    return { any: Object.keys(book.days).length > 0 };
  }
  // 두 기록(OPS 자동 · 청소표 파일)의 하루 건수 비교 — 다른 칸 목록
  function compareDay(a, f, day) {
    const out = [];
    BL.forEach(b => {
      const x = dayCounts(a, day, b), y = dayCounts(f, day, b);
      if (!x && y) { out.push({ b, t: null, k: "완료 기록", ops: "없음", file: "있음" }); return; }   // 재검수 C5: 한 동 기록이 통째로 없는데 "모두 같음"으로 세던 것
      if (!x || !y) return;
      CL().BLDG[b].types.forEach(t => KINDS.forEach(k => { if (x[t][k] !== y[t][k]) out.push({ b, t, k, ops: x[t][k], file: y[t][k] }); }));
      const dx = delivery(a, day, b), dy = delivery(f, day, b); if (dx !== dy) out.push({ b, t: null, k: "배달", ops: dx, file: dy });
    });
    return out;
  }

  // 정산 탭에 붙일 글(2026-12-26 대표 지적 "청소 정산 일자별 복사가 어렵네"): 날짜 = 열, 줄 = 엔진 pasteColumn 그대로. 하루면 pasteColumn 글과 같다
  //   사이에 자료 없는 날이 있으면 만들지 않는다 — 빼면 뒤 날짜가 한 칸씩 밀리고, 빈 열로 넣으면 정산 탭에 적힌 값을 지운다
  const nextDay = d => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); };
  function copyStop(book, day, b) {   // 복사를 막는 까닭(없으면 "")
    if (!((book.days[day] || {})[b])) return "자료 없음";
    return needs(book, day).some(x => x.b === b && x.code === "reread") ? "배달 확인 전" : copyAsk(book, day, b) && !hasMan(book, day, b) ? "배달 안 적힘" : "";
  }
  // 배달을 사람이 넣어야 붙일 수 있는 날. 모르는 채로 붙이면 다음에 OPS가 그 탭을 읽어 「배달 0」이 사실처럼 남는다(2026-12-26). 탭이 빈 날은 신관도 같다
  const hasMan = (book, day, b) => ![undefined, null, ""].includes((book.delivery[day] || {})[b]);
  function copyAsk(book, day, b) { const d = (book.days[day] || {})[b]; return !!d && d.src === "sheet" && delivOn(book, b) && !d.hasDelivCol && !d.delivWait; }
  // 정산 탭의 그날 칸: empty 빈칸 · same 같음 · diff 다름 n칸 · none 비교할 탭 없음
  function tabState(book, day, b) {
    const d = (book.days[day] || {})[b]; if (!d || d.src !== "sheet" || d.delivWait || !book.settle || (d.issues || []).some(x => x.code === "tabshape")) return { k: "none", n: 0 };
    if (!settleDay(book, b, day)) return { k: "empty", n: 0 };
    const n = dayDiff(book, day, b).cells.length; return { k: n ? "diff" : "same", n };
  }
  function copyText(book, b, from, to) {
    const days = []; for (let d = from; d <= to && days.length < 62; d = nextDay(d)) days.push(d);
    const bad = days.map(day => ({ day, why: copyStop(book, day, b) })).filter(x => x.why);
    if (!days.length || bad.length) return { days, bad, text: "" };
    const cols = days.map(d => CL().pasteColumn(b, dayCounts(book, d, b), b === "main" ? 0 : delivery(book, d, b)).split("\n"));
    return { days, bad, text: cols[0].map((_, i) => cols.map(c => c[i]).join("\t")).join("\n") };
  }
  // 붙이면 정산 탭의 이미 적힌 숫자가 바뀌는 날(최종 숫자는 총괄 · 청소팀 협의로 정해짐, 2026-12-28 대표 답): diff = 다른 칸 수를 앎 · unknown = 탭 숫자를 읽지 못해 모름
  function overwrite(book, b, days) {
    const R = { diff: [], unknown: [] };
    days.forEach(d => { const r = (book.days[d] || {})[b], t = tabState(book, d, b); if (!r || r.src !== "sheet") return; if (t.k === "diff") R.diff.push({ day: d, n: t.n }); else if (t.k === "none") R.unknown.push(d); });
    return R;
  }
  // 협의용 표: 정산 탭과 다른 칸마다 [날짜 · 종류 · 탭 · OPS · 차이 · 까닭 · 해당 호수]. 어느 쪽이 맞는지는 적지 않는다. 배달이 섞이는 본관 D 재실 · 배달 줄은 뺌
  function diffRows(book, b, days) {
    const out = [];
    days.forEach(day => {
      if (tabState(book, day, b).k !== "diff") return;
      dayDiff(book, day, b).cells.forEach(x => {
        if (!x.t || (b === "main" && x.t === DV_TYPE && x.k === "재실")) return;
        const L = (((book.days[day] || {})[b] || {}).list || []).filter(r => r.type === x.t && r.kind === x.k && !r.ready), fin = r => finalStatus(book, day, b, r), no = R => R.map(r => r.room).join(" ");
        const off = L.filter(r => fin(r) === "skip"), G = [];
        const put = (why, R) => { if (R.length) G.push([why, no(R)]); };
        if (x.tool > x.sheet) put("OPS가 센 방이 더 많음", L.filter(r => fin(r) === "count"));
        else {
          put("완료 칸이 비어 뺀 방", off.filter(r => r.reason === BLANK.why)); put("완료 칸 글로 뺀 방", off.filter(r => isOm(r) && r.reason !== BLANK.why));
          put("완료인데 요청 시간이 없어 뺀 방", off.filter(r => r.done && r.reason === "시간 기입 없음")); put("완료인데 메모 때문에 뺀 방", off.filter(r => r.done && !isOm(r) && r.reason !== "시간 기입 없음"));
        }
        out.push({ day, b, t: x.t, k: x.k, tab: x.sheet, ops: x.tool, gap: x.sheet - x.tool, why: G.length ? G[0][0] : "까닭 못 찾음", rooms: G.length ? G[0][1] + G.slice(1).map(g => ` / ${g[0]}: ${g[1]}`).join("") : "" });
      });
    });
    return out;
  }
  const copyCount = (book, day, b) => { const c = dayCounts(book, day, b); return c ? CL().BLDG[b].types.reduce((a, t) => a + KINDS.reduce((q, k) => q + c[t][k], 0), 0) : 0; };

  G.SettleClean = { copyStop, copyAsk, tabState, overwrite, diffRows, copyText, copyCount, DELIV_DEFAULT, emptyBook, readFile, scrub, maskMemo, memoHm, memoMd, fromOps, fromSheet, compareDay, mapType, OPS_KIND, finalStatus, delivOn, delivery, dayCounts, dayCountsBase, dayAmount, settleDay, roomsOf, doneInfo, dayDiff, omitted, cellNote, BLANK, needs, needCount, month, rkey, prices, priceGap, delivWhy, rawBook, localEdits, BL, KINDS, DV_TYPE, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
