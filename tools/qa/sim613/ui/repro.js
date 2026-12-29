// 다시 만들기 틀: node repro.js 이름 [횟수]. 깨끗한 DB · 깨끗한 창에서 정해진 순서만 누른다.
const W = require('./world.js'), start = require('./server.js'), setClock = require('./clock.js'), { open } = require('./page.js'), { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { Client } = require((process.env.SIM_NM || '/tmp/claude-0/s/577859236258/scratchpad/npm/node_modules') + '/pg');
const w = +(process.env.SIM_W || 5), pgdir = `/tmp/sim613-w${w}`, pgport = 55700 + w, port = 9700 + w, SHOT = process.env.SHOT || '/tmp/claude-0/s/577859236258/scratchpad/shots';
fs.mkdirSync(SHOT, { recursive: true }); const LIB = fs.readFileSync(path.join(__dirname, 'inpage.js'), 'utf8'), CASES = require('./cases.js');
(async () => {
  const names = (process.argv[2] || '').split(',').filter(Boolean), n = +(process.argv[3] || 2), list = names.length ? names : Object.keys(CASES);
  const adm = new Client({ host: pgdir, port: pgport, user: 'postgres', database: 'postgres' }); await adm.connect(); const b = await chromium.launch(); let k = 0;
  for (const name of list) for (let i = 1; i <= n; i++) {
    const T0 = Date.parse(CASES[name].time || '2026-12-31T10:00:00+09:00'); setClock(pgdir, T0); await adm.query('drop database if exists rp with (force)'); await adm.query('create database rp template ops_seed');
    const srv = await start({ port, db: 'rp', pgdir, pgport }); W.USERS.forEach(u => srv.users.set(u.id, u)); const pages = [];
    const H = { srv, W, SHOT, name, i, T0, sleep: ms => new Promise(r => setTimeout(r, ms)), q: async (s, p) => (await srv.pool.query(s, p)).rows, docs: async c => (await srv.pool.query('select id, data from ops_docs where col=$1 order by id', [c])).rows,
      as: (key, f) => { const u = W.USERS.find(x => x.key === key); return srv.tx({ sub: u.id, role: 'authenticated', email: u.email }, f); },
      say: (key, body) => H.as(key, q => q.query('select public.chat_send(p_body => $1, p_client_id => $2) r', [body, 'case-' + (++k) + '-' + Date.now()])).then(r => r.rows[0].r),
      jump: async (P, ms) => { H.T0 += ms; setClock(pgdir, H.T0 + (Date.now() - H.w0)); await P.page.clock.fastForward(ms); }, w0: Date.now(),
      login: async (key, o = {}) => { const m = /maid|house|^fm$/.test(key); const P = await open(b, srv, port, W.USERS.find(x => x.key === key), { w: m ? 390 : 1440, h: m ? 780 : 900, mobile: m, time: new Date(H.T0 + Date.now() - H.w0).toISOString(), init: LIB, ...o }); pages.push(P); const p = P.page;
        P.tap = async (s, ms = 350) => { const l = typeof s === 'string' ? p.locator(s).filter({ visible: true }).first() : s; await l.click({ timeout: 5000 }); await p.waitForTimeout(ms); }; P.has = s => p.locator(s).filter({ visible: true }).count(); P.txt = s => p.locator(s).first().innerText().catch(() => ''); P.toast = () => p.evaluate(() => __sim.toast()); P.shot = x => p.screenshot({ path: `${SHOT}/${name}${x || ''}.png` });
        P.duty = async () => { let d = p.locator('dialog[open] [data-duty="start"]').filter({ visible: true }).first(); if (!(await d.count()) && !(await P.has('dialog[open]'))) d = p.locator('[data-duty="start"]').filter({ visible: true }).first(); if (await d.count()) { await d.click(); await p.waitForTimeout(600); } const ok = p.locator('dialog[open] button', { hasText: /확인했습니다|Got it/ }).filter({ visible: true }).first(); if (await ok.count()) { await ok.click(); await p.waitForTimeout(400); } if (await P.has('#dlgX')) await P.tap('#dlgX'); };
        P.go = async t => { await p.evaluate(t => { const d = document.getElementById('dlg'); if (d.open) d.close(); let e = document.querySelector(`[data-tab="${t}"]`); if (!e) { e = document.createElement('button'); e.dataset.tab = t; document.body.appendChild(e); } e.click(); }, t); await p.waitForTimeout(500); };
        P.room = async id => { await p.evaluate(id => { const d = document.getElementById('dlg'); if (d.open) d.close(); const e = document.createElement('button'); e.dataset.room = id; document.getElementById('view').appendChild(e); e.click(); e.remove(); }, id); await p.waitForTimeout(700); };
        P.st = id => p.evaluate(id => { const b = document.getElementById('dlg'); return b && b.open ? b.innerText.slice(0, 200) : ''; }, id);
        return P; } };
    let r; try { r = await Promise.race([CASES[name].run(H), new Promise((_, j) => setTimeout(() => j(new Error('시간 초과 40초')), 40000))]); } catch (e) { r = { err: String(e.message).slice(0, 300) }; }
    console.log(`[${name} #${i}]`, JSON.stringify(r), pages.flatMap(P => P.log.filter(l => l.k === 'pageerror')).slice(0, 3)); for (const P of pages) await P.ctx.close().catch(() => {}); await srv.close();
  }
  await b.close(); await adm.end(); process.exit(0);
})();
