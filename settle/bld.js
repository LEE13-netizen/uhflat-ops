/* 정산 [전체 | 본관 | 신관] 칩 — 2026-12-22 대표 결정 442 = 가(일일 · 월 정산 같게, 기본 전체, 그 기기에 기억) · 443 = 가(기타 결제도 동으로)
   대표 원문(Ops 11기 전달): "그리고 정산 신관 본관 일정산 월정산 구별. 해야함"
   - 계산은 하지 않는다: 동을 거를 뿐이다. 동 = 예약표 객실(3000번대 = 신관, 엔진 규칙과 같음) · 엔진이 붙인 동(r.bld).
   - 기타 결제(예약표 "매출 반영" 줄): 전체 = 지금 값(본관 묶음 misc, 두 동이 합쳐져 있음) 그대로.
     동별 = 연동 묶음마다 이미 따로 들어 있는 장부 칸(payload.book.days[날짜].misc — 엔진 buildSheetBook이 시트마다 같은 줄을 더함).
     전체 − 본관 − 신관이 남으면 「동 모름」. 그래서 전체 숫자는 바뀌지 않는다. */
(function (G) {
  "use strict";
  const KEY = "opsSettle:bld", L = { all: "전체", main: "본관", annex: "신관" };
  const read = () => { try { const v = G.localStorage.getItem(KEY); return L[v] ? v : "all"; } catch (e) { return "all"; } };
  let cur = read();
  const fns = [];
  function paint() { G.document.querySelectorAll(".sv7-bld button[data-b]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.b === cur))); }
  function set(b, quiet) {
    if (!L[b]) b = "all";
    cur = b; try { G.localStorage.setItem(KEY, b); } catch (e) { /* 기억 못 해도 화면은 바뀜 */ }
    paint(); if (!quiet) fns.forEach(f => f(b));
  }
  // el = 빈 자리(<div class="sv7-bld">). 누르면 onChange(b)
  function mount(el, onChange) {
    if (!el) return;
    el.innerHTML = `<span class="seg" role="group" aria-label="동">${["all", "main", "annex"].map(b => `<button type="button" class="btn" data-b="${b}" aria-pressed="${b === cur}">${L[b]}</button>`).join("")}</span><span class="sub sv7-bld-note" aria-live="polite"></span>`;
    el.addEventListener("click", e => { const b = e.target.closest("button[data-b]"); if (b && b.dataset.b !== cur) set(b.dataset.b); });
    if (onChange) fns.push(onChange);
  }
  function note(t) { G.document.querySelectorAll(".sv7-bld-note").forEach(x => { x.textContent = t || ""; }); }
  const of = room => { const n = parseInt(String(room == null ? "" : room).replace(/[^0-9]/g, ""), 10); return isNaN(n) ? "" : n >= 3000 ? "annex" : "main"; };
  // 한 예약의 동(일일 · 월이 같이 씀, 2026-12-25 Ops 11기): 예약표에 적힌 첫 칸(이른 날짜 → 작은 호수)의 방 → 방이 없으면 플랫폼 파일 상품명의 동 → 모르면 "".
  //   두 동에 걸치거나 묵는 중 동을 옮긴 예약도 이 동 하나로 견주고, 다른 동 칸에 적힌 몫은 차이 풀이가 옮긴다(settle/cover.js). cells = [{ d, room }]
  function home(cells, file) {
    const c = (cells || []).filter(x => of(x.room)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : parseInt(String(a.room).replace(/[^0-9]/g, ""), 10) - parseInt(String(b.room).replace(/[^0-9]/g, ""), 10)));
    return c.length ? of(c[0].room) : file === "main" || file === "annex" ? file : "";
  }
  const keep = (b, x) => cur === "all" || (b || "none") === cur;   // 동 모름(none)은 전체에만 — 동 화면은 따로 한 줄

  // 기타 결제 날짜별 { all, main, annex, none } (원). pick(d) = 날짜를 넣을지
  function misc(parts, pick) {
    const O = { all: {}, main: {}, annex: {}, none: {} }, add = (b, d, a) => { O[b][d] = (O[b][d] || 0) + a; };
    (parts || []).forEach(p => {
      if (p.bld === "main") (p.payload.misc || []).forEach(m => { const d = String(m[0]).slice(0, 10), a = Number(m[1]) || 0; if (a && (!pick || pick(d))) add("all", d, a); });
      const days = p.payload.book && p.payload.book.days;
      if (days && (p.bld === "main" || p.bld === "annex")) Object.keys(days).forEach(d => { const a = Number(days[d] && days[d].misc) || 0; if (a && (!pick || pick(d))) add(p.bld, d, a); });
    });
    Object.keys(O.all).forEach(d => { const z = O.all[d] - (O.main[d] || 0) - (O.annex[d] || 0); if (Math.abs(z) >= 1) O.none[d] = z; });
    // 장부 칸만 있고 전체(본관 misc)가 없는 날은 동별 값을 쓰지 않는다(전체와 어긋나지 않게)
    ["main", "annex"].forEach(b => Object.keys(O[b]).forEach(d => { if (!O.all[d]) delete O[b][d]; }));
    return O;
  }
  // 예약표 자체 점검 결과 r(SettleSelfCheck.check)을 그 동만으로 — ② 같은 예약 두 방은 방 하나라도 그 동이면 넣음
  function pickSelf(r, b) {
    if (!r || !b || b === "all") return r;
    const items = r.items.filter(x => (x.rooms || [x.room]).some(rm => of(rm) === b));
    const count = { amt: 0, dup: 0, info: 0 }; items.forEach(x => { count[x.kind]++; });
    const fb = (r.flagBy || {})[b] || { amt: 0, dup: 0 };
    return Object.assign({}, r, { items, count, flagAmt: fb.amt + fb.dup, flagBy: { main: b === "main" ? fb : { amt: 0, dup: 0 }, annex: b === "annex" ? fb : { amt: 0, dup: 0 } }, nights: (r.nightsBy && r.nightsBy[b]) != null ? r.nightsBy[b] : r.nights });
  }
  G.SettleBld = { get: () => cur, set, mount, note, of, home, keep, label: b => L[b] || "", misc, pickSelf };
})(typeof window !== "undefined" ? window : globalThis);
