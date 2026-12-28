// 2026-12-28 대표 결정 579 = 가: 최종 청소표의 완료를 객실 기록에 — web/room-stay.js SheetDone, js/app.js(객실 기록 · 객실 이력 · 지난 날짜 「청소 · 재실」 · CSV). DB 규칙 0111
//   ① 어제 「객실 기록」: OPS에 있으면 OPS 줄만, 없으면 「완료 · 청소표」(담당), 메모에 청소 안 함은 따로 · 「기록 없는 방」에서 빠짐 · 합계   ② 오늘은 전과 같음
//   ③ 객실 이력(지난 기록 전부 = 시각 없이 날짜만)   ④ 어제 「청소 · 재실」 표에 표시, 저장 0   ⑤ 읽기 창구가 없으면(0111 전) 전 화면 그대로   ⑥ 영어 · 휴대폰
//   정산 · 내일 청소표 · 린넨 · 채팅 · 서버 함수가 이 값을 쓰지 않는지는 room-stay-test.js
// 보지 못하는 것: 실제 서버 응답 속도 · 실제 계정. 이름 · 기록은 지어낸 것
const { open, chromium, go } = require('./ui-common.js'); 
const R = []; const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : n).replace(/\s+/g, ' ').slice(0, 320)}`); };
const D = '2026-12-02', Y = '2026-12-01', P = 'p1', T = s => new Date(s + ':00+09:00').getTime(), hk = (t, o) => Object.assign({ at: T(t), by: '가짜키핑', uid: 'h1', role: 'HK' }, o);
const svc = { [Y + '__main-201']: { date: Y, roomId: 'main-201', propertyId: P, updatedAt: T(Y + 'T10:30'), start: hk(Y + 'T10:00'), done: hk(Y + 'T10:30', { kind: '재실청소', large: 2, small: 2, ln: 'std', lnc: { m: 'std' } }) } };
const KIND = { 'main-201': '재실청소', 'main-203': '재실청소', 'main-206': '전체재실', 'main-207': '재실청소', 'annex-1001': '재실청소' };
const ROWS = [[Y, 'main', '201', '재실청소', 1], [Y, 'main', '203', '재실청소', 1], [Y, 'main', '206', '전체재실', 0], [Y, 'annex', '1001', '재실청소', 1], ['2026-11-29', 'main', '203', '전체재실', 1]];
const shut = async p => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(150); };
async function start(b, o, { ls = {}, api = true, fin = 0 } = {}) {
  const r = await open(b, o), p = r.page;
  await p.evaluate(([svc, Y, D, kind, ls]) => { const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), s = (c, v) => localStorage.setItem(K + c, JSON.stringify(v)); s('roomSvc', svc);
    const rd = g('roomDays'); [Y, D].forEach(d => { rd[d] = Object.assign({ id: d, date: d, rooms: {} }, rd[d], { cleanSheet: kind, assign: { 'main-201': '가짜담당1', 'main-203': '가짜담당3', 'main-206': '가짜담당6' } }); Object.keys(kind).forEach(k => { rd[d].rooms[k] = { stay: '연박' }; }); }); s('roomDays', rd);
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem('opsFrameUi:' + k, v)); }, [svc, Y, D, KIND, ls]);
  await r.ctx.addInitScript(([rows, Y, api, fin]) => { if (!api) return; window.__calls = []; let v; Object.defineProperty(window.OPS = window.OPS || {}, 'SheetDone', { configurable: true, enumerable: true, get: () => v, set: x => { v = x; x.read = async (a, z, b, n) => { window.__calls.push([a, z, b, n].join()); return { rows: rows.filter(r => r[0] >= a && r[0] <= z && (!b || r[1] === b) && (!n || r[2] === n)), days: [[Y, 'main', fin], [Y, 'annex', fin]] }; }; } }); }, [ROWS, Y, api, fin]);
  await p.reload(); await p.waitForTimeout(900); const pk = p.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑' }[o.role] }).first(); if (await pk.count()) { await pk.click(); await p.waitForTimeout(500); } await shut(p); return r;
}
const log1 = async (p, day) => { await go(p, 'rooms'); await shut(p); await p.locator('#view [data-ak="log"]').click(); await p.waitForTimeout(300); if (day) { await p.locator('[data-rld]').first().click(); } await p.waitForTimeout(600);
  return p.evaluate(() => { const C = document.getElementById('logCard'), t = x => (x ? x.innerText : '').replace(/\s+/g, ' ').trim(); return { rows: Object.fromEntries([...C.querySelectorAll('.rlr')].map(r => [t(r.querySelector('.rlno')), t(r)])), sum: t(C.querySelector('.rlsum')), none: ((C.querySelector('.rlnone') || {}).textContent || '').replace(/\s+/g, ' '), all: t(C), over: document.documentElement.scrollWidth - innerWidth }; }); };
const svcDay = async (p, d) => { await p.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await p.waitForTimeout(400); await p.evaluate(d => { const x = document.createElement('button'); x.dataset.rdate = d; document.getElementById('view').append(x); x.click(); }, d); await p.waitForTimeout(900);
  return p.evaluate(() => ({ rows: Object.fromEntries([...document.querySelectorAll('#ctCard tr[data-ctrow]')].map(r => [r.dataset.ctrow, r.innerText.replace(/\s+/g, ' ')])), card: (document.getElementById('ctCard') || {}).innerText || '', over: document.documentElement.scrollWidth - innerWidth })); };
const ko = (p, sel) => p.evaluate(sel => { const C = document.querySelector(sel); if (!C) return ['없음']; const o = [], w = document.createTreeWalker(C, 4); while (w.nextNode()) { const n = w.currentNode; if (/[가-힣]/.test(n.nodeValue) && !n.parentElement.closest('[data-noi18n]') && n.parentElement.getClientRects().length) o.push(n.nodeValue.trim()); } return [...new Set(o)]; }, sel);
const jobs = {
  async main(b) {
    const { ctx, page: p, log } = await start(b, { role: 'fo' }), n0 = await p.evaluate(() => window.__calls.length); rec('첫 화면에서는 청소표 완료를 읽지 않음', n0 === 0, n0); let i = await log1(p); rec('② 오늘: 「완료 · 청소표」 없음, 없던 기록을 만들지 않음', !/완료 · 청소표/.test(i.all) && / 5실/.test(i.none), i.none);
    i = await log1(p, 1); const r = i.rows;
    rec('① OPS 완료가 있는 201은 OPS 줄만', /10:00~10:30/.test(r['본관 201']) && !/청소표/.test(r['본관 201']), r['본관 201']);
    rec('① 203 = 「완료 · 청소표」 + 담당, 시각 · 수 없음', /완료 · 청소표 청소표 담당 가짜담당3/.test(r['본관 203']) && !/\d\d:\d\d|기록 없음/.test(r['본관 203']), r['본관 203']);
    rec('① 206 = 메모에 청소 안 함, 담당을 청소한 사람처럼 보이지 않음', /메모는 청소 안 함/.test(r['본관 206']) && !/완료 · 청소표|가짜담당/.test(r['본관 206']), r['본관 206']);
    rec('① 합계 · 기록 없는 방은 207 하나 · 아침에 들어온다는 안내', /청소 3 OPS에서 안 누름 · 청소표로 완료 2 메모는 청소 안 함 1/.test(i.sum) && / 1실/.test(i.none) && /207/.test(i.none) && /다음 날 아침에 들어옵니다/.test(i.all), i.sum + ' / ' + i.none);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/log.png' });
    await p.evaluate(() => { const x = document.createElement('i'); x.dataset.room = 'main-203'; document.getElementById('view').append(x); x.click(); }); await p.waitForTimeout(500); await p.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await p.waitForTimeout(700);
    await p.evaluate(() => { const x = document.querySelector('#rhBox [data-rhv="all"]'); if (x) x.click(); }); await p.waitForTimeout(500);
    const h = await p.evaluate(() => [...document.querySelectorAll('#rhBox li[data-rhk="clean"]')].map(x => x.innerText.replace(/\s+/g, ' ').trim())); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/hist.png' });
    rec('③ 객실 이력: 이틀치 · 날짜만(시각을 지어내지 않음)', h.length === 2 && h.every(x => /완료 · 청소표/.test(x) && !/\d\d:\d\d/.test(x)) && /가짜담당3/.test(h[0]) && !/가짜담당/.test(h[1]), h.join(' // ')); await shut(p);
    const before = await p.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc') + localStorage.getItem('opsFrame:v1:roomDays')), s = await svcDay(p, Y), after = await p.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc') + localStorage.getItem('opsFrame:v1:roomDays'));
    if (process.env.SHOT) { await p.locator('tr[data-ctrow="main-203"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT + '/svc.png' }); }
    rec('④ 어제 표: 203 「완료 · 청소표」 · 206 메모에 청소 안 함 · 201은 OPS 시각', /완료 · 청소표/.test(s.rows['main-203']) && !/요청 입력/.test(s.rows['main-203']) && !/완료 · 청소표/.test(s.rows['main-206'] + s.rows['main-201']) && /메모는 청소 안 함/.test(s.rows['main-206']) && /10:30/.test(s.rows['main-201']), JSON.stringify([s.rows['main-203'], s.rows['main-206'], s.rows['main-201']]));
    rec('④ 저장은 하지 않음 · 안내 한 줄 · 넘침 0', before === after && /다음 날 아침에 들어옵니다/.test(s.card) && s.over <= 0, s.over);
    const c = await p.evaluate(() => window.__calls); rec('읽기: 하루 1번 · 방 1번, 오늘 날짜는 묻지 않음', c.filter(x => x.startsWith(Y + ',' + Y)).length === 1 && c.length <= 3 && c.every(x => x.split(',')[1] < D), c.join(' | '));
    const t = await svcDay(p, D); rec('④ 오늘 표는 전과 같음', !/· 청소표|아침에 들어옵니다/.test(t.card)); rec('화면 오류 없음', !log.length, log.join('/')); await ctx.close();
  },
  async insp(b) {   // 「인스펙 안 된 방」(7일): 청소표의 진짜 완료도 돌본 날로 셈, 메모에 청소 안 함(206)은 세지 않음
    const set = p => p.evaluate(() => { const K = 'opsFrame:v1:linenCfg', L = JSON.parse(localStorage.getItem(K) || '{}'); L.insp = { on: true, since: '2026-11-20', days: 7, v: 1, seq: 2, guide: '', zones: [{ id: 'z', name: '가짜 구역' }], items: [{ id: 'a', z: 'z', t: '가짜 항목', to: 'hk', when: 'all' }] }; localStorage.setItem(K, JSON.stringify(L)); });
    const ids = async api => { const { ctx, page: p, log } = await start(b, { role: 'hk', time: D + 'T13:00:00+09:00' }, { api }); await set(p); await p.reload(); await p.waitForTimeout(900); await shut(p); await go(p, 'svc'); await p.waitForTimeout(900); await p.locator('[data-ipbover]').first().click(); await p.waitForTimeout(500);
      const r = await p.evaluate(() => ({ L: [...document.querySelectorAll('#dlg [data-insponly]')].map(x => x.dataset.insponly), n: +(document.querySelector('#dlg h3 .ipc') || {}).textContent })); await ctx.close(); return Object.assign(r, { log }); };
    const [A, Z] = await Promise.all([ids(true), ids(false)]);
    rec('인스펙 안 된 방: 청소표로 완료된 방(신관 1001, 203은 창고라 원래 없음)만 하나 빠지고 206(메모는 청소 안 함) · 207은 남음', Z.n - A.n === 1 && ['main-206', 'main-207'].every(x => A.L.includes(x)), `${Z.n} → ${A.n}`);
    rec('인스펙: 오류 없음', !A.log.length && !Z.log.length, A.log.join('/')); },
  async none(b) { const { ctx, page: p, log } = await start(b, { role: 'fo' }, { api: false }), i = await log1(p, 1), s = await svcDay(p, Y); rec('⑤ 0111 전: 청소표 완료 없이 전 화면 그대로', !/· 청소표|아침에 들어옵니다/.test(i.all + s.card) && / 4실/.test(i.none) && /청소 1 비품/.test(i.sum), i.sum + i.none); rec('⑤ 오류 없음', !log.length, log.join('/')); await ctx.close(); },
  async phone(b) { const { ctx, page: p, log } = await start(b, { role: 'fo', mobile: true }, { ls: { lang: 'en' } }), i = await log1(p, 1), k = await ko(p, '#logCard'); rec('⑥ 휴대폰 영어: 남은 한글 없음 · 넘침 0', !k.length && i.over <= 0 && /Done · cleaning sheet/.test(i.all), k.join('|') + ' ' + i.over); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/phone-en.png' });
    const s = await svcDay(p, Y); rec('⑥ 휴대폰 어제 표 넘침 0', s.over <= 0 && /Done · cleaning sheet/.test(s.card), s.over); rec('⑥ 오류 없음', !log.length, log.join('/')); await ctx.close(); }
};
(async () => { const b = await chromium.launch(); await Promise.all(Object.entries(jobs).map(([k, f]) => f(b).catch(e => rec(k + ' 중단', false, e.message)))); await b.close(); const n = R.filter(x => !x).length; console.log(`== 청소표 완료: ${R.length - n}/${R.length} 통과 ==`); process.exit(n ? 1 : 0); })();
