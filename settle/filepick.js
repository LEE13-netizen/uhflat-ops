/* 같은 예약이 두 파일에 다르게 들어 있을 때(재검수 ③ C3, Ops 11기) — 엔진은 내용이 똑같은 줄만 한 번으로 치고, 금액 · 날짜 · 취소가 다르면 둘 다 더한다(90,000 + 옛 파일 100,000 = 190,000).
   엔진에 넣기 전에 「어느 파일이 최신인지」를 사람이 고르게 한다. 시스템이 정하지 않는다. 같은 파일 안의 여러 줄(부분 환불 · 여러 방)은 보지 않는다.
   마이너스 줄(환불)은 다른 파일에 있어도 더하는 내역이라 비교에서 빼고 그대로 둔다. */
(function (G) {
  "use strict";
  const last4 = s => String(s || "").replace(/[^0-9A-Za-z]/g, "").slice(-4), won = v => (v === null || v === undefined ? "금액 없음" : Math.round(v).toLocaleString("ko-KR") + "원");
  const sig = r => [r.checkin, r.checkout, r.amount, r.cancelled ? 1 : 0].join("|"), minus = r => typeof r.amount === "number" && r.amount < 0;
  // E = 엔진(플랫폼 파일을 모두 넣은 뒤), files = 플랫폼 파일 정보(엔진에 넣은 순서), picks = { 파일 묶음 열쇠: 고른 파일 지문 }
  //   → null(다른 예약 없음) | { ask: { set, n, files:[{ sha256, name, at, from, to }], list } } | { picked:[{ name, n }], sign }
  function apply(E, files, picks) {
    const en = E.state().platformFilesData, by = new Map(), keyOf = (e, r) => e.channelType + "|" + E.normKey(r.resNoFull || r.resNo);
    en.forEach((e, i) => (e.rows || []).forEach(r => { if (minus(r)) return; const k = keyOf(e, r), m = by.get(k) || new Map(); by.set(k, m); if (!m.has(i)) m.set(i, []); m.get(i).push(r); }));
    const sets = new Map();
    by.forEach((m, k) => { if (m.size < 2 || new Set([...m.values()].map(a => a.map(sig).sort().join(";"))).size < 2 || [...m.values()].every(a => a.every(r => r.cancelled))) return;
      const s = [...m.keys()].map(i => files[i].sha256).sort().join("+"); if (!sets.has(s)) sets.set(s, []); sets.get(s).push([k, m]); });
    if (!sets.size) return null;
    const P = picks || {}, picked = [], sign = [];
    for (const [s, L] of sets) { const ids = [...L[0][1].keys()], win = ids.find(i => files[i].sha256 === P[s]);
      if (win === undefined) return { ask: { set: s, n: L.length, ch: en[ids[0]].channelType, files: ids.map(i => { const d = en[i].rows.map(r => r.checkin).filter(Boolean).sort(); return { sha256: files[i].sha256, name: files[i].name, at: files[i].at || 0, from: d[0] || "", to: d[d.length - 1] || "" }; }),
        list: L.slice(0, 5).map(([, m]) => ({ r4: last4(m.values().next().value[0].resNoFull), v: ids.map(i => m.get(i).map(r => (r.cancelled ? "취소" : won(r.amount)) + (r.checkin ? " · " + r.checkin.slice(5).replace("-", "/") + "~" + String(r.checkout || "").slice(5).replace("-", "/") : "")).join(" + ")) })) } };
      picked.push({ name: files[win].name, n: L.length }); sign.push(s + ">" + P[s]);
      L.forEach(([k, m]) => ids.forEach(i => { if (i === win) return; const e = en[i], drop = new Set(m.get(i)); e.rows = e.rows.filter(r => !drop.has(r));
        ["byResNo", "byResNoFull", "byResNoSegment"].forEach(b => Object.keys(e[b] || {}).forEach(x => { if (e[b][x].some(r => drop.has(r))) { e[b][x] = e[b][x].filter(r => !drop.has(r)); if (!e[b][x].length) delete e[b][x]; } })); })); }
    return { picked, sign: "pick:" + sign.sort().join(",") };
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const when = t => (t ? new Date(t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "");
  const html = a => `<div class="note fp"><b>파일 ${a.files.length}개의 내용이 다른 ${esc(a.ch)} 예약 ${a.n}건 — 어느 파일이 최신인지 골라 주세요</b><div class="sub">고르기 전에는 계산하지 않습니다. 고른 파일은 이 ${a.n}건에만 쓰고, 나머지 예약은 모든 파일을 그대로 씁니다.</div>`
    + a.files.map((f, i) => `<button type="button" class="btn fp-b" data-pick="${esc(f.sha256)}"><b>${esc(f.name)}</b><span>${f.at ? "파일 시각 " + esc(when(f.at)) + " · " : ""}체크인 ${esc(f.from)} ~ ${esc(f.to)}</span></button>`).join("")
    + a.list.map(x => `<div class="lk-r"><b>…${esc(x.r4)}</b> ${x.v.map((v, i) => `${esc(a.files[i].name)}: ${esc(v)}`).join(" / ")}</div>`).join("") + (a.n > a.list.length ? `<div class="lk-r">외 ${a.n - a.list.length}건</div>` : "") + "</div>";
  const note = p => p.picked.map(x => `파일마다 다른 예약 ${x.n}건은 고르신 「${x.name}」 내용으로 계산했습니다(바꾸려면 파일을 다시 올려 주세요)`);
  G.SettleFilePick = { apply, html, note };
})(typeof window !== "undefined" ? window : globalThis);
