// 2026-12-21 대표 결정 410 · DB 규칙 0093: 「운영 제외 객실」을 프론트 부서장(개인 계정)도 등록 · 해제
//   ① 프론트 부서장(개인): 설정 윗부분에 카드 → 등록 → 저장 값(누가 · 언제 · 사유) → 해제
//   ② 프론트 일반 직원 · 프론트 공용 PIN(부서) 계정: 카드 없음, 억지로 저장해도 서버 규칙 흉내(guard-shim)가 거절
// 서버 함수는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음). 이름은 모두 지어낸 값
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const FAKE = () => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    if (fn === 'guest_get') return { data: { row: { room: a.p_room, ci: '2026-11-30', out: '2026-12-04', name: '가짜손님', resNo: 'ZZ0001', version: 1, state: 'stay' }, stale: false, coFail: 0 }, error: null };
    if (fn === 'guest_board') return { data: { rows: [], stale: false }, error: null };
    return { data: { rows: [] }, error: null };
  } };
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (role, who, vp) => {
    const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', mg: '관리' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE); if (who) await login(p, who); await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
    return { ctx, p };
  };
  const ID = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k)).sort()[3], NO = ID.split('-')[1];
  const setTab = async p => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(400); await p.evaluate(() => { const t = document.querySelector('[data-tab="settings"]'); if (t) t.click(); else { const g = document.querySelector('.wgo[data-tab="settings"]'); if (g) g.click(); } }); await p.waitForTimeout(600); };
  const ex = p => p.evaluate(() => ((JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main || {}).excl) || {});
  // ① 프론트 부서장(개인)
  { const { ctx, p } = await start('fo', { uid: 'u-fh', name: '시험프론트장', dept: 'FO', head: true, role: 'dept_admin' });
    await setTab(p);
    const card = await p.locator('#exclCard').count();
    rec('① 프론트 부서장: 설정 화면에 「운영 제외 객실」 카드', card === 1, 'card=' + card);
    if (await p.locator('#exB').count()) await p.selectOption('#exB', 'main');
    await p.fill('#exNo', NO); await p.fill('#exWhy', '위탁 종료'); await p.evaluate(() => { document.getElementById('exclForm').requestSubmit(); }); await p.waitForTimeout(800);
    { const wd = p.locator('#warnDlg[open] [data-warn="1"]'); if (await wd.count()) { await wd.click(); await p.waitForTimeout(800); } }   // 2026-12-21 결정 424 A3: 오늘 손님이 있는 방이면 경고 창 — [그래도 제외]
    const e1 = await ex(p), msg = await p.evaluate(() => (document.getElementById('setMsg') || {}).textContent || '');
    rec('① 등록 → 저장(누가 · 언제 · 사유) · 결과 한 줄', e1[ID] && e1[ID].no === NO && e1[ID].why === '위탁 종료' && e1[ID].by === '시험프론트장' && e1[ID].at > 0 && /운영 제외로 등록/.test(msg), JSON.stringify({ e: e1[ID], msg }));
    const viol = await p.evaluate(() => (window.__guardViol || []).filter(v => /settings/.test(JSON.stringify(v))).length);
    rec('① 서버 규칙 흉내(0093)에 걸리지 않음', viol === 0, 'viol=' + viol);
    await setTab(p); await p.evaluate(id => { document.querySelector(`[data-excl-off="${id}"]`).click(); }, ID); await p.waitForTimeout(800);
    const e2 = await ex(p);
    rec('① 해제 → 저장 값에서 빠짐', !e2[ID], JSON.stringify(e2));
    await ctx.close(); }
  // ② 막히는 계정
  for (const [nm, who] of [['프론트 일반 직원', { uid: 'u-f2', name: '시험프론트', dept: 'FO' }], ['프론트 공용 PIN', { uid: 'u-f3', name: '프론트', dept: 'FO', head: true, kind: 'dept' }]]) {
    const { ctx, p } = await start('fo', who);
    await p.route('**/__guard*', r => r.fulfill({ status: 204, body: '' }));   // 일부러 막히는 저장(아래 억지 저장)이 전체 점검의 "서버 규칙에 걸린 저장" 집계에 들어가지 않게(ui-tpl과 같은 방식)
    await setTab(p);
    const card = await p.locator('#exclCard').count();
    const rej = await p.evaluate(async id => { const St = window.OPS.Store; try { const cur = (await St.get('settings', 'main')) || {}; const next = Object.assign({}, cur, { excl: { [id]: { b: 'main', no: id.split('-')[1] } } }); delete next.id; await St.set('settings', 'main', next); return 'saved'; } catch (e) { return 'rejected ' + (e.code || '') + ' ' + e.message; } }, ID);
    rec(`② ${nm}: 카드 없음 · 억지로 저장해도 거절`, card === 0 && /^rejected/.test(rej) && !(await ex(p))[ID], `card=${card} ${rej.slice(0, 60)}`);
    await ctx.close();
  }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 2).join(' | ') || '0');
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
