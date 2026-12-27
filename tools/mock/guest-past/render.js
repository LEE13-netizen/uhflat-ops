// 손님 장부 창 · 지난 손님 인보이스 그림(2026-12-27 대표 지시). 진짜 앱(시험판)에 가짜 손님만 넣고 찍는다
//   사용: S=<run-all 기록 폴더> OUT=<폴더> node render.js (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { S, OUT } = process.env, path = require('path'); const { open, chromium, go } = require(S + '/ui-common.js');
const U = (process.env.BASE || 'http://127.0.0.1:8765') + '/web/', T = s => new Date(s + '+09:00').getTime();
const G = (room, ci, out, name, o) => Object.assign({ room, ci, out, name, resNo: 'ZZ90001', phone1: null, phone2: null, version: 1, platform: '플랫폼가', sheetPos: '본관 12', state: 'out', phoneGone: false, checkedOut: true, note: null }, o);
const DB = [G('main-203', '2026-12-05', '2026-12-08', '김가짜', { state: 'future', checkedOut: false, resNo: 'ZZ90004' }), G('main-201', '2026-11-30', '2026-12-05', 'CURRENT GUEST', { state: 'stay', checkedOut: false, phone1: '01000002222', phone1Src: 'resv', resNo: 'ZZ90002' }),
  G('main-201', '2026-11-10', '2026-11-13', 'SAMPLE GUEST', { phone1: '01000001111', phone1Src: 'resv', msgId: 'sampleguest', msgKind: '라인', note: '높은 층 요청 · 유아 침대' }), G('main-202', '2026-11-08', '2026-11-09', '이예시', { resNo: 'ZZ90003', platform: '플랫폼나' })];
const ISS = { name: 'SAMPLE HOTEL SEOUL', name2: '샘플호텔', addr: '00, Sample-ro, Seoul, Korea', email: 'front@hotel.example', tel: '02-000-0000', fax: '02-000-0001', ceo: '홍길동', bizNo: '000-00-00000', dAcct: 'SAMPLE ACCOUNT', dCompany: 'SAMPLE CO', dAddr: '-' };
const docs = () => { const t = {}, d = {}; const k = (id, title, at, kind, to) => { t[id] = { propertyId: 'p1', kind, detail: '', room: '201', building: 'main', roomId: 'main-201', fromDept: 'FO', toDept: to, priority: '일반', by: '가짜직원', uid: 'u', role: 'FO', title, status: '완료', createdAt: at, updatedAt: at, doneAt: at + 18e5 }; };
  k('g1', '에어컨 온도 조절 안 됨', T('2026-11-10T19:20:00'), 'repair', 'FM'); k('g2', '유아 침대 요청', T('2026-11-10T16:10:00'), 'request', 'HK');
  d.g3 = { propertyId: 'p1', date: '2026-11-11', roomId: 'main-201', b: 'main', building: '본관', no: '201', items: {}, tasks: {}, other: '생수 2', method: '', at: T('2026-11-11T20:05:00'), by: '가짜프론트', uid: 'u', role: 'FO', done: { at: T('2026-11-11T20:20:00'), by: '가짜키핑', uid: 'h', role: 'HK' } }; return { tasks: t, deliveries: d }; };
(async () => {
  const b = await chromium.launch();
  const shot = async (tag, w, h, theme) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: w < 500, hasTouch: w < 500 });
    const seed = JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8')); { const P = seed.property.main || seed.property; for (const id of ['main-201', 'main-202', 'main-203']) P.rooms[id].type = 'Sample Double Room'; }
    await ctx.addInitScript(([s, t, d]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', t); if (!localStorage.getItem('opsFrame:v1:property')) { for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); for (const c in d) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign(s[c] || {}, d[c]))); } }, [seed, theme, docs()]);
    const { page } = await open(b, { role: 'fo', keep: ctx, time: '2026-12-02T10:00:00+09:00' });
    for (const f of ['audit', 'invoice']) await page.addScriptTag({ url: U + f + '.js' }); await page.addStyleTag({ url: U + 'ui-invoice.css' });
    await page.evaluate(([DB, iss]) => { const q = { select() { return q; }, eq: async () => ({ data: [] }), order: async () => ({ data: [] }), in: async () => ({ data: [] }) }; const g0 = OPS_SET.get; OPS_SET.get = () => Object.assign({}, g0(), { invoice: iss });
      OPS.SB = { from: () => q, async rpc(fn, a) { if (fn === 'guest_search') return { data: { rows: DB.map(g => Object.assign({ nights: (Date.parse(g.out) - Date.parse(g.ci)) / 864e5, resLast4: g.resNo.slice(-4) }, g)), total: DB.length, more: false } }; if (fn === 'guest_get') return { data: { row: DB.find(g => g.room === a.p_room && g.ci <= a.p_date && g.out >= a.p_date) || null } }; return { data: null, error: { code: 'PGRST202', message: 'x' } }; } };
      OPS.Auth = { kind: 'personal', role: 'staff', allowed: ['FO'], uid: 'u', name: '가짜프론트', dept: 'FO', lock() {} }; OPS.Guest.clear(); const d = document.getElementById('dlg'); if (d.open) d.close(); }, [DB, ISS]);
    await go(page, 'rooms'); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.waitForTimeout(200); await page.locator('#view [data-ak="guest"]').click(); await page.waitForTimeout(400); await page.locator('#view [data-agp="past"]').click(); await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${tag}-1-list.png` });
    await page.locator('#view .grow[data-gx="main-201|2026-11-10"]').click(); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/${tag}-2-guest.png` });
    if (w > 500) { await page.locator('#dlg .gsl[data-open]').first().click(); await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${tag}-4-task.png` }); await page.locator('#backGw').click(); await page.waitForTimeout(600); }
    await page.locator('#dlg [data-inv]').click(); await page.waitForTimeout(400); await page.evaluate(() => { document.activeElement.blur(); document.getElementById('invDlg').scrollTop = 0; }); await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/${tag}-3-invoice.png` });
    if (w < 500) { await page.evaluate(() => { document.getElementById('invDlg').close(); }); } await ctx.close(); };
  await Promise.all([shot('pc', 1440, 900, 'dark'), shot('phone', 390, 844, 'dark')]); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
