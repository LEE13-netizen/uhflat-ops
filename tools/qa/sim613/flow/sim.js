// 하루 업무 흐름 무작위 시뮬레이션. node sim.js --seed 1 --acts 2000 --days 3 [--trace 파일] [--stop N]
const fs = require('fs'); const { World, STAFF, addDays, ymd, at, same } = require('./world.js'), { cands, click, fill, vis, quick, place } = require('./drive.js'), seedcfg = require('./seedcfg'), oracle = require('./oracle'), direct = require('./acts');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const MODES = [ // [이름, 설정] — 씨앗마다 돌아가며
  { nm: 3, na: 3, fm: 3, fa: 2 }, { nm: 5, na: 4, fm: 3, fa: 3, pNo: .01, pLost: .02 }, { nm: 3, na: 2, fm: 2, fa: 2, start: '2026-12-30', hm: '14:00' }, { nm: 4, na: 4, fm: 2, fa: 2, start: '2027-01-30', hm: '20:00', pLost: .03 }, { nm: 14, na: 15, fm: 9, fa: 7, big: 1 } ];
async function run(seed, opt = {}) {
  const m = opt.mode !== undefined ? MODES[opt.mode] : Object.assign({}, MODES[seed % 50 === 7 && !process.env.BUSY ? 4 : seed % 4], process.env.BUSY ? { nm: 1, na: 1 } : {}), w = new World(Object.assign({ seed, days: opt.days || 4, start: '2026-12-29', hm: '08:00' }, m)), R = w.rand;
  const acts = opt.acts || 2000, gap = (opt.days || 4) * 864e5 / acts, tr = []; w.tr = tr; w.found = []; w.stat = {}; w.recent = [];
  seedcfg(w); w.syncResv(1); w.makeSheet(w.today()); w.syncClean(); const O = oracle(w); require('./more.js')(w, O);
  const need = m.big ? STAFF : (() => { const by = f => STAFF.filter(f), one = L => L[Math.floor(R() * L.length)], L = new Set([one(by(s => s.dept === 'FO')), one(by(s => s.dept === 'HK' && s.head)), one(by(s => s.title === '하우스맨')), one(by(s => s.dept === 'HK' && !s.head && !s.title)), one(by(s => s.dept === 'FM'))]); STAFF.forEach(s => { if (R() < (opt.fast ? .15 : .5)) L.add(s); }); return STAFF.filter(s => L.has(s)); })();
  const crew = need;   // 매번 5~9명(부서마다 1명 이상). 큰 호텔은 14명 모두
  for (const u of crew) await w.login(u);
  let day = w.today(), nextResv = w.now + 9e5, nextClean = w.now + 36e5, sheetDone = true;
  const say = (k, s) => { tr.push(new Date(w.now + 9 * 36e5).toISOString().slice(5, 16) + ' ' + k + ' ' + s); if (tr.length > 4000) tr.shift(); };
  for (let n = 0; n < acts; n++) {
    const h = new Date(w.now + 9 * 36e5).getUTCHours(); w.now += Math.floor(-Math.log(1 - R() * .999) * gap * (h < 7 ? 2.2 : h < 9 ? 1.2 : h < 18 ? .62 : 1.1));
    const T = w.today();
    if (T !== day) { O.dayEnd(day, T); day = T; sheetDone = false; w.syncResv(1); say('연동', '자정'); }
    if (!sheetDone && new Date(w.now + 9 * 36e5).getUTCHours() >= 8) { sheetDone = true; w.makeSheet(T); w.syncClean(); say('연동', '청소표'); }
    if (w.now > nextResv) { nextResv = w.now + 9e5; if (R() < (process.env.BUSY ? .95 : .55)) { const c = w.churn(); if (c) say('예약표', c); } const r = w.syncResv(R() < .85); if (r.apply.hold) say('연동', '예약표 크게 바뀜'); O.synced(); }
    if (w.now > nextClean && w.sheet && w.sheet.d === T) { nextClean = w.now + 36e5; if (R() < .6) { const c = w.churnSheet(); if (c) say('청소표', c); } w.syncClean(); }
    let P = w.pick(w.pages);
    if (P.g.__reload || R() < .002) { const i = w.pages.indexOf(P), ls = P.g.localStorage; w.srv.clients.splice(w.srv.clients.indexOf(P.k), 1); w.pages.splice(i, 1); P = await w.login(P.user, ls); w.pages.splice(w.pages.indexOf(P), 1); w.pages.splice(i, 0, P); say(P.user.name, '새로고침'); }
    if (!P.frozen && R() < .004) P.frozen = w.now + 36e5 * R() * 3; if (P.frozen && P.frozen < w.now) P.frozen = 0;
    await w.look(P, !P.frozen && R() > .06);
    if (opt.fast && R() < (process.env.BUSY ? .55 : .22) && !P.frozen && !P.document.querySelector('dialog[open]')) { P.g.__quiet = true; const k = await direct(P, w, O); if (k) { say(P.user.name, '바로 ' + k); w.now += 20; await w.flush(); await w.flush(); await P.tick(3); if (P.document.querySelector('#warnDlg[open]')) { const b = P.document.querySelector(`#warnDlg [data-warn="${R() < .7 ? 1 : 0}"]`); if (b) { await click(P, w, b); await w.flush(); await w.flush(); } } if (P.errors.length) P.errors.splice(0).forEach(e => O.report('화면 오류', (e && e.stack ? e.stack.split('\n').slice(0, 4).map(x => x.trim()).join(' | ') : String(e)), k)); if (n % 150 === 149) { w.pages.forEach(p => { p.g.__quiet = false; }); await O.check(); } continue; } }
    const D0 = P.document, modal = D0.querySelector('dialog[open]') || D0.querySelector('.cmenu'), fast = opt.fast && !modal && R() > .04; P.g.__quiet = !!(opt.fast && !(R() < .02));
    if (!fast && !modal && opt.fast) { P.g.__quiet = false; P.A.render(); }
    const L = fast ? quick(P, w) : cands(P); if (!L.length) { w.stat.none = (w.stat.none || 0) + 1; const d = P.document.getElementById('dlg'); if (d && d.open) d.close(); continue; }
    // 최근에 누른 것은 덜 누른다(같은 창에서 맴돌지 않게)
    const rc = P.rc || (P.rc = {}); let s = 0; L.forEach(x => { x.w /= 1 + (rc[x.key] || 0); s += x.w; }); let r = R() * s, c = L[0]; for (const x of L) { r -= x.w; if (r <= 0) { c = x; break; } }
    Object.keys(rc).forEach(k => { rc[k] *= .8; }); rc[c.key] = (rc[c.key] || 0) + 1; w.stat[P.user.dept + ':' + c.key] = (w.stat[P.user.dept + ':' + c.key] || 0) + 1;
    place(P, c); fill(P, w, c.e.closest('form, tr, .srow, .vipbox, .sedit, .acts, [data-fsrow], dialog, section')); const lab = (c.e.getAttribute('data-id') || c.e.getAttribute('data-room') || c.e.getAttribute('data-open') || (c.e.closest('[data-fsrow]') || { getAttribute() { return ''; } }).getAttribute('data-fsrow') || '') + ' "' + (c.e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '"' + (P.frozen ? ' (오래된 화면)' : '');
    say(P.user.name, c.key + ' ' + lab); w.cur = { P, c, n }; const dbl = R() < .06, W0 = w.srv.nWrites;
    await click(P, w, c.e); if (dbl && c.e.isConnected && vis(c.e) && !c.e.hasAttribute('disabled')) { say(P.user.name, '  (연타)'); await click(P, w, c.e); } w.now += 20; await w.flush(); await w.flush(); await P.tick(3); await w.flush();
    if (R() < .5) { await w.flush(); P.k.deliver(); await P.tick(2); }
    if (P.errors.length) { P.errors.splice(0).forEach(e => O.report('화면 오류', (e && e.stack ? e.stack.split('\n').slice(0, 4).map(x => x.trim()).join(' | ') : String(e)).replace(/\d{10,}/g, 'N'), c.key)); }
    if (!opt.fast) O.html(P); if (n % (opt.fast ? 150 : 50) === (opt.fast ? 149 : 49)) { w.pages.forEach(p => { p.g.__quiet = false; }); await O.check(); } if (opt.stop && w.found.length >= opt.stop) break;
  }
  w.pages.forEach(p => { p.g.__quiet = false; }); await O.check(); return w;
}
module.exports = { run };
if (require.main === module) (async () => {
  let fin = 0; process.on('exit', () => { if (!fin) { console.error('중간에 멈춤 — 기다리는 약속이 끝나지 않음 씨앗 ' + arg('seed') + ' ' + (global.__at || '')); process.exitCode = 3; } });
  process.on('unhandledRejection', e => { rej.push(e && e.stack ? e.stack.split('\n').slice(0, 4).map(x => x.trim()).join(' | ') : String(e)); }); const rej = [];
  const s0 = +arg('seed', 1), n = +arg('n', 1), out = arg('out', ''), secs = +arg('secs', 0), t0 = Date.now(), F = new Map(), M = new Map(), den = new Map(), stat = {}; let tot = 0, wr = 0, runs = 0;
  for (let i = 0; i < n; i++) { if (secs && Date.now() - t0 > secs * 1000) break; const seed = s0 + i; let w; try { w = await run(seed, { acts: +arg('acts', 2000), days: +arg('days', 4), mode: arg('mode') === undefined ? undefined : +arg('mode'), stop: +arg('stop', 0), fast: +arg('fast', 0) }); } catch (e) { console.error('시뮬레이터 오류 씨앗 ' + seed + ' ' + (e && e.stack || e).split('\n').slice(0, 5).join(' | ')); continue; } runs++;
    Object.entries(w.stat).forEach(([k, v]) => { stat[k] = (stat[k] || 0) + v; tot += v; }); wr += w.srv.nWrites; w.srv.denied.forEach((v, k) => den.set(k, (den.get(k) || 0) + v)); w.mine.forEach((v, k) => M.set(k, (M.get(k) || 0) + v));
    w.found.forEach(f => { const k = f.k + ' :: ' + f.sig, o = F.get(k) || { n: 0, seeds: new Set(), ex: f }; o.n++; if (o.seeds.size < 6) o.seeds.add(seed); F.set(k, o); }); if (arg('trace') && n === 1) fs.writeFileSync(arg('trace'), w.tr.join('\n')); }
  rej.forEach(r => { const k = '잡히지 않은 오류 :: ' + r, o = F.get(k) || { n: 0, seeds: new Set(), ex: { d: r } }; o.n++; F.set(k, o); });
  const res = { s0, runs, acts: tot, writes: wr, ms: Date.now() - t0, found: [...F].map(([k, o]) => ({ k, n: o.n, seeds: [...o.seeds], d: o.ex.d, at: o.ex.at })).sort((a, b) => b.n - a.n), denied: [...den], mine: [...M], stat };
  if (out) fs.writeFileSync(out, JSON.stringify(res)); else { console.log(JSON.stringify({ runs, acts: tot, writes: wr, msPer: (res.ms / tot).toFixed(1) })); res.found.slice(0, 40).forEach(f => console.log(f.n, f.k.slice(0, 260), f.seeds, '\n     ', String(f.d).slice(0, +arg('dl', 1200)))); console.log('거절', res.denied); if (arg('stat')) console.log(Object.entries(stat).sort((a, b) => b[1] - a[1]).map(x => x.join(' ')).join(', ')); if (arg('mine')) console.log(res.mine.sort().map(x => x.join(' ×')).join('\n')); }
  fin = 1; process.exit(0);
})();
