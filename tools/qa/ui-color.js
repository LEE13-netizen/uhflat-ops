// 상태 색 통일(신호등: 청소 대기 빨강 · 청소 중 노랑 깜빡임 · 인스펙 대기 주황 · 입실 가능 형광 초록 · 퇴실 전 회색): 같은 상태는 어느 부서 화면이든 같은 색(현황판 띠 · 청소·재실 칩 · 요약 버튼 · 단계 막대 · 입실 준비 막대 · 운영 상황판 칸)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const CW = { pre: 'cw-pre', wait: 'cw-wait', ing: 'cw-ing', chk: 'cw-chk', ok: 'cw-ok' }, RS = { pre: 'rs-pre', wait: 'rs-wait', ok: 'rs-ready' };
async function stages(page) {   // 단계마다 객실 몇 개씩 만든다
  await page.evaluate(async T => {
    const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T];
    const ids = Object.entries(d.rooms).filter(([i, s]) => s.stay === '퇴실·입실').map(([i]) => i).sort((a, c) => (a.startsWith('main-') ? 0 : 1) - (c.startsWith('main-') ? 0 : 1));   // 2026-12-03 부서 화면은 한 동(처음 본관)만 → 본관 객실 먼저
    const g = id => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, A = r => ({ name: 'qa', uid: '', role: r });
    for (const id of ids.slice(0, 8)) await OPS.Svc.checkout(T, id, g(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] });
    for (const id of ids.slice(0, 6)) await OPS.Svc.start(T, id, g(id), A('HK'));
    for (const id of ids.slice(0, 4)) await OPS.Svc.cleaned(T, id, g(id), A('HK'));
    for (const id of ids.slice(0, 2)) await OPS.Svc.done(T, id, g(id), A('HK'), 0, 0);
  }, T);
  await page.waitForTimeout(400);
}
const bg = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }, sel);
(async () => {
  const b = await chromium.launch();
  for (const theme of ['day', 'night']) {
    const got = {};
    for (const role of ['fo', 'hk']) {
      const { ctx, page } = await open(b, { role, time: '2026-12-02T12:00:00+09:00' });
      await page.evaluate(t => { localStorage.setItem('opsFrameUi:theme', t); }, theme); await page.reload(); await page.waitForTimeout(700);
      const k0 = page.locator('#lock button:visible').first(); if (await k0.count()) { await k0.click(); await page.waitForTimeout(500); }
      await stages(page);
      await page.addStyleTag({ content: '*{animation:none!important}' });   // 청소 중 깜빡임을 멈추고 색을 잰다
      for (const tab of ['board', 'svc', 'ctl']) {
        await page.evaluate(t => { if (t === 'ctl' && !document.querySelector('[data-tab="ctl"]')) document.querySelector('[data-tab="board"]').click(); document.querySelector(`[data-tab="${t}"]`).click(); }, tab); await page.waitForTimeout(500);
        for (const k of ['pre', 'wait', 'ing', 'chk', 'ok']) {
          const add = (where, v) => { if (v && v !== 'rgba(0, 0, 0, 0)') (got[k] = got[k] || []).push(role + ':' + where + '=' + v); };
          if (tab === 'board') { add('현황판 띠', await bg(page, `.cband.cs-${k}`)); add('현황판 칸 왼쪽 띠', await page.evaluate(k => { const t = document.querySelector(`.rt.sg-${k}`); const m = t && getComputedStyle(t).backgroundImage.match(/rgba?\([^)]*\)/); return m ? m[0] : null; }, k)); if (RS[k]) add('입실 준비 막대', await bg(page, `.${RS[k]}`)); }
          if (tab === 'svc') { add('청소·재실 칩', await bg(page, `.chip.cs.cs-${k}`)); add('단계 막대', await bg(page, `ol.steps li.now.cs-${k} i`)); add('요약 버튼', await bg(page, `.svn.cs.cs-${k}`)); add('청소표 표 상태', await bg(page, `#ctCard .ctst.cs-${k}`)); }   // 2026-12-12 통일 2단계: 프론트 퇴실 목록 칩 대신 청소표 표 상태 칸
          if (tab === 'ctl') add('운영 상황판 칸', await bg(page, `.cw.${CW[k]}`));
        }
      }
      await ctx.close();
    }
    for (const k of Object.keys(got)) {
      const vals = new Set(got[k].map(x => x.split('=')[1]));
      rec(`[${theme}] ${k} 단계 색이 모든 화면에서 같음`, vals.size === 1 && got[k].length >= 4, `${got[k].length}곳 · 색 ${[...vals].join(' / ')}${vals.size > 1 ? ' · ' + got[k].join(', ') : ''}`);
    }
  }
  { // 신호등 값 · 청소 중 깜빡임 · 주간/야간 같은 값
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-02T12:00:00+09:00' });
    await stages(page);
    // 2026-12-10 객실 판 ①: 현황판 칸에서 청소 단계 색(띠 · 칸 색)을 뺐다 — 청소 단계 색은 「청소 · 재실」에서 잰다
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(400);
    const bd = await page.evaluate(() => ({ band: document.querySelectorAll('.rt .cband').length, sg: document.querySelectorAll('.rt[class*=" sg-"]').length, tiles: document.querySelectorAll('.rt[data-room]').length }));
    rec('현황판 칸에는 청소 단계 띠 · 단계 색이 없음(객실 판 ①)', bd.tiles > 0 && bd.band === 0 && bd.sg === 0, JSON.stringify(bd));
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(500);
    const v = await page.evaluate(() => { const g = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim(); let ing = document.querySelector('.chip.cs.cs-ing'); if (!ing) { ing = document.createElement('span'); ing.className = 'chip cs cs-ing'; document.body.appendChild(ing); }   /* 화면에 없으면 같은 규칙의 칩을 하나 만들어 잰다 */ return { wait: g('--cs-wait-b'), ing: g('--cs-ing-b'), ok: g('--cs-ok-b'), anim: ing ? getComputedStyle(ing).animationName : '' }; });
    rec('신호등 값(청소 대기 빨강 · 청소 중 노랑 깜빡임 · 입실 가능 형광 초록)', v.wait.toUpperCase() === '#E0262B' && v.ing.toUpperCase() === '#FFD60A' && v.ok.toUpperCase() === '#39FF6A' && v.anim === 'opsCleanBlink', JSON.stringify(v));
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
