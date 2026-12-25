/* 정산 검수 형식 공통 그리기(대표 결정 371 = 가) — 네 화면이 같은 조각을 쓴다(원칙 4). 계산 · 저장은 하지 않는다(그리기만).
   글자는 모두 esc를 거친다. 예약번호는 부르는 쪽이 뒤 4자리로 넘긴다(0028 · 플랫폼 파일 손님 정보 저장 안 함). */
(function (G) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const won = n => (n == null ? "—" : Math.round(n).toLocaleString("ko-KR"));
  const sign = n => (n == null ? "—" : (n > 0 ? "+" : "") + Math.round(n).toLocaleString("ko-KR"));   // 화면 기존 표기(signWon)와 같은 글자 — 시험이 원 단위 글자로 대조
  const last4 = s => { const t = String(s || "").replace(/[^A-Za-z0-9]/g, ""); return t ? "…" + t.slice(-4) : "—"; };
  // ① 기준 칸 하나: [이름, 값, 상태(ok | w | h | n)]
  const src = (k, v, s, id) => `<div><span class="av-k">${esc(k)}</span><span class="av-v"${id ? ` id="${id}"` : ""}><span class="av-dot ${s === "ok" ? "" : esc(s || "n")}"></span>${esc(v)}</span></div>`;
  // ② 판정 한 줄: kind = ok | bad | wait
  function verdict(kind, big, sub, amt, amtLabel, fold) {
    const a = amt === undefined ? "" : `<div class="av-amt"><span class="av-k">${esc(amtLabel || "금액 차 합")}</span><b class="${amt ? "neg" : "zero"}" id="tDiff">${amt == null ? "—" : sign(amt) + "원"}</b></div>`;
    return `<div class="av-verdict ${kind}"><span class="vd" aria-hidden="true"></span><div><div class="vb">${kind === "ok" ? "✓ " : ""}${esc(big)}</div>${!sub ? "" : fold && sub.length > 60 ? `<details class="vs vs-f"><summary><span>${esc(sub)}</span></summary></details>` : `<div class="vs">${esc(sub)}</div>`}</div>${a}</div>`;
  }
  // ③ 타일: [{ k, v, u, d, c(good|bad|chk), id }]
  const tiles = list => list.slice(0, 5).map(t => `<div class="av-tile ${t.c || ""}"><span class="av-k">${esc(t.k)}</span><b${t.id ? ` id="${t.id}"` : ""}>${esc(t.v)}${t.u ? `<small>${esc(t.u)}</small>` : ""}</b><span class="d">${esc(t.d || "")}</span></div>`).join("");
  // ④ 묶음 머리(li가 아닌 줄 — 목록 줄 수 = 불일치 수 그대로)
  const grp = (name, n, amt) => `<li class="av-grp" aria-hidden="false"><span>${esc(name)}</span><span>${n}건</span><span class="gn">${amt ? sign(amt) + "원" : ""}</span></li>`;
  // ⑤ 근거 표: head = [칸, A, B, 차이], rows = [[칸, a, b, 차이(빈 글자면 같음)]]
  function evidence(head, rows, srcLine) {
    return `<div class="av-ev"><div class="scroll"><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((x, i) => `<td class="${i === 3 && x ? "dif" : ""}">${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${srcLine ? `<div class="src">출처: ${esc(srcLine)}</div>` : ""}</div>`;
  }
  // 묶기: items에 kind(묶음 이름)가 있고 order 순서로. 같은 묶음 안은 날짜 → 방 → 뒤 4자리(파일 올린 순서와 상관없이 같은 순서 — 원칙 6)
  function groupBy(items, order, keyOf) {
    const m = new Map(); order.forEach(o => m.set(o, []));
    items.forEach(it => { const k = keyOf(it); if (!m.has(k)) m.set(k, []); m.get(k).push(it); });
    const cmp = (a, b) => String(a.sortKey || "").localeCompare(String(b.sortKey || ""));
    return [...m.entries()].filter(([, v]) => v.length).map(([k, v]) => [k, v.sort(cmp)]);
  }
  G.SettleAudit = { esc, won, sign, last4, src, verdict, tiles, grp, evidence, groupBy };
})(typeof window !== "undefined" ? window : globalThis);
