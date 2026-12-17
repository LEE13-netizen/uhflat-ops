// qa:skip 그림만 찍는 도구(시험 아님) — 2026-12-17 「UI 디자인 다듬기」 v3 화면 묶음(프론트 · 관리 · 시설 · OWNER 남은 화면)의 전후 그림
//   SHOT=폴더 bash 로 돌림: S=... SHOT=tools/mock/screens-v3 TAG=before node tools/qa/shot-v3-screens.js   (가짜 자료 seed만)
const { chromium } = require('playwright');
const { open, go } = require('./ui-common');
const fs = require('fs');
const OUT = process.env.SHOT || '/tmp/shots', TAG = process.env.TAG || 'before';
fs.mkdirSync(OUT, { recursive: true });
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const clickSel = (p, sel) => p.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.offsetParent !== null) || document.querySelector(s); if (e) { e.click(); return true; } return false; }, sel);
const SCREENS = [
  ['tpl', 'fo', async p => { await go(p, 'tpl'); }],
  ['tpl-sheet', 'fo', async p => { await go(p, 'tpl'); await clickSel(p, '[data-tpo], .tpi, .tpl-row, #tpList button'); }],
  ['find', 'fo', async p => { await clickSel(p, '#findBtn'); }],
  ['duty-end', 'fo', async p => { await clickSel(p, '[data-duty="start"]'); await p.waitForTimeout(400); await closeDlg(p); await clickSel(p, '[data-duty="end"]'); }],
  ['shift', 'fo', async p => { await go(p, 'shift'); }],
  ['desk-lost', 'fo', async p => { await go(p, 'desk'); }],
  ['nlog', 'fo', async p => { await go(p, 'nlog'); }],
  ['rooms', 'fo', async p => { await go(p, 'rooms'); }],
  ['rooms-photo', 'fo', async p => { await go(p, 'rooms'); await clickSel(p, '[data-ak="photo"]'); }],
  ['openbar', 'fo', async p => { await clickSel(p, '#openbar button, #openbar'); }],
  ['fm-work', 'fm', async p => { await go(p, 'work'); }],
  ['fm-act', 'fm', async p => { await go(p, 'work'); await clickSel(p, '[data-fmact="plan"], [data-fmact="start"]'); }],
  ['mg-settings', 'mg', async p => { await go(p, 'settings'); }],
];
(async () => {
  const b = await chromium.launch(); const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  for (const [name, role, act] of SCREENS) {
    if (only && !only.includes(name)) continue;
    for (const [dev, mobile] of [['pc', false], ['phone', true]]) for (const th of ['day', 'night']) {
      const { ctx, page } = await open(b, { role });
      try {
        await page.evaluate(t => { try { localStorage.setItem('opsFrameUi:theme', t); } catch (e) {} }, th);
        if (mobile) await page.setViewportSize({ width: 390, height: 844 });
        await page.reload(); await page.waitForTimeout(700);
        const pick = page.locator('#lock button:visible', { hasText: { fo: '프론트', fm: '시설', mg: '관리자' }[role] }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(400); }
        await act(page); await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${TAG}-${name}-${dev}-${th}.png` });
      } catch (e) { console.log('건너뜀', name, dev, th, e.message.slice(0, 80)); }
      await ctx.close();
    }
  }
  await b.close(); console.log('끝', OUT);
})();
