/* 「월 정산」 맨 위 월 매출 칸(대표 결정 319 = 가: 월 매출은 월 정산 하나) — 총 매출 · 목표매출(달성률) · OCC · ADR · RevPAR.
   계산은 js/sales.js 한 곳(보관함 정산 마감과 같은 값) · 총 매출은 settle/sheet-mode.js amounts. 판매가능 · 판매완료 · 목표매출은 시트 월 집계표 칸 값 그대로, 못 읽으면 「시트에서 확인」. 저장 없음 */
(function (G) {
  "use strict";
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const won = n => Math.round(n).toLocaleString("ko-KR") + "원", pct = x => (Math.round(x * 1000) / 10).toFixed(1) + "%", NA = "시트에서 확인";
  function html(parts, ym, b, now) {
    const SL = G.OPS.Sales, D = SL.fromSync(parts, ym, now), S = D ? SL.month(D, ym, new Date((now || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10)) : null, K = S ? SL.kpi(S, b) : null;
    if (!K) return `<p class="ms-n w">이 달 예약표 연동 자료가 없습니다</p>`;
    const none = K.gaps.some(g => g == null), off = K.gaps.filter(g => g != null && Math.abs(g) >= 0.5), hid = Math.abs(K.hid) >= 0.5;
    const cmp = none ? ["w", "시트 달성매출 칸을 읽지 못함"] : off.length ? ["x", "시트와 다름 — 아래 까닭"] : ["", `✓ 시트${hid ? " − 숨긴 줄과" : "와"} 차이 0원`];
    const t = (k, v, sub, cls) => `<div class="ms-t"><span class="ms-k">${k}</span><b class="num${v === NA ? " na" : ""}">${v}</b><small class="${cls || ""}">${esc(sub)}</small></div>`, n = x => x.toLocaleString("ko-KR"), bk = K.book;
    const hl = SL.hidLines(S, b).filter(x => x.w || x.has), warn = S.notes.filter(x => x.b && x.lv !== "info" && (b === "all" || x.b === b)), miss = b === "all" && S.blds.length < 2 ? `${SL.BN[S.blds[0]]}만 더한 값입니다 — 다른 동은 이 달 예약표 자료가 없습니다` : "";
    return `<div class="ms-tiles">${t("총 매출", won(K.total), cmp[1], cmp[0])}${t("목표매출", K.target ? won(K.target) : NA, K.target ? "달성률 " + pct(K.rate) : "시트 목표매출 칸이 비어 있거나 못 읽음")}${t("OCC", bk ? pct(K.occ) : NA, bk ? `판매완료 ${n(bk.sold)} ÷ 판매가능 ${n(bk.avail)}` : "판매가능 · 판매완료 칸을 못 읽음")}${t("ADR", bk ? won(K.adr) : NA, "총 매출 ÷ 판매완료")}${t("RevPAR", bk ? won(K.revpar) : NA, "총 매출 ÷ 판매가능")}</div>
      ${miss ? `<p class="ms-n w">${esc(miss)}</p>` : ""}${warn.map(x => `<p class="ms-n ${x.lv === "hot" ? "x" : "w"}">${esc(x.t)}</p>`).join("")}
      ${hl.map(x => `<p class="ms-n ms-hid${x.w ? " w" : ""}"><b>${SL.BN[x.b]}</b> ${esc(x.t)}${x.sub ? " · " + esc(x.sub) : ""}</p>`).join("")}${bk && K.hidNights ? `<p class="ms-n">판매완료 박 수에는 숨긴 줄 ${n(K.hidNights)}박이 들어 있어 ADR이 조금 낮게 나옵니다</p>` : ""}
      <p class="ms-n">판매가능 · 판매완료 · 목표매출 = 시트 월 집계표 칸 값${S.notes.some(x => !x.b && /아직 끝나지 않았습니다/.test(x.t)) ? " · 아직 끝나지 않은 달이라 앞으로 바뀝니다" : ""}</p>`;
  }
  G.SettleMonthSales = { html };
})(typeof window !== "undefined" ? window : globalThis);
