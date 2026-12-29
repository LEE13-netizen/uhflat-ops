// 가짜 예약 세계: 방마다 손님(진실)을 놓고, 직원이 적는 방식대로 예약표(구글 응답 꼴)를 그린다
const L = require('./lib.js'); const { add, ser, diff, ME } = L;
function makeWorld(r, o) {
  const T = o.T, A = add(T, -(o.back || 60)), Z = add(T, o.fwd || 60), W = { T, A, Z, rooms: {}, B: [] };
  const nos = { main: [], annex: [] }; for (let i = 0; i < o.nMain; i++) nos.main.push(String((3 + Math.floor(i / 14)) * 100 + 1 + i % 14)); for (let i = 0; i < o.nAnnex; i++) nos.annex.push(String((5 + Math.floor(i / 20)) * 100 + 1 + i % 20));
  W.nos = nos;
  for (const b of ['main', 'annex']) for (const no of nos[b]) { const id = b + '-' + no, li = W.rooms[id] = []; let d = add(A, r.i(0, 3));
    while (d < Z) {
      if (r.p(o.gap ?? 0.35)) { d = add(d, r.i(1, 4)); continue; }
      const n = r.p(0.06) ? r.i(10, 45) : r.p(0.3) ? r.i(3, 8) : r.i(1, 3), ch = o.ch1 ? L.CHS[0] : r.pick(L.CHS), x = { room: id, s: d, e: add(d, n - 1), ch, g: L.guest(r), style: r.p(o.det ?? 0.5) ? 'b' : r.p(o.nomemo ?? 0.04) ? 'c' : 'a', amt: r.i(80, 300) * 1000 };
      x.resNo = L.resno(r, ch); if (n >= 2 && r.p(o.ext ?? 0.06)) { x.ext = add(d, r.i(1, n - 1)); x.extNo = r.p(0.5); }   // 연장 칸
      x.mk = r.p(o.red ?? 0.9); x.second = r.p(0.75) ? 'same' : r.p(0.5) ? 'none' : 'short'; x.cross = r.p(o.cross ?? 0.03);
      li.push(x); W.B.push(x); d = add(x.e, 1);
    } }
  return W;
}
// 예약 하나 → 시트 칸들 [{s,e,cm,v,red}]
function cellsOf(b, from) {
  let s0 = b.s; const out = []; if (b.e < (from || '')) return out;
  const cuts = new Set(); if (b.ext) cuts.add(b.ext);
  if (!b.cross) for (let m = ME(b.s); m < b.e; m = ME(add(m, 1))) cuts.add(add(m, 1));
  if (from && b.s < from) cuts.add(from);
  const seg = []; for (const c of [...cuts].sort()) { if (c > s0) { seg.push([s0, add(c, -1)]); s0 = c; } } seg.push([s0, b.e]);
  seg.forEach(([s, e], i) => { if (from && e < from) return;
    let cm = L.memo(b); if (i) { if (b.ext && s >= b.ext) { if (s === b.ext || b.second !== 'none') cm = '연장\n' + cm; else cm = '연장'; } else if (b.second === 'none') cm = ''; else if (b.second === 'short') cm = b.ch + ' - 직원\n' + b.g.name; }
    out.push({ s, e, cm, v: i ? 0 : b.amt, mR: i > 0 && s.slice(8) === '01' && b.mk && !(b.ext === s), mL: i < seg.length - 1 && add(e, 1).slice(8) === '01' && b.mk && !(b.ext === seg[i + 1][0]) }); });
  return out;
}
const RED = { style: 'SOLID', color: { red: 1 } };
// 방별 예약 → 구글 응답 JSON. tabYear = 탭 이름의 해, lo~hi = 날짜 칸
function render(W, rooms, tabYear, lo, hi, o) {
  o = o || {}; const s0 = ser(lo), n = ser(hi) - s0 + 1, sheets = [], GAP = o.gapCols || 0;   // gapCols: 실제 구글처럼 앞 날짜 열은 받지 않았지만 자리는 있고, 합친 칸은 범위 밖 시작도 그대로 온다
  for (const [b, nm] of [['main', '본관'], ['annex', '신관']]) { const nos = W.nos[b]; if (!nos.length) continue;
    const rowData = [{ values: [] }, { values: [] }], merges = [], C0 = 3; const hv = []; hv[0] = S('동'); hv[1] = S('호수'); hv[2] = S('객실명'); for (let i = 0; i < n; i++) hv[C0 + i] = N(s0 + i); rowData.push({ values: fill(hv) });
    nos.forEach((no, k) => { const R = 3 + k, v = []; v[0] = S('A'); v[1] = N(+no); v[2] = S('Type ' + (k % 5));
      (rooms[b + '-' + no] || []).forEach(x => { (x.raw || cellsOf(x, o.from)).forEach(c => { if (c.e < lo || c.s > hi) return; const a = Math.max(ser(c.s), s0) - s0, z = Math.min(ser(c.e), s0 + n - 1) - s0; const cell = c.txt ? S(c.txt) : N(c.v); if (c.cm) cell.note = c.cm; if (c.mR || (c.mL && a === z)) br(cell); v[C0 + a] = Object.assign(v[C0 + a] || {}, cell); if (c.mL) { v[C0 + z] = v[C0 + z] || {}; br(v[C0 + z]); } if (z > a) merges.push({ startRowIndex: R, endRowIndex: R + 1, startColumnIndex: C0 + GAP + (GAP ? Math.max(ser(c.s) - s0, -GAP) : a), endColumnIndex: C0 + GAP + (GAP ? ser(c.e) - s0 : z) + 1 }); }); });
      rowData.push({ values: fill(v) }); });
    if (GAP) { rowData.forEach((x, i) => { x.cut = x.values.splice(C0); }); }
    sheets.push({ properties: { title: tabYear + '(' + nm + ')' }, merges, data: (GAP ? [{ startRow: 0, startColumn: C0 + GAP, rowData: rowData.map(x => { const v = { values: x.cut }; delete x.cut; return v; }) }] : []).concat([{ startRow: 0, startColumn: 0, rowData, rowMetadata: rowData.map((_, i) => (o.hid && o.hid.has(b + '-' + nos[i - 3]) ? { hiddenByUser: true } : {})) }]) }); }
  return { sheets };
}
const S = t => ({ effectiveValue: { stringValue: t } }), N = v => ({ effectiveValue: { numberValue: v } }), br = c => { c.userEnteredFormat = { borders: { top: RED, bottom: RED } }; }, fill = v => Array.from(v, x => x || {});
// 진실: 그날 상태
function truth(W, id, T) { const li = W.rooms[id], y = add(T, -1), a = li.find(b => b.s <= y && y <= b.e), t = li.find(b => b.s <= T && T <= b.e); return { a, t, stay: a ? (a === t ? '연박' : t ? '퇴실·입실' : '퇴실') : t ? '입실' : '공실' }; }
module.exports = { makeWorld, cellsOf, render, truth };
