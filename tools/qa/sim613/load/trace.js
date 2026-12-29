// 실제 화면이 처음 열 때부터 SEC초 동안 서버에 보내는 것(직급별). 결과 = 부하 도구의 기준
const W = require('./world.js'), start = require('./server.js'), { open } = require('./page.js'), { chromium } = require('playwright'), setClock = require('./clock.js');
const pgdir = process.env.SIM_PG, pgport = +process.env.SIM_PGPORT, SEC = +(process.argv[2] || 100);
(async () => { setClock(pgdir, Date.parse(W.TODAY + 'T09:00:00+09:00'));
  const srv = await start({ port: 9616, db: process.env.SIM_DB || 'ops_seed', pgdir, pgport }); W.USERS.forEach(u => srv.users.set(u.id, u)); srv.log = [];
  const b = await chromium.launch(), t0 = Date.now(), P = [];
  for (const k of ['fo', 'maid', 'house', 'hkhead', 'fm', 'owner']) { const u = W.USERS.find(u => u.key === k), t = Date.now(); const p = await open(b, srv, 9616, u, { time: W.TODAY + 'T09:00:00+09:00', mobile: k === 'maid' || k === 'fm', w: k === 'maid' || k === 'fm' ? 390 : 1440, h: k === 'maid' || k === 'fm' ? 844 : 900 }); P.push([k, u, t, p]); }
  await new Promise(r => setTimeout(r, SEC * 1000));
  const O = {};
  for (const [k, u, t, p] of P) { O[k] = srv.log.filter(x => x.uid === u.id.slice(-2)).map(x => ({ at: x.t - t, ms: x.ms, n: x.n, m: x.m, p: x.p, q: x.q || '', b: x.body || '', st: x.st })); }
  require('fs').writeFileSync(process.env.OUT || '/dev/stdout', JSON.stringify(O, null, 1));
  for (const k in O) { const L = O[k], F = L.filter(x => x.at < 15000); console.log(k, '처음 15초', F.length, '건', (F.reduce((s, x) => s + (x.n || 0), 0) / 1024 | 0) + 'KB', '| 그 뒤', L.length - F.length, '건', '오류', L.filter(x => x.st >= 400).length); }
  await b.close(); await srv.close(); process.exit(0); })();
