// 보관함 「객실 기록」 그림(2026-12-27 대표 원문 "… 전부 서로 기록 및 공유 가능하게 … 한 화면에 보관 가능하게"). 진짜 앱 + 가짜 자료
//   사용: render.js와 같음. PORT 기본 8765
const { S, OUT } = process.env; const { open, chromium, go } = require(S + '/ui-common.js');
const D = '2026-12-02', T = s => new Date(D + 'T' + s + ':00+09:00').getTime(), P = 'p1', NM = ['가짜키핑A', '가짜키핑B', '가짜키핑C'];
const hk = (t, i, o) => Object.assign({ at: T(t), by: NM[i], uid: 'h' + i, role: 'HK' }, o), fo = (t, o) => Object.assign({ at: T(t), by: '가짜프론트', uid: 'f1', role: 'FO' }, o);
const ln = (l, s, m, o) => Object.assign({ large: l, small: s, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0, ln: 'std', lnc: { m, dev: [], cnt: [] } }, o), req = (t, w, o) => fo(t, Object.assign({ type: 'time', window: w, kinds: ['정비'], items: '' }, o));
const svc = {}, deliveries = {}, tasks = {}, lostFound = {}; const R = (no, o) => { svc[D + '__main-' + no] = Object.assign({ date: D, roomId: 'main-' + no, propertyId: P, updatedAt: T('14:00') }, o); };
R(201, { sent: fo('08:35', { via: '문자' }), reply: req('09:10', '10:00~12:00'), start: hk('10:12', 0), done: hk('10:41', 0, Object.assign({ kind: '재실청소' }, ln(2, 2, 'each'))) });
R(202, { co: fo('10:55'), start: hk('11:20', 1), cleaned: hk('12:08', 1, Object.assign({ kind: '객실청소', dirty: true }, ln(2, 2, 'std', { mq: 1, pc: 2, dc: 1 }))), done: hk('12:30', 2, { kind: '객실청소' }), lnAdd: [hk('12:15', 1, { large: 1 })], insp: hk('12:28', 2, { v: 1, kind: 'out', t0: 0, n: 33, ok: Array.from({ length: 32 }, (_, i) => 'i' + (i + 1)), bad: [{ i: 'i33', to: 'fm' }] }) });
R(203, { sent: fo('08:36', { via: '문자' }), reply: fo('09:02', { type: 'refuse', window: '', items: '' }) });
R(204, { reply: fo('09:20', { type: 'refuse', window: '', items: '수건만' }) });
R(205, { done: fo('15:40', { kind: '재실청소', small: 0, large: 0 }) });
const dv = (id, no, t, items, x, o) => { deliveries[id] = Object.assign({ propertyId: P, date: D, roomId: 'main-' + no, b: 'main', building: '본관', no: String(no), items, tasks: {}, other: '', method: 'hang', at: T(t), by: '가짜프론트', uid: 'f1', role: 'FO' }, x, o); };
dv('d1', 201, '14:02', { water: 2 }, { done: hk('14:15', 2) }); dv('d2', 204, '09:21', { big: 2, small: 2 }, { done: hk('09:50', 2) }); dv('d3', 206, '15:30', { blanket: 1 }, { fail: hk('15:44', 2, { why: '여분 없음' }) }, { method: 'hand' }); dv('d4', 207, '15:50', { tissue: 2 }, {});
const tk = (id, no, t, title, o) => { tasks[id] = Object.assign({ propertyId: P, kind: 'repair', detail: '', room: String(no), building: 'main', roomId: 'main-' + no, fromDept: 'HK', toDept: 'FM', priority: '일반', by: NM[2], uid: 'h2', role: 'HK', title, status: '접수', createdAt: T(t), updatedAt: T(t) }, o); };
tk('t1', 202, '12:29', '욕실 환풍기 소음'); tk('t2', 206, '11:05', '에어컨 온도 조절 안 됨', { status: '완료', doneAt: T('11:50') });
lostFound.l1 = { propertyId: P, date: D, roomId: 'main-202', b: 'main', building: '본관', no: '202', item: '검정 충전기', place: '린넨실 분실물 카트', photo: false, status: '보관', at: T('11:32'), by: NM[1], uid: 'h1', role: 'HK', log: [] };
const DOCS = { roomSvc: svc, deliveries, tasks, lostFound };
(async () => {
  const b = await chromium.launch({ args: ['--lang=ko-KR'] });
  const shot = async (tag, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: w < 500, hasTouch: w < 500 });
    const seed = JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8')); seed.roomDays[D].cleanSheet = { 'main-201': '재실청소', 'main-202': '객실청소', 'main-203': '재실청소', 'main-204': '재실청소', 'main-205': '재실청소', 'main-206': '재실청소', 'main-207': '전체재실', 'main-208': '재실청소', 'main-301': '객실청소', 'main-302': '재실청소' };
    await ctx.addInitScript(([s, d]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'dark'); if (!localStorage.getItem('opsFrame:v1:property')) { for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); for (const c in d) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign({}, s[c] || {}, d[c]))); } }, [seed, DOCS]);
    const { page, log } = await open(b, { role: 'fo', keep: ctx, time: D + 'T16:00:00+09:00' });
    const cl = () => page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await cl(); await go(page, 'rooms'); await cl();
    await page.locator('#view [data-ak="log"]').click(); await page.waitForTimeout(700); await page.evaluate(() => scrollTo(0, Math.max(0, document.querySelector('#logCard').getBoundingClientRect().top + scrollY - 190)));
    await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/log-${tag}.png` });
    const info = () => page.evaluate(() => ({ n: document.querySelectorAll('.rlr').length, sum: (document.querySelector('.rlsum') || {}).innerText, over: document.documentElement.scrollWidth - innerWidth, low: [...document.querySelectorAll('#logCard button')].filter(x => x.getBoundingClientRect().height && x.getBoundingClientRect().height < 44).length }));
    const o = [JSON.stringify(await info())];
    const fb = page.locator('.rlfb'); if (await fb.isVisible()) { await fb.click(); await page.waitForTimeout(150); o.push('거르기 펼침 ' + await page.locator('[data-rlk="got"]').isVisible()); } await page.locator('[data-rlk="got"]').click(); await page.waitForTimeout(200); o.push('비품 ' + (await info()).n + (await fb.isVisible() ? ' ' + await fb.innerText() : '')); await page.locator('[data-rlk="all"]').click(); await page.locator('#rlq').fill('201'); await page.waitForTimeout(200); o.push('201 ' + (await info()).n + ' 커서 ' + await page.evaluate(() => document.activeElement.id));
    await page.locator('[data-rlp="7"]').click(); await page.waitForTimeout(600); o.push('7일 ' + (await info()).n); await page.locator('#rlq').fill('2'); await page.waitForTimeout(200); o.push(await page.evaluate(() => (document.querySelector('#logCard .empty') || {}).innerText)); await page.locator('#rlq').fill('201'); await page.locator('.rlr [data-rlroom]').first().click(); await page.waitForTimeout(500); o.push('창 ' + await page.evaluate(() => !!document.querySelector('#dlg[open] #rhBox .rsl')));
    console.log(tag, o.join(' | '), log.join(' / ') || '오류 없음'); await ctx.close(); };
  await Promise.all([shot('pc', 1440, 1250), shot('phone', 390, 2100)]); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
