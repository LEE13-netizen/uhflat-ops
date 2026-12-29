// 「오늘 가능」 셈(web/avail.js remain · outs · due)을 실제 창고 모형과 견준다. node avail-fuzz.js --n 200000 --seed 1
global.window = global; global.OPS = {}; const Av = require('../../../../web/avail.js'); const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; };
let a = arg('seed', 1) >>> 0; const R = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; const pick = L => L[Math.floor(R() * L.length)];
const N = arg('n', 100000), bad = {}; let acts = 0;
for (let k = 0; k < N; k++) { let t = 1000, shelf = 20 + Math.floor(R() * 10), c = null, D = [], B = [], log = [], id = 0; const out = new Map();
  const n = 6 + Math.floor(R() * 14);
  for (let i = 0; i < n; i++) { t += 1 + Math.floor(R() * 50); acts++; const z = R(), open = D.filter(d => !d.done && !d.cancel && !d.fail), gone = D.filter(d => d.done && !d.cancel && !d.fail && !B.some(r => r.dlv === d.id && r.how !== 'move'));
    if (z < .15) { c = { n: shelf, at: t }; log.push('적음 ' + shelf); }
    else if (z < .45) { D.push({ id: 'd' + (++id), items: { topper: 1 + Math.floor(R() * 3) }, roomId: 'main-' + (200 + Math.floor(R() * 5)), at: t }); log.push('접수 d' + id + ' ' + D[D.length - 1].items.topper); }
    else if (z < .58 && open.length) { const d = pick(open); if (!d.go) { d.go = { at: t }; shelf -= d.items.topper; log.push('출발 ' + d.id); } }
    else if (z < .75 && open.length) { const d = pick(open); if (!d.go) shelf -= d.items.topper; d.done = { at: t }; log.push('완료 ' + d.id); }
    else if (z < .84 && open.length) { const d = pick(open), w = pick(['fail', 'cancel']); if (d.go) shelf += d.items.topper; d[w] = { at: t }; log.push(w + ' ' + d.id); }
    else if (z < .88 && D.some(d => d.fail)) { const d = pick(D.filter(d => d.fail)); d.fail = null; d.go = null; d.done = null; log.push('다시 ' + d.id); }
    else if (gone.length) { const d = pick(gone), h = pick(['all', 'part', 'move']), q = d.items.topper, g = h === 'all' ? q : h === 'part' ? Math.floor(R() * (q + 1)) : 0; const old = B.findIndex(r => r.dlv === d.id); if (old >= 0) B.splice(old, 1); B.push({ dlv: d.id, how: h, to: 'main-299', items: g ? { topper: g } : {}, at: t }); shelf += g; log.push(h + ' 회수 ' + d.id + ' ' + g); }
    if (!c) continue; const r = Av.remain(c, D, B.filter(x => x.how !== 'move'), 'topper'), wait = D.filter(d => !d.go && !d.done && !d.cancel && !d.fail).reduce((s, d) => s + d.items.topper, 0);
    if (r.shelf !== shelf || r.n !== shelf - wait) { const key = (r.shelf - shelf) + ' | ' + log.slice(-1)[0].replace(/[d\d]+/g, '').trim(); (bad[key] = bad[key] || { n: 0, ex: null }).n++; if (!bad[key].ex || log.length < bad[key].ex.length) bad[key].ex = log.slice(); break; }
    const o = Av.outs(D, B).length, o2 = D.filter(d => d.done && !d.cancel && !d.fail && !B.some(x => x.dlv === d.id && x.how !== 'move')).length; if (o !== o2) bad['나가 있는 수'] = { n: 1, ex: log.slice() }; } }
console.log(JSON.stringify({ 판: N, 동작: acts })); Object.entries(bad).sort((x, y) => y[1].n - x[1].n).slice(0, 12).forEach(([k, v]) => console.log(v.n, k, v.ex.join(' → ')));
