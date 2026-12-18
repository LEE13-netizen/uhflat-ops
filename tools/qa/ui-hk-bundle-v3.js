// 2026-12-18 키핑 묶음 v3 남은 4칸(Ops 10기 — docs/v3-적용-전수표.md 3장 "부품 → 다음 PR"): 모양만, 기능 · 순서 · 권한 · 누름 수 그대로
//   ① 키핑 부서장 첫 화면(「청소 · 재실」: 오늘 배정 · 볼 것 띠 · 인스펙 대기 카드) ② 하우스맨 화면 ③ 룸메이드 [이 방 내가 할게요] 줄 ④ 룸메이드 분실물 등록(⚠ 문제 알리기 → 분실물 발견 창)
//   PC · 휴대폰 × 주간 · 다크: v3 규칙(tools/qa/v3-rules.js) 걸림 0 · 화면 옆 넘침 0 · 휴대폰 누르는 칸 44. 시험 자료 · 이름은 모두 지어낸 값(로컬 저장)
const { open, chromium } = require('./ui-common.js');
const { audit, group } = require('./v3-rules.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const SHOT = process.env.SHOT;
const ROSTER = [['u-m', '가메이드', 'HK'], ['u-o', '나메이드', 'HK'], ['u-h', '다팀장', 'HK'], ['u-hm', '라하우스', 'HK']];
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(500); };
const login = async (page, o) => { await page.evaluate(([o, ROSTER]) => {
  window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]); await paint(page); };
const geo = page => page.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth,
  small: innerWidth <= 600 ? [...document.querySelectorAll('#view button, #view select, #view input:not([type=hidden]):not([type=checkbox]):not([type=radio]), dialog[open] button, dialog[open] select')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5 && getComputedStyle(e).visibility !== 'hidden'; }).map(e => (e.className || e.tagName) + '«' + (e.textContent || '').trim().slice(0, 10) + '»:' + Math.round(e.getBoundingClientRect().height)).slice(0, 6) : [] }));
const show = a => a.cand + '곳 중 ' + a.bad + ' · ' + group(a.items).slice(0, 6).map(i => i.k + ' ' + i.el + ' ' + i.d + (i.txt ? ' «' + i.txt + '»' : '')).join(' / ');

