// 2026-12-29 대표 결정 596: 구글 청소표 메모 글(DB 규칙 0118, web/sheet-memo.js) — 「청소 · 재실」 표 · 룸메이드 카드 · 객실 창
//   ① 표 메모 칸: 「청소표」 + 글 한 줄, 길면 1번 눌러 전부  ② OPS 메모와 같은 줄은 한 번만  ③ 청소표가 바뀌면(반영 시각) 새로고침 없이 바뀜 · 지워지면 사라짐
//   ④ 객실 창은 접지 않고 전부  ⑤ 룸메이드 카드(휴대폰 · 영어: 글은 원문)  ⑥ 0118 전 · 읽기 실패면 예전 화면, 저장 0  ⑦ 휴대폰 표 넘침 0 · 44px
// 보지 못하는 것: 실제 서버 · 실제 청소표. 글은 모두 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : n).replace(/\s+/g, ' ').slice(0, 320)}`); };
const D = '2026-12-02', T = s => new Date(D + 'T' + s + ':00+09:00').getTime(), SHOT = process.env.SM_SHOT;
const KIND = { 'main-201': '재실청소', 'main-203': '재실청소', 'main-206': '전체재실', 'main-207': '재실청소' };
const LONG = '★고정메모★\n가짜 지시: 수건은 문고리에 걸기\n침구 교체는 요청할 때만\n소음 주의, 오후에 방문';
const MEMO = { 'main-201': '13시 체크아웃 <b>가짜</b>', 'main-203': LONG, 'main-206': '욕실만 정비\n같은 글 한 줄' };
const shut = async p => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(150); };
async function start(b, o, { api = true, ls = {}, maid } = {}) {
  const r = await open(b, o), p = r.page;
  await p.evaluate(([D, kind, ls, at, maid]) => { const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), s = (c, v) => localStorage.setItem(K + c, JSON.stringify(v)), rd = g('roomDays');
    const rooms = Object.assign({}, (rd[D] || {}).rooms); Object.keys(kind).forEach(id => { rooms[id] = { stay: '연박', clean: kind[id], day: 2 }; });
    rd[D] = Object.assign({ id: D, date: D }, rd[D], { rooms, cleanSheet: kind, assign: maid ? Object.fromEntries(Object.keys(kind).map(k => [k, '가짜메이드'])) : {}, requests: { 'main-201': { from: '13:00', to: '15:00' }, 'main-203': { from: '11:00', to: '13:00' }, 'main-206': { from: '12:00', to: '14:00' }, 'main-207': { from: '10:00', to: '12:00' } }, src: { clean: { file: '구글 연동', at } } }); s('roomDays', rd);
    s('roomSvc', { [D + '__main-206']: { date: D, roomId: 'main-206', propertyId: 'p1', updatedAt: at, memo: { text: '같은 글 한 줄', at, by: '가짜프론트' } } });
    Object.entries(ls).forEach(([k, v]) => localStorage.setItem('opsFrameUi:' + k, v)); }, [D, KIND, ls, T('07:30'), maid]);
  await r.ctx.addInitScript(([m, api]) => { window.__smN = 0; window.__sm = m; let v; Object.defineProperty(window.OPS = window.OPS || {}, 'SheetMemo', { configurable: true, enumerable: true, get: () => v, set: x => { v = x; if (api) x.read = async () => { window.__smN++; if (api === 'err') throw new Error('없음'); return Object.entries(window.__sm).map(([room_id, txt]) => ({ room_id, txt })); }; } }); }, [MEMO, api]);
  await p.reload(); await p.waitForTimeout(900); const pk = p.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑' }[o.role] }).first(); if (await pk.count()) { await pk.click(); await p.waitForTimeout(500); } await shut(p); return r;
}
const svc = async p => { await p.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await p.waitForTimeout(900); };
const cell = (p, id) => p.evaluate(id => { const vis = e => e.getClientRects().length, m = [...document.querySelectorAll(`[data-ctroom="${id}"] .shm`)].filter(vis); return { n: m.length, t: m.map(x => x.innerText.replace(/\s+/g, ' ').trim()).join(' | '), raw: m[0] ? m[0].querySelector('.shmx').textContent : '', h: m[0] ? Math.round(m[0].getBoundingClientRect().height) : 0, over: document.documentElement.scrollWidth - innerWidth, row: (document.querySelector(`[data-ctrow="${id}"]`) || { getBoundingClientRect: () => ({}) }).getBoundingClientRect().height }; }, id);
const tap = async (p, id) => { await p.locator(`[data-ctroom="${id}"] button.shm`).filter({ visible: true }).first().click(); await p.waitForTimeout(300); };
const jobs = {
  async table(b) {
    const { ctx, page: p, log } = await start(b, { role: 'fo' }); await svc(p); const a = await cell(p, 'main-201'), l0 = await cell(p, 'main-203');
    rec('① 짧은 글은 그대로, 태그 글자도 글로만', a.n === 1 && /청소표 13시 체크아웃 <b>가짜<\/b>/.test(a.t), a.t); rec('① 긴 글은 한 줄로 접힘', /펼치기/.test(l0.t) && !/\n/.test(l0.raw), `${l0.t} · 줄 높이 ${l0.row}`);
    rec('① 한국어 화면에는 영어 줄이 없음', await p.evaluate(() => [...document.querySelectorAll('.shmen')].every(e => !e.getClientRects().length) && document.querySelectorAll('.shmen').length > 0));
    if (SHOT) { await p.locator('[data-ctrow="main-203"]').evaluate(e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: SHOT + '/table.png' }); }
    await tap(p, 'main-203'); const l1 = await cell(p, 'main-203'); rec('① 1번 누르면 전부(줄바꿈 그대로)', l1.raw === LONG && /접기/.test(l1.t), l1.raw); if (SHOT) await p.screenshot({ path: SHOT + '/table-open.png' });
    await tap(p, 'main-203'); rec('① 다시 누르면 접힘', /펼치기/.test((await cell(p, 'main-203')).t));
    rec('① 펼치기는 저장이 아님 — 「저장되었습니다」가 뜨지 않음', await p.evaluate(async () => { document.querySelector('[data-ctroom="main-203"] button.shm').click(); await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }).catch(() => 0); await new Promise(r => setTimeout(r, 400)); const t = document.getElementById('opsToast'), s = t ? t.textContent : ''; document.querySelector('[data-ctroom="main-203"] button.shm').click(); return !/고정메모/.test(s); }));
    const d = await cell(p, 'main-206'); rec('② OPS 메모와 같은 줄은 청소표 쪽에서 뺌', /욕실만 정비/.test(d.t) && !/같은 글 한 줄/.test(d.t), d.t);
    const noisy = () => p.evaluate(() => document.querySelectorAll('.blinkrow, .pend').length + '|' + ((document.getElementById('opsToast') || {}).className || '').replace(/\bon\b/, 'ON')), z0 = await noisy();
    const n0 = await p.evaluate(() => window.__smN); await p.evaluate(([D, at]) => { window.__sm = { 'main-201': '방금 바뀐 가짜 지시' }; return OPS.Store.update('roomDays', D, { src: { clean: { file: '구글 연동', at } } }); }, [D, T('08:05')]); await p.waitForTimeout(900);
    const c1 = await cell(p, 'main-201'), c2 = await cell(p, 'main-203'), n1 = await p.evaluate(() => window.__smN); rec('③ 새로고침 없이 바뀜 · 지운 글은 사라짐 · 읽기는 반영마다 1번', /방금 바뀐/.test(c1.t) && !c2.n && n1 === n0 + 1 && n0 <= 2, `${c1.t} / ${n0}→${n1}`);
    rec('③ 메모가 들어와도 노란 줄 · 알림이 뜨지 않음', (await noisy()) === z0, z0);
    await p.evaluate(([D, at, L]) => { window.__sm = { 'main-203': L }; return OPS.Store.update('roomDays', D, { src: { clean: { file: '구글 연동', at } } }); }, [D, T('08:06'), LONG]); await p.waitForTimeout(700);
    await p.locator('[data-ctrow="main-203"] .ctroom').click(); await p.waitForTimeout(500); const w = await p.evaluate(() => { const x = document.querySelector('#dlg #smBox .shmx'); return x ? x.textContent : ''; }); rec('④ 객실 창은 접지 않고 전부', w === LONG, w);
    if (SHOT) await p.screenshot({ path: SHOT + '/room.png' });
    await shut(p); await p.evaluate(([D, at]) => OPS.Store.update('roomDays', D, { src: { clean: { file: '가짜 청소표.xlsx', at } } }), [D, T('08:09')]); await p.waitForTimeout(700); const fl = await cell(p, 'main-203'); rec('파일로 올린 날: 옛 메모를 보이지 않고 한 줄로 알림', fl.n === 0 && await p.evaluate(() => /다시 자동 반영되면 보입니다/.test(document.getElementById('ctCard').innerText)), fl.n);
    const ls = await p.evaluate(() => JSON.stringify(localStorage)); rec('이 기기에 글을 저장하지 않음', !/수건은 문고리/.test(ls)); rec('화면 오류 없음', !log.length, log.join('/')); await ctx.close();
  },
  async off(b) { for (const api of [false, 'err']) { const { ctx, page: p, log } = await start(b, { role: 'fo' }, { api }); await svc(p); const c = await cell(p, 'main-203'); await p.waitForTimeout(600); rec(`⑥ ${api ? '못 읽으면' : '표가 없으면'} 예전 화면 그대로`, c.n === 0 && !log.length && (await p.evaluate(() => window.__smN)) <= 1, log.join('/')); await ctx.close(); } },
  async phone(b) { const { ctx, page: p, log } = await start(b, { role: 'fo', mobile: true }); await svc(p); const c = await cell(p, 'main-203'); await p.locator('[data-ctsub="main-203"]').evaluate(e => e.scrollIntoView({ block: 'center' })); if (SHOT) await p.screenshot({ path: SHOT + '/phone.png' }); await tap(p, 'main-203'); const o = await cell(p, 'main-203');
    rec('⑦ 휴대폰 표: 한 곳에만 · 44px · 넘침 0 · 펼치면 전부', c.n === 1 && c.h >= 44 && c.over <= 0 && o.over <= 0 && o.raw === LONG, JSON.stringify([c.n, c.h, c.over, o.over])); rec('⑦ 오류 없음', !log.length, log.join('/')); await ctx.close(); },
  async maid(b) { const { ctx, page: p, log } = await start(b, { role: 'hk', mobile: true }, { ls: { lang: 'en', name: '가짜메이드', fieldSimpleTest: '1' }, maid: true });
    await p.evaluate(D => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-m', name: '가짜메이드', active: true, departments: { code: 'HK' } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } }; window.OPS.SB = { from: () => q };
      window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', name: '가짜메이드', uid: 'u-m', allowed: ['HK'], homeB: 'main', bld: 'main', lock() {} }; const n = document.getElementById('myName'); if (n) n.value = '가짜메이드'; return OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }).catch(() => 0); }, D); await p.waitForTimeout(600); await shut(p);
    const pick = p.locator('#fsView [data-duty="start"]:visible, #fsView .fsduty button:visible').first(); if (await pick.count()) { await pick.click(); await p.waitForTimeout(700); await shut(p); }
    rec('⑤ 메모 줄은 카드마다 왼쪽에 맞음', await p.evaluate(() => { const L = [...document.querySelectorAll('.fsrow .shm')].map(e => Math.round(e.getBoundingClientRect().left - e.closest('.fsrow').getBoundingClientRect().left)); return L.length >= 3 && new Set(L).size === 1; }));
    const f = await p.evaluate(() => { const r = document.querySelector('[data-fsrow="main-203"]'), m = r && r.querySelector('.shm'); return { t: r ? r.innerText.replace(/\s+/g, ' ') : (document.getElementById('fsView') || {}).innerText || '없음', x: m ? m.innerText : '', over: document.documentElement.scrollWidth - innerWidth }; });
    rec('⑤ 룸메이드 카드: 글은 원문, 단추 말은 영어', /수건은 문고리/.test(f.x) && /More/.test(f.x) && !/펼치기|청소표/.test(f.x) && f.over <= 0, f.t);
    await p.locator('[data-fsrow="main-203"]').evaluate(e => e.scrollIntoView({ block: 'center' })); if (SHOT) await p.screenshot({ path: SHOT + '/maid.png' }); const t = p.locator('[data-fsrow="main-203"] button.shm'); if (await t.count()) await t.click(); await p.waitForTimeout(300); if (SHOT) await p.screenshot({ path: SHOT + '/maid-open.png' });
    { const e = await p.evaluate(() => { const g = id => { const x = document.querySelector(`[data-fsrow="${id}"] .shmen`); return x && x.getClientRects().length ? x.innerText : ''; }; return [g('main-201'), g('main-203'), g('main-206')]; }); rec('⑤ 영어 줄: 아는 말만 옮기고, 모르는 말이 있으면 한국어 글이 더 있다고 알림', /check-out/.test(e[0] + '') || /more in Korean|ask if unsure/.test(e[0] + e[1]), e); }
    rec('⑤ 1번 눌러 전부', await p.evaluate(L => { const x = document.querySelector('[data-fsrow="main-203"] .shmx'); return !!x && x.textContent === L; }, LONG)); rec('⑤ 오류 없음', !log.length, log.join('/')); await ctx.close(); }
};
(async () => { const b = await chromium.launch(); await Promise.all(Object.entries(jobs).map(([k, f]) => f(b).catch(e => rec(k + ' 중단', false, e.message)))); await b.close(); const n = R.filter(x => !x).length; console.log(`== 청소표 메모: ${R.length - n}/${R.length} 통과`); process.exit(n ? 1 : 0); })();
