// 객실 이력 「이번 투숙」 그림(2026-12-27 대표 물음). 진짜 앱(시험판)에 가짜 자료만 넣고 찍는다
//   사용: S=<run-all 기록 폴더> OUT=<폴더> TAG=after node render.js (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { S, OUT, TAG = 'after' } = process.env; const { open, chromium } = require(S + '/ui-common.js');
const T = s => new Date(s + ':00+09:00').getTime(), R = 'main-201', P = 'p1';
const hk = (at, o) => Object.assign({ at: T(at), by: '가짜키핑', uid: 'h1', role: 'HK' }, o), fo = (at, o) => Object.assign({ at: T(at), by: '가짜프론트', uid: 'f1', role: 'FO' }, o);
const ln = (large, small, m, o) => Object.assign({ large, small, mq: 0, tq: 0, ms: 0, ts: 0, pc: 0, dc: 0, ln: 'std', lnc: { m, dev: [], cnt: [] } }, o);
const svc = (d, o) => [d + '__' + R, Object.assign({ date: d, roomId: R, propertyId: P, updatedAt: T(d + 'T18:00') }, o)];
const dv = (id, at, items, done, o) => [id, Object.assign({ propertyId: P, date: at.slice(0, 10), roomId: R, b: 'main', building: '본관', no: '201', items, tasks: {}, other: '', method: 'hang', at: T(at), by: '가짜프론트', uid: 'f1', role: 'FO' }, done ? { done: hk(done) } : {}, o)];
const DOCS = {
  roomSvc: Object.fromEntries([
    svc('2026-11-26', { start: hk('2026-11-26T12:20'), cleaned: hk('2026-11-26T13:05', { kind: '객실청소' }), done: hk('2026-11-26T13:20', { kind: '객실청소' }), ci: fo('2026-11-26T15:40') }),
    svc('2026-11-27', { reply: fo('2026-11-27T09:10', { type: 'time', window: '10:00~12:00', from: '10:00', to: '12:00', kinds: ['정비'], items: '' }), sent: fo('2026-11-27T08:40', { via: '문자' }), start: hk('2026-11-27T10:12'), done: hk('2026-11-27T10:41', Object.assign({ kind: '재실청소' }, ln(2, 2, 'each'))) }),
    svc('2026-11-28', { reply: fo('2026-11-28T09:05', { type: 'refuse', window: '', items: '' }), sent: fo('2026-11-28T08:35', { via: '문자' }) }),
    svc('2026-11-29', { start: hk('2026-11-29T11:02'), done: hk('2026-11-29T11:48', Object.assign({ kind: '전체재실' }, ln(2, 2, 'std', { mq: 1, pc: 2, dc: 1 }))) }),
    svc('2026-12-01', { done: fo('2026-12-01T17:30', { kind: '재실청소', small: 0, large: 0 }) }),
    svc('2026-12-02', { start: hk('2026-12-02T13:10'), done: hk('2026-12-02T13:36', Object.assign({ kind: '재실청소' }, ln(3, 2, 'diff', { ln: 'edit', lnc: { m: 'diff', dev: [], cnt: ['ln.large'] } }))) })]),
  deliveries: Object.fromEntries([dv('d1', '2026-11-26T20:02', { water: 2 }, '2026-11-26T20:15'), dv('d2', '2026-11-28T14:02', { big: 2, water: 2 }, '2026-11-28T14:15'), dv('d3', '2026-11-30T21:10', { blanket: 1 }, null, { method: 'hand', fail: hk('2026-11-30T21:25', { why: '여분 없음' }) })]),
  tasks: { t1: { propertyId: P, kind: 'repair', detail: '', room: '201', building: 'main', roomId: R, fromDept: 'FO', toDept: 'FM', priority: '일반', by: '가짜직원', uid: 'u', role: 'FO', title: '에어컨 온도 조절 안 됨', status: '완료', createdAt: T('2026-11-29T19:20'), updatedAt: T('2026-11-29T19:50'), doneAt: T('2026-11-29T19:50') } } };
(async () => {
  const b = await chromium.launch();
  const shot = async (tag, w, h, role) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: w < 500, hasTouch: w < 500 });
    const seed = JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8')); seed.stayIndex.main.rooms[R] = [['2026-11-26', '2026-12-04']]; seed.roomDays['2026-12-02'].rooms[R] = { stay: '연박' }; seed.roomSvc = {};
    await ctx.addInitScript(([s, d]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', 'dark'); if (!localStorage.getItem('opsFrame:v1:property')) { for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); for (const c in d) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign({}, s[c] || {}, d[c]))); } }, [seed, DOCS]);
    const { page, log } = await open(b, { role, keep: ctx, time: '2026-12-02T15:00:00+09:00' });
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); const x = document.createElement('i'); x.dataset.room = 'main-201'; document.getElementById('view').append(x); x.click(); });
    await page.waitForTimeout(500); const s = page.locator('#dlgBody details[data-rfold="hist"] > summary'); await s.click(); await page.waitForTimeout(900);
    await page.evaluate(() => { const e = document.querySelector('#dlgBody details[data-rfold="hist"]'); e.scrollIntoView({ block: 'start' }); });
    await page.screenshot({ path: `${OUT}/${TAG}-${tag}.png` });
    if (TAG === 'after') { await page.evaluate(() => { navigator.clipboard.writeText = async t => { window.__c = t; }; }); for (const l of ['ko', 'en']) if (await page.locator(`[data-rscopy=${l}]`).count()) { await page.locator(`[data-rscopy=${l}]`).click(); await page.waitForTimeout(150); console.log(await page.evaluate(() => window.__c) + '\n'); } }
    console.log(tag, log.join(' | ') || '오류 없음', await page.evaluate(() => { const d = document.getElementById('dlg'); return [d.scrollWidth - d.clientWidth, [...document.querySelectorAll('#rhBox button')].map(x => Math.round(x.getBoundingClientRect().height)).join(',')]; })); await ctx.close(); };
  await Promise.all([shot('pc', 1100, 1750, 'fo'), shot('phone', 390, 2150, 'fo')]); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