(async () => {
  const b = await chromium.launch();
  for (const [mobile, t] of (process.env.ONE ? [[false, 'day']] : [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']])) {
    const tag = (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '주간' : '다크'), sf = (mobile ? 'phone' : 'pc') + '-' + t;
    const { ctx, page: P, log } = await open(b, { role: 'hk', mobile, time: D + 'T10:00:00+09:00' });
    await P.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), t); await P.reload(); await P.waitForTimeout(800);
    { const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } }
    // 시험 자료: 인스펙 항목 · 퇴실 3(가메이드 2 · 담당 없음 1) · O2 = 인스펙 대기(룸메이드 체크 끝)
    const ids = await P.evaluate(async D => {
      const H = window.OPS.HkInsp, Sv = window.OPS.Svc, St = window.OPS.Store;
      let c = H.addItems({}, H.parsePaste(Array.from({ length: 33 }, (_, i) => `가짜 항목 ${String(i + 1).padStart(2, '0')}`).join('\n'))).cfg;   // ui-hk-day와 같은 가짜 33항목
      [[0, '가짜 현관'], [3, '가짜 화장실'], [10, '가짜 조명'], [12, '가짜 침실'], [15, '가짜 부엌'], [18, '가짜 거실'], [21, '가짜 TV'], [24, '가짜 벽'], [27, '가짜 기타']].forEach(([i, z]) => { c = H.zoneFrom(c, c.items[i].id, z); });
      c.items.forEach((x, i) => { x.to = [4, 11, 19, 25].includes(i) ? 'fm' : i === 1 ? 'lost' : i === 30 ? 'note' : 'hk'; x.when = [1, 16, 17, 22, 26].includes(i) ? 'out' : i === 13 ? 'pre' : 'all'; });
      window.__guardRole = 'MG'; await St.set('linenCfg', H.DOC, H.forSave(c, null, { on: true }, D));
      const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
      const out = Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort().slice(0, 3);
      const g = async id => (await St.get('roomSvc', D + '__' + id)) || null, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
      for (const id of out) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); }
      for (const id of out.slice(0, 2)) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', 'u-m'); }
      const now = Date.now(), all = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'), k = D + '__' + out[1];
      all[k] = Object.assign({}, all[k], { start: { at: now - 3600e3, by: '가메이드' }, cleaned: { at: now - 1800e3, by: '가메이드' }, inspM: { kind: H.KINDS.includes('out') ? 'out' : H.KINDS[0], at: now - 600e3, by: '가메이드', uid: 'u-m', n: 33, ok: c.items.map(x => x.id), bad: [] } });
      localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(all)); window.__guardRole = '';
      return out; }, D);
    await P.reload(); await P.waitForTimeout(800);
    { const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } }
    // ① 키핑 부서장 첫 화면 · ② 하우스맨
    for (const [who, auth, key] of [['키핑 부서장', { uid: 'u-h', name: '다팀장', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: 'main' }, 'head'], ['하우스맨', { uid: 'u-hm', name: '라하우스', title: '하우스맨', homeB: 'main' }, 'hm']]) {
      await P.evaluate(() => localStorage.removeItem('opsFrameUi:fieldSimpleTest'));
      await login(P, auth); await noDlg(P);
      await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(700); await noDlg(P);
      const iw = await P.evaluate(() => !!document.getElementById('inspWait'));
      rec(`${tag} ${who}: 「청소 · 재실」 · 인스펙 대기 카드 보임`, iw, JSON.stringify(await P.evaluate(([D, id]) => { const s = (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}; const H = window.OPS.HkInsp; return { keys: Object.keys(s), wait: !!H.waitFor(s), done: !!H.doneFor(s), cfg: !!localStorage.getItem('opsFrame:v1:linenCfg') }; }, [D, ids[1]])));
      const a = await audit(P, '#view');
      rec(`${tag} ${who} 화면 v3 걸림 0`, a.cand > 0 && a.bad === 0, show(a));
      const g = await geo(P); rec(`${tag} ${who} 옆 넘침 0 · 휴대폰 누르는 칸 44`, g.ov <= 0 && !g.small.length, JSON.stringify(g));
      if (SHOT && iw) { const c = P.locator('#inspWait'); await c.scrollIntoViewIfNeeded(); await c.screenshot({ path: `${SHOT}/${key}-inspwait-${sf}.png` }); }
      if (SHOT && mobile && key === 'head') { const c = P.locator('.minebar').first(); if (await c.count()) { await c.scrollIntoViewIfNeeded(); await c.screenshot({ path: `${SHOT}/${key}-minebar-${sf}.png` }); } }
    }
    // ③ 룸메이드: [전체 방 보기] → 담당 없는 방 [이 방 내가 할게요]
    await P.evaluate(() => localStorage.setItem('opsFrameUi:fieldSimpleTest', '1')); await P.reload(); await P.waitForTimeout(900);
    { const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } }
    await login(P, { uid: 'u-m', name: '가메이드', title: '룸메이드', homeB: 'main' }); await noDlg(P);
    { const ds = P.locator('#fsView .fsduty [data-duty="start"]'); if (await ds.count()) { await ds.first().click(); await P.waitForTimeout(800); await noDlg(P); } }
    { const al = P.locator('#fsView [data-fsall="2"]'); if (await al.count()) { await al.first().click(); await P.waitForTimeout(500); } }
    const tk = P.locator(`[data-fsrow="${ids[2]}"]`);
    rec(`${tag} 룸메이드: 담당 없는 방 줄에 [이 방 내가 할게요]`, await P.locator(`[data-fsrow="${ids[2]}"] [data-svc="takeover"]`).count() === 1);
    if (await tk.count()) {
      await tk.scrollIntoViewIfNeeded();
      const a = await audit(P, `[data-fsrow="${ids[2]}"]`);
      rec(`${tag} [이 방 내가 할게요] 줄 v3 걸림 0`, a.cand > 0 && a.bad === 0, show(a));
      if (SHOT) await tk.screenshot({ path: `${SHOT}/take-${sf}.png` });
    }
    const g3 = await geo(P); rec(`${tag} 룸메이드 전체 보기 옆 넘침 0 · 휴대폰 누르는 칸 44`, g3.ov <= 0 && !g3.small.length, JSON.stringify(g3));
    // ④ 분실물 등록: ⚠ 문제 알리기 → 분실물 발견
    { const bk = P.locator('#fsView [data-fsall="0"]'); if (await bk.count()) { await bk.first().click(); await P.waitForTimeout(400); } }
    await P.locator('#fsView [data-fsopen="rep"]').first().click(); await P.waitForTimeout(500);
    const lostBtn = P.locator('#fsView [data-fsrep="lost"], #dlg [data-fsrep="lost"], [data-fsrk="lost"]').first();
    let lostOk = false;
    if (await lostBtn.count()) { await lostBtn.click(); await P.waitForTimeout(500); lostOk = true; }
    else { const b2 = P.locator('#fsView button, #dlg button', { hasText: '분실물 발견' }).first(); if (await b2.count()) { await b2.click(); await P.waitForTimeout(500); lostOk = true; } }
    rec(`${tag} 룸메이드: ⚠ 문제 알리기 → 분실물 발견 열림`, lostOk);
    const scope = await P.evaluate(() => document.getElementById('dlg').open ? '#dlg' : '#fsView');
    const a4 = await audit(P, scope);
    rec(`${tag} 분실물 등록 화면 v3 걸림 0`, a4.cand > 0 && a4.bad === 0, scope + ' ' + show(a4));
    const g4 = await geo(P); rec(`${tag} 분실물 등록 옆 넘침 0 · 휴대폰 누르는 칸 44`, g4.ov <= 0 && !g4.small.length, JSON.stringify(g4));
    if (SHOT) await P.screenshot({ path: `${SHOT}/lost-${sf}.png` });
    rec(`${tag} 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `결과: 실패 ${f} / ${R.length}` : `결과: 통과 ${R.length}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.message || e)); process.exit(1); });
