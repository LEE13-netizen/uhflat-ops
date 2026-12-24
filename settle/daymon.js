/* 일일 합계 ↔ 월 합계 다른 이유 한 줄(2026-12-22 대표 결정 462 = 가, Ops 11기 전달)
   일일 정산 = 체크인 날에 예약 전체 금액(그 달 체크인 예약의 모든 밤), 월 정산 = 그 달 밤(투숙일)만.
   차이(일일 합 − 월 합) = 이 달 체크인 · 다음 달로 넘어간 밤(+) − 앞 달 체크인 · 이 달 밤(−). 그래도 남는 것은 「설명 안 됨 n원」(숨기지 않음).
   계산은 더하기만: 일일 합 = SettleLedger.sheetByCheckin(일일 화면과 같은 함수), 월 합 = SettleSheet.amounts(월 화면 표와 같은 값). */
(function (G) {
  "use strict";
  const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("ko-KR") + "원";
  const won = n => Math.round(n).toLocaleString("ko-KR") + "원";
  const mEnd = ym => ym + "-" + String(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()).padStart(2, "0");
  // parts = 연동 묶음, ym = 'YYYY-MM', bld = all | main | annex, monthTotal = SettleSheet.amounts(...).total, chKey = 플랫폼 이름 맞추기
  function explain(parts, ym, bld, monthTotal, chKey) {
    const L = G.SettleLedger; if (!L || !parts) return null;
    const from = ym + "-01", to = mEnd(ym), B = bld && bld !== "all" ? bld : null;
    const byD = L.sheetByCheckin(parts, from, to, chKey, bld);
    let day = 0; Object.values(byD).forEach(o => Object.values(o).forEach(e => { day += e.sheet || 0; }));
    // 예약 묶음(sheetByCheckin과 같은 열쇠) — 달 경계를 넘는 밤만 센다
    const g = new Map();
    (parts || []).forEach(p => (B && p.bld !== B ? [] : p.payload.nights || []).forEach(n => {
      if (n[2] !== "sold") return;
      const ad = String(n[6] || n[0]).slice(0, 10), d = String(n[0]).slice(0, 10), key = (n[8] ? "t" + n[8] : "r" + n[1] + "|" + ad) + "|" + ad;
      const e = g.get(key) || { ad, out: 0, inn: 0 }; const a = Number(n[3]) || 0;
      if (ad >= from && ad <= to && d > to) e.out += a;        // 이 달 체크인 · 다음 달 밤 → 일일에만
      if (ad < from && d >= from && d <= to) e.inn += a;       // 앞 달 체크인 · 이 달 밤 → 월에만
      g.set(key, e);
    }));
    let outN = 0, outA = 0, inN = 0, inA = 0;
    g.forEach(e => { if (e.out) { outN++; outA += e.out; } if (e.inn) { inN++; inA += e.inn; } });
    const hid = G.SettleSheet && G.SettleSheet.amounts ? G.SettleSheet.amounts(parts, ym, bld || "all").hid.sold : 0;   // 숨긴 객실 줄(결정 497): 월 합계에서만 뺀다
    const diff = Math.round(day - (monthTotal || 0)), rest = Math.round(diff - (outA - inA) - hid);
    return { day: Math.round(day), month: Math.round(monthTotal || 0), diff, outN, outA: Math.round(outA), inN, inA: Math.round(inA), hid: Math.round(hid), rest };
  }
  function line(X) {
    if (!X) return "";
    const segs = [];
    if (X.outN) segs.push(`이 달 체크인 · 다음 달로 넘어간 밤 ${X.outN}건 ${sign(X.outA)}`);
    if (X.inN) segs.push(`앞 달 체크인 · 이 달 밤 ${X.inN}건 ${sign(-X.inA)}`);
    if (X.hid) segs.push(`월 합계에서 뺀 숨긴 객실 줄 ${sign(X.hid)}`);
    if (X.rest) segs.push(`<b class="xp-rest">설명 안 됨 ${sign(X.rest)}</b>`);
    return `일일 합계(이 달 체크인 · 예약 전체) ${won(X.day)} − 월 합계(이 달 밤) ${won(X.month)} = ${sign(X.diff)}` + (X.diff || X.rest ? " = " + (segs.join(" + ") || "—") : " — 같음");
  }
  G.SettleDayMon = { explain, line };
})(typeof window !== "undefined" ? window : globalThis);
