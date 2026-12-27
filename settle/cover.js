/* 정산 「예약표」 금액 = 파일을 올리기 전 · 뒤 늘 같은 값(재검수 ③ C8 · C12 · C13 · C14, Ops 11기) — 일일(daily.js) · 월(month-calc.js) 같이 씀
   엔진은 예약번호를 읽은 칸만 대조하므로, 엔진 합계로 표를 다시 그리면 번호 없는 칸 · 파일 없는 플랫폼 · 현장결제가 조용히 빠졌다.
   → 표의 「예약표」 칸 · 예약 수 = 예약표 장부(연동 nights, SettleLedger.bookings). 엔진은 플랫폼 파일 금액 · 판정만 맡는다(계산 기준 그대로).
   → 장부에 있는데 대조하지 못한 예약(miss)과, 합계는 맞는데 날짜 · 달로 나뉘어 보이는 차이(items)를 따로 돌려준다 — 차이 풀이 · 상태가 쓴다. */
(function (G) {
  "use strict";
  const N = { split: "나눠 적음(월 경계 · 방 옮김, 합계는 맞음)", tol: "허용차 안 차이", frac: "원 아래 소수점(1박으로 나눈 금액)", other: "칸 색이 다른 예약", span: "달을 넘는 칸(밤으로 나눔)", place: "다른 날짜 · 다른 동 칸에 적힌 몫", miss: "예약표에 있는데 대조 못 함", range: "파일 기간 밖", prev: "지난달부터 묵은 예약(월 정산에서 확인)", edge: "예약표 자료 없는 달에 걸침(확인 못 함)" };
  const EPS = 0.005;   // 이보다 작은 것은 계산 찌꺼기(소수 여섯째 자리 반올림)
  const rooms = x => String(x == null ? "" : x).split(/\s*[·,]\s*/).filter(Boolean).map(r => String(Number(r) || r));
  const day = v => (typeof v === "string" ? v.slice(0, 10) : v && v.toISOString ? v.toISOString().slice(0, 10) : "");
  const num = v => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));

  // 예약표 파일을 올려 돌릴 때도 같은 장부 — 엔진이 읽은 밤 원장(sheetNights)을 연동 묶음과 같은 모양으로(예약번호는 화면 메모리에만)
  function partsOf(E) {
    const s = E.state(), P = {}, at = (d, b) => { const ym = d.slice(0, 7), k = ym + b; return P[k] || (P[k] = { ym, bld: b, payload: { ym, nights: [], misc: [], book: { days: {} } } }); };
    (s.sheetNights || []).forEach(n => at(day(n.d), Number(n.room) >= 3000 ? "annex" : "main").payload.nights.push([day(n.d), n.room, n.k, n.a, n.ch || "", n.no ? 1 : 0, day(n.ad) || "", n.n || 1, n.res ? E.normKey(n.res) : ""]));
    (s.miscFeeRows || []).forEach(m => { const d = day(m.date); if (d) at(d, "main").payload.misc.push([d, m.amount]); });
    const bk = s.sheetBooks || { main: s.sheetBook }; ["main", "annex"].forEach(b => { const D = (bk[b] && bk[b].days) || {}; Object.keys(D).forEach(d => { if (D[d] && D[d].misc) at(d, b).payload.book.days[d] = D[d]; }); });
    return Object.values(P);
  }
  // 일일. o = { parts, recon(엔진 줄), rg, chKey, kindOf, plat: [{ res:[번호…], d, ch, a, bld }], fileChs, tol, normKey }
  //   → { led: { all, main, annex }(날짜 × 플랫폼), miss: [{ d, bld, ch, room, amt, why }], items: [{ d, bld, ch, k, v }] }
  function daily(o) {
    const L = G.SettleLedger, B = L.bookings(o.parts, null, null, o.chKey), files = new Set(o.fileChs || []), at = new Map(), tokHit = new Map(), tokRes = new Map(), byRes = new Map();
    const inR = d => !o.rg || (d >= o.rg.from && d <= o.rg.to);
    B.forEach(b => b.rooms.forEach(r => at.set(r + "|" + b.ad, b)));
    o.recon.forEach(r => { if (num(r.sheetAmount) === null) return; const d = day(r.date), k = o.kindOf(r);
      [d].concat(r.__dates || []).forEach(d => rooms(r.room).forEach(rm => { const b = at.get(rm + "|" + d); if (!b) return; if (!b.hit || b.hit === "skip") { b.hit = k; b.prv = !!r.__prev; b.edge = r.__edge || null; } if (b.tok) tokHit.set(b.tok, b.hit); if (r.resNo && k !== "skip") { b.res = o.normKey(r.resNo); if (b.tok) tokRes.set(b.tok, b.res); const ec = r.status !== "취소건" && r.channel ? o.chKey(r.channel) : null; if (!b.ech || ec === b.ch) b.ech = ec; if (ec) { const E1 = b.echs || (b.echs = {}); E1[ec] = (E1[ec] || 0) + (num(r.sheetAmount) || 0); } } })); });   // __dates = 한 줄로 합친 다른 날짜 칸(settle/daily.js fixCells)
    B.forEach(b => { if (!b.hit && b.tok && tokHit.has(b.tok)) { b.hit = tokHit.get(b.tok); if (!b.res) b.res = tokRes.get(b.tok); } });   // 같은 예약의 이어진 칸(2차 합산)
    B.forEach(b => { if (b.ech && L.isNoCh(b.ch)) b.ch = b.ech; });   // 장부가 채널을 못 읽은 칸만 엔진이 맞춘 플랫폼 줄로 옮긴다(합계는 그대로)
    B.forEach(b => { if (!b.hit && b.a && o.prev && b.ad.slice(8) === "01" && inR(b.ad) && files.has(b.ch) && o.prev(b)) { b.hit = "skip"; b.prv = true; b.nores = true; } });   // 번호 없는 칸도 지난달부터 묵은 예약이면 불일치 · 못 함이 아님
    const miss = B.filter(b => inR(b.ad) && b.a && !b.hit && files.has(b.ch) && !L.isNonPlat(b.ch) && !L.isNoCh(b.ch)).map(b => ({ d: b.ad, bld: b.bld, ch: b.ch, room: b.rooms[0], n: b.rooms.length, amt: b.a, why: b.tok ? "대조하지 못한 칸" : "예약표 메모에 예약번호가 없습니다 → 메모에 플랫폼 · 예약번호를 적으면 다음 반영 때 대조됩니다" }));
    const items = miss.map(m => ({ d: m.d, bld: m.bld, ch: m.ch, k: N.miss, v: m.amt }));
    B.forEach(b => { if (b.hit === "skip" && b.a && !b.edge && inR(b.ad) && files.has(b.ch) && !L.isNoCh(b.ch)) items.push({ d: b.ad, bld: b.bld, ch: b.ch, k: b.prv ? N.prev : N.range, v: b.a }); });
    o.recon.forEach(r => { if (!r.__edge) return; const s = num(r.sheetAmount) || 0, x = { bld: o.resBld ? o.resBld(r) : "", ch: (o.gapCh || o.chKey)(r.channel), k: N.edge }, d = day(r.date), p = r.__edge.ci === d ? r.__edge.p : 0; if (inR(d) && files.has(x.ch)) items.push(Object.assign({ d, v: s - p, p }, x)); });   // 자료 없는 달에 걸친 예약: 예약표 칸 · 파일 금액 모두 「대조 못 함」으로   // N8: 그 플랫폼 파일 기간 밖 — 월과 같은 말로 풀이
    const old = [];
    // 한 예약이 두 방이고 메모의 플랫폼이 서로 다르면 다른 플랫폼 줄로 나온 방의 금액만 옮긴다(예약 전체를 옮기면 두 번 뺀다)
    B.forEach(b => { if (b.hit !== "bad" || !b.echs || !inR(b.ad)) return; const ks = Object.keys(b.echs), all = !ks.includes(b.ch) && ks.length === 1;
      ks.filter(k => k !== b.ch).forEach(k => { const v = all ? b.a : b.echs[k]; if (!v) return; old.push([b.res, b.ad + "|" + b.bld + "|" + b.ch, v], [b.res, b.ad + "|" + b.bld + "|" + k, -v]); items.push({ d: b.ad, bld: b.bld, ch: b.ch, k: N.other, v }); items.push({ d: b.ad, bld: b.bld, ch: k, k: N.other, v: -v }); }); });   // 불일치 줄은 엔진 플랫폼 아래에 보이므로 그쪽 차이 풀이를 맞춘다
    // 합계가 맞는 예약: 날짜 · 동 · 플랫폼마다 예약표 − 파일이 0이 아니면 까닭을 붙인다(표에는 차이로 보이므로)
    B.forEach(b => { if (b.res && b.hit === "ok") { const g = byRes.get(b.res) || byRes.set(b.res, { s: 0, p: 0, e: new Map() }).get(b.res), k = b.ad + "|" + b.bld + "|" + b.ch; g.s += b.a; g.e.set(k, (g.e.get(k) || 0) + b.a); } });
    (o.plat || []).forEach(x => { const g = byRes.get((x.res || []).find(r => r && byRes.has(r))); if (!g) return; const k = x.d + "|" + (x.bld || "") + "|" + x.ch; g.p += x.a; g.e.set(k, (g.e.get(k) || 0) - x.a); });
    byRes.forEach((g, res) => { if (!g.p || Math.abs(g.s - g.p) > Math.max(1, o.tol || 0, (o.snaps && o.snaps.get(res)) || 0)) return; const e = [...g.e].filter(([, v]) => Math.abs(v) >= 1); g.e.forEach((v, k) => { const [d, bld, ch] = k.split("|"); if (Math.abs(v) < 1 && Math.abs(v) >= EPS && inR(d)) items.push({ d, bld, ch, k: N.frac, v }); }); const chs = new Set(e.map(([k]) => k.split("|")[2]));
      e.forEach(([k, v]) => { const [d, bld, ch] = k.split("|"); if (inR(d)) items.push({ d, bld, ch, k: e.length < 2 ? N.tol : chs.size > 1 ? N.other : N.split, v }); }); });
    // 불일치가 있는 예약(2026-12-25): 표는 칸마다 그 날짜 · 그 동에, 불일치 줄과 파일 금액은 예약의 동 하나에 나온다 → (표 − 불일치 줄)의 합이 0이면 돈은 이미 다 설명됐고 자리만 다른 것이므로 옮긴다.
    //   합이 0이 아니면 손대지 않는다(「설명 안 됨」으로 남음)
    if (o.resBld) { const bad = new Map(), nkey = x => o.normKey(x), at2 = (g, k, v) => g.set(k, (g.get(k) || 0) + v);
      o.recon.forEach(r => { if (r.resNo && o.kindOf(r) === "bad") { const k = nkey(r.resNo), g = bad.get(k) || new Map(); bad.set(k, g); (r.__res || []).forEach(x => bad.set(nkey(x), g)); } });
      o.recon.forEach(r => { const g = r.resNo && bad.get(nkey(r.resNo)); if (g && o.kindOf(r) === "bad") at2(g, day(r.date) + "|" + o.resBld(r) + "|" + (o.gapCh || o.chKey)(r.channel), -((num(r.sheetAmount) || 0) - (num(r.platformAmount) || 0))); });
      B.forEach(b => { const g = b.res && b.hit !== "skip" && bad.get(b.res); if (g) at2(g, b.ad + "|" + b.bld + "|" + b.ch, b.a); });
      (o.plat || []).forEach(x => { const k = (x.res || []).find(r => r && bad.has(r)); if (k) at2(bad.get(k), x.d + "|" + (x.bld || "") + "|" + x.ch, -x.a); });
      old.forEach(([k, at3, v]) => { const g = k && bad.get(k); if (g) at2(g, at3, -v); });
      new Set(bad.values()).forEach(g => { const e = [...g].filter(([, v]) => Math.abs(v) >= EPS); if (e.length < 2 || Math.abs(e.reduce((s, x) => s + x[1], 0)) > Math.max(1, o.tol || 0)) return; const chs = new Set(e.map(([k]) => k.split("|")[2]));
        e.forEach(([k, v]) => { const [d, bld, ch] = k.split("|"); if (inR(d)) items.push({ d, bld, ch, k: chs.size > 1 ? N.other : N.place, v }); }); }); }
    const led = {}; ["all", "main", "annex"].forEach(b => { led[b] = L.tally(B.filter(x => (b === "all" || x.bld === b) && inR(x.ad)), o.parts, o.rg && o.rg.from, o.rg && o.rg.to, b); });
    return { led, miss, items, prv: B.filter(b => b.nores).map(b => ({ d: b.ad, ch: b.ch, bld: b.bld })) };
  }
  // 엔진 날짜표(eng) + 장부(led) → 예약표 · 예약 수는 장부, 파일 · 맞음 · 불일치는 엔진. 못 함(n_lack) = 번호 없는 칸 + 파일 기간 밖
  function merge(eng, led, miss, files, prv) {
    const out = {}, F = new Set(files || []), cell = (d, ch) => { const o = out[d] || (out[d] = {}); return o[ch] || (o[ch] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0, n_skip: 0, n_miss: 0, n_lack: 0 }); };
    Object.keys(led).forEach(d => Object.keys(led[d]).forEach(ch => { const e = cell(d, ch); e.sheet = led[d][ch].sheet; e.n_all = led[d][ch].n_all; if (led[d][ch].n_zero) e.n_zero = led[d][ch].n_zero; }));
    Object.keys(eng).forEach(d => Object.keys(eng[d]).forEach(ch => { const x = eng[d][ch]; if (!x.platform && !x.n_bad && !x.n_ok && !x.n_skip && !x.n_prev && !((led[d] || {})[ch])) return; const e = cell(d, ch); e.platform = x.platform; e.n_ok = x.n_ok; e.n_bad = x.n_bad; e.n_skip = x.n_skip || 0; if (x.n_prev) e.n_prev = x.n_prev; if (x.n_nop) e.n_nop = x.n_nop; if (x.n_edge) { e.n_edge = x.n_edge; e.edgeM = x.edgeM; } if (F.has(ch)) e.n_lack += e.n_skip + (x.n_prev || 0); }));
    miss.forEach(m => { const e = cell(m.d, m.ch); e.n_miss++; e.n_lack++; });
    (prv || []).forEach(m => { const e = cell(m.d, m.ch); e.n_prev = (e.n_prev || 0) + 1; e.n_lack++; });
    return out;
  }

  // 월. o = { parts, M, rows(엔진 줄), chKey, fileChs, bld } → 그 달 밤 금액(표의 「예약표」)과 엔진이 대조한 금액의 차이를 줄마다 풀이
  //   → { miss: [{ d, bld, ch, room, amt, why }], items: [{ bld, ch, k, v }] }
  function month(o) {
    const L = G.SettleLedger, files = new Set(o.fileChs || []), inM = d => d.slice(0, 7) === o.M, cells = new Map(), items = [], add = (bld, ch, k, v) => { if (Math.abs(v) >= EPS) items.push({ bld, ch, k: Math.abs(v) < 1 ? N.frac : k, v }); };   // 1원 아래도 버리지 않는다 — 여러 건이 모이면 1~2원이 되어 「설명 안 됨」으로 남았다(11월 실제 자료)
    o.rows.forEach(r => { (r.cells || []).forEach(c => cells.set(String(Number(c.room) || c.room) + "|" + c.d, { r, c })); if (r.status === "OK") add(r.bldOf, o.chKey(r.ch), N.tol, r.diff || 0); });
    const g = new Map();
    (o.parts || []).forEach(p => (p.payload.nights || []).forEach(n => { const d = String(n[0]).slice(0, 10); if (n[2] !== "sold" || !inM(d)) return; const ad = String(n[6] || d).slice(0, 10), k = String(n[1]) + "|" + ad;
      const ch0 = String(n[4] || "").trim(), e = g.get(k) || g.set(k, { k, bld: p.bld, ch: !ch0 || L.isNoCh(ch0) ? "채널 미확인" : o.chKey(ch0), room: String(n[1]), ad, a: 0, n: 0, tok: n[8] }).get(k); e.n++; e.a += Number(n[3]) || 0; }));
    // 두 동에 걸친 예약: 파일 금액 · 불일치 줄은 예약의 동 하나에 있으므로 다른 동 칸의 몫을 그 동으로 옮긴다(더하면 0)
    const two = (e, ch, r, own) => { if (e.bld === r.bldOf || !own) return; add(e.bld, ch, N.place, own); add(r.bldOf, ch, N.place, -own); };
    const miss = [], moves = [], noch = [];
    g.forEach(e => { const hit = cells.get(e.k);
      if (!hit) { if (e.a && L.isNoCh(e.ch)) noch.push({ d: e.ad, bld: e.bld, room: e.room, amt: e.a }); if (e.a && files.has(e.ch) && !L.isNonPlat(e.ch) && !L.isNoCh(e.ch)) { miss.push({ d: e.ad, bld: e.bld, ch: e.ch, room: e.room, n: 1, amt: e.a, why: e.tok ? "대조하지 못한 칸" : "예약표 메모에 예약번호가 없습니다 → 메모에 플랫폼 · 예약번호를 적으면 다음 반영 때 대조됩니다" }); add(e.bld, e.ch, N.miss, e.a); } return; }
      const rc = o.chKey(hit.r.ch || ""), own = inM(hit.c.d) ? Number(hit.c.amt) || 0 : 0;
      if (rc && L.isNoCh(e.ch)) { moves.push({ bld: e.bld, from: e.ch, to: rc, v: e.a, n: e.n }); add(e.bld, rc, N.span, e.a - own); two(e, rc, hit.r, own); return; }   // 장부가 채널을 못 읽은 칸 → 엔진이 맞춘 플랫폼 줄
      add(e.bld, e.ch, N.span, e.a - own);
      if (!rc || rc === e.ch) two(e, e.ch, hit.r, own);
      if (rc && rc !== e.ch) { add(e.bld, e.ch, N.other, own); add(hit.r.bldOf, rc, N.other, -own); } });
    // 앞 달에서 넘어온 칸의 이 달 밤 · 이 달 칸인데 밤이 다음 달에만 있는 경우는 위 span이 함께 센다
    return { miss, items, moves, noch };
  }
  G.SettleCover = { partsOf, daily, merge, month, NAME: N };
})(typeof window !== "undefined" ? window : globalThis);
