// 2026-12-21 시험 운영 리허설 R7(docs/시험운영-따라가기-결과-20261221.md 7장): 룸메이드가 로그인한 직후 몇 초 "배정 대기 · 부서장 배정 전"이 보였다가 내 방이 나옴
//   고친 뒤: 오늘 청소 기록(roomSvc)과 객실 자료(roomDays)를 받기 전에는 "내 방 불러오는 중"만, 받은 뒤에만 배정 대기 여부를 판단
//   ① 청소 기록 받기를 2.5초 늦춤 → 그동안 "불러오는 중" · "배정 대기" 글자 없음 · 방 줄 0
//   ② 받은 뒤 → 내 방 줄이 나옴(불러오는 중 사라짐)
//   ③ 배정이 정말 없으면 받은 뒤 "배정 대기"
// 이름 · 값은 모두 지어낸 것이다.
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK']];
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() {} }, o);
}, [o, ROSTER]);
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(400); };
const noDlg = async page => { await page.waitForTimeout(300); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const view = page => page.evaluate(() => { const v = document.getElementById('fsView'); const w = v && v.querySelector('.fswait');
  return { load: !!(v && v.querySelector('.fsload')), wait: w ? w.innerText.replace(/\s+/g, ' ').trim() : '', rows: v ? v.querySelectorAll('.fsrow').length : -1 }; });
// 청소 기록(roomSvc) 받기를 ms만큼 늦춘다 — store.js가 OPS.Store를 놓는 순간 창구를 감싼다(앱이 구독하기 전)
const slowSvc = (ctx, ms) => ctx.addInitScript(ms => {
  const O = window.OPS = window.OPS || {}; let S;
  Object.defineProperty(O, 'Store', { configurable: true, get: () => S, set: v => { S = v; const ww = v.watchWhere.bind(v);
    v.watchWhere = (c, f, val, fn, err) => c === 'roomSvc' ? ww(c, f, val, list => setTimeout(() => fn(list), ms), err) : ww(c, f, val, fn, err); } });
}, ms);
(async () => {
  const b = await chromium.launch();
  for (const [lab, assigned] of [['배정 있음', true], ['배정 없음', false]]) {
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    const id = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort()[0]; }, D);
    if (assigned) await page.evaluate(async ([D, id]) => { window.__guardRole = 'HK'; const S = window.OPS.Svc, cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null;
      await S.setAsg(D, id, cur, { role: 'HK', name: '오본관', uid: 'u-t1' }, '박하나', 'u-c'); window.__guardRole = ''; }, [D, id]);
    await slowSvc(ctx, 2500); await page.reload(); await page.waitForTimeout(500);
    const pk = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await page.waitForTimeout(300); }
    await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드', homeB: 'main' }); await paint(page); await noDlg(page);
    const ds = page.locator('#fsView .fsduty [data-duty="start"]'); if (await ds.count()) { await ds.first().click(); await page.waitForTimeout(250); await noDlg(page); }
    const v0 = await view(page);
    rec(`① ${lab}: 받기 전 = "내 방 불러오는 중" · "배정 대기" 없음 · 방 줄 0`, v0.load && /내 방 불러오는 중/.test(v0.wait) && !/배정 대기/.test(v0.wait) && v0.rows === 0, JSON.stringify(v0));
    await page.waitForTimeout(3200); await noDlg(page); const v1 = await view(page);
    if (assigned) rec('② 받은 뒤 = 내 방 1줄 · 불러오는 중 사라짐', !v1.load && v1.rows === 1, JSON.stringify(v1));
    else rec('③ 받은 뒤 배정이 없으면 = "배정 대기"', !v1.load && /배정 대기/.test(v1.wait) && v1.rows === 0, JSON.stringify(v1));
    rec(`${lab}: 화면 오류 0`, !log.some(l => /pageerror/.test(l)), log.filter(l => /pageerror/.test(l)).join(' '));
    await ctx.close();
  }
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})();
