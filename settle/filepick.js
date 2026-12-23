/* 같은 예약이 두 파일에 다르게 들어 있을 때(재검수 ③ C3, Ops 11기) — 엔진은 내용이 똑같은 줄만 한 번으로 치고, 금액 · 날짜 · 취소가 다르면 둘 다 더한다(90,000 + 옛 파일 100,000 = 190,000).
   엔진에 넣기 전에 「어느 파일이 최신인지」를 사람이 고르게 한다. 시스템이 정하지 않는다. 같은 파일 안의 여러 줄(부분 환불 · 여러 방)은 보지 않는다.
   마이너스 줄(환불)은 다른 파일에 있어도 더하는 내역이라 비교에서 빼고 그대로 둔다. */
(function (G) {
  "use strict";
  const last4 = s => String(s || "").replace(/[^0-9A-Za-z]/g, "").slice(-4), won = v => (v === null || v === undefined ? "금액 없음" : Math.round(v).toLocaleString("ko-KR") + "원");
  const sig = r => [r.checkin, r.checkout, r.amount, r.cancelled ? 1 : 0].join("|"), minus = r => typeof r.amount === "number" && r.amount < 0;
  const cut = (e, drop) => { e.rows = e.rows.filter(r => !drop.has(r));
    ["byResNo", "byResNoFull", "byResNoSegment"].forEach(b => Object.keys(e[b] || {}).forEach(x => { if (e[b][x].some(r => drop.has(r))) { e[b][x] = e[b][x].filter(r => !drop.has(r)); if (!e[b][x].length) delete e[b][x]; } })); };
  // E = 엔진(플랫폼 파일을 모두 넣은 뒤), files = 플랫폼 파일 정보(엔진에 넣은 순서), picks = { 파일 묶음 열쇠: 고른 파일 지문 }
  //   → null(다른 예약 없음) | { ask: { set, n, files:[{ sha256, name, at, from, to }], list } } | { picked:[{ name, n }], sign }
  //   N2(재검수 ③ 2차): 같은 플랫폼 · 겹치는 기간인데 한쪽 파일에만 있는 예약도 묻는다(새 파일에서 취소로 빠진 예약이 옛 파일 값으로 맞는 것을 막음). 기간이 안 겹치면 묻지 않음
  function apply(E, files, picks) {
    const en = E.state().platformFilesData, by = new Map(), keyOf = (e, r) => e.channelType + "|" + E.normKey(r.resNoFull || r.resNo);
    en.forEach((e, i) => (e.rows || []).forEach(r => { if (minus(r)) return; const k = keyOf(e, r), m = by.get(k) || new Map(); by.set(k, m); if (!m.has(i)) m.set(i, []); m.get(i).push(r); }));
    const sets = new Map();
    by.forEach((m, k) => { if (m.size < 2 || new Set([...m.values()].map(a => a.map(sig).sort().join(";"))).size < 2 || [...m.values()].every(a => a.every(r => r.cancelled))) return;
      const s = [...m.keys()].map(i => files[i].sha256).sort().join("+"); if (!sets.has(s)) sets.set(s, []); sets.get(s).push([k, m]); });
    const neg = new Map();   // 환불(마이너스) 줄이 두 파일에 다르게 있음 — 둘 다 빼면 환불이 두 번(N7)
    en.forEach((e, i) => (e.rows || []).forEach(r => { if (!minus(r)) return; const k = keyOf(e, r), m = neg.get(k) || new Map(); neg.set(k, m); if (!m.has(i)) m.set(i, []); m.get(i).push(r); }));
    neg.forEach((m, k) => { if (m.size < 2 || new Set([...m.values()].map(a => a.map(sig).sort().join(";"))).size < 2) return; const s = [...m.keys()].map(i => files[i].sha256).sort().join("+"); if (!sets.has(s)) sets.set(s, []); sets.get(s).push([k, m]); });
    // 한쪽에만 있는 예약: 기간이 겹치는 같은 플랫폼 파일 둘씩
    const only = new Map(), side = [], rg = en.map(e => { const d = (e.rows || []).map(r => r.checkin).filter(Boolean).sort(); return d.length ? [d[0], d[d.length - 1]] : null; }), bldOf = e => { const b = new Set((e.rows || []).map(r => r.bld || "")); return b.size === 1 ? [...b][0] : ""; };
    for (let i = 0; i < en.length; i++) for (let j = i + 1; j < en.length; j++) { if (en[i].channelType !== en[j].channelType || !rg[i] && !rg[j]) continue;
      const e0 = !rg[i] || !rg[j];   // F1: 한쪽이 0줄이면 그 기간 예약이 모두 취소된 새 파일일 수 있음
      if (!e0 && (rg[i][1] < rg[j][0] || rg[j][1] < rg[i][0])) continue;
      const bi = bldOf(en[i]), bj = bldOf(en[j]); if (bi && bj && bi !== bj) continue;   // 본관 · 신관을 따로 받은 파일
      // F2(Ops 11기): 두 파일이 함께 덮는 날짜 안에서 다를 때만 묻는다(하루 파일 + 한 달 파일은 그 하루가 같으면 묻지 않음). 다만 짧은 파일이 긴 파일 안에 들고 예약이 절반 넘게 같으면
      //   같은 기간을 다시 받은 것으로 보고 첫날 · 끝날에서 빠진 예약도 묻는다. 그 밖에 한쪽에만 있는 예약은 막지 않고 알림(side)
      const nOf = x => [...by.values()].filter(m => m.has(x)).length, both = [...by.values()].filter(m => m.has(i) && m.has(j)).length;
      const inside = (a, b) => rg[a][0] >= rg[b][0] && rg[a][1] <= rg[b][1] && both * 2 >= nOf(b), wrap = !e0 && (rg[i][0] >= rg[j][0] && rg[i][1] <= rg[j][1] || rg[j][0] >= rg[i][0] && rg[j][1] <= rg[i][1]), L = [];
      by.forEach((m, k) => { const a = m.has(i), b = m.has(j); if (a === b) return; const w = a ? i : j, o = a ? j : i, rs = m.get(w); if (neg.has(k) && neg.get(k).has(o)) return;   // 다른 파일에는 환불 줄로 있음
         if (rs.every(r => r.cancelled || !r.checkin)) return; if (!e0 && !rs.some(r => r.checkin >= rg[o][0] && r.checkin <= rg[o][1]) && !inside(o, w)) { if (wrap) side.push({ n: 1, ch: en[w].channelType }); return; } L.push([k, m]); });
      if (L.length) { const s = [files[i].sha256, files[j].sha256].sort().join("+"); only.set(s, { i, j, L }); } }
    if (!sets.size && !only.size) return side.length ? { picked: [{ side: true, n: side.length, ch: side[0].ch }], sign: "" } : null;
    const P = picks || {}, picked = [], sign = [];
    for (const [s, L] of sets) { const ids = [...L[0][1].keys()], win = ids.find(i => files[i].sha256 === P[s]);
      if (win === undefined) return { ask: { set: s, n: L.length, ch: en[ids[0]].channelType, files: ids.map(i => { const d = en[i].rows.map(r => r.checkin).filter(Boolean).sort(); return { sha256: files[i].sha256, name: files[i].name, at: files[i].at || 0, from: d[0] || "", to: d[d.length - 1] || "" }; }),
        list: L.slice(0, 5).map(([, m]) => ({ r4: last4(m.values().next().value[0].resNoFull), v: ids.map(i => m.get(i).map(r => (r.cancelled ? "취소" : won(r.amount)) + (r.checkin ? " · " + r.checkin.slice(5).replace("-", "/") + "~" + String(r.checkout || "").slice(5).replace("-", "/") : "")).join(" + ")) })) } };
      picked.push({ name: files[win].name, n: L.length }); sign.push(s + ">" + P[s]);
      L.forEach(([k, m]) => ids.forEach(i => { if (i !== win) cut(en[i], new Set(m.get(i))); })); }
    for (const [s, o] of only) { const ids = [o.i, o.j], top = ids.find(i => files[i].sha256 === P[s]), v = P["only:" + s],   // top = 앞에서 최신이라고 고른 파일 — 거기에만 있는 예약은 새 예약이므로 묻지 않음
        win = v === "both" ? -1 : ids.find(i => files[i].sha256 === v);
      const left = o.L.filter(([k, m]) => ids.some(i => m.has(i) && i !== top && m.get(i).some(r => en[i].rows.includes(r)))); if (!left.length) continue;
      if (win === undefined) return { ask: { only: true, set: "only:" + s, n: left.length, ch: en[o.i].channelType, files: ids.map(i => ({ sha256: files[i].sha256, name: files[i].name, at: files[i].at || 0, from: rg[i] ? rg[i][0] : "", to: rg[i] ? rg[i][1] : "", out: left.filter(([, m]) => !m.has(i)).length })),
        list: left.slice(0, 5).map(([, m]) => ({ r4: last4(m.values().next().value[0].resNoFull), v: ids.map(i => (m.has(i) ? m.get(i).map(r => (r.cancelled ? "취소" : won(r.amount)) + (r.checkin ? " · " + r.checkin.slice(5).replace("-", "/") : "")).join(" + ") : "없음")) })) } };
      sign.push("only:" + s + ">" + (win < 0 ? "both" : files[win].sha256));
      if (win < 0) { picked.push({ both: true, n: left.length }); continue; }
      let n = 0; left.forEach(([k, m]) => ids.forEach(i => { if (i === win || !m.has(i)) return; n++; cut(en[i], new Set(m.get(i).concat(neg.has(k) && neg.get(k).get(i) || []))); }));
      if (n) picked.push({ name: files[win].name, gone: true, n }); }
    if (side.length) picked.push({ side: true, n: side.length, ch: side[0].ch });
    return { picked, sign: "pick:" + sign.sort().join(",") };
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const when = t => (t ? new Date(t).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "");
  const html = a => `<div class="note fp"><b>${a.only ? `한쪽 파일에만 있는 ${esc(a.ch)} 예약 ${a.n}건 — 취소되어 빠진 예약인지 확인해 주세요` : `파일 ${a.files.length}개의 내용이 다른 ${esc(a.ch)} 예약 ${a.n}건 — 어느 파일이 최신인지 골라 주세요`}</b><div class="sub">고르기 전에는 계산하지 않습니다. ${a.only ? "최신 파일을 고르면 그 파일에 없는 예약은 취소된 것으로 보고 뺍니다. 두 파일이 서로 다른 예약을 담은 것이면 [둘 다 맞음]을 누르세요." : `고른 파일은 이 ${a.n}건에만 쓰고, 나머지 예약은 모든 파일을 그대로 씁니다.`}</div>`
    + a.files.map((f, i) => `<button type="button" class="btn fp-b" data-pick="${esc(f.sha256)}"><b>${esc(f.name)}</b><span>${f.at ? "파일 시각 " + esc(when(f.at)) + " · " : ""}${f.from ? `체크인 ${esc(f.from)} ~ ${esc(f.to)}` : "예약 0줄"}${a.only ? (f.out ? ` · 이 파일이 최신이면 여기에 없는 ${f.out}건을 뺌` : " · 이 파일이 최신이면 모두 계산") : ""}</span></button>`).join("") + (a.only ? `<button type="button" class="btn fp-b" data-pick="both"><b>둘 다 맞음</b><span>한쪽에만 있는 예약도 모두 계산합니다</span></button>` : "")
    + a.list.map(x => `<div class="lk-r"><b>…${esc(x.r4)}</b> ${x.v.map((v, i) => `${esc(a.files[i].name)}: ${esc(v)}`).join(" / ")}</div>`).join("") + (a.n > a.list.length ? `<div class="lk-r">외 ${a.n - a.list.length}건</div>` : "") + "</div>";
  const note = p => p.picked.map(x => x.side ? `${x.ch} 파일 둘 중 기간이 긴 쪽에만 있는 예약 ${x.n}건(두 파일이 함께 덮는 날짜 밖)도 계산했습니다 — 짧은 파일이 같은 기간을 새로 받은 것이면 취소된 예약인지 확인해 주세요` : x.both ? `한쪽 파일에만 있는 예약 ${x.n}건도 고르신 대로 모두 계산했습니다(바꾸려면 파일을 다시 올려 주세요)` : x.gone ? `최신으로 고르신 「${x.name}」에 없는 예약 ${x.n}건은 취소로 보고 뺐습니다(바꾸려면 파일을 다시 올려 주세요)` : `파일마다 다른 예약 ${x.n}건은 고르신 「${x.name}」 내용으로 계산했습니다(바꾸려면 파일을 다시 올려 주세요)`);
  G.SettleFilePick = { cut, apply, html, note };
})(typeof window !== "undefined" ? window : globalThis);
