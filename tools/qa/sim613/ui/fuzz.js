// 결정 613 ③ 화면 이어 누르기. 쓰는 법: SIM_W=1 SIM_SEC=3000 SIM_OUT=폴더 node fuzz.js [씨앗 시작]
//   한 판(episode) = 직원 하나의 창 하나 + 새 DB. 씨앗 하나로 직급 · 기기 · 언어 · 시각 · 누를 순서가 정해진다.
const W = require('./world.js'), start = require('./server.js'), setClock = require('./clock.js'), { open } = require('./page.js'), { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { Client } = require((process.env.SIM_NM || '/tmp/claude-0/s/577859236258/scratchpad/npm/node_modules') + '/pg');
const w = +(process.env.SIM_W || 1), pgdir = process.env.SIM_PG || `/tmp/sim613-w${w}`, pgport = 55700 + w, port = 9700 + w, OUT = process.env.SIM_OUT || '/tmp/sim613-out';
const T_END = Date.now() + (+(process.env.SIM_SEC || 60)) * 1000; fs.mkdirSync(OUT, { recursive: true });
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LIB = fs.readFileSync(path.join(__dirname, 'inpage.js'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms)), digits = s => String(s).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'UUID').replace(/\d+/g, '#');
const TEXTS = ['1203 생수 3병', '1507호 변기 막혔어요', '902 수건 2장 1507 휴지', '생수 0병 1203', '1203 생수 -3병', '1203 생수 1.5병', '9999 생수 2병', '1003 이불 하나', '803호 에어컨 소음', ' ', '😀👍🏽 완료했어요 🧹', '가'.repeat(400), 'A very long english sentence that keeps going '.repeat(8), '1203\t생수\t2\n1507\t휴지\t1\n902\t수건\t3', '<b>굵게</b><img src=x onerror=alert(1)>', "O'Reilly \"따옴표\" \\ %_", '0', '-1', '3', '12', '1.5', '99999999999', '1430', '25:99', '11~15', '1203', '203', '0203', '김하나', '손님 짐 보관 부탁', 'ㅇㅇ', '감사합니다', '비번 1234*', '가습기 요청'];
const all = {}, cov = {}; for (const f of fs.readdirSync(OUT)) if (/^cov-/.test(f)) { try { const o = JSON.parse(fs.readFileSync(OUT + '/' + f)); for (const k in o) all[k] = (all[k] || 0) + o[k]; } catch (e) {} }
const st = { clicks: 0, steps: 0, eps: 0, types: 0, dbl: 0, back: 0, reload: 0, others: 0, faults: 0, clock: 0, byRole: {}, scr: {}, tabs: 0, perm: 0, saveKill: {} };
const av = {}, covS = {};   // 화면에 나온 단추 · 실제로 누른 단추(직급|화면|단추)
const seen = {}; const out = fs.createWriteStream(`${OUT}/w${w}.jsonl`, { flags: 'a' });
const stat = () => { fs.writeFileSync(`${OUT}/stat-w${w}-${process.pid}.json`, JSON.stringify({ ...st, sigs: Object.keys(cov).length, at: new Date().toISOString() })); fs.writeFileSync(`${OUT}/press-w${w}-${process.pid}.json`, JSON.stringify({ av, pr: covS })); };
const ROLES = [['fo', 3], ['fohead', 2], ['folead', 1], ['maid', 3], ['house', 2], ['hkhead', 3], ['fm', 2], ['fmhead', 1.5], ['owner', 2], ['shared', 1], ['sharedhk', .6], ['hkhead2', .5], ['maid2', 1]];
const TIMES = ['2026-12-31T08:05:00+09:00', '2026-12-31T10:00:00+09:00', '2026-12-31T13:20:00+09:00', '2026-12-31T15:30:00+09:00', '2026-12-31T19:10:00+09:00', '2026-12-31T23:40:00+09:00'];
function cfg(seed) {
  const r = rng(seed * 7919 + 13), pick = L => L[Math.floor(r() * L.length)]; let x = r() * ROLES.reduce((a, b) => a + b[1], 0), role = 'fo'; for (const [k, p] of ROLES) { if ((x -= p) <= 0) { role = k; break; } }
  const field = /maid|house|^fm$/.test(role), mobile = r() < (field ? .88 : .3), v = mobile ? pick([[360, 740], [390, 780], [430, 900], [390, 430]]) : pick([[1280, 720], [1440, 900], [1440, 900], [1920, 1080]]);   // 390x430 = 휴대폰 자판이 올라온 높이
  const c = { seed, role, mobile, w: v[0], h: v[1], lang: r() < (field ? .4 : .15) ? 'en' : '', theme: r() < .35 ? 'day' : '', size: r() < .15, time: pick(TIMES), steps: r() < .07 ? 1500 : 220, faulty: r() < .4, stale: r() < .15, fh: r() < .4 };
  c.two = r() < .15; c.perm = r() < .15 ? 20 + Math.floor(r() * 120) : 0;
  for (const kv of (process.env.SIM_SET || '').split(',').filter(Boolean)) { const [k, z] = kv.split('='); c[k] = /^\d+$/.test(z) ? +z : z === 'false' ? false : z === 'true' ? true : z; } return c;
}
let SRV = null;
async function episode(browser, adm, seed) {
  const c = cfg(seed), r = rng(seed), pick = L => L[Math.floor(r() * L.length)], db = 'ep';
  setClock(pgdir, Date.parse(c.time)); await adm.query(`drop database if exists ${db} with (force)`); await adm.query(`create database ${db} template ${process.env.SIM_TPL || 'ops_seed'}`);
  const srv = SRV = await start({ port, db, pgdir, pgport, rnd: r }); W.USERS.forEach(u => srv.users.set(u.id, u));
  const user = W.USERS.find(u => u.key === c.role), others = W.USERS.filter(u => !u.shared && u.key !== c.role);
  let clockAt = Date.parse(c.time), P, typedLast = '', trail = [], step = 0, n0 = Date.now();
  const scr = () => c.role + '|' + String((last && last.ctx) || '첫 화면').replace(/ » .*/, m => ' » 창').replace(/\d+/g, '#').slice(0, 60); const rec = (type, sig, detail, x) => { if (!/clip|small|en-ko|EP|tool|heap/.test(type)) bad = type; const k = type + '|' + digits(sig).slice(0, 160); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 6) return; out.write(JSON.stringify({ type, sig: digits(sig).slice(0, 200), n: seen[k], seed, step, role: c.role, dev: (c.mobile ? 'm' : 'pc') + c.w + 'x' + c.h, lang: c.lang || 'ko', theme: c.theme || 'night', size: c.size, time: c.time, detail, trail: trail.slice(-22), ...x }) + '\n'); if (seen[k] <= 2 && /reject|false-ok|double|lost|broken|stuck|pii|covered|hscroll|freeze|num-diff/.test(type) && P) P.page.screenshot({ path: `${OUT}/${type}-${seed}-${step}.png`, timeout: 4000 }).catch(() => {}); };
  const boot = async () => { P = await open(browser, srv, port, user, { ...c, time: new Date(clockAt).toISOString(), init: LIB }); const pg = P.page;
    P.ctx.on('page', p => { if (p !== pg && !P.mk) p.close().catch(() => {}); });
    pg.on('filechooser', async f => { const L = [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64') }, { name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2') }, { name: 'empty.xlsx', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('') }]; if (process.env.SIM_FILES && r() < .85) { const v = r() < .65 ? 'v1' : 'v2', A = fs.readdirSync(process.env.SIM_FILES + '/' + v).sort(() => r() - .5).slice(0, r() < .3 ? 7 : 1 + Math.floor(r() * 3)); trail.push('파일 올림 ' + v + ': ' + A.join(' ')); st.files = (st.files || 0) + 1; await f.setFiles(A.map(n => ({ name: n, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: fs.readFileSync(process.env.SIM_FILES + '/' + v + '/' + n) }))).catch(() => {}); return; } trail.push('파일 고르기'); await f.setFiles(L[f.element ? 0 : 0]).catch(() => {}); });
    P.netfail = []; pg.on('requestfailed', q => { if (q.method() !== 'GET' && /127\.0\.0\.1/.test(q.url())) P.netfail.push(q.url().replace(/^.*\/v1\//, '')); }); P.li = 0; };
  await boot(); const D = () => new Date(clockAt + 324e5).toISOString().slice(0, 10);
  const ev = async (f, a) => { let t; return Promise.race([P.page.evaluate(f, a), new Promise((_, j) => { t = setTimeout(() => j(new Error('SIM_FREEZE')), 12000); })]).finally(() => clearTimeout(t)); };
  const other = async () => { const o = pick(others), cl = { sub: o.id, role: 'authenticated', app_metadata: {}, email: o.email }, by = { at: clockAt + (Date.now() - n0), by: o.name, uid: o.id, role: o.dept }; const k = r();
    try { await srv.tx(cl, async q => {
      if (k < .4) { const b = pick(TEXTS.slice(0, 9)); await q.query('select public.chat_send(p_body => $1, p_client_id => $2)', [b, 'other-' + seed + '-' + step]); trail.push(`(다른 직원 ${o.name}: 채팅 "${b.slice(0, 20)}")`); }
      else if (k < .6) { const no = pick(['1203', '1507', '902', '1012', '504']); const id = 'x' + seed + 'z' + step; await q.query(`insert into public.ops_docs (branch_id, col, id, data) values ('SEOCHO','tasks',$1,$2)`, [id, { ack: { [o.dept]: by.at }, date: D(), kind: 'repair', part: '', room: no, dueAt: null, title: no + ' 다른 직원이 넣은 업무', detail: '', doneAt: null, roomId: 'main-' + no, status: '접수', toDept: pick(['FM', 'HK', 'FO']), assignee: '', building: 'main', category: '', fromDept: o.dept, parentId: '', priority: pick(['일반', '긴급', '주의']), createdAt: by.at, createdBy: o.name, startedAt: null, updatedAt: by.at, carryCount: 0, createdUid: o.id, propertyId: 'p1', createdRole: o.dept }]); trail.push(`(다른 직원 ${o.name}: 업무 ${no})`); }
      else { const no = pick(['1203', '1507', '902', '1012', '504', '1713', '301', '702']), id = 'main-' + no, what = o.dept === 'FO' ? pick(['co', 'late', 'reply', 'ci']) : o.dept === 'HK' ? pick(['start', 'cleaned', 'done']) : 'x'; if (what === 'x') return; const v = what === 'reply' ? { ...by, type: 'time', window: '11:00~13:00', from: '11:00', to: '13:00', kinds: ['정비'], items: '' } : what === 'late' ? { ...by, until: '13:00', time: '13:00' } : by;
        await q.query('select public.ops_merge(p_col => $1, p_id => $2, p_patch => $3, p_log_max => 20)', ['roomSvc', D() + '__' + id, { [what]: v, date: D(), roomId: id, propertyId: 'p1', updatedAt: by.at, log: [{ at: by.at, by: o.name, uid: o.id, role: o.dept, act: '(시험)' + what }] }]); trail.push(`(다른 직원 ${o.name}: ${no} ${what})`); }
    }); } catch (e) { trail.push('(다른 직원: 거절 ' + String(e.message).slice(0, 40) + ')'); } st.others++; };
  const fresh = () => c.stale ? 0 : srv.pool.query("update sync_state set last_ok_at = now(), last_try_at = now() where source in ('clean','resv')").catch(() => {}); await fresh(); const fi = setInterval(fresh, 20000);
  let offS = 0, bad = '', cur = null; const lay = {}; let faultLeft = 0, off = false, stuck = 0, away = 0, last = null, slow = [], ended = '';
  const heap = async () => { const s = await P.ctx.newCDPSession(P.page); await s.send('HeapProfiler.collectGarbage'); await s.send('Performance.enable'); const m = Object.fromEntries((await s.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); await s.detach(); return { step, mb: +(m.JSHeapUsedSize / 1e6).toFixed(1), nodes: m.Nodes, lis: m.JSEventListeners, docs: m.Documents }; }; const heaps = [];
  if (process.env.SIM_GO) { const L = process.env.SIM_GO.split(','); await P.page.goto(`http://127.0.0.1:${port}/${L[seed % L.length]}`).catch(() => {}); await sleep(1500); }
  while (step < c.steps && Date.now() < T_END) {
    if (bad && cur) cur.bad++; bad = ''; cur = null; step++; st.steps++; let act = '', passive = false, clickSig = '', faultBefore = srv.faulted || 0, nf = P.netfail.length, w0 = srv.writes.length, e0 = srv.errs.length, dbl = false;
    try {
      if (c.steps > 1000 && step % 150 === 1) heaps.push(await heap());
      if (faultLeft > 0 && --faultLeft === 0) { srv.fault = {}; if (off) { off = false; await P.ctx.setOffline(false); } trail.push('(인터넷 정상으로)'); }
      const L = await ev(() => window.__sim ? window.__sim.scan() : []);
      if (!/^http:\/\/127/.test(P.page.url())) { await P.page.goto(`http://127.0.0.1:${port}/?env=prod`); trail.push('(앱 밖으로 나가서 다시 엶)'); await sleep(900); last = null; continue; }
      if (!L.length) { if (++stuck === 4) { rec('stuck', (last && last.ctx) || '?', '누를 것이 0개인 채 약 2초', { last }); ended = 'stuck'; break; } await sleep(500); continue; } stuck = 0;
      if (L.some(x => x.p === 1) && r() < .93) { const IN = L.filter(x => x.p !== -1); if (IN.length) L.splice(0, L.length, ...IN); }
      if (process.env.SIM_GO && last && !/settle/.test(last.path || '')) { if (++offS > 12) { offS = 0; const G = process.env.SIM_GO.split(','); await P.page.goto(`http://127.0.0.1:${port}/${pick(G)}`).catch(() => {}); trail.push('정산 화면으로'); await sleep(1200); last = null; continue; } } for (const x of L) if (x.p !== -1) av[scr() + '|' + x.sig] = 1; const q = r(); let target = null;
      if (last && last.path && !/^\/(index\.html)?$/.test(last.path)) { if (++away > (process.env.SIM_GO ? 400 : 25)) { away = 0; await P.page.goto(`http://127.0.0.1:${port}/?env=prod`).catch(() => {}); trail.push('업무 화면으로 이동'); await sleep(900); last = null; continue; } } else away = 0;
      if (c.two && !P.t2 && step === 15) { P.mk = true; P.t1 = P.page; P.t2 = await P.tab().catch(() => null); P.mk = false; if (!P.t2) P.t2 = P.t1; act = '같은 계정으로 두 번째 탭 엶'; st.tabs++; P.page = P.t2; last = null; trail.push(act); continue; }
      if (P.t2 && P.t2 !== P.t1 && q > .97) { P.page = P.page === P.t1 ? P.t2 : P.t1; await P.page.bringToFront().catch(() => {}); last = null; trail.push('(탭 바꿈)'); continue; }
      if (c.perm === step) { st.perm++; const how = pick(['lead', 'home_b', 'dept', 'off']); await srv.pool.query({ lead: 'update profiles set lead = not coalesce(lead, false) where user_id = $1', home_b: "update profiles set home_b = case when home_b = 'main' then 'annex' else 'main' end where user_id = $1", dept: "update profiles set dept_id = (select id from departments where code = 'FM' limit 1) where user_id = $1", off: 'update profiles set active = false where user_id = $1' }[how], [user.id]).catch(e => trail.push('권한 바꾸기 실패 ' + e.message)); trail.push('(OWNER가 이 계정을 바꿈: ' + how + ')'); c.perm = -1; }
      if (q < .035) { await other(); passive = true; act = '다른 직원'; await sleep(180); }
      else if (q < .06) { act = '뒤로가기'; st.back++; await P.page.evaluate(() => history.back()).catch(() => {}); await sleep(200); if (!/127\.0\.0\.1/.test(P.page.url())) { await P.page.goto(`http://127.0.0.1:${port}/?env=prod`); await sleep(800); trail.push('뒤로가기(바깥으로 나가서 다시 엶)'); continue; } }
      else if (q < .072) { act = '새로고침'; st.reload++; await P.page.reload().catch(() => {}); await P.page.waitForFunction(() => window.OPS && OPS.Auth && document.getElementById('gate') && document.getElementById('gate').hidden, null, { timeout: 9000 }).catch(() => {}); await sleep(600); }
      else if (q < .082) { act = 'Esc'; await P.page.keyboard.press('Escape'); }
      else if (q < .105) { act = '화면 내림'; passive = true; await P.page.mouse.move(c.w * (.2 + .6 * r()), c.h * .6); await P.page.mouse.wheel(0, r() < .7 ? 500 : -600); }
      else if (q < .115) { const m = pick([1, 5, 20, 61, 190]); act = `시간 ${m}분 지남`; passive = true; st.clock++; clockAt += m * 60e3; setClock(pgdir, clockAt + (Date.now() - n0)); await fresh(); await P.page.clock.fastForward(m * 60e3); await sleep(250); }
      else if (q < .118 && !c.noMid) { const now = clockAt + (Date.now() - n0), mid = Date.parse(W.plus(D(), 1) + 'T00:00:00+09:00') - 3000; if (mid > now) { act = '자정 넘김(' + D() + ' → ' + W.plus(D(), 1) + ')'; passive = true; st.clock++; clockAt += mid - now; setClock(pgdir, mid); await fresh(); await P.page.clock.fastForward(mid - now); await sleep(4200); } }
      else if (c.faulty && !faultLeft && q < (c.fh ? .22 : .135)) { const f = pick(['off', 'err', 'hang', 'drop', 'lat', 'rt']); st.faults++; faultLeft = 3 + Math.floor(r() * 7); act = '(인터넷: ' + { off: '끊김', err: '서버 오류 섞임', hang: '답 없음 섞임', drop: '저장되고 답만 끊김', lat: '느림 1.5초', rt: '실시간만 끊김' }[f] + ')'; if (f === 'off') { off = true; await P.ctx.setOffline(true); } else if (f === 'rt') { srv.socks.forEach(s => s.terminate()); } else srv.fault = { err: { err: .7 }, hang: { hang: .6 }, drop: { drop: .8 }, lat: { lat: 1500 } }[f]; }
      else {
        const txt = L.filter(x => x.k === 'text' || x.k === 'select'); const wantT = txt.length && r() < .24;
        const pool = wantT ? txt : L.filter(x => x.k !== 'text' && !(x.t.match(/로그아웃|Log ?out/) && r() < .97)); const PL = pool.length ? pool : L;
        const wt = PL.map(x => 1 / Math.pow(1 + (all[c.role + x.sig] || 0) + (cov[c.role + x.sig] || 0), .6) / Math.sqrt(PL.filter(y => y.sig === x.sig).length)); let z = r() * wt.reduce((a, b) => a + b, 0), j = 0; while (j < wt.length - 1 && (z -= wt[j]) > 0) j++; target = PL[j];
        const p = await ev(i => window.__sim.prep(i), target.i); if (!p) { step--; st.steps--; continue; }
        cov[c.role + target.sig] = (cov[c.role + target.sig] || 0) + 1; covS[scr() + '|' + target.sig] = (covS[scr() + '|' + target.sig] || 0) + 1; clickSig = target.sig;
        if (p.cover && /scrim|backdrop/.test(p.cover)) { if (r() < .5) await P.page.mouse.click(c.w - 6, c.h - 6); trail.push('덮개 밖'); continue; }
        if (p.cover) { await sleep(400); const p2 = await ev(i => window.__sim.prep(i), target.i); if (p2 && p2.cover && !p2.over && p2.rect[0] >= -1 && p2.rect[2] <= c.w + 1 && p2.rect[1] >= -1 && p2.rect[3] <= c.h + 1 && p2.rect[2] > p2.rect[0]) { rec(p2.sos ? 'covered-sos' : 'covered', ((last && last.ctx) || '') + ' :: ' + p2.sig, p2); trail.push('가려짐 ' + p2.sig); } continue; }
        if (target.k === 'text') {
          st.types++; await P.page.mouse.click(p.x, p.y); await sleep(40); const v = target.ty === 'date' ? pick(['2026-12-31', '2027-01-01', '2026-02-28']) : target.ty === 'time' ? '14:30' : pick(TEXTS); act = `글 넣기 ${target.sig} ← "${v.slice(0, 24).replace(/\n/g, '⏎')}"`;
          const foc = await ev(() => { const e = document.activeElement; return e && /^(INPUT|TEXTAREA)$/.test(e.tagName) ? { v: e.value, max: e.maxLength, ty: e.type } : null; });
          if (foc && foc.ty !== 'date' && foc.ty !== 'time') {
            if (foc.v) { await P.page.keyboard.press('Control+A'); await P.page.keyboard.press('Delete'); }
            const ime = r() < .25 && /^[가-힣]/.test(v) && v.length < 60;
            if (ime) { const cdp = await P.ctx.newCDPSession(P.page), h = v.slice(0, 2); await cdp.send('Input.imeSetComposition', { text: h, selectionStart: h.length, selectionEnd: h.length }); await other(); await sleep(300); const a1 = await ev(() => { const e = document.activeElement; return { v: e && e.value, tag: e && e.tagName, id: e && e.id }; }); await cdp.send('Input.insertText', { text: v }); await cdp.detach(); await sleep(60); const a2 = await ev(() => { const e = document.activeElement; return { v: e && e.value, id: e && e.id }; }); act += ' (한글 조합 중 다른 직원 변경)'; const mx = foc.max > 0 ? foc.max : 1e9; if (a2.v !== v.slice(0, mx) && foc.ty !== 'number') rec('ime-broken', target.sig, { want: v, mid: a1, end: a2 }); }
            else { const two = r() < .4 && v.length > 5 && v.length < 60 && !/[\n\t]/.test(v);
            if (two) { const h = Math.floor(v.length / 2); await P.page.keyboard.insertText(v.slice(0, h)); const a0 = await ev(() => document.activeElement.value); await other(); await sleep(260); const a1 = await ev(() => { const e = document.activeElement; return { v: e && e.value, tag: e && e.tagName, id: e && e.id }; }); await P.page.keyboard.insertText(v.slice(h)); act += ' (치는 도중 다른 직원 변경)'; if (a0 && a1.v !== a0) rec('type-broken', target.sig, { before: a0, after: a1 }); }
            else await P.page.keyboard.insertText(v); }
          } else if (foc) await P.page.keyboard.type(v.replace(/\D/g, '')).catch(() => {});
          await ev(() => window.__sim.noteTyped()); if (r() < .22) { await P.page.keyboard.press('Enter'); act += ' + Enter'; await ev(() => window.__sim.dropTyped()); }
        } else if (target.k === 'select') { act = '고르기 ' + target.sig; const h = await P.page.evaluateHandle(i => window.__sim.els[i], target.i); const n = await h.evaluate(e => e.options.length); const ix = Math.floor(r() * n); await h.asElement().selectOption({ index: ix }, { timeout: 1500 }).catch(() => {}); }
        else if (target.k === 'file') { act = '파일 칸'; const h = (await P.page.evaluateHandle(i => window.__sim.els[i], target.i)).asElement(); await h.setInputFiles({ name: 'x.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2') }).catch(() => {}); }
        else { const sv = /저장|보내기|등록|완료|시작|입실|퇴실|맞음|적었|Save|Send|Start|Done|Submit/.test(target.t || target.sig) && r() < .16 ? pick(['off', 'reload', 'nav']) : ''; if (sv === 'off' && !faultLeft) { off = true; faultLeft = 4; await P.ctx.setOffline(true); } act = '누름 ' + target.sig + (sv ? { off: ' (누르기 직전 인터넷 끊김)', reload: ' (누르자마자 새로고침)', nav: ' (누르자마자 다른 화면)' }[sv] : ''); if (sv) st.saveKill[sv] = (st.saveKill[sv] || 0) + 1; st.clicks++; await P.page.mouse.click(p.x, p.y, { delay: r() < .4 ? 70 : 0 }); if (r() < .09) { dbl = true; st.dbl++; act = '연타 ' + target.sig; await sleep(20 + r() * 160); await P.page.mouse.click(p.x, p.y); st.clicks++; } if (sv === 'reload') { await sleep(r() * 120); st.reload++; await P.page.reload().catch(() => {}); await sleep(1500); } if (sv === 'nav') { await sleep(r() * 80); await P.page.evaluate(() => { const L = [...document.querySelectorAll('[data-tab]')].filter(e => e.offsetWidth); const d = document.getElementById('dlg'); if (d && d.open) history.back(); else if (L.length) L[Date.now() % L.length].click(); }); } }
        if (p.part) act += ' (일부 가림: ' + p.part + ')';
      }
      { const S = st.scr[scr()] = st.scr[scr()] || { n: 0, bad: 0 }; S.n++; cur = S; } if (process.env.TRACE) console.log(step, act.slice(0, 90), '| 신관줄', await P.page.evaluate(() => document.querySelectorAll('[data-ctrow^="annex"]').length + ' homeB=' + (OPS.Auth.homeB) + ' ').catch(() => '')); trail.push(act); await sleep(dbl ? 350 : 50 + r() * 110);
      const t0 = Date.now(); let po = await ev(() => window.__sim ? window.__sim.post() : null).catch(async e => { if (/SIM_FREEZE/.test(e.message)) throw e; await sleep(700); return ev(() => window.__sim ? window.__sim.post() : null); });
      const dt = Date.now() - t0; slow.push(dt); if (dt > 1500) rec('slow', clickSig || act, { ms: dt });
      if (!po) { last = null; continue; }
      // 1) 오류
      for (; P.li < P.log.length; P.li++) { const l = P.log[P.li]; if (l.k === 'console' && /Failed to load resource|ERR_|WebSocket/.test(l.t)) continue; if (l.k === 'dialog') { trail.push('[확인 창] ' + l.t); continue; } rec(l.k, l.t, l, { ctx: po.ctx }); }
      if (po.cl && !dbl && target && target.k !== 'text') rec('click-lost', po.cl, { prev: trail.slice(-3) }, { ctx: po.ctx });
      // 2) 입력 사라짐
      for (const x of po.lost) if (passive) rec('input-lost-passive', act + '|' + x.k, x, { ctx: po.ctx }); else if (x.now === null && /data-(tab|ak|gotab|bf|bmode|chtab|ccmode|home|duty|obgo|bfset|rb|svcb)/.test(clickSig)) ; else if (!/뒤로|새로고침|Esc|저장|보내|등록|추가|Save|Send|Add|Submit|올리기|확인|적용|찾기/.test(act)) rec('input-lost-click', x.k + ' ← ' + clickSig, x, { ctx: po.ctx });
      // 3) 서버 거절
      for (const e of srv.errs.slice(e0)) if (e.uid) rec(/^GET/.test(e.p) ? 'read-error' : 'reject', e.p + ' ' + e.code + ' ' + e.m, { e, by: act, toast: po.toast }, { ctx: po.ctx });
      // 4) 저장 실패를 알리는가
      const wf = P.netfail.slice(nf).filter(u => /rest|functions/.test(u) || 1).filter(u => !/audit_note|chat_read|push_|presence|ops_login|chat_ref|audit_mine|notice_list|_can|guest_|settle_.*read|stock_chat_status|gsheet|chat_need|_list|object\/list|_read|_board|_first|recon/.test(u));
      if (wf.length && clickSig && !passive) { await sleep(900); const p3 = await ev(() => window.__sim.post()).catch(() => null); if (p3) { const T = (p3.toast ? p3.toast.t : '') + ' ' + p3.errTxt; if (p3.toast && /\bok\b/.test(p3.toast.c) && !/못|실패/.test(p3.toast.t)) rec('false-ok', clickSig + ' ' + wf[0], { toast: p3.toast, wf }, { ctx: p3.ctx }); else if (!/못했|못 |실패|끊|다시|오류|연결|인터넷|ould not|ailed|again|ffline|connection/.test(T)) rec('silent-fail', clickSig + ' ' + wf[0], { T: T.slice(0, 200), wf }, { ctx: p3.ctx }); } }
      // 5) 두 번 저장
      const WR = srv.writes.slice(w0).filter(x => x.m === 'POST' && !/ops_merge|ops_patch|audit|chat_read|read|push|_list|_cfg|_can|status|storage|need|link/.test(x.p)); if (WR.length > 1 && !passive) { const g = {}; WR.forEach(x => { const k = x.p + x.body.replace(/"id":"[^"]*"/, '').replace(/"p_client[a-z_]*":"[^"]*"/, '').replace(/\d{12,}/g, 'T'); g[k] = (g[k] || 0) + 1; }); for (const k in g) if (g[k] > 1) rec('double-save', k.slice(0, 160) + ' ' + clickSig, { n: g[k], dbl, act }, { ctx: po.ctx }); }
      // 6) 손님 정보
      if (user.dept !== 'FO' && user.dept !== 'MG' || user.shared) { if (step % 4 === 0) { const L2 = await ev(n => window.__sim.pii(n), W.NAMES.filter(n => n !== '김하나')); if (L2.length) rec('pii', L2[0] + ' ' + po.ctx, L2, { ctx: po.ctx }); } }
      // 6-2) 같은 이름 · 다른 숫자
      if (step % 3 === 0) { const nd = await ev(() => window.__sim.nums()); nd.forEach(x => rec('num-diff', x.k, x, { ctx: po.ctx })); }
      // 7) 모양
      const lk = po.ctx; if ((lay[lk] = (lay[lk] || 0) + 1) <= 2 && !po.gate) { await sleep(150); const o = await ev(([m, e]) => window.__sim.layout(m, e), [c.mobile, c.lang === 'en' && await ev(() => document.documentElement.lang === 'en')]); if (o.hs) rec('hscroll', po.ctx + ' ' + o.hs.replace(/\d+/g, '#'), o.hs, { ctx: po.ctx }); o.out.forEach(x => rec('offscreen', x.replace(/"[^"]*"/, ''), x, { ctx: po.ctx })); o.clip.forEach(x => rec('clip', x.replace(/"[^"]*"/, ''), x, { ctx: po.ctx })); o.small.forEach(x => rec('small', x, x, { ctx: po.ctx })); if (/maid|house|^fm$/.test(c.role)) o.ko.forEach(x => rec('en-ko', x, x, { ctx: po.ctx })); }
      // 8) 창이 닫히지 않음
      if (po.dlg && !(await ev(() => window.__sim.scan().length))) { await sleep(2500); if (!(await ev(() => window.__sim.scan().length))) { rec('stuck-dialog', po.ctx, '창 안에 누를 것이 없음', { ctx: po.ctx }); ended = 'stuck'; break; } }
      last = po; if (po.gate && step > 5) { await P.page.waitForFunction(() => document.getElementById('gate') && document.getElementById('gate').hidden, null, { timeout: 5000 }).catch(() => {}); po = await ev(() => window.__sim.post()).catch(() => po); }
      if (po.gate && step > 5) { ended = 'gate'; break; }
    } catch (e) {
      if (/SIM_FREEZE/.test(e.message)) { rec('freeze', clickSig || act, '12초 동안 화면이 답하지 않음', { ctx: last && last.ctx }); ended = 'freeze'; break; }
      if (/closed|crash/i.test(e.message)) { rec('crash', e.message.slice(0, 80), { act }); ended = 'crash'; break; }
      if (/navigation|context was destroyed|Execution context/i.test(e.message)) { await sleep(800); continue; }
      rec('tool', e.message.slice(0, 120), { act, s: String(e.stack).slice(0, 400) }); await sleep(300);
    }
  }
  if (heaps.length > 2) { try { heaps.push(await heap()); } catch (e) {} rec('heap', 'heap ' + c.role + seed, heaps); }
  slow.sort((a, b) => a - b); st.eps++; const R = st.byRole[c.role] = st.byRole[c.role] || { eps: 0, steps: 0 }; R.eps++; R.steps += step; stat();
  out.write(JSON.stringify({ type: 'EP', ...c, steps: step, ended, tail: trail.slice(-4), sec: Math.round((Date.now() - n0) / 1000), p95: slow[Math.floor(slow.length * .95)] }) + '\n');
  clearInterval(fi); await P.ctx.close().catch(() => {}); await srv.close();
}
(async () => {
  const adm = new Client({ host: pgdir, port: pgport, user: 'postgres', database: 'postgres' }); adm.on('error', () => {}); await adm.connect();
  let browser = await chromium.launch(); let seed = +(process.argv[2] || w * 1e6), n = 0; const max = +(process.env.SIM_EPS || 1e9);
  while (Date.now() < T_END && n < max) { try { await episode(browser, adm, seed); } catch (e) { console.log('판 중단', seed, e.message.slice(0, 200)); if (SRV) await SRV.close().catch(() => {}); if (/EADDRINUSE/.test(e.message)) process.exit(3); await browser.close().catch(() => {}); browser = await chromium.launch(); await sleep(500); } seed++; if (++n % 12 === 0 || !browser.isConnected()) { await browser.close().catch(() => {}); browser = await chromium.launch(); } fs.writeFileSync(`${OUT}/cov-w${w}-${process.pid}.json`, JSON.stringify(cov)); }
  stat(); await browser.close().catch(() => {}); await adm.end(); console.log('끝', JSON.stringify(st), '다음 씨앗', seed); process.exit(0);
})();
