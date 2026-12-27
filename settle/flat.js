/* 정산 플랫한 표(2026-12-24 대표 지시 "월정산 일정산도 플랫하게", Ops 11기 전달 PR 2) — 일일 · 월 · 날짜 펼침이 같은 규칙(원칙 4)
   ① 처음에는 플랫폼 줄만 보이고, 줄을 누르면 그 아래 예약이 펼쳐진다(연 줄은 다시 그려도 그대로).
   ② 「차이」 = 대조한 것끼리만. 파일이 없거나 기간 밖이라 대조하지 못한 금액은 「대조 못 함」 칸으로 따로 — 합은 그대로(예약표 = 대조한 예약표 + 대조 못 함).
   ③ 펼친 예약은 「금액이 다름」 먼저, 「금액은 맞음 · 예약표 표기만 고치기」는 뒤로.
   계산하지 않는다: 엔진 · 장부가 낸 금액을 나누어 보이기만(settle/explain.js 풀이와 같은 줄). */
(function (G) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const N = () => (G.SettleCover && G.SettleCover.NAME) || {};
  const isColor = k => k === N().other;   // 칸 색(예약표)의 플랫폼과 실제 맞춰진 플랫폼이 다른 예약 — 「예약표」는 칸 색대로, 「대조한 예약표 · 차이」는 실제로 맞춘 플랫폼 줄에(진짜 차이와 서로 지우지 않게)
  const isAdj = k => k === N().split || k === N().span || k === N().place || isColor(k);   // 달 · 방으로 나눠 적었지만 합계는 맞는 예약 — 차이가 아니라 「대조한 예약표」를 체크인 날(그 달)에 모아서 견준다
  const isLack = k => k === "대조 못 함" || k === N().miss || k === N().range || k === N().prev || !!k && k === N().edge;

  // 플랫폼 줄의 「대조 못 함」을 떼어 낸다. items = [[까닭, 예약표 − 파일, 파일 금액(있으면)]]. 한 줄에 한 번만
  function split(a, items) {
    if (!a || a.split) return a;
    if (!a.file || a.diff == null) {   // 파일이 없는 줄(현장결제 등): 칸 색만 이 줄이고 다른 플랫폼과 맞춰진 금액은 「대조 못 함」이 아니다
      const m = (items || []).filter(x => isColor(x[0])).reduce((s, x) => s + (Number(x[1]) || 0), 0); a.split = true; if (a.lackS) { a.lackS -= m; a.adj = m; } return a; }
    a.split = true; a.lackS = 0; a.lackP = 0; a.adj = 0;
    (items || []).forEach(([k, v, p]) => { if (isAdj(k)) { a.adj += Number(v) || 0; return; } if (!isLack(k)) return; a.lackP += Number(p) || 0; a.lackS += (Number(v) || 0) + (Number(p) || 0); });
    a.diff -= a.lackS - a.lackP + a.adj;
    return a;
  }
  const cmp = a => (a.file ? a.sheet - (a.lackS || 0) - (a.adj || 0) : 0), plat = a => (a.file ? a.platform - (a.lackP || 0) : 0);
  function sum(list) {
    const s = { n: 0, sheet: 0, lack: 0, lackP: 0, adj: 0, cmp: 0, plat: 0, diff: 0, file: false, non: 0 };
    list.forEach(a => { s.n += a.n_all || 0; s.sheet += a.sheet || 0; s.lack += a.lackS || 0; s.lackP += a.lackP || 0; s.adj += a.adj || 0; if (a.file) { s.file = true; s.cmp += cmp(a); s.plat += plat(a); s.diff += a.diff || 0; } else if (a.state === "nonplat") s.non += a.lackS || 0; });
    return s;
  }

  // ---------- 확인할 예약 묶음 ----------
  const NOTE = /예약번호 고치기|예약 정보 오류|비고 확인|날짜 · 박수 다름/;   // 금액이 같을 때 예약표 글자만 고치면 되는 종류(중복 정산 · 0원 예약 등은 넣지 않음)
  const GN = ["금액이 다르거나 한쪽에만 있음", "금액 차이 없음 · 확인할 것", "금액은 맞음 · 예약표 고칠 것"];
  const kindNo = (kind, gap, tol) => (Math.abs(gap) >= Math.max(1, (tol || 0) + 0.5) ? 0 : NOTE.test(kind) ? 2 : 1);
  // list = 예약들, o = { kind(x) 종류 이름, gap(x) 예약표 − 파일, li(x) 줄, tol } → { html, n: [다름, 확인, 표기] }
  function groups(list, o) {
    const g = [[], [], []]; list.forEach(x => g[o.soft && o.soft(x) ? 2 : kindNo(o.kind(x), o.gap(x), o.tol)].push(x));
    const L = G.SettleLedger;
    const n = g.map(x => x.length); n.none = g[0].filter(x => o.kind(x) === "파일에 없음").length; n.wg = !!o.wg && g[2].some(o.wg); n.only = g[0].filter(x => o.kind(x) === "플랫폼에만 있음").length;
    return { n, html: g.map((x, i) => (x.length ? `<li class="av-grp pl-g pl-g${i}"><span>${i === 2 && x.some(y => o.wg && o.wg(y)) ? (x.every(o.wg) ? "금액은 맞음 · 윙스 고칠 것" : "금액은 맞음 · 예약표 · 윙스 고칠 것") : GN[i]} ${x.length}건</span>${i && Math.abs(x.reduce((s, y) => s + o.gap(y), 0)) < 1 ? "" : `<span class="gn">${esc(L.sign(x.reduce((s, y) => s + o.gap(y), 0)))}</span>`}</li>` + x.map(o.li).join("") : "")).join("") };
  }
  const nText = n => [n[0] - (n.none || 0) - (n.only || 0) > 0 ? "금액 다름 " + (n[0] - (n.none || 0) - (n.only || 0)) : "", n.none ? "파일에 없음 " + n.none : "", n.only ? "파일에만 있음 " + n.only : "", n[1] ? "확인할 것 " + n[1] : "", n[2] ? (n.wg ? "금액은 맞음 " : "예약표 고칠 것 ") + n[2] : ""].filter(Boolean).join(" · ");

  // ---------- 펼치기 · 접기 ----------
  const OPEN = {};   // 자리(key) → { 플랫폼: 열림 }
  const reset = key => { delete OPEN[key]; };
  const isOpen = (key, ch, dflt) => { const o = OPEN[key] || {}; return ch in o ? o[ch] : "*" in o ? o["*"] : !!dflt; };
  const wrap = (subs, ch, open) => subs.replace(/<li /g, `<li data-of="${esc(ch)}"${open ? "" : " hidden"} `);
  const tgl = (key, ch, open, label) => `<button type="button" class="pl-tg" data-tg="${esc(ch)}" data-key="${esc(key)}" aria-expanded="${!!open}">${label}</button>`;
  // 플랫폼 줄이 아닌 묶음(동 모름 등)도 같은 방식 — head(단추) = 머리 <li> 글
  function fold(key, name, n, subs, head) { const op = isOpen(key, name, false); return head(tgl(key, name, op, `<b>${esc(name)}</b> ${n}건`)) + wrap(subs, name, op); }
  function set(ul, key, ch, on) {
    const o = OPEN[key] || (OPEN[key] = {});
    if (ch === "*") { Object.keys(o).forEach(k => delete o[k]); }
    o[ch] = on;
    ul.querySelectorAll(":scope > li[data-of]").forEach(li => { if (ch === "*" || li.dataset.of === ch) li.hidden = !on; });
    ul.querySelectorAll("button[data-tg]").forEach(b => { if (ch === "*" || b.dataset.tg === ch) b.setAttribute("aria-expanded", on); });
    ul.querySelectorAll("button[data-tga]").forEach(b => { if (ch === "*") { b.setAttribute("aria-expanded", on); b.textContent = on ? "모두 접기" : "모두 펼치기"; } });
  }
  // 확인할 예약이 있는 줄만 펼치고 첫 줄로
  function openBad(ul) { let first = null; ul.querySelectorAll(":scope > li").forEach(li => { const b = li.querySelector("button[data-tg]"); if (!b || !li.matches(".pl-bad,.pl-soft,.pl-rest,.pl-lack,.pl-direct,.pl-none")) return; set(ul, b.dataset.key, b.dataset.tg, true); first = first || li; }); if (first) first.scrollIntoView({ block: "center" }); }
  if (G.document) G.document.addEventListener("click", e => {
    const t = e.target, all = t.closest("button[data-tga]"), bad = t.closest("button[data-xpbad]");
    if (bad) { const ul = G.document.getElementById(bad.dataset.xpbad); if (ul) openBad(ul); return; }
    if (all) { set(all.closest("ul"), all.dataset.tga, "*", all.getAttribute("aria-expanded") !== "true"); return; }
    const row = t.closest("ul.pl > li.av-grp"), b = row && row.querySelector("button[data-tg]"); if (!b) return;
    if (t.closest("button,a") && t.closest("button,a") !== b) return;
    set(row.parentNode, b.dataset.key, b.dataset.tg, b.getAttribute("aria-expanded") !== "true");
  });

  // ---------- 올린 파일 한 줄로 접기: 「9개 읽음 · 확인할 것 1개」 — 볼 것이 있는 파일 · 골라야 하는 파일은 늘 보임 ----------
  function files(ul, sumEl) {
    const li = [...ul.children].filter(x => x.querySelector(".n")), bad = li.filter(x => x.classList.contains("bad")), chk = li.filter(x => x.classList.contains("bad") || /^!/.test(x.querySelector(".n").textContent.trim()));
    if (!li.length) { sumEl.innerHTML = ""; return; }
    const rest = li.filter(x => !chk.includes(x) && !x.querySelector("button")); rest.forEach(x => { x.hidden = true; });
    const t = on => `${li.length - bad.length}개 읽음${chk.length ? ` · <b class="warnTxt">확인할 것 ${chk.length}개</b>` : ""}` + (rest.length ? ` <button type="button" class="btn" aria-expanded="${on}">${on ? "접기" : "파일 모두 보기"}</button>` : "");
    const draw = on => { sumEl.innerHTML = t(on); rest.forEach(x => { x.hidden = !on; }); const b = sumEl.querySelector("button"); if (b) b.onclick = () => draw(!on); };
    draw(false);
  }
  // 알림이 여러 개면 한 줄로 접음
  const notes = list => { const h = list.map(n => `<div class="note">${esc(n)}</div>`).join(""); return list.length > 2 ? `<details class="nt"><summary>참고할 것 ${list.length}가지</summary>${h}</details>` : h; };

  // ---------- CSV: 화면의 표 그대로 한 장(손님 정보 없음) ----------
  const num = (k, h, v) => ({ k, h, v, num: true }), R = n => (n == null ? "" : Math.round(n));
  function csvTable(list, unit, label) {
    const s = sum(list), L = G.SettleLedger;
    return { cols: [{ k: "ch", h: "플랫폼", v: a => G.SettleLedger.label(a.ch) }, num("n", unit === "박" ? "박수" : "예약", x => x.n), num("s", "예약표", x => R(x.s)), num("l", "대조 못 함", x => R(x.l)), num("j", "나눠 적음 · 칸 색 다름", x => R(x.j)), num("c", "대조한 예약표", x => R(x.c)), num("p", "플랫폼 파일", x => R(x.p)), num("d", "차이", x => R(x.d)), { k: "st", h: "상태" }],
      rows: list.map(a => ({ ch: a.ch, n: a.n_all, s: a.sheet, l: a.lackS || 0, j: a.adj || 0, c: a.file ? cmp(a) : null, p: a.file ? plat(a) : null, d: a.diff, st: L.stateText(a).replace(/^[✓⚠] /, "") })).concat([{ ch: label || "합계", n: s.n, s: s.sheet, l: s.lack, j: s.adj, c: s.file ? s.cmp : null, p: s.file ? s.plat : null, d: s.file ? s.diff : null, st: "" }]) };
  }
  G.SettleFlat = { isLack, isAdj, isColor, split, cmp, plat, sum, groups, kindNo, nText, reset, isOpen, wrap, tgl, fold, openBad, files, notes, csvTable, num };
})(typeof window !== "undefined" ? window : globalThis);
