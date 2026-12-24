/* (2026-12-24 결정 496 = 가: 월 정산 일자별 표 · 월 합계도 일일 정산처럼 금액이 적힌 날짜 기준. 이 줄은 하루씩 나눈 합계와의 차이) 일일 합계 ↔ 월 합계 다른 이유 한 줄(2026-12-22 대표 결정 462 = 가, Ops 11기 전달)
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
    const diff = Math.round(day - (monthTotal || 0)), rest = Math.round(day - (monthTotal || 0) - (outA - inA) - hid);
    return { day: Math.round(day), month: Math.round(monthTotal || 0), diff, outN, outA: Math.round(outA), inN, inA: Math.round(inA), hid: Math.round(hid), rest };
  }
  function line(X) {
    if (!X) return "";
    const segs = [];
    if (X.outN) segs.push(`이 달 체크인 · 다음 달로 넘어간 밤 ${X.outN}건 ${sign(X.outA)}`);
    if (X.inN) segs.push(`앞 달 체크인 · 이 달 밤 ${X.inN}건 ${sign(-X.inA)}`);
    if (X.hid) segs.push(`월 합계에서 뺀 숨긴 객실 줄 ${sign(X.hid)}`);
    if (X.rest) segs.push(`<b class="xp-rest">설명 안 됨 ${sign(X.rest)}</b>`);
    return `월 합계(금액이 적힌 날짜, 일일 정산과 같음) ${won(X.day)} − 하루씩 나눈 합계(이 달 밤) ${won(X.month)} = ${sign(X.diff)}` + (X.diff || X.rest ? " = " + (segs.join(" + ") || "—") : " — 같음");
  }
  // 월 화면의 두 차이가 왜 다른지(2026-12-24 Ops 11기): 일자별 표 = 체크인 날에 예약 전체, 플랫폼 표 = 이 달 밤만. 예약마다 (일일 차이 − 월 차이)를 모은다
  //   o = { day: 일일 결과, mon: 월 결과, ym, bld, chKey, files: 파일 있는 플랫폼, dayDiff, monDiff } → { day, mon, gap, crossN, crossV, basN, basV, rest }
  function diffs(o) {
    const F = new Set(o.files || []), inB = p => !o.bld || o.bld === "all" || p.bld === o.bld, l4 = x => String(x || "").replace(/[^A-Za-z0-9]/g, "").slice(-4), v = p => (p.sheet || 0) - (p.plat || 0), z = n => Math.abs(n) < 0.005, m1 = o.ym + "-01";
    const D = o.day.problems.filter(p => p.date.slice(0, 7) === o.ym && inB(p) && F.has(p.chKey || p.channel)).map(p => ({ d: p.date, room: p.roomText, l4: l4(p.resNo), v: (p.sheetAmount || 0) - (p.platformAmount || 0), end: p.date }));
    const M = o.mon.problems.filter(p => p.status !== "DAY" && inB(p) && F.has(o.chKey(p.ch || "")) && !z(v(p))).map(p => ({ d: p.checkin, room: String(p.rooms || "").split("·").map(x => (Number(x) >= 3000 ? "신관 " + +String(x).slice(1) : x)).join(" · "), l4: l4(p.resNo), v: v(p), x: !!p.boundary || (p.checkin || m1) < m1 }));
    let crossN = 0, crossV = 0, basN = 0, basV = 0, frac = 0; const used = new Set(), J = G.SettleJudge;
    M.forEach(m => { let s = 0; D.forEach((d, i) => { if (!used.has(i) && J.same(m, d)) { used.add(i); s += d.v; } }); const g = s - m.v; if (Math.abs(g) < 1) { frac += g; return; } if (m.x) { crossN++; crossV += g; } else { basN++; basV += g; } });
    D.forEach((d, i) => { if (used.has(i)) return; if (Math.abs(d.v) < 1) { frac += d.v; return; } basN++; basV += d.v; });
    const N = G.SettleCover.NAME, T = (list, sg) => (list || []).filter(x => (x.k === N.tol || x.k === N.frac) && inB(x) && F.has(x.ch) && (!x.d || x.d.slice(0, 7) === o.ym)).forEach(x => { if (x.k === N.frac) { frac += sg * x.v; return; } crossN++; crossV += sg * x.v; });   // 총액은 같고 나눈 달만 1~2원 · 원 아래 소수점
    T(o.mon.items, -1); T(o.day.items, 1);
    // 「설명 안 됨」은 반올림하기 전 값으로 정하고, 보이는 조각의 끝수는 소수점 까닭이 맡는다(조각의 합 = 보이는 차이)
    const day = Math.round(o.dayDiff || 0), mon = Math.round(o.monDiff || 0), gap = day - mon, rest = Math.round((o.dayDiff || 0) - (o.monDiff || 0) - crossV - basV - frac); crossV = Math.round(crossV); basV = Math.round(basV);
    return { day, mon, gap, crossN, crossV, basN, basV, frac: gap - crossV - basV - rest, rest };
  }
  function diffLine(X) {
    const s = []; if (X.crossN) s.push(`달을 넘기는 예약 ${X.crossN}건 ${sign(X.crossV)}`); if (X.basN && X.basV) s.push(`일일 · 월 대조 기준이 다른 예약 ${X.basN}건 ${sign(X.basV)}`); if (X.frac) s.push(`${G.SettleCover.NAME.frac} ${sign(X.frac)}`); if (X.rest) s.push(`<b class="xp-rest">설명 안 됨 ${sign(X.rest)}</b>`);
    return `차이가 두 가지인 이유: 일자별 표(체크인 날에 예약 전체) ${sign(X.day) || "0원"} − 플랫폼 표(이 달 밤만) ${sign(X.mon) || "0원"} = ${sign(X.gap)} = ${s.join(" + ") || "—"}`;
  }
  G.SettleDayMon = { explain, line, diffs, diffLine };
})(typeof window !== "undefined" ? window : globalThis);
