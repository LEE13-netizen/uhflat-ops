/* 정산 차이 풀이 한 줄(2026-12-22 대표 지시 C, Ops 11기 전달) — 플랫폼 줄에 차이가 있으면 그 아래 첫 줄에
   "차이 n원 = 금액 다름 a건 x원 + 플랫폼에만 있음 b건 y원 + … (+ 설명 안 됨 z원)". 합이 그 줄 차이와 맞는다.
   계산하지 않는다: 줄 차이(a.diff = 예약표 − 플랫폼 파일)와 엔진이 낸 확인 줄의 양쪽 금액(예약표 − 파일)을 묶어 더하기만.
   엔진이 줄로 설명하지 못한 나머지(허용차 안 작은 차이 · 대조 안 한 줄 등)는 숨기지 않고 「설명 안 됨」. */
(function (G) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("ko-KR") + "원";
  // a = 플랫폼 줄(SettleLedger.rows), items = [[이유 이름, 그 예약의 (예약표 − 파일) 금액]] — 그 플랫폼 · 그 화면 범위의 확인 줄
  function parts(a, items) {
    if (!a || !a.file || a.diff == null) return null;
    const by = new Map();
    (items || []).forEach(([k, v]) => { if (a.split && (G.SettleFlat.isLack(k) || G.SettleFlat.isAdj(k))) return; const e = by.get(k) || { k, n: 0, v: 0 }; e.n++; e.v += Number(v) || 0; by.set(k, e); });
    const list = [...by.values()].filter(e => e.n), sum = list.reduce((s, e) => s + e.v, 0), rest = Math.round(a.diff - sum);
    // 까닭마다 원으로 보이면 1원이 어긋나 보일 수 있다 → 그 끝수는 소수점 까닭이 맡는다(보이는 조각의 합 = 보이는 차이). 「설명 안 됨」은 반올림하기 전 값으로 정한다
    const FR = ((G.SettleCover && G.SettleCover.NAME) || {}).frac || "원 아래 소수점", D = Math.round(a.diff), shown = list.filter(e => e.k !== FR), fr = list.find(e => e.k === FR), v = D - rest - shown.reduce((s, e) => s + Math.round(e.v), 0);
    if (!D && !rest) return null;   // 차이 0원이고 까닭의 합도 0 — 보일 것 없음. 까닭의 합만 어긋나면(다른 예약끼리 우연히 0) 숨기지 않는다
    return { diff: D, list: v ? shown.concat({ k: FR, n: fr ? fr.n : 0, v }) : shown, rest };
  }
  // 엔진이 맞다고 했지만 풀이가 안 되는 차이가 남은 줄은 「맞음」이라고 하지 않는다(C12)
  function mark(a, items) { if (G.SettleFlat) G.SettleFlat.split(a, items); if (a.state === "ok" || a.state === "lack") { const P = parts(a, items); if (P && P.rest) a.state = "rest"; } return a; }
  function line(a, items) {
    const P = parts(a, items), K = lackLine(a, items); if (!P) return K;
    const segs = P.list.map(e => `${esc(e.k)}${e.n ? ` ${e.n}건` : ""} ${sign(e.v)}`).concat(P.rest ? [`<b class="xp-rest">설명 안 됨 ${sign(P.rest)}</b>`] : []);
    return `<li class="pl-xp"><span>차이 ${sign(P.diff) || "0원"} = ${segs.join(" + ") || "—"}</span>${P.rest ? `<span class="sub">설명 안 됨 — 아래 예약의 근거와 플랫폼 파일을 확인하세요</span>` : ""}</li>` + K;
  }
  // 「대조 못 함」 칸의 까닭(차이에는 들어 있지 않음)
  function lackLine(a, items) {
    if (!a.split || !(items || []).length) return "";
    const seg = (is, t) => { const by = new Map(); items.forEach(([k, v]) => { if (!is(k)) return; const e = by.get(k) || { n: 0, v: 0 }; e.n++; e.v += Number(v) || 0; by.set(k, e); });
    return by.size ? `<li class="pl-xp"><span class="sub">${t}: ${[...by].map(([k, e]) => `${esc(k)} ${e.n}건 ${sign(e.v)}`).join(" + ")}</span></li>` : ""; };
    return seg(G.SettleFlat.isColor, "예약표 칸 색과 실제 플랫폼이 다름 — 대조는 실제 플랫폼 줄에서") + seg(k => k === ((G.SettleCover || {}).NAME || {}).place, "두 동에 걸치거나 날짜를 나눠 적은 예약을 한곳에 모아 견줌 — 실제 차이는 아래 예약 줄에") + seg(k => G.SettleFlat.isAdj(k) && !G.SettleFlat.isColor(k) && k !== ((G.SettleCover || {}).NAME || {}).place, "나눠 적은 예약을 체크인 날(그 달)에 모아 견줌 — 실제 차이 0") + seg(G.SettleFlat.isLack, "대조 못 함(차이에 넣지 않음)");
  }
  // 대조하지 못한 예약을 하나씩(접힘). L = [{ d, room, l4, sheet, plat, why }] (금액 null = 그쪽에 없음), head = 앞말
  function lackLi(L, head) {
    if (!L.length) return "";
    const won = n => (n == null ? "—" : Math.round(n).toLocaleString("ko-KR") + "원");
    return `<li class="pl-xp"><details class="lk"><summary>${esc(head)}</summary>${L.map(x => `<div class="lk-r"><b>${esc(x.d ? x.d.slice(5).replace("-", "/") : "—")} · ${esc(x.room || "—")}</b>${x.l4 ? " " + esc(x.l4) : ""} · 예약표 ${won(x.sheet)} ↔ 파일 ${won(x.plat)}<span class="sub">${esc(x.why)}</span></div>`).join("")}</details></li>`;
  }
  const missLi = (M) => lackLi(M.map(x => ({ d: x.d, room: G.SettleLedger.roomTxt(x.room) + (x.n > 1 ? ` 외 ${x.n - 1}실` : ""), sheet: x.amt, plat: null, why: x.why })), `예약표에 있는데 대조 못 함 ${M.length}건 · ${Math.round(M.reduce((a, x) => a + x.amt, 0)).toLocaleString("ko-KR")}원`);
  // 숙박이 예약표 자료 없는 달에 걸친 예약(settle/judge.js edge)
  const edgeLi = L => lackLi(L.map(x => ({ d: x.d, room: x.roomText, l4: x.l4 ? "…" + x.l4 : "", sheet: x.sheet, plat: x.plat, why: x.why })), L.length ? `대조 못 함 ${L.length}건(${[...new Set(L.map(x => x.m))].join(" · ")} 예약표 자료 없음)` : "");
  G.SettleExplain = { edgeLi, mark, lackLi, missLi, parts, line, sign };
})(typeof window !== "undefined" ? window : globalThis);
