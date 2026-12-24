/* 「월 정산」 맨 위 월 매출 칸(대표 결정 319 = 가: 월 매출은 월 정산 하나) — 총 매출 · 목표매출(달성률) · OCC · ADR · RevPAR.
   계산은 js/sales.js 한 곳(보관함 정산 마감과 같은 값) · 총 매출은 settle/sheet-mode.js amounts. 판매가능 · 판매완료 · 목표매출은 시트 월 집계표 칸 값 그대로, 못 읽으면 「시트에서 확인」. 저장 없음 */
(function (G) {
  "use strict";
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const won = n => Math.round(n).toLocaleString("ko-KR") + "원", pct = x => (Math.round(x * 1000) / 10).toFixed(1) + "%", NA = "시트에서 확인";
  const today = now => new Date((now || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10);
  const sumOf = (parts, ym, now) => { const D = G.OPS.Sales.fromSync(parts, ym, now); return D ? G.OPS.Sales.month(D, ym, today(now)) : null; };
  // 접힌 한 줄: 지난달 대비 · 플랫폼별 비중(보관함에 있던 것). 지난달 대비는 끝난 달끼리 · 같은 동끼리만. prev = 지난달 묶음(null = 읽는 중, [] = 없음)
  function more(S, K, ym, b, prev, open, now) {
    const SL = G.OPS.Sales, pm = G.SettleSheet.ymAdd(ym, -1), P = prev && prev.length ? sumOf(prev, pm, now) : null, PK = P ? SL.kpi(P, b) : null, n = +pm.slice(5, 7);
    const d = today(now).slice(0, 7) <= ym ? "아직 끝나지 않은 달이라 비교하지 않습니다" : prev === null ? "지난달 자료를 읽는 중입니다…" : !PK || !PK.total || PK.blds.join() !== K.blds.join() ? "지난달 자료 없음"
      : (x => `${x >= 0 ? "▲" : "▼"} ${Math.abs(x * 100).toFixed(1)}% ${x >= 0 ? "늘었습니다" : "줄었습니다"} (${n}월 ${won(PK.total)})`)((K.total - PK.total) / PK.total);
    const amt = x => (b === "all" ? x.tot : x[b]), room = b === "all" ? S.rooms : S.byB[b].rooms, L = S.rows.filter(x => Math.round(amt(x))).sort((x, y) => amt(y) - amt(x));
    return `<details class="ms-more" id="msMore"${open ? " open" : ""}><summary>플랫폼별 비중 · 지난달 대비 보기</summary><p class="ms-n"><b>지난달 대비</b> ${esc(d)}</p>
      <table class="ms-tb"><thead><tr><th>플랫폼</th><th>객실 매출</th><th>비중</th></tr></thead><tbody>${L.map(x => `<tr><td><i class="pl-sw" style="background:${SL.colorOf(x.k) || "var(--muted)"}" aria-hidden="true"></i> ${esc(x.k)}</td><td>${won(amt(x))}</td><td>${room ? pct(amt(x) / room) : "—"}</td></tr>`).join("") || `<tr><td colspan="3">객실 매출이 없습니다</td></tr>`}</tbody></table><p class="ms-n">비중 = 플랫폼 객실 매출 ÷ 객실 매출 합계(기타 결제 제외)</p></details>`;
  }
  function html(parts, ym, b, o) {
    const now = o && o.now, SL = G.OPS.Sales, S = sumOf(parts, ym, now), K = S ? SL.kpi(S, b) : null;
    if (!K) return `<p class="ms-n w">이 달 예약표 연동 자료가 없습니다</p>`;
    const none = K.gaps.some(g => g == null), off = K.gaps.filter(g => g != null && Math.abs(g) >= 0.5), hid = Math.abs(K.hid) >= 0.5;
    const cmp = none ? ["w", "시트 달성매출 칸을 읽지 못함"] : off.length ? ["x", "시트와 다름 — 아래 까닭"] : ["", `✓ 시트${hid ? " − 숨긴 줄과" : "와"} 차이 0원`];
    const t = (k, v, sub, cls) => `<div class="ms-t"><span class="ms-k">${k}</span><b class="num${v === NA ? " na" : ""}">${v}</b><small class="${cls || ""}">${esc(sub)}</small></div>`, n = x => x.toLocaleString("ko-KR"), bk = K.book;
    const hl = SL.hidLines(S, b).filter(x => x.w || x.has), warn = S.notes.filter(x => x.b && x.lv !== "info" && (b === "all" || x.b === b)), miss = b === "all" && S.blds.length < 2 ? `${SL.BN[S.blds[0]]}만 더한 값입니다 — 다른 동은 이 달 예약표 자료가 없습니다` : "";
    return `<div class="ms-tiles">${t("총 매출", won(K.total), cmp[1], cmp[0])}${t("목표매출", K.target ? won(K.target) : NA, K.target ? "달성률 " + pct(K.rate) : "시트 목표매출 칸이 비어 있거나 못 읽음")}${t("OCC", bk ? pct(K.occ) : NA, bk ? `판매완료 ${n(bk.sold)} ÷ 판매가능 ${n(bk.avail)}` : "판매가능 · 판매완료 칸을 못 읽음")}${t("ADR", bk ? won(K.adr) : NA, "총 매출 ÷ 판매완료")}${t("RevPAR", bk ? won(K.revpar) : NA, "총 매출 ÷ 판매가능")}</div>
      ${miss ? `<p class="ms-n w">${esc(miss)}</p>` : ""}${warn.map(x => `<p class="ms-n ${x.lv === "hot" ? "x" : "w"}">${esc(x.t)}</p>`).join("")}
      ${hl.map(x => `<p class="ms-n ms-hid${x.w ? " w" : ""}"><b>${SL.BN[x.b]}</b> ${esc(x.t)}${x.sub ? " · " + esc(x.sub) : ""}</p>`).join("")}${bk && K.hidNights ? `<p class="ms-n">판매완료 박 수에는 숨긴 줄 ${n(K.hidNights)}박이 들어 있어 ADR이 조금 낮게 나옵니다</p>` : ""}
      <p class="ms-n">판매가능 · 판매완료 · 목표매출 = 시트 월 집계표 칸 값${S.notes.some(x => !x.b && /아직 끝나지 않았습니다/.test(x.t)) ? " · 아직 끝나지 않은 달이라 앞으로 바뀝니다" : ""}</p>${more(S, K, ym, b, o && o.prev !== undefined ? o.prev : [], o && o.open, now)}`;
  }
  G.SettleMonthSales = { html };
})(typeof window !== "undefined" ? window : globalThis);
