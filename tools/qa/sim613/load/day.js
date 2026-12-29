// 하루치를 실제 서버 규칙으로 한 번 다 한다(가상 시각 07:00~23:00) → 이 하루를 과거로 복사해 30~365일을 만든다. 사용: node day.js DB
const W = require('./world.js'), start = require('./server.js'), setClock = require('./clock.js'), S = require('./staff.js'), { Client } = require(process.env.SIM_NM + '/pg');
const pgdir = process.env.SIM_PG, pgport = +process.env.SIM_PGPORT, db = process.argv[2];
(async () => { const c = new Client({ host: pgdir, port: pgport, user: 'postgres', database: db }); await c.connect(); const L = S.staff(200); await S.put(c, L);
  for (const t of ['private.biz_audit','public.chat_msgs','private.ops_svc_log','private.chat_out']) await c.query(`select setval(pg_get_serial_sequence('${t}', '${t.endsWith("svc_log") ? "seq" : "id"}'), 50000000)`).catch(e => console.log(t, e.message));
  const T0 = Date.parse(W.TODAY + 'T07:00:00+09:00'); let vt = T0; setClock(pgdir, vt); const now = () => vt;
  const srv = await start({ headless: true, max: 4, db, pgdir, pgport }), err = {}, cnt = {};
  const call = async (u, m, n, b) => { const k = m === 'rpc' ? n + (b.p_col ? ' ' + b.p_col : '') : 'post ' + (b.col || n); cnt[k] = (cnt[k] || 0) + 1; const cl = { sub: u.id, role: 'authenticated', app_metadata: {} };
    try { if (m === 'rpc') return JSON.parse((await srv.rpc(n, JSON.stringify(b), cl)).rows); await srv.rest({ method: 'POST', headers: {} }, n, new URLSearchParams(), JSON.stringify(b), cl); } catch (e) { const q = k + ': ' + e.message.slice(0, 90); err[q] = (err[q] || 0) + 1; } };
  const A = require('./acts.js')({ call, now, T: () => W.TODAY, staff: L }), R = (await c.query(`select data from ops_docs where col='roomDays' and id=$1`, [W.TODAY])).rows[0].data;
  const pick = (k, b) => { const Z = L.slice(0, 50).filter(u => u.k === k && (!b || u.b === b)); return Z[Math.random() * Z.length | 0]; }, B = r => r.split('-')[0], maidOf = r => L.find(u => u.name === R.assign[r]) || pick('house', B(r));
  const P = []; const at = (h, f) => P.push([T0 + (h - 7) * 36e5, f]), rnd = (a, b) => a + Math.random() * (b - a);
  const rooms = Object.keys(R.rooms), stay = r => R.rooms[r].stay; let nO = 0, nS = 0, nA = 0;
  for (const u of L.slice(0, 40)) { const h = rnd(7.9, 9.2); at(h, () => A.duty(u, 'start')); at(h + .02, () => A.recv(u)); at(rnd(17.5, 19), () => A.hand(u)); at(19.1, () => A.duty(u, 'end')); }
  for (const r of rooms) { const s = stay(r);
    if (/^퇴실/.test(s)) { nO++; const h = rnd(9, 11.8); at(h, () => A.co(pick('fo'), r)); at(h + rnd(.2, 1.5), () => A.start(maidOf(r), r)); at(h + 2.2, () => A.cleaned(maidOf(r), r)); at(h + 2.7, () => A.done(pick('house', B(r)), r)); }
    if (/입실$/.test(s)) { nA++; at(rnd(15, 21), () => A.ci(pick('fo'), r)); }
    if (s === '연박' && R.rooms[r].clean) { nS++; if (Math.random() < .5) at(rnd(8.5, 11), () => A.req(pick('fo'), r)); const h = rnd(12, 15); at(h, () => A.start(maidOf(r), r)); at(h + .5, () => A.sdone(maidOf(r), r)); } }
  const rr = () => rooms[Math.random() * rooms.length | 0];
  for (let i = 0; i < 40; i++) { const r = rr(), h = rnd(8, 22); let id; at(h, async () => { await A.deliv(pick('fo'), r); id = A.st.deliv[A.st.deliv.length - 1]; }); at(h + .15, () => A.dgo(pick('house', B(r)), id)); at(h + .3, () => A.ddone(pick('house', B(r)), id)); }
  for (let i = 0; i < 50; i++) { const r = rr(), h = rnd(8, 22); let id; at(h, async () => { await A.chatDeliv(pick('fo'), r); id = A.st.deliv[A.st.deliv.length - 1]; }); at(h + .25, () => A.ddone(pick('house', B(r)), id)); }
  for (let i = 0; i < 30; i++) { const r = rr(), h = rnd(8, 20); let id; at(h, async () => { id = await A.task(pick(i % 3 ? 'fo' : 'maid'), r); }); if (i > 0) { at(h + .4, () => A.tgo(pick('fm'), id)); at(h + 1.2, () => A.trep(pick('fm'), id)); at(h + 1.5, () => A.tend(pick('fo'), id)); } }
  for (let i = 0; i < 100; i++) at(rnd(7.5, 23), () => A.chat(L[Math.random() * 40 | 0]));
  for (let i = 0; i < 3; i++) at(rnd(10, 15), () => A.lost(pick('maid'), rr()));
  P.sort((a, b) => a[0] - b[0]); const t = Date.now(); let last = 0; for (const [v, f] of P) { vt = Math.round(v); if (vt - last > 1000) { setClock(pgdir, vt); last = vt; } await f(); }
  console.log('퇴실', nO, '재실', nS, '입실', nA, '동작', P.length, '걸림', ((Date.now() - t) / 1000).toFixed(1) + 's', cnt, '오류', err);
  await srv.close(); await c.end(); })();
