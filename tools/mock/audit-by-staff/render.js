// 「감사 로그 직원별」 시안 그림(결정 557) — 실제 앱 + 지어낸 자료. 사용: run-all.sh ui-auditlog 뒤 그 기록 폴더의 site를 8765로 띄우고 S=<기록 폴더> OUT=<폴더> node render.js
const { S, OUT } = process.env, fs = require('fs'), path = require('path'); const { open, chromium, go } = require(S + '/ui-common.js');
const D = '2026-12-02', ME = 'u-boss', people = [['f1', '가짜프론트A', 'FO'], ['f2', '가짜프론트B', 'FO'], ['f3', '가짜프론트C', 'FO'], [ME, '가짜부서장', 'FO'], ['h1', '가짜키핑A', 'HK'], ['h2', '가짜키핑B', 'HK'], ['h3', '가짜키핑C', 'HK'], ['h4', '가짜키핑D', 'HK'], ['m1', '가짜시설A', 'FM'], ['m2', '가짜시설B', 'FM'], ['g1', '가짜관리A', 'MG'], ['x1', '가짜퇴사A', 'HK', 1], ['x2', '가짜퇴사B', 'FO', 1]].map(([uid, name, dept, off]) => ({ uid, name, dept, active: !off }));
const P = Object.fromEntries(people.map(p => [p.uid, p])), raw = [];
const add = (d, t, u, o, s) => raw.push(Object.assign({ at: new Date(`${d}T${t}:${s || '00'}+09:00`).toISOString(), actor_uid: u, actor_name: P[u].name, actor_kind: 'personal', actor_dept: P[u].dept, op: 'update', before: {}, after: {}, room: null, depts: [P[u].dept] }, o));
const st = (u, o) => Object.assign({ at: 1, by: P[u].name, uid: u, role: P[u].dept }, o), svc = (d, t, u, no, key, label, o, s) => add(d, t, u, { col: 'roomSvc', room: 'main-' + no, label, paths: [key, 'log'], after: { [key]: st(u, o) }, depts: ['HK', 'FO'] }, s);
const duty = (d, t, u, type) => add(d, t, u, { col: 'duty', op: 'insert', label: '근무 시작 · 마감 추가', paths: ['type', 'name', 'dept'], after: { type, name: P[u].name, dept: P[u].dept } });
const dvd = (d, t, u, no, items) => add(d, t, u, { col: 'deliveries', room: 'main-' + no, label: '불출 고침', paths: ['done'], after: { done: st(u) }, depts: ['HK', 'FO'] });
const dvi = (d, t, u, no, items) => add(d, t, u, { col: 'deliveries', op: 'insert', room: 'main-' + no, label: '불출 추가', paths: ['items', 'method'], after: { items, method: 'hang' }, depts: ['HK', 'FO'] });
const tki = (d, t, u, no, title, to) => add(d, t, u, { col: 'tasks', op: 'insert', room: 'main-' + no, label: '업무 만들기: ' + title, paths: ['title', 'toDept', 'priority'], after: { title, toDept: to, priority: '일반' }, depts: [P[u].dept, to] });
const tks = (d, t, u, no, title, a, b, dep) => { add(d, t, u, { col: 'tasks', room: 'main-' + no, label: `업무 상태: ${a} → ${b} (${title})`, paths: ['status', 'doneAt'], before: { status: a }, after: { status: b }, depts: dep }); add(d, t, u, { col: 'taskEvents', op: 'insert', room: 'main-' + no, label: '업무 이력 추가', paths: ['action'], after: { action: '상태 변경', from: a, to: b }, depts: dep }, '01'); };
const ln = { large: 2, small: 2, bed: 1 };
function maid(d, u, base, n) { duty(d, '08:58', u, 'start'); let m = 9 * 60 + 20; for (let i = 0; i < n; i++) { const no = base + i, out = i % 3 === 0, t = x => String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); svc(d, t(m), u, no, 'start', '청소 시작'); if (out) svc(d, t(m + 38), u, no, 'cleaned', '청소 끝·인스펙 대기', Object.assign({ kind: '객실청소' }, ln)); else svc(d, t(m + 21), u, no, 'done', '청소 완료', Object.assign({ kind: '재실청소' }, ln)); m += out ? 44 : 27; if (i === 3) dvd(d, t(m), u, no - 2), m += 4; if (i === 5) tki(d, t(m), u, no, '욕실 환풍기 소음', 'FM'), m += 3; } }
maid(D, 'h1', 501, 8); { const w = raw.find(r => r.actor_uid === 'h1' && r.room === 'main-502' && r.after.start); w.undone_by = 1; w.undone_name = '가짜키핑A'; w.undone_at = w.at; svc(D, '10:06', 'h1', 502, 'start', '청소 시작'); }
maid(D, 'h2', 601, 5); duty(D, '08:55', 'h3', 'start'); svc(D, '12:12', 'h3', 501, 'done', '인스펙 완료·입실 가능', { kind: '객실청소' });
duty(D, '07:02', 'f1', 'start'); [[301, '10:12'], [302, '10:40'], [405, '10:58'], [406, '11:03']].forEach(([n, t]) => svc(D, t, 'f1', n, 'co', '퇴실 완료')); dvi(D, '11:20', 'f1', 704, { water: 2 }); tki(D, '11:42', 'f1', 805, '에어컨 온도 조절 안 됨', 'FM'); svc(D, '15:08', 'f1', 301, 'ci', '입실'); 
duty(D, '08:30', 'm1', 'start'); tks(D, '12:05', 'm1', 805, '에어컨 온도 조절 안 됨', '접수', '진행 중', ['FM', 'FO']); tks(D, '12:44', 'm1', 805, '에어컨 온도 조절 안 됨', '진행 중', '완료', ['FM', 'FO']);
[['2026-12-01', 9], ['2026-11-30', 7], ['2026-11-28', 10], ['2026-11-27', 8], ['2026-11-26', 6]].forEach(([d, n], i) => { maid(d, 'h1', 401 + i, n); duty(d, '17:0' + i, 'h1', 'end'); });
const ROWS = raw.sort((a, b) => a.at < b.at ? -1 : 1).map((r, i) => Object.assign(r, { id: i + 1 })).reverse(), NOW = D + 'T15:40:00+09:00';
(async () => {
  const b = await chromium.launch({ args: ['--lang=ko-KR'] });
  const run = async (tag, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: w < 500, hasTouch: w < 500 });
    const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
    await ctx.addInitScript(s => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'dark'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const { page, log } = await open(b, { role: 'fo', keep: ctx, time: NOW });
    if (!(await page.evaluate(() => !!window.OPS_AUDITLOG))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });
    await page.addStyleTag({ path: path.join(__dirname, 'proto.css') }); await page.addScriptTag({ path: path.join(__dirname, 'proto.js') });
    await page.evaluate(([rows, people, me]) => { window.__people = people; OPS.Auth = { kind: 'personal', uid: me, name: '가짜부서장', head: true, dept: 'FO', deptName: '프론트', allowed: ['FO'], role: 'dept_admin', lock() {} };
      const kd = x => new Date(Date.parse(x) + 324e5).toISOString().slice(0, 10), q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: async () => ({ data: [] }), maybeSingle: async () => ({ data: null }), then: f => f({ data: [] }) };
      OPS.SB = { from: () => q, rpc: async (fn, a) => { if (fn === 'audit_list') { const p = a.p; return { data: { all: true, rows: rows.filter(r => (!p.before_id || r.id < p.before_id) && (!p.from || kd(r.at) >= p.from) && (!p.to || kd(r.at) <= p.to) && (!p.uid || r.actor_uid === p.uid)).slice(0, p.limit || 100) } }; } return fn === 'audit_logins' ? { data: { rows: [] } } : { data: null, error: { message: 'x' } }; } };
      if (!document.querySelector('#acctDD .wpop')) { const d = document.createElement('div'); d.id = 'acctDD'; d.innerHTML = '<div class="wpop"><button id="lockBtn">로그아웃</button></div>'; document.body.appendChild(d); } }, [ROWS, people, ME]);
    const snap = n => page.screenshot({ path: `${OUT}/${tag}-${n}.png` }), cl = () => page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });
    await cl(); await go(page, 'rooms'); await cl(); await page.evaluate(() => OPS_AUDITLOG.mount()); await page.waitForTimeout(400);
    await page.evaluate(() => document.getElementById('auditBtn').click()); await page.waitForTimeout(500); await snap('0-now');
    await page.evaluate(() => { document.getElementById('auditPanel').hidden = true; });
    const set = async (n, o, full) => { await page.evaluate(async o => { Object.assign(ABS, o); ABS.calls = 0; await ABS.load(); ABS.draw(); ABS.menu(); scrollTo(0, 0); }, o); await page.waitForTimeout(150); await snap(n); const m = await page.evaluate(() => ({ calls: ABS.calls, over: document.documentElement.scrollWidth - innerWidth, low: [...document.querySelectorAll('#abs button')].filter(x => x.getBoundingClientRect().height && x.getBoundingClientRect().height < 44).length, sum: [...document.querySelectorAll('#abs .asum button')].map(x => x.innerText.replace(/\s+/g, ' ')).join(' | ') })); console.log(tag, n, JSON.stringify(m)); };
    if (w < 500) await set('1-list', { uid: '' });
    const op = ROWS.find(r => r.actor_uid === 'h1' && r.after.cleaned && r.at > '2026-12-02').id;
    await set('2-person', { uid: 'h1', open: w < 500 ? 0 : op }); await set('3-none', { uid: 'h4', open: 0 }); await set('4-week', { uid: 'h1', per: '7' }); await set('5-front', { uid: 'f1', per: '1', open: ROWS.find(r => r.actor_uid === 'f1' && r.col === 'deliveries').id }); await set('6-work', { tab: 'work' });
    // 키핑 부서장: 직원 목록에 다른 부서 사람이 없는지
    console.log(tag, '키핑 부서장 목록 =', await page.evaluate(async () => { const a = OPS.Auth; OPS.Auth = Object.assign({}, a, { dept: 'HK' }); Object.assign(ABS, { tab: 'staff', uid: '' }); await ABS.load(); const r = [...new Set(ABS.people.map(p => p.dept))].join(); OPS.Auth = a; return r; }));
    if (w < 500) { await page.evaluate(() => { const m = document.getElementById('menuBtn'); if (m) m.click(); }); await page.waitForTimeout(500); await page.evaluate(() => { ABS.menu(); const x = document.querySelector('#side .absm'); if (x) x.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(200); await snap('7-menu'); }
    console.log(tag, log.join(' / ') || '오류 없음'); await ctx.close(); };
  await Promise.all([run('pc', 1440, 900), run('phone', 390, 1180)]); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
