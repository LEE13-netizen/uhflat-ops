// 커맨드 센터 「현황판 크게」 — 두 동이 다 들어가지 않는 창에서는 한 동씩(2026-12-24 대표 결정 498 = 가) · 들어가도 상태 글자가 7.5px보다 작으면 한 동씩(결정 500 = 가)
//   ONE_SHOT = 그림을 둘 폴더(없으면 안 찍음) · ONE_DUMP = 두 동 화면의 글을 둘 폴더(main과 글자 비교용)
//   2026-12-27(541)부터 [기존 배치]를 고른 기기의 화면 — 새 배치의 폭별 점검은 ui-hero-all
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 500)}`); };
const SHOT = process.env.ONE_SHOT || '';
const map = async page => { await goTab(page, 'center'); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); document.querySelector('[data-ccmode="map"]').click(); }); await page.waitForTimeout(500); };
const look = page => page.evaluate(() => {
  const S = document.querySelector('.fpw.cc'), box = S.querySelector('.opsscroll'), B = box.getBoundingClientRect(), C = [...S.querySelectorAll('.fpc')], F = (e, q) => { const x = e.querySelector(q); return x && x.getClientRects().length ? parseFloat(getComputedStyle(x).fontSize) : null; };
  const ours = C.filter(e => !e.classList.contains('other')), min = L => L.length ? Math.min(...L) : null, cut = [];
  ours.forEach(e => ['.fpn', '.fpw2'].forEach(q => { const x = e.querySelector(q); if (!x || !x.getClientRects().length) return; const g = document.createRange(); g.selectNodeContents(x); const a = g.getBoundingClientRect(), r = e.getBoundingClientRect(); if (a.left < r.left - 1 || a.right > r.right + 1 || a.top < r.top - 1 || a.bottom > r.bottom + 1 || x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline') cut.push(e.dataset.room + q + ' ' + x.textContent.trim()); }));
  const sw = S.querySelector('.ccbsw');
  return { one: S.classList.contains('cc1b'), seg: sw ? [...sw.querySelectorAll('button')].map(b => (b.getAttribute('aria-pressed') === 'true' ? '*' : '') + b.textContent.trim()) : null, w: Math.round(B.width), n: ours.length, b: [...new Set(ours.map(e => e.dataset.room.split('-')[0]))].join(), out: C.filter(e => { const r = e.getBoundingClientRect(); return r.right > B.right + 1 || r.left < B.left - 1; }).length, scroll: box.scrollWidth - box.clientWidth,
    no: min(ours.map(e => F(e, '.fpn')).filter(Boolean)), stt: min(ours.map(e => F(e, '.fpw2')).filter(Boolean)), hid: ours.filter(e => F(e, '.fpw2') == null).length, cw: Math.round(min(ours.map(e => e.getBoundingClientRect().width))), cut, over: document.documentElement.scrollWidth - innerWidth, first: S.querySelector('.opsfn').textContent, fold: ours.filter(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length, fh: Math.round(S.querySelector('.opsr').getBoundingClientRect().height) };
});
(async () => {
  const b = await chromium.launch();
  try {
    const { ctx, page, log } = await boot(b, { old: true, w: 1920, h: 900 }); await map(page);
    for (const w of [1920, 1840, 1680, 1600, 1536, 1440, 1366, 1280, 1180, 1100, 1024, 820]) {
      await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(500);
      for (const nm of ['처음', '다른 동']) {
        if (nm !== '처음') { if (!(await page.locator('.ccbsw').count())) break; await page.locator('.ccbsw button[aria-pressed="false"]').click(); await page.waitForTimeout(400); }
        const r = await look(page); if (SHOT) await page.screenshot({ path: `${SHOT}/${w}-${r.one ? r.b : 'two'}.png` });
        if (process.env.ONE_DUMP && !r.one) require('fs').writeFileSync(`${process.env.ONE_DUMP}/${w}.html`, await page.evaluate(() => document.getElementById('view').innerHTML));
        rec(`① 창 ${w} ${nm}: 잘리거나 옆으로 밀어야 하는 방 0 · ${r.one ? '한 동' : '두 동'}`, r.out === 0 && r.scroll <= 0 && r.over <= 0 && r.n > 0 && r.one === !!r.seg && (r.one ? !/,/.test(r.b) : /,/.test(r.b)), JSON.stringify(r));
        if (nm === '처음') rec(`①-2 창 ${w}: ${w >= 1840 ? '두 동 그대로' : '한 동(결정 500)'}`, r.one === (w < 1840) && (r.one || r.stt >= 7.5), JSON.stringify({ w: r.w, stt: r.stt }));
        if (r.one) rec(`② 창 ${w} ${r.b}: 한 동씩 볼 때 호수 · 상태 글자 12px 이상 · 빠진 글자 0 · 칸 밖 0`, r.no >= 12 && r.stt >= 12 && !r.hid && !r.cut.length, JSON.stringify({ fold: r.fold, fh: r.fh, no: r.no, stt: r.stt, hid: r.hid, cw: r.cw, cut: r.cut.slice(0, 6), k: r.cut.length }));
      }
    }
    rec('화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close();
    { // ③ 다른 동의 급한 일 숫자 · 처음 여는 동 = 급한 동 · 할 일 있는 층이 맨 위(324) · 고른 동은 이 기기에 기억 · 넓히면 두 동으로
      const { ctx, page, log } = await boot(b, { old: true, w: 1280, h: 900 });
      const jobs = L => page.evaluate(async L => { window.__guardRole = 'HK'; for (const [b, no, p] of L) await OPS.Core.createTask({ kind: 'etc', title: '시험 업무 ' + no, room: no, building: b, toDept: 'FM', priority: p }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); window.__guardRole = ''; }, L);
      const M = await page.evaluate(() => { const R = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms), f = b => R.filter(r => r.b === b).sort((x, y) => +x.no - +y.no).map(r => r.no); return { main: f('main'), annex: f('annex') }; });
      const a0 = M.annex[0], m0 = M.main[0], m1 = M.main.find(n => +n >= 900); await jobs([['annex', a0, '긴급'], ['main', m0, '보통'], ['main', m1, '보통']]); await page.waitForTimeout(400);
      await page.evaluate(() => Object.keys(localStorage).filter(k => /:ccB$/.test(k)).forEach(k => localStorage.removeItem(k))); await map(page); const A = await look(page), nf = no => no.slice(0, -2) + 'F';
      rec('③ 처음 여는 동 = 급한 일이 있는 동 · 두 단추에 숫자 · 할 일 있는 층이 맨 위', A.one && A.b === 'annex' && /^\*신관 긴급 1 업무 1$/.test(A.seg[1]) && /^본관 (긴급 1 )?업무 [23]$/.test(A.seg[0]) && A.first === nf(a0), JSON.stringify([A.seg, A.b, A.first, a0, m0, m1]));
      await page.locator('.ccbsw button').first().click(); await page.waitForTimeout(400); const B = await look(page);
      const col = await page.evaluate(() => { const e = [...document.querySelectorAll('.ccbsw button')][1].querySelector('.hot'), h = document.querySelector('.ccbsw button').getBoundingClientRect().height; return { vis: !!e && e.getClientRects().length > 0, h }; }); if (SHOT) await page.screenshot({ path: SHOT + '/jobs.png' });
      rec('③-2 [본관]을 누르면 본관만 · 안 보이는 신관의 「긴급 1」은 단추에 그대로', B.b === 'main' && col.vis && /긴급 1/.test(B.seg[1]), JSON.stringify([B.seg, B.b, B.first, col]));
      for (const [w, h] of [[1280, 800], [1024, 768], [1440, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(450); const q = await look(page); rec(`③-2b ${w}×${h} 본관(세로로 긴 도면)도 할 일 있는 층의 객실이 첫 화면에 보임(결정 473)`, q.b === 'main' && q.fold > 0, JSON.stringify([q.fold, q.fh, q.first])); }
      await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(400);
      await jobs([['annex', M.annex[1], '긴급']]); await page.waitForTimeout(500); const C2 = await look(page);
      rec('③-3 보는 동안 다른 동에 긴급이 생겨도 보던 동 그대로 · 숫자만 오름', C2.b === 'main' && /긴급 2/.test(C2.seg[1]), JSON.stringify(C2.seg));
      await page.evaluate(() => { document.querySelector('[data-ccmode="both"]').click(); }); await page.waitForTimeout(400); const bo = await page.evaluate(() => ({ p: (document.querySelector('.ccmh .chips [aria-pressed="true"]') || {}).textContent, one: !!document.querySelector('.cc1b') }));
      await page.evaluate(() => { document.querySelector('[data-ccmode="map"]').click(); }); await page.waitForTimeout(400); const mem = await page.evaluate(() => Object.keys(localStorage).filter(k => /ccB$/.test(k)).map(k => localStorage.getItem(k)).join());
      rec('③-4 고른 동은 「같이」와 하나 · 이 기기에 기억', /본관/.test(bo.p) && !bo.one && mem === 'main' && (await look(page)).b === 'main', JSON.stringify([bo, mem]));
      await page.setViewportSize({ width: 1920, height: 900 }); await page.waitForTimeout(500); const D = await look(page); await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(500); const E = await look(page);
      rec('③-5 창을 넓히면 두 동 · 다시 좁히면 보던 동', !D.one && !D.seg && E.one && E.b === 'main', JSON.stringify([D.b, E.b]));
      const F = []; for (const w of [1280, 1440]) { await page.setViewportSize({ width: w, height: 900 }); await page.evaluate(() => { document.documentElement.requestFullscreen = undefined; document.querySelector('[data-ccfull]').click(); }); await page.waitForTimeout(500); const q = await look(page); F.push([w, q.one ? '한 동' : '두 동', q.w, q.out, q.over]); await page.evaluate(() => document.querySelector('[data-ccfull]').click()); await page.waitForTimeout(400); }
      rec('③-5b [전체 화면]에서도 잘림 0', F.every(x => !x[3] && x[4] <= 0), JSON.stringify(F)); await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(400);
      // ③-5c 가장 긴 상태 글(판매 중지 · 오늘 입실)을 가장 좁은 방에 — 칸 밖으로 안 넘침
      await page.evaluate(async () => { const g = window.__guardRole, R = Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms); window.__guardRole = 'MG'; for (const r of R.filter(r => (r.b === 'main' ? ['02', '03'] : ['02', '03', '04', '05', '06', '09', '10']).includes(r.no.slice(-2)))) await OPS.Store.set('ooo', r.b + '-' + r.no, { on: true, roomId: r.b + '-' + r.no, why: '시험', at: Date.now(), by: '시험', role: 'MG' }); window.__guardRole = g; }); await page.waitForTimeout(700);
      const X = []; for (const w of [1366, 1100, 1024, 820]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(400); for (const k of [0, 1]) { await page.locator('.ccbsw button').nth(k).click(); await page.waitForTimeout(350); X.push(await page.evaluate(w => { const C = [...document.querySelectorAll('.fpw.cc .fpc.ops.s-ooo')], o = C.filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || !/판매/.test(e.innerText)); return [w, C.length, o.map(e => e.dataset.room + ' ' + e.innerText.replace(/\s+/g, ' ') + ' ' + [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]).slice(0, 3)]; }, w)); if (SHOT && w === 820) await page.screenshot({ path: `${SHOT}/ooo-${k}.png` }); } }
      rec('③-5c 좁은 방의 「판매 중지」도 칸 밖으로 안 넘침(1366 · 1100 · 1024 · 820, 두 동)', X.every(x => x[1] > 0 && !x[2].length), JSON.stringify(X)); await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(400);
      const n = await page.evaluate(async () => { let c = 0; const o = new MutationObserver(() => c++); o.observe(document.getElementById('view'), { childList: true }); await new Promise(r => setTimeout(r, 1200)); return c; });
      rec('③-6 가만히 두면 다시 그리지 않음(두 동 ↔ 한 동 왔다 갔다 0)', n === 0, n); rec('③-7 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close();
    }
  } finally { await b.close(); }
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
