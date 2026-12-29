// A1: 예약표 → 스크립트 해석 → 서버 검사 · 두 해 합치기 · 계산 → 진실과 비교. 실행: node a1.js <시작 씨앗> <횟수> [모드]
const L = require('./lib.js'), Wd = require('./world.js'), { rng, add, C, RM, CT, gs } = L;
const TS = ['2026-12-31', '2027-01-01', '2027-01-01', '2027-01-02', '2027-01-03', '2026-12-30', '2027-01-15', '2027-02-01', '2027-02-14', '2027-02-28', '2027-03-01', '2026-12-20'];
const FN = y => '01. ' + y + ' [가짜] 예약표';
function one(seed, opt) {
  const r = rng(seed); L.resetG(); const T = opt.T || r.pick(TS), hm = r.pick([[0, 1], [0, 30], [9, 0], [14, 20], [23, 50], [23, 59]]), now = Date.parse(T + 'T' + String(hm[0]).padStart(2, 0) + ':' + String(hm[1]).padStart(2, 0) + ':30+09:00');
  const W = Wd.makeWorld(r, { T, nMain: r.i(6, 18), nAnnex: r.i(6, 18), det: r.pick([0, 0.5, 1]), gap: r.pick([0.1, 0.35, 0.6]), red: r.pick([0, 0.9, 1]) });
  const NY = '2027-01-01', mode = opt.mode || (T >= '2026-12-20' && T < '2027-03-01' ? r.pick(['none', 'full', 'full', 'empty', 'partial', 'moved']) : 'none');
  const lo = add(T, -45), hi = add(T, 91); let old = W.rooms, neu = null; const iso = ms => new Date(ms).toISOString(); let mo = now - r.i(1, 50) * 60e3, mn = now - r.i(1, 50) * 60e3;
  if (mode === 'moved') { // 앞 해 파일은 30시간 전에 멈춤 → 그 뒤 고친 것은 새 파일에만
    mo = now - 30 * 3600e3; old = {}; for (const id in W.rooms) old[id] = W.rooms[id].filter(b => !(b.s > T && b.s >= NY && r.p(0.1))); }
  if (mode !== 'none') { neu = {}; for (const id in W.rooms) neu[id] = mode === 'empty' ? [] : W.rooms[id].filter(b => mode !== 'partial' || r.p(0.6)); }
  const parse = (rooms, y, a, z, from) => { const api = Wd.render(W, rooms, y, a, z, { from }); return JSON.parse(JSON.stringify(gs.resvParse_(api, T, 7, true))); };
  const o = parse(old, 2026, lo, hi), files = [{ id: 'f26', name: FN(2026), modifiedTime: iso(mo) }]; if (neu) files.push({ id: 'f27', name: FN(2027), modifiedTime: iso(mn) });
  const pick = C.pickFile(files, now); if (!pick.ok) return { bad: [['pick', pick.code]] };
  let stays = C.clean(o.stays), hid = C.cleanHid(o.hid), warn = [], own = null;
  if (neu && pick.parts.length > 1) { const n = parse(neu, 2027, lo > NY ? lo : NY, hi, NY); const m = C.mergeYears({ old: stays, neu: C.clean(n.stays), oldHid: hid, newHid: C.cleanHid(n.hid), newYear: 2027, oldMod: files[0].modifiedTime, newMod: files[1].modifiedTime, nowMs: now, CT }); stays = m.stays; hid = m.hid; warn = m.warn; own = m.own; }
  if (C.noPast(stays, now)) return { bad: [['nopast', mode]] };
  const res = C.compute({ stays, hid, nowMs: now, prop: null, days: {}, busy: [], ROOMS: RM, CT, file: {} });
  const bad = [], day = res.apply.days[T], nx = res.apply.days[add(T, 1)];
  const gr = {}; res.guests.forEach(x => (gr[x.room] = gr[x.room] || []).push(x));
  const ml = new Set(); for (const id in W.rooms) { const q = W.rooms[id]; for (let i = 1; i < q.length; i++) if (q[i].s.slice(8) === '01' && add(q[i - 1].e, 1) === q[i].s && (q[i].ch === q[i - 1].ch || q[i].style === 'c' || q[i - 1].style === 'c' || q[i - 1].ch && q[i - 1].s < q[i].s.slice(0, 7) && q[i - 1].second === 'none' || q[i - 1].ext) && q[i].s >= add(T, -45) && q[i].s <= add(T, 91)) ml.add(id); }
  let skipped = 0;
  for (const id in W.rooms) for (const [D, dd] of [[T, day], [add(T, 1), nx]]) {
    if (opt.skip && ml.has(id)) { skipped++; continue; } const t = Wd.truth(W, id, D), x = dd[id]; if (!x) { bad.push(['noroom', id]); continue; }
    if (x.stay !== t.stay) bad.push(['state', D === T ? '오늘' : '내일', t.stay + '→' + x.stay, x.ask ? 'ask' : (x.flags || []).length ? 'flag' : 'silent', id, D]);
    if (D !== T) continue;
    const cov = (gr[id] || []).filter(q => q.ci <= T && T < q.out); if (cov.length > 1) bad.push(['dup', id]);
    if (t.t && t.t.style !== 'c') { const q = cov[0]; if (!q) bad.push(['noguest', id]); else { if (q.name && q.name.replace(/\W/g, '') !== t.t.g.name.replace(/\W/g, '') && q.name !== t.t.g.name) { const other = W.B.find(b => b.g.name === q.name); bad.push(['name', other && other.room === id ? '같은 방 다른 손님' : other ? '다른 방 손님' : '이름 아님', x.ask ? 'ask' : 'silent', id, q.name + '≠' + t.t.g.name]); } if (q.ci !== t.t.s && t.t.s >= lo) bad.push(['ci', id, q.ci + '≠' + t.t.s]); if (q.out !== add(t.t.e, 1) && t.t.e < hi) bad.push(['out', id, q.out + '≠' + add(t.t.e, 1)]); } }
    if (!t.t && cov.length) bad.push(['ghost', id]);
  }
  return { bad, T, mode, warn, own, W, res };
}
module.exports = { one };
if (require.main === module) { const [s0, n, mode, TT] = [+process.argv[2] || 1, +process.argv[3] || 100, process.argv[4], process.argv[5]]; const cnt = {}, ex = {}; let sims = 0, chk = 0; const t0 = Date.now();
  for (let s = s0; s < s0 + n && require('../lim.js').ok(s - s0); s++) { let R; try { R = one(s, { skip: !process.env.ALL, mode: mode && mode !== '-' ? mode : undefined, T: TT }); } catch (e) { R = { bad: [['THROW', e.message.slice(0, 80)]] }; } sims++; if (R.W) chk += Object.keys(R.W.rooms).length;
    R.bad.forEach(b => { const k = [b[0], (R.T || '').slice(5), R.mode, ...(b[0] === 'state' ? b.slice(1, 4) : b[0] === 'name' ? b.slice(1, 3) : b[0] === 'THROW' || b[0] === 'pick' ? [b[1]] : [])].join(' | '); cnt[k] = (cnt[k] || 0) + 1; (ex[k] = ex[k] || []).length < 2 && ex[k].push(s + ':' + b.slice(1).join(' ')); }); }
  console.log(JSON.stringify({ sims, rooms: chk, ms: Date.now() - t0 })); Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([k, v]) => console.log(v, k, ' e.g.', ex[k][0])); }
