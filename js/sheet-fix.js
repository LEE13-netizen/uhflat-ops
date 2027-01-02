/* 윙스 검수 → 사람 확인 → 예약표 고치기 · 자동 테트리스(대표 지시 2027-01-01 "중간에 사람 확인 필요 만 넣어서 확인 다 되면 자동 테트리스 진행", 실험 사본에서만). 설계 docs/윙스검수-자동테트리스-설계.md
   순수 함수 — 시트를 직접 부르지 않는다. 읽은 것(Sheets API spreadsheets.get)을 받아 쓸 것(batchUpdate 요청)을 돌려준다. 방 찾기 · 연쇄 이동은 js/tetris.js, 윙스 짝 맞추기는 settle/db-recon.js 그대로.
   아직 입실하지 않은 예약만 고친다. 묵는 중 · 고정 메모 · 분홍 칸 · 표기 칸(UHC · VIP …)은 움직이지 않는다 */
(function (G) {
  "use strict";
  const OPS = G.OPS = G.OPS || {};
  const day = s => Math.round(Date.parse(s + "T00:00:00Z") / 864e5), iso = n => new Date(n * 864e5).toISOString().slice(0, 10), serIso = n => iso(Math.round(n) - 25569);
  const norm = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const FREE = /^(none|miss|lv\s*조정)$/i, FIX = /고정|고층|저층|(객실|방)\s*(이동|변경)|(이동|변경)\s*불가/;
  const MARK = "테트리스", GREEN = { style: "SOLID_THICK", color: { red: 0.22, green: 1, blue: 0.08 } }, THIN = { style: "SOLID", color: {} };
  const hash = t => { let h = 2166136261, g = 5381; for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0; g = (Math.imul(g, 33) + t.charCodeAt(i)) >>> 0; } return h.toString(36) + g.toString(36); };
  const rgb = b => b ? [b.red || 0, b.green || 0, b.blue || 0].map(x => Math.round(x * 255)).join() : "255,255,255", PINK = { "244,204,204": 1 };
  const valOf = v => { const u = v && v.userEnteredValue; return !u ? null : "numberValue" in u ? u.numberValue : "stringValue" in u ? u.stringValue : "formulaValue" in u ? "\u0001" + u.formulaValue : "boolValue" in u ? u.boolValue : null; };

  // ---------- 1. 읽기 ----------
  // sh = spreadsheets.get의 sheets[] 하나(merges · data[].rowData). opt = { guestOf, chan, bld } → guestOf = OPS.SeochoCT().guestOf(메모에서 번호 · 이름)
  function read(sh, opt) {
    const at = {}, own = {}, hid = {}, rows = [], X = { id: sh.properties && sh.properties.sheetId, title: (sh.properties || {}).title || "", bld: opt.bld || (/신관/.test((sh.properties || {}).title) ? "annex" : "main"), at, own, rows, segs: [], col: {}, date: {}, holes: {}, tpl: {} };
    (sh.data || []).forEach(d => { const r0 = d.startRow || 0, c0 = d.startColumn || 0; (d.rowMetadata || []).forEach((m, i) => { if (m.hiddenByUser) hid[r0 + i] = 1; }); (d.rowData || []).forEach((r, i) => (r.values || []).forEach((v, j) => { at[(r0 + i) + "," + (c0 + j)] = v; })); });
    (sh.merges || []).forEach(m => { if (m.endRowIndex - m.startRowIndex === 1) for (let c = m.startColumnIndex; c < m.endColumnIndex; c++) own[m.startRowIndex + "," + c] = [m.startColumnIndex, m.endColumnIndex]; });
    let hr = -1, no = -1, ty = -1; for (let r = 0; r < 8 && hr < 0; r++) for (let c = 0; c < 12; c++) if (String(valOf(at[r + "," + c]) || "").trim() === "호수") { hr = r; no = c; break; }
    if (hr < 0) throw new Error("「호수」 머리글을 찾지 못했습니다");
    for (let c = 0; c < no; c++) if (String(valOf(at[hr + "," + c]) || "").trim() === "객실명") ty = c;
    const H = Object.keys(at).filter(k => +k.split(",")[0] === hr).map(k => +k.split(",")[1]).sort((a, b) => a - b); let p = null;
    H.forEach(c => { const v = valOf(at[hr + "," + c]); if (typeof v === "number" && v > 40000 && v < 60000) { const d = serIso(v); if (p && (day(d) !== day(p.d) + 1 || c !== p.c + 1)) throw new Error("날짜 칸이 이어지지 않습니다: " + d); p = { c, d }; X.col[d] = c; X.date[c] = d; } });
    if (!p) throw new Error("날짜 줄을 찾지 못했습니다"); X.c0 = Math.min(...Object.values(X.col)); X.c1 = p.c + 1; X.hr = hr;
    let type = ""; const lastR = Math.max(...Object.keys(at).map(k => +k.split(",")[0])), dup = {};
    for (let r = hr + 1; r <= lastR; r++) { const t = ty < 0 ? "" : String(valOf(at[r + "," + ty]) || "").trim(); if (t) type = t; const n = String(valOf(at[r + "," + no]) || "").trim(); if (!/^\d{3,4}$/.test(n)) continue; if (dup[n]) throw new Error("같은 호수가 두 줄입니다: " + n); dup[n] = 1;
      rows.push({ r, no: n, id: X.bld + "-" + n, type: type.replace(/\s+/g, " "), off: !!hid[r] || /판매불가|장기형/.test(type) }); }
    const bgN = {};
    rows.forEach(q => { X.holes[q.id] = []; let c = X.c0; while (c < X.c1) { const m = own[q.r + "," + c], a = m ? m[0] : c, z = m ? m[1] : c + 1, v = at[q.r + "," + a] || {}, val = valOf(v), txt = typeof val === "string" ? val.trim() : "", note = v.note || "", bg = rgb((v.userEnteredFormat || {}).backgroundColor);
      if (note || val !== null && txt !== "" && !FREE.test(txt) || typeof val === "number") {
        const mark = !note && typeof val !== "number", g = mark ? { resNo: "", name: "" } : opt.guestOf(note), s = { i: X.segs.length, r: q.r, id: q.id, a, z, val, note, bg, mark, key: norm(g.resNo), resNo: g.resNo || "", name: g.name || "", ch: opt.chan ? opt.chan(note) : "", fixW: (FIX.exec(note) || [""])[0], pink: !!PINK[bg] };
        s.sig = hash(JSON.stringify([q.id, a, z, val, note, bg])); X.segs.push(s); if (!mark && s.ch && typeof val === "number") { (bgN[s.ch] = bgN[s.ch] || {})[bg] = ((bgN[s.ch] || {})[bg] || 0) + 1; if (z - a === 1) X.tpl[s.ch + "|" + bg] = X.tpl[s.ch + "|" + bg] || [q.r, a]; if (z - a === 1) X.tpl.any = X.tpl.any || [q.r, a]; }
      } else if (val === null || txt === "" || PINK[bg]) X.holes[q.id].push([Math.max(a, X.c0), z]);          // 빈칸 · 분홍 빈방 = 특이사항 → 자리로 쓰지 않음
      else if (!X.tpl.none && /^none$/i.test(txt) && bg === "255,255,255" && !m) X.tpl.none = [q.r, a];
      c = z; } });
    X.color = {}; Object.keys(bgN).forEach(k => { X.color[k] = Object.keys(bgN[k]).sort((a, b) => bgN[k][b] - bgN[k][a])[0]; });
    X.row = {}; rows.forEach(q => { X.row[q.id] = q; }); join(X); return X;
  }
  // 달이 바뀌며 나뉜 칸을 한 예약으로(같은 번호가 이어질 때만). 번호가 없어 모르는 것은 양쪽 모두 움직이지 않는다
  function join(X) {
    const by = {}; X.segs.forEach(s => { (by[s.id] = by[s.id] || []).push(s); }); X.stays = [];
    Object.keys(by).forEach(id => { let p = null; by[id].forEach(s => { const mon = X.date[s.a] && X.date[s.a].slice(8) === "01", touch = p && p.z === s.a && !p.mark && !s.mark;
      if (touch && p.key && p.key === s.key) { p.segs.push(s.i); p.z = s.z; p.fixW = p.fixW || s.fixW; p.pink = p.pink || s.pink; return; }
      const o = { id, a: s.a, z: s.z, segs: [s.i], mark: s.mark, key: s.key, resNo: s.resNo, name: s.name, ch: s.ch, fixW: s.fixW, pink: s.pink, unsure: false }; if (touch && mon && (!p.key || !s.key)) { p.unsure = true; o.unsure = true; } X.stays.push(o); p = o; }); });
    X.stays.forEach((o, i) => { o.i = i; o.s = X.date[o.a]; o.e = o.z >= X.c1 ? iso(day(X.date[X.c1 - 1]) + 1) : X.date[o.z]; o.sig = o.segs.map(k => X.segs[k].sig).join("."); o.edge = o.a === X.c0 || o.z === X.c1; });
  }
  // 화면으로 보낼 것 — 메모 글은 빼고
  const slim = X => ({ title: X.title, bld: X.bld, rows: X.rows.map(q => ({ no: q.no, id: q.id, type: q.type, off: q.off })), from: X.date[X.c0], to: iso(day(X.date[X.c1 - 1]) + 1), holes: Object.keys(X.holes).reduce((o, id) => { if (X.holes[id].length) o[id] = X.holes[id].map(h => [X.date[h[0]], iso(day(X.date[h[0]]) + h[1] - h[0])]); return o; }, {}), stays: X.stays.map(o => ({ i: o.i, id: o.id, s: o.s, e: o.e, mark: o.mark, resNo: o.resNo, key: o.key, name: o.name, ch: o.ch, lock: lockOf(o), sig: o.sig, val: o.segs.reduce((n, k) => n + (typeof X.segs[k].val === "number" ? X.segs[k].val : 0), 0) })) });
  const lockOf = o => o.mark ? "표기 칸" : o.fixW ? "메모에 「" + o.fixW + "」" : o.pink ? "분홍 칸" : o.unsure ? "나뉜 칸의 예약번호 없음" : o.edge ? "자료 끝에 걸침" : "";

  // ---------- 2. 윙스와 비교 ----------
  // L = slim(), wings = sdb readWings 줄(addOta 뒤), R = SettleDbRecon. 돌려줌: 항목마다 kind · 사람이 고를 것(ask) · 미리 체크(auto)
  const PLAT = { 고다: "아고다", 비엔비: "에어비앤비" };
  function diff(L, wings, R, today) {
    const num = w => /^\d{3,4}$/.test(String(+w.room || "")), W0 = wings.filter(w => w.co > today && (num(w) ? w.dong === L.bld : !w.dong || w.dong === L.bld)), live = L.stays.filter(o => !o.mark && o.e > today), items = [], put = x => { x.id = x.k + ":" + (x.w != null ? "w" + x.w : "s" + x.st); items.push(x); };
    // 예약번호가 똑같으면 방이 달라도 그 예약이다: 테트리스로 옮긴 뒤 윙스 방 번호가 아직 옛 방이면, 같은 날 그 방에 들어온 다른 예약과 잘못 짝지어진다 → 번호로 먼저 짝을 정하고 방은 예약표 것으로 비교한다
    const lo = wings.reduce((a, w) => w.ci < a ? w.ci : a, "9999"), hi = wings.reduce((a, w) => w.ci > a ? w.ci : a, ""), out = { n: 0 };
    const byK = {}, took = {}; live.forEach(o => { if (o.key) (byK[o.key] = byK[o.key] || []).push(o); }); const W = W0.slice(), wr = W0.map(() => null);
    [1, 0].forEach(same => W0.forEach((w, i) => { if (wr[i]) return; const c = [].concat(...R.resKeysOf(w).map(k => byK[k] || [])).filter(o => !took[o.i] && (!same || num(w) && o.id === L.bld + "-" + +w.room)).sort((a, b) => Math.abs(day(a.s) - day(w.ci)) - Math.abs(day(b.s) - day(w.ci)))[0]; if (!c || Math.abs(day(c.s) - day(w.ci)) > 7) return; took[c.i] = 1; wr[i] = c; W[i] = Object.assign({}, w, { dong: L.bld, room: c.id.split("-")[1] }); }));
    const row = o => ({ room: o.id, ci: o.s, out: o.e, resKey: o.resNo, resLast4: norm(o.resNo).slice(-4), platform: PLAT[o.ch] || o.ch, state: "live" }), probs = [], hitW = {}, K = w => R.resKeysOf(w); let pairs = 0;
    const inn = o => o.s < today, lk = o => o.lock;
    // 번호로 짝이 맞은 것은 하나씩 견준다(다른 예약과 섞이지 않게)
    W.forEach((w, i) => { const o = wr[i]; if (!o) return; pairs++; R.compare([w], [row(o)], {}).probs.forEach(p => probs.push(Object.assign(p, { W: i, O: o }))); });
    // 남은 것끼리 방 · 날짜로. 윙스에서 취소된 줄은 번호가 다른 예약과 짝짓지 않는다 — 엉뚱한 손님을 빼게 된다
    const LL = live.filter(o => !took[o.i]), at0 = {}; LL.forEach(o => { at0[o.id + "|" + o.s] = o; });
    const WI = W.map((w, i) => i).filter(i => { if (wr[i]) return false; const w = W[i], o = at0[L.bld + "-" + +w.room + "|" + w.ci]; return R.wState(w.status) === "live" || !!(o && (!o.key || !w.ota)); }), C = R.compare(WI.map(i => W[i]), LL.map(row), {}); pairs += C.nPairs;
    C.probs.forEach(p => { const i = p.wi >= 0 ? WI[p.wi] : -1, o = p.li >= 0 ? LL[p.li] : null, w = W[i];
      if (w && o && o.key && w.ota && K(w).indexOf(o.key) < 0 && !(num(w) && o.id === L.bld + "-" + +w.room) && !p.lines.some(l => l.f === "같은 방 겹침")) { probs.push({ W: i, O: null, lines: [] }, { W: -1, O: o, lines: [] }); return; }   // 끝 4자리만 우연히 같은 다른 예약
      probs.push(Object.assign(p, { W: i, O: o })); });
    probs.forEach(p => { const w = p.W >= 0 ? W[p.W] : null, o = p.O, gone = w && R.wState(w.status) !== "live";
      if (w) hitW[p.W] = 1; const base = { w: w ? wings.indexOf(W0[p.W]) : null, st: o ? o.i : null, room: o ? o.id : "", no: w ? R.resShow(w) : o.resNo, name: (w && w.name) || (o && o.name) || "", ci: w ? w.ci : o.s, co: w ? w.co : o.e };
      if (w && !o) { if (w.ci < today) return put(Object.assign(base, { k: "info", why: "이미 묵는 중인데 예약표에 없음 — 직접 확인" })); return put(Object.assign(base, { k: "add", ask: "room", wr: /^\d{3,4}$/.test(String(+w.room || "")) ? L.bld + "-" + +w.room : "", wtype: w.type, amount: w.amount, partner: w.partner })); }
      if (o && !w && (o.s < lo || o.s > hi)) { out.n++; return; }   // 윙스 파일이 다루지 않는 날짜
      if (o && !w) return put(Object.assign(base, { k: "info", why: "윙스에 없음 — 취소인지 확인" }));
      if (p.lines.some(l => l.f === "같은 방 겹침")) return put(Object.assign(base, { k: "info", why: "같은 방에 번호가 다른 예약이 겹침" }));
      if (gone) return put(Object.assign(base, { k: inn(o) ? "info" : "gone", ask: "gone", why: "윙스에서 " + (R.wState(w.status) === "noshow" ? "노쇼" : "취소") }));
      if (p.lines.some(l => /입실일|퇴실일|박수/.test(l.f))) put(Object.assign(base, { k: inn(o) || lk(o) ? "info" : "date", ask: "date", s: o.s, e: o.e, why: "날짜 · 박수가 다름" + (inn(o) ? "(묵는 중인 손님) — 직접 확인" : lk(o) ? "(" + lk(o) + ") — 직접 확인" : ""), same: p.numSame }));
      const nl = p.lines.find(l => l.f === "예약번호"); if (nl) put(Object.assign({}, base, { k: "num", ask: "num", from: o.resNo, why: "예약번호가 다름" }));
      if (!wr[p.W] && p.lines.some(l => l.f === "호수")) put(Object.assign({}, base, { k: "wroom", why: "윙스 방 번호를 바꿔야 함", wr: num(w) ? L.bld + "-" + +w.room : "" })); });
    W0.forEach((w, i) => { const o = wr[i]; if (o && R.wState(w.status) === "live" && (!num(w) || o.id !== L.bld + "-" + +w.room)) put({ k: "wroom", w: wings.indexOf(w), st: o.i, room: o.id, no: R.resShow(w), name: w.name || o.name, ci: w.ci, co: w.co, wr: num(w) ? L.bld + "-" + +w.room : "", why: num(w) ? "윙스 방 번호를 바꿔야 함" : "윙스 객실 배정 전" }); });
    // 짝은 맞는데 예약표 메모에 번호가 없음 → 윙스 번호를 적는다(미리 체크)
    const fre = {}; live.forEach(o => { if (!o.resNo) fre[o.id + "|" + o.s] = o; }); W.forEach((w, i) => { const o = !hitW[i] && w.ota && fre[L.bld + "-" + +w.room + "|" + w.ci]; if (o && o.e === w.co && R.wState(w.status) === "live") put({ k: "num", auto: true, w: wings.indexOf(W0[i]), st: o.i, room: o.id, no: R.resShow(w), from: "", name: w.name || o.name, ci: w.ci, co: w.co, why: "예약표 메모에 예약번호가 없음" }); });
    // 윙스 타입 글자 → 예약표 타입: 이미 짝이 맞은 예약에서 배운다(80% 넘게 같을 때만)
    const M = {}; W.forEach(w => { const o = live.find(x => x.id === L.bld + "-" + +w.room && x.s === w.ci), q = o && L.rows.find(y => y.id === o.id); if (q && w.type) { const m = M[w.type] = M[w.type] || {}; m[q.type] = (m[q.type] || 0) + 1; } }); const ty = {}; Object.keys(M).forEach(k => { const e = Object.entries(M[k]).sort((a, b) => b[1] - a[1]), n = e.reduce((x, y) => x + y[1], 0); if (e[0][1] / n >= 0.8 && n >= 2) ty[k] = e[0][0]; });
    items.forEach(x => { if (x.k === "add") { const q = L.rows.find(y => y.id === x.wr); x.type = ty[x.wtype] || (q && q.type) || ""; } });
    return { items, pairs, wings: W.length, outside: out.n, types: [...new Set(L.rows.filter(q => !q.off).map(q => q.type))] };
  }

  // ---------- 3. 배치 ----------
  // ans[id] = { on, take:"wings"|"keep", type, room, amount }. 돌려줌: changes(마지막 자리) · res[id] = { ok, room, moves, why }
  function arrange(L, items, ans, today, opt) {
    const T = OPS.Tetris; opt = opt || {}; const S = { today, to: L.to, rooms: {}, stays: {}, soft: {}, fixed: {}, block: {}, ready: {}, inn: {} }, res = {}, cur = {}, news = [];
    L.rows.forEach(q => { S.rooms[q.id] = { b: L.bld, type: q.type, cap: 0 }; S.stays[q.id] = []; if (q.off) S.block[q.id] = "못 쓰는 방"; }); Object.keys(L.holes).forEach(id => { S.soft[id] = L.holes[id].slice(); });
    L.stays.forEach(o => { cur[o.i] = { at: o.id, s: o.s, e: o.e, o }; });
    const load = () => { Object.keys(S.stays).forEach(id => { if (S.rooms[id]) S.stays[id] = []; }); S.fixed = {}; Object.values(cur).concat(news).forEach(x => { if (!x.at) return; S.stays[x.at].push([x.s, x.e].concat(x.o && x.o.mark ? [1] : [])); if (x.hold || x.o && (x.o.lock || x.o.s <= today)) S.fixed[x.at + "|" + x.s] = 1; }); };
    const busy = (id, s, e, me) => s < L.from || e > L.to || !(s < e) || S.block[id] || !S.rooms[id] || (S.soft[id] || []).some(h => h[0] < e && s < h[1]) || Object.values(cur).concat(news).some(x => x !== me && x.at === id && x.s < e && s < x.e);
    const on = items.filter(x => (ans[x.id] || {}).on), need = [];
    on.forEach(x => { const a = ans[x.id], c = cur[x.st]; if (x.k === "gone" && a.take === "wings") { c.at = ""; c.drop = 1; res[x.id] = { ok: 1 }; } else if (x.k === "num") { c.num = x.no; c.from = x.from; res[x.id] = { ok: 1 }; } });
    on.forEach(x => { const a = ans[x.id]; if (x.k === "date" && a.take === "wings") { const c = cur[x.st]; if (c.drop) return; if (c.o.lock) { res[x.id] = { ok: 0, why: c.o.lock + " — 직접 고치세요" }; return; } c.s = x.ci; c.e = x.co; c.hold = 1; c.re = 1; c.was = c.at; c.at = ""; need.push({ x, c, type: S.rooms[c.was].type, want: c.was }); } });
    on.forEach(x => { const a = ans[x.id]; if (x.k === "add") { const c = { at: "", s: x.ci, e: x.co, hold: 1, add: x, amount: a.amount, n: news.length }; news.push(c); need.push({ x, c, type: a.type || x.type, want: a.room || x.wr, must: !!a.room }); } });
    // 제자리에 그대로 되는 것 먼저, 그다음 긴 예약부터
    need.forEach(n => { n.len = day(n.c.e) - day(n.c.s); }); need.sort((a, b) => b.c.was ? 1 : a.c.was ? -1 : 0); need.sort((a, b) => (!!b.c.was - !!a.c.was) || b.len - a.len || (a.c.s < b.c.s ? -1 : 1));
    const fit = n => { const q = S.rooms[n.want]; return q && (!n.type || q.type === n.type || n.must) && !busy(n.want, n.c.s, n.c.e, n.c); };
    need.forEach(n => { if (fit(n)) { n.c.at = n.want; res[n.x.id] = { ok: 1, room: n.want, moves: 0 }; } });
    need.filter(n => !n.c.at).forEach(n => { const R = res[n.x.id] = { ok: 0 };
      if (!(n.c.s < n.c.e) || n.c.s < L.from || n.c.e > L.to) { R.why = "예약표에서 읽은 날짜 밖"; return; } if (n.c.s < today) { R.why = "이미 지난 입실일"; return; } if (!n.type) { R.why = "객실 타입을 골라 주세요"; return; }
      load(); const V = "new-0"; S.rooms[V] = { b: L.bld, type: n.type, cap: 0 }; S.stays[V] = [[n.c.s, n.c.e]]; S.block[V] = "새 예약"; if (n.must) Object.keys(S.rooms).forEach(id => { if (id !== V && id !== n.want && S.rooms[id].type === n.type) S.only = 1; });
      const p = T.plan(S, { room: V, from: n.c.s, oldOk: false, ms: opt.ms || 2000, max: opt.max }); delete S.rooms[V]; delete S.stays[V]; delete S.block[V];
      const f = p.fit.filter(q => !q.note); if (f.length) { n.c.at = f[0].room; R.ok = 1; R.room = f[0].room; R.moves = 0; R.alt = f.slice(1, 4).map(q => q.room); return; }
      if (p.plans.length) { const P = p.plans[0]; const mv = P.moves.filter(m => !m.lead).map(m => [Object.values(cur).concat(news).find(c => c.at === m.from && c.s === m.s && c.e === m.e), m.to]); if (mv.some(m => !m[0])) { R.why = "계산이 맞지 않음"; return; } mv.forEach(m => { m[0].at = m[1]; }); n.c.at = P.to; R.ok = 1; R.room = P.to; R.moves = mv.length; R.list = P.moves.filter(m => !m.lead); return; }
      R.why = p.full && p.full.length ? +p.full[0].slice(5, 7) + "/" + +p.full[0].slice(8, 10) + " 밤에 같은 타입 빈방이 하나도 없음" : p.done ? "같은 타입 안에서 옮겨도 자리가 나지 않음" : "시간 안에 찾지 못함"; });
    // 못 넣은 날짜 고침은 원래대로 — 그 자리를 다른 예약이 가져갔으면 전부 다시(그 항목을 빼고)
    for (const n of need) if (!n.c.at && n.c.was) { if (busy(n.c.was, n.c.o.s, n.c.o.e, n.c)) { const A = Object.assign({}, ans, { [n.x.id]: { on: false } }), Z = arrange(L, items, A, today, opt); Z.res[n.x.id] = res[n.x.id]; return Z; } n.c.at = n.c.was; n.c.s = n.c.o.s; n.c.e = n.c.o.e; n.c.re = 0; }
    const ch = []; Object.values(cur).forEach(c => { if (c.drop) ch.push({ t: "drop", st: c.o.i, sig: c.o.sig, from: c.o.id, s: c.o.s, e: c.o.e, name: c.o.name }); else if (c.at !== c.o.id || c.re || c.num) ch.push({ t: c.re ? "date" : c.at !== c.o.id ? "move" : "num", st: c.o.i, sig: c.o.sig, from: c.o.id, to: c.at, s: c.s, e: c.e, s0: c.o.s, e0: c.o.e, num: c.num || "", numFrom: c.from || "", name: c.o.name }); });
    news.forEach(c => { if (c.at) ch.push({ t: "add", to: c.at, s: c.s, e: c.e, w: c.add.w, name: c.add.name, no: c.add.no, ch: platOf(c.add.partner), amount: c.amount != null && c.amount !== "" ? +c.amount : c.add.amount || 0 }); });
    return { changes: ch, res, ok: !clash(L, ch).length, clash: clash(L, ch) };
  }
  const platOf = t => { const s = String(t || ""); return /agoda|아고다/i.test(s) ? "아고다" : /booking|부킹/i.test(s) ? "부킹" : /expedia|익스/i.test(s) ? "익스" : /trip|ctrip|트립/i.test(s) ? "트립" : /야놀자|yanolja/i.test(s) ? "야놀자" : /여기어때/.test(s) ? "여기어때" : /naver|네이버/i.test(s) ? "네이버" : /airbnb|에어비/i.test(s) ? "에어비앤비" : /플랫|스테이션|flat/i.test(s) ? "스테이션" : /디다|dida/i.test(s) ? "디다" : /웹베즈|webbeds/i.test(s) ? "웹베즈" : s.trim().slice(0, 12); };
  // 마지막 검사(배치와 다른 방법): 고친 뒤 모든 방 · 모든 밤을 세어 겹침 · 못 쓰는 칸 · 움직이면 안 되는 예약을 찾는다
  function clash(L, ch) {
    const bad = [], at = {}, by = {}; ch.forEach(c => { if (c.st != null) by[c.st] = c; }); const put = (id, s, e, n) => { for (let d = day(s); d < day(e); d++) { const k = id + "|" + d; if (at[k]) bad.push(id + " " + iso(d) + " 겹침"); at[k] = n; } };
    L.stays.forEach(o => { const c = by[o.i]; if (!c) return put(o.id, o.s, o.e, 1); if (c.t === "drop") return; if (o.lock && c.t !== "num") bad.push(o.id + " " + o.s + " 움직이면 안 되는 예약"); put(c.to, c.s, c.e, 1); }); ch.filter(c => c.t === "add").forEach(c => put(c.to, c.s, c.e, 1));
    ch.forEach(c => { if (!c.to) return; const q = L.rows.find(r => r.id === c.to); if (!q || q.off) bad.push("쓸 수 없는 방"); if (c.t !== "num" && (L.holes[c.to] || []).some(h => h[0] < c.e && c.s < h[1])) bad.push(c.to + " 특이사항 칸"); }); return bad;
  }

  // ---------- 4. 쓰기 ----------
  const R4 = (id, r, a, z) => ({ sheetId: id, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: a, endColumnIndex: z });
  const runs = L => { const o = []; L.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([r, c, k]) => { const p = o[o.length - 1]; if (p && p[0] === r && p[2] === c && p[3] === k) p[2] = c + 1; else if (!(p && p[0] === r && p[2] > c)) o.push([r, c, c + 1, k]); }); return o; };
  const months = (X, a, z) => { const o = []; let s = a; for (let c = a + 1; c <= z; c++) if (c === z || X.date[c].slice(8) === "01") { o.push([s, c]); s = c; } return o; };
  const noteNew = (c, by) => `${c.ch} - ${by || "자동"}\n예약번호 : ${c.no}\n투숙객 이름 : ${c.name}\n체크인 : ${c.s}\n체크아웃 : ${c.e}\n금액 : ${c.amount} (윙스 금액 — 확인 필요)\n[${MARK}] 윙스로 자동 기입`;
  const noteNum = (n, from, no) => { if (from && n.indexOf(from) >= 0) return n.split(from).join(no); const L = n.split("\n"); return [L[0], "예약번호 : " + no].concat(L.slice(1)).join("\n"); };
  const noteMark = (n, txt) => n.replace(new RegExp("\\n?\\[" + MARK + "\\][^\\n]*", "g"), "") + "\n[" + MARK + "] " + txt;

  // 고친 뒤 시트가 어떤 모습이어야 하는지를 칸 단위로 만든다 → 쓰기 요청과 쓴 뒤 검사가 같은 것을 본다
  function target(X, ch, opt) {
    opt = opt || {}; const U = {}, blocks = [], sigBad = [], tag = opt.note !== false, md = s => +s.slice(5, 7) + "/" + +s.slice(8); const use = (r, a, z) => { for (let c = a; c < z; c++) U[r + "," + c] = [r, c]; };
    ch.forEach(c => { const o = c.st == null ? null : X.stays[c.st], q = c.to ? X.row[c.to] : null; if (c.st != null && (!o || o.sig !== c.sig)) { sigBad.push(c); return; }
      const no = id => X.row[id].no; if (o) o.segs.forEach(k => { const s = X.segs[k]; use(s.r, s.a, s.z); }); if (c.t === "drop") return;
      if (c.t === "add") { const a = X.col[c.s], z = a + day(c.e) - day(c.s), M = months(X, a, z), n = z - a; let left = Math.round(c.amount); M.forEach(([x, y], i) => { const v = i === M.length - 1 ? left : Math.round(c.amount * (y - x) / n); left -= v; use(q.r, x, y); blocks.push({ r: q.r, a: x, z: y, val: v, note: c.note || noteNew(c, opt.by), bg: X.color[c.ch] || "", ch: c.ch, how: "put" }); }); return; }
      const ed = s => { let t = s.note; if (c.num) t = noteNum(t, c.numFrom, c.num); if (tag && c.t !== "num") t = noteMark(t, [c.from !== c.to ? no(c.from) + "→" + no(c.to) : "", c.t === "date" ? md(c.s0) + "~" + md(c.e0) + " → " + md(c.s) + "~" + md(c.e) : ""].filter(Boolean).join(" · ")); return t; };
      if (c.t === "date") { const a = X.col[c.s], z = a + day(c.e) - day(c.s), M = months(X, a, z), sum = o.segs.reduce((n, k) => n + (+X.segs[k].val || 0), 0), s0 = X.segs[o.segs[0]]; let left = sum; M.forEach(([x, y], i) => { const v = i === M.length - 1 ? left : Math.round(sum * (y - x) / (z - a)); left = Math.round((left - v) * 100) / 100; use(q.r, x, y); blocks.push({ r: q.r, a: x, z: y, val: typeof s0.val === "number" ? v : s0.val, note: ed(s0), bg: s0.bg, ch: s0.ch, how: "put", ask: 1 }); }); return; }
      o.segs.forEach(k => { const s = X.segs[k]; use(q.r, s.a, s.z); blocks.push({ r: q.r, a: s.a, z: s.z, val: s.val, note: ed(s), bg: s.bg, ch: s.ch, how: c.t === "num" ? "note" : "copy", from: s.r, was: s.note }); }); });
    const inB = {}; blocks.forEach(b => { for (let c = b.a; c < b.z; c++) { if (inB[b.r + "," + c]) sigBad.push({ why: "겹침" }); inB[b.r + "," + c] = b; } });
    return { U, blocks, inB, vac: Object.values(U).filter(k => !inB[k[0] + "," + k[1]]), sigBad };
  }
  const bd = b => b ? b.style + "|" + rgb(b.color || {}) : "", isG = k => k.indexOf("SOLID_THICK|56,255,20") === 0, unB = k => { const [s, c] = k.split("|"), v = c.split(",").map(Number); return v.some(x => x) ? { style: s, color: { red: v[0] / 255, green: v[1] / 255, blue: v[2] / 255 } } : { style: s }; };
  // 합친 칸은 선을 첫 칸에만 적어 둔다(사본에서 확인) → 덩어리(합친 칸 전체) 단위로 읽고 긋는다. 일부만 그으면 구글이 나머지를 지운다
  const unit = (X, r, c) => X.own[r + "," + c] || [c, c + 1], sides = (X, r, c) => ((X.at[r + "," + unit(X, r, c)[0]] || {}).userEnteredFormat || {}).borders || {}, SD = ["top", "bottom", "left", "right"];
  const hL = (X, r, c) => bd(sides(X, r - 1, c).bottom) || bd(sides(X, r, c).top), vL = (X, r, c) => bd(sides(X, r, c).left) || bd(sides(X, r, c - 1).right);   // r줄 위 가로선 · c칸 왼쪽 세로선
  // 옆 덩어리(이번에 바뀌지 않은 것)는 이쪽과 맞닿은 변만 원래 선으로 다시 긋는다. 반대쪽 변까지 그으면 그 너머 칸의 선이 지워진다(신관 자료에서 찾음).
  // 맞닿은 두 선이 다르게 적혀 있으면 보이는 쪽(hL = 위 칸의 아랫선, vL = 오른쪽 칸의 왼선)이 이기게 그것을 나중에 긋는다
  function beside(X, t, id) { const done = {}, L = { top: [], bottom: [], right: [], left: [] }; Object.values(t.U).forEach(([r, c]) => [[r + 1, c, "top"], [r - 1, c, "bottom"], [r, c - 1, "right"], [r, c + 1, "left"]].forEach(([y, x, w]) => { if (t.U[y + "," + x] || x < X.c0 || x >= X.c1 || y <= X.hr + 1) return; const m = unit(X, y, x), k = y + "," + m[0] + w, b = bd(sides(X, y, x)[w]); if (done[k] || !b) return; done[k] = 1; L[w].push([y, m[0], m[1], b]); }));
    return ["top", "bottom", "right", "left"].reduce((q, w) => { const o = []; L[w].sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(x => { const p = o[o.length - 1]; if (p && w !== "right" && w !== "left" && p[0] === x[0] && p[2] === x[1] && p[3] === x[3]) p[2] = x[2]; else o.push(x.slice()); }); return q.concat(o.map(([y, a, z, k]) => ({ updateBorders: { range: R4(id, y, a, z), [w]: unB(k) } }))); }, []); }
  // 줄 자리에 있던 굵은 선(타입 · 동 · 달 구분)은 그 자리에 남기고, 예약을 따라다니던 중간 굵기 테두리는 옮긴 자리에 남기지 않는다. 옮긴 · 넣은 예약은 형광 테두리
  function borders(X, t, id, markOn) {
    const keep = k => k && !isG(k) && !/^SOLID_MEDIUM/.test(k) ? k : "", box = (r, a, z, k) => ({ updateBorders: { range: R4(id, r, a, z), top: unB(k), bottom: unB(k), left: unB(k), right: unB(k) } }), K = bd(THIN), g = bd(GREEN), q = [], H = [], V = [], G1 = [];
    t.vac.forEach(([r, c]) => q.push([r, c])); const Q = runs(q).map(([r, a, z]) => { const b = box(r, a, z, K); if (z - a > 1) b.updateBorders.innerVertical = unB(K); return b; });
    const thick = (r, a, z) => { for (let c = a; c < z; c++) { const u = keep(hL(X, r, c)), d = keep(hL(X, r + 1, c)); if (u && u !== K) H.push([r, c, u]); if (d && d !== K) H.push([r + 0.5, c, d]); } const l = keep(vL(X, r, a)), w = keep(vL(X, r, z)); if (l && l !== K) V.push([r, a, l, "left"]); if (w && w !== K) V.push([r, z - 1, w, "right"]); };
    t.vac.forEach(([r, c]) => thick(r, c, c + 1)); t.blocks.forEach(b => { if (b.how === "note") return; Q.push(box(b.r, b.a, b.z, K)); thick(b.r, b.a, b.z); if (typeof markOn === "function" ? markOn(b) : markOn) G1.push(box(b.r, b.a, b.z, g)); });
    const seen = {}; runs(H).forEach(([l, a, z, k]) => { const r = Math.floor(l), dn = l > r; for (let c = a; c < z; c++) { const b = t.inB[r + "," + c], m = b ? [b.a, b.z] : [c, c + 1], y = l + "|" + m[0]; if (seen[y]) continue; seen[y] = 1; Q.push({ updateBorders: { range: R4(id, r, m[0], m[1]), [dn ? "bottom" : "top"]: unB(k) } }); } });
    V.forEach(([r, c, k, w]) => { const b = t.inB[r + "," + c]; Q.push({ updateBorders: { range: b ? R4(id, r, b.a, b.z) : R4(id, r, c, c + 1), [w]: unB(k) } }); });
    return Q.concat(beside(X, t, id), G1, tails(X, t, id), G1);   // 이어 긋기(tails)가 형광 선을 덮는 일이 있어 마지막에 한 번 더
  }
  // 되돌릴 때: 되살린 칸의 아랫선 · 왼선이 보이는 선인데 맞닿은 칸에 다른 선이 적혀 있으면, 옆 칸을 그을 때 지워진다(본관 사본에서 확인) → 이쪽 선을 한 번 더 긋는다
  function mine(X, t, id) { const q = [], done = {}; Object.values(t.U).forEach(([r, c]) => [["bottom", r + 1, c, "top"], ["left", r, unit(X, r, c)[0] - 1, "right"]].forEach(([w, y, x, v]) => { const m = unit(X, r, c), k = r + "," + m[0] + w; if (done[k] || x < X.c0) return; const a = bd(sides(X, r, c)[w]); let d = false; for (let i = m[0]; i < (w === "bottom" ? m[1] : m[0] + 1); i++) { const b = bd(sides(X, y, w === "bottom" ? i : x)[v]); if (b && b !== a) d = true; } if (!a || !d) return; done[k] = 1; q.push({ updateBorders: { range: R4(id, r, m[0], m[1]), [w]: unB(a) } }); })); return q; }
  // 선을 그은 범위 안에 첫 칸이 있는 위 · 아래 예약은 그쪽 선을 통째로 잃는다(사본에서 확인) → 범위 밖으로 남는 부분을 이쪽 줄 칸에서 다시 긋는다. 이번에 비우거나 새로 그린 예약은 제 선이 따로 있어 뺀다
  function tails(X, t, id) { const o = [], done = {}; Object.values(t.U).forEach(([r, c]) => [[r - 1, "top", r], [r + 1, "bottom", r + 1]].forEach(([y, w, l]) => { const m = unit(X, y, c); if (y <= X.hr + 1 || t.U[y + "," + m[0]] || w === "top" && m[0] !== c || m[1] - m[0] < 2) return;
      for (let x = w === "top" ? c + 1 : m[0]; x < m[1] && x < X.c1; x++) { const u = unit(X, r, x), k = r + w + u[0], L = hL(X, l, x); if (t.U[r + "," + x] || done[k] || !L) continue; done[k] = 1; const p = o[o.length - 1]; if (p && p[0] === r && p[4] === w && p[2] === u[0] && p[3] === L) p[2] = u[1]; else o.push([r, u[0], u[1], L, w]); } }));
    return o.map(([r, a, z, k, w]) => ({ updateBorders: { range: R4(id, r, a, z), [w]: unB(k) } })); }
  // 한 번에 보낼 요청 묶음(하나라도 틀리면 구글이 전부 거절한다). bak = 보관 탭 id(같은 칸 자리에 옮기기 전 모습을 둔다)
  function requests(X, ch, opt) {
    const t = target(X, ch, opt), id = X.id, bak = opt.bak, q = [], rs = runs(Object.values(t.U)); if (t.sigBad.length) return { stop: t.sigBad, q: [] };
    rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(bak, r, a, z) } }, { copyPaste: { source: R4(id, r, a, z), destination: R4(bak, r, a, z), pasteType: "PASTE_NORMAL" } }));
    rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(id, r, a, z) } }));
    const nn = X.tpl.none; if (!nn) return { stop: [{ why: "빈칸 본보기 없음" }], q: [] };
    // 빈칸 본보기가 이번에 덮이는 자리일 수 있어 맨 먼저 쓴다
    runs(t.vac).forEach(([r, a, z]) => { q.push({ repeatCell: { range: R4(id, r, a, z), cell: { note: "" }, fields: "note" } }, { copyPaste: { source: R4(id, nn[0], nn[1], nn[1] + 1), destination: R4(id, r, a, z), pasteType: "PASTE_NO_BORDERS" } }); });
    t.blocks.forEach(b => { if (b.how === "copy") q.push({ copyPaste: { source: R4(bak, b.from, b.a, b.z), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_NO_BORDERS" } });
      else if (b.how === "note") q.push({ copyPaste: { source: R4(bak, b.r, b.a, b.z), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_NORMAL" } });
      else { const tp = X.tpl[b.ch + "|" + b.bg] || X.tpl.any || nn, src = t.U[tp[0] + "," + tp[1]] ? bak : id; q.push({ copyPaste: { source: R4(src, tp[0], tp[1], tp[1] + 1), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_FORMAT" } }); if (b.bg) { const v = b.bg.split(",").map(x => x / 255); q.push({ repeatCell: { range: R4(id, b.r, b.a, b.z), cell: { userEnteredFormat: { backgroundColor: { red: v[0], green: v[1], blue: v[2] } } }, fields: "userEnteredFormat.backgroundColor" } }); }
        if (b.z - b.a > 1) q.push({ repeatCell: { range: R4(id, b.r, b.a, b.z), cell: {}, fields: "userEnteredValue,note" } }, { mergeCells: { range: R4(id, b.r, b.a, b.z), mergeType: "MERGE_ALL" } });
        q.push({ updateCells: { range: R4(id, b.r, b.a, b.a + 1), rows: [{ values: [{ userEnteredValue: typeof b.val === "number" ? { numberValue: b.val } : b.val === null ? {} : String(b.val)[0] === "\u0001" ? { formulaValue: b.val.slice(1) } : { stringValue: b.val }, note: b.note }] }], fields: "userEnteredValue,note" } }); return; }
      if (b.note !== b.was) q.push({ updateCells: { range: R4(id, b.r, b.a, b.a + 1), rows: [{ values: [{ note: b.note }] }], fields: "note" } }); });
    borders(X, t, id, opt.mark === undefined ? true : opt.mark).forEach(x => q.push(x)); return { q, t, rs, n: q.length };
  }
  // 쓴 뒤 검사: 모든 칸의 값 · 메모 · 바탕색 · 합친 칸. 다른 칸 목록을 돌려준다(값은 담지 않음)
  function check(X, Y, t) {
    const bad = [], q = X.rows; if (Y.c0 !== X.c0 || Y.c1 !== X.c1 || Y.rows.map(r => r.r + r.no).join() !== q.map(r => r.r + r.no).join()) return [{ why: "줄이나 날짜가 바뀜" }];
    const one = (Z, r, c) => { const v = Z.at[r + "," + c] || {}, m = Z.own[r + "," + c]; return [m && m[0] !== c ? "" : JSON.stringify(valOf(v)), m && m[0] !== c ? "" : v.note || "", rgb((v.userEnteredFormat || {}).backgroundColor), m ? m.join() : ""]; }, nn = one(X, X.tpl.none[0], X.tpl.none[1]);
    q.forEach(w => { for (let c = X.c0; c < X.c1; c++) { const b = t && t.inB[w.r + "," + c], y = one(Y, w.r, c); let x; if (b) x = [b.a === c ? JSON.stringify(b.val) : "", b.a === c ? b.note : "", b.bg || y[2], b.z - b.a > 1 ? b.a + "," + b.z : ""]; else if (t && t.U[w.r + "," + c]) x = [nn[0], "", nn[2], ""]; else x = one(X, w.r, c);
      const d = ["값", "메모", "색", "합친 칸"].filter((_, i) => x[i] !== y[i] && !(b && i === 2 && b.a !== c)); if (d.length) bad.push({ room: w.no, date: X.date[c], d: d.join("·") }); } }); return bad;
  }
  // 되돌리기: 보관 탭의 그 칸들을 그대로 다시. rs = requests가 돌려준 칸 묶음, X = 고치기 전에 읽은 것(선을 되살릴 때)
  function undo(X, rs, t, bak) { const q = [], id = X.id; rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(id, r, a, z) } })); rs.forEach(([r, a, z]) => q.push({ copyPaste: { source: R4(bak, r, a, z), destination: R4(id, r, a, z), pasteType: "PASTE_NORMAL" } }));
    return q.concat(beside(X, t, id), mine(X, t, id), tails(X, t, id)); }
  // ---------- 5. 윙스 파일 · 메모의 플랫폼 ----------
  // 방이 비어 있는 줄도 읽는다(readWings는 버린다): 빈 객실 칸에 9999를 넣고 같은 함수로 읽은 뒤 도로 비운다. 동은 같은 타입의 다른 줄에서 배운다(모르면 비워 두고 사람이 고름)
  function wings(wb, X, SDB, R) {
    const ws = wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }), tx = v => String(v == null ? "" : v).trim(); let hr = -1, c = -1;
    for (let i = 0; i < Math.min(aoa.length, 15) && hr < 0; i++) { const k = (aoa[i] || []).findIndex(v => /^(객실번호|Room No)$/i.test(tx(v))); if (k >= 0) { hr = i; c = k; } }
    if (hr >= 0) for (let i = hr + 1; i < aoa.length; i++) if ((aoa[i] || []).some(v => tx(v)) && !/\d/.test(tx(aoa[i][c]))) aoa[i][c] = "9999";
    const w2 = { SheetNames: ["w"], Sheets: { w: X.utils.aoa_to_sheet(aoa) } }, rd = SDB.readWings(w2); if (rd.error) return { error: rd.error }; const ota = R.addOta(rd.rows, w2, X), D = {}, multi = [];
    rd.rows.forEach(w => { if (w.room !== "9999" && w.type && !R.multiRoom(w)) { const m = D[w.type] = D[w.type] || {}; m[w.dong] = (m[w.dong] || 0) + 1; } });
    const rows = rd.rows.filter(w => { if (w.room === "9999") { const d = Object.keys(D[w.type] || {}); w.room = w.wingsRoom = ""; w.dong = d.length === 1 ? d[0] : ""; } else if (R.multiRoom(w)) { multi.push(w); return false; } return true; });
    return { rows, multi, lost: (ota.lost || []).length, hasOta: ota.has, hasSts: !rows.some(w => w.noSts), from: rows.reduce((a, w) => !a || w.ci < a ? w.ci : a, ""), to: rows.reduce((a, w) => w.ci > a ? w.ci : a, "") };
  }
  const CH = /아고다|고다|부킹|익스|트립|야놀자|여기어때|네이버|에어비앤비|비엔비|스테이션|링크페이|디다|웹베즈|현장/, chanOf = n => { const L = String(n || "").split("\n"), m = CH.exec(L.find(l => / - /.test(l)) || "") || CH.exec(String(n || "")); return m ? PLAT[m[0]] || m[0] : ""; };
  OPS.SheetFix = { wings, chanOf, read, slim, diff, arrange, clash, target, requests, check, undo, platOf, hL, vL, MARK, rgb, valOf, lockOf };
})(typeof window !== "undefined" ? window : globalThis);
