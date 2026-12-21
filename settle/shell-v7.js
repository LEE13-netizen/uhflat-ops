// [web] 2026-12-22 대표 결정 433 · 434 = 가(정산 v7 시안 #731, docs/정산화면-v7-시안.md): 정산 4화면 공통 머리줄 · 왼쪽 메뉴 줄
//   433: 머리줄 = 「정산」 + 붙은 단추 [DB 명단 | 청소 정산 | 일일 정산 | 월 정산] — 볼 수 있는 화면만(SettleStore.CAN 한 곳, 0036 · 0043 그대로)
//   434: PC(1100px 이상)는 커맨드 센터와 같은 왼쪽 메뉴 줄(커맨드 센터 · 운영판 · 보관함 + 지금 자리 「정산」)
//   모양만: 계산 · 저장 · 권한 그대로. 메뉴 줄 단추는 OPS 첫 화면이 열 메뉴를 한 번만 기억(opsFrameUi:tab — js/app.js 시작 때 읽고 지움)하고 OPS로 간다
(function (G) {
  "use strict";
  const D = G.document; if (!D) return;
  const TABS = [["db", "db.html", "DB 명단"], ["clean", "clean.html", "청소 · 세탁 정산"], ["daily", "./", "일일 정산"], ["month", "month.html", "월 정산"]];
  const SV = (p, w) => `<svg viewBox="0 0 24 24" width="${w || 18}" height="${w || 18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const ICO = {
    center: SV('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12 18 6"/><circle cx="12" cy="12" r=".6"/>'),
    board: SV('<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 10h17M10 10v10M15 4v6"/>'),
    rooms: SV('<rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>'),
    settle: SV('<path d="M6 3.5h12v17H6z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>')
  };
  const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const go = tab => { try { if (tab) G.localStorage.setItem("opsFrameUi:tab", tab); } catch (e) {} G.location.href = "../"; };
  function paint(me) {
    const menu = G.SETTLE_MENU, can = (G.SettleStore && G.SettleStore.CAN) || {};
    const top = D.querySelector("header .top"); if (!top || top.dataset.sv7) return;
    top.dataset.sv7 = "1"; D.body.classList.add("sv7");
    const back = top.querySelector("a.back"); if (back) { back.innerHTML = "← 커맨드 센터"; back.addEventListener("click", e => { e.preventDefault(); go("center"); }); }
    const h1 = top.querySelector("h1"), cur = (h1 && h1.textContent.trim()) || (TABS.find(t => t[0] === menu) || [])[2] || "";   // 화면 원래 제목(예: 청소 · 세탁 정산)을 h1 안에 그대로 둔다(읽는 프로그램 · 시험)
    if (h1) h1.innerHTML = `${ICO.settle}<span>정산</span><span class="sv7-sr"> · ${esc(cur)}</span>`;
    const shown = TABS.filter(t => t[0] === menu || (me && can[t[0]] && can[t[0]](me)));
    if (shown.length > 1 && h1) {
      const nav = D.createElement("nav"); nav.className = "sv7-tabs"; nav.setAttribute("aria-label", "정산 화면");
      nav.innerHTML = shown.map(t => `<a href="${t[1]}"${t[0] === menu ? ' aria-current="page"' : ""}>${esc(t[2])}</a>`).join("");
      h1.insertAdjacentElement("afterend", nav);
    }
    // 434: PC 왼쪽 메뉴 줄(휴대폰 · 좁은 화면은 CSS가 숨김)
    const rl = D.createElement("nav"); rl.className = "sv7-rail"; rl.setAttribute("aria-label", "메인 메뉴");
    const it = (k, n) => `<button type="button" class="sv7-rit" data-go="${k}">${ICO[k]}<span>${n}</span></button>`;
    rl.innerHTML = `<button type="button" class="sv7-lg" data-go="center" aria-label="홈(커맨드 센터)으로"><b>UHC</b><small>OPERATION</small></button>`
      + it("center", "커맨드 센터") + it("board", "운영판") + it("rooms", "보관함")
      + `<span class="sv7-rit on" aria-current="page">${ICO.settle}<span>정산</span></span>`
      + `<span class="sv7-sp"></span>` + (me && me.name ? `<div class="sv7-me"><span class="av" aria-hidden="true">${esc(String(me.name).slice(0, 1))}</span><span>${esc(me.name)}</span></div>` : "");
    rl.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); });
    D.body.insertBefore(rl, D.body.firstChild);
  }
  function start() {
    const S = G.SettleStore;
    if (!S || !S.ready) { paint(null); return; }
    S.ready().then(st => paint(st && st.mode !== "nologin" ? st.me : null), () => paint(null));
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
