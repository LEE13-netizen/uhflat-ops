// 2026-12-18 대표 화면(Mac Safari, 프론트 현황판 「객실 판」): 배치도 칸이 판 밖으로 쏟아져 위 숫자 카드 · 안내 띠를 덮음(Ops 10기 전달).
//   원인 자리: 칸(position:absolute)의 기준 틀 .fpgeo가 position:relative · 높이를 CSS 파일(ui-a.css)에서만 받았음 → 그 규칙이 안 먹으면 화면 전체 기준으로 그려짐.
//   고침: 틀의 기준 · 높이를 inline으로(js/app.js fpGeoPlan). 이 시험: 모든 칸 · 글자 · 벽 그림이 판 상자 안에만 있는지 — 보통 화면 + ui-a.css를 끈 화면(옛 CSS 흉내)
//   Chromium · WebKit 둘 다(QA_BROWSER=webkit — GitHub 전체 자동 점검 webkit 줄에도 넣음). 가짜 자료
const { chromium, open, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const box = () => {
  const out = { plans: 0, items: 0, out: 0, ex: [], over: 0, svg: 0 };
  document.querySelectorAll('.fpgeo, .fpg').forEach(g => {
    const G = g.getBoundingClientRect(); if (G.width === 0) return; out.plans++;
    if (G.height < 40) out.ex.push('틀 높이 ' + Math.round(G.height));
    g.querySelectorAll('.fpc, .fpgl, .fpcore, .fpcor').forEach(c => {
      const r = c.getBoundingClientRect(); if (r.width === 0) return; out.items++;
      if (r.left < G.left - 1 || r.right > G.right + 1 || r.top < G.top - 1 || r.bottom > G.bottom + 1) { out.out++; if (out.ex.length < 4) out.ex.push((c.textContent || '').trim().slice(0, 8) + ' ' + [r.left, r.top, r.width, r.height].map(Math.round).join(',') + ' 틀 ' + [G.left, G.top, G.width, G.height].map(Math.round).join(',')); }
    });
    const s = g.querySelector(':scope > svg.fpwall'); if (s) { const r = s.getBoundingClientRect(); if (Math.abs(r.width - G.width) > 2 || Math.abs(r.height - G.height) > 2) out.svg++; }
  });
  const sum = document.querySelector('.fpsum'), first = document.querySelector('.fpgeo, .fpg');   // 판 위 숫자 칸 · 안내 띠를 덮지 않음
  if (sum && first) { const S = sum.getBoundingClientRect(); document.querySelectorAll('.fpgeo .fpc, .fpg .fpc').forEach(c => { const r = c.getBoundingClientRect(); if (r.width && r.top < S.bottom - 1) out.over++; }); }
  return out;
};
(async () => {
  const b = await chromium.launch();
  for (const [mobile, w] of [[false, 1366], [false, 1512], [false, 1800], [true, 0]]) {
    const tag = mobile ? '휴대폰' : 'PC ' + w;
    const { ctx, page, log } = await open(b, { role: 'fo', mobile, bmode: '' });
    if (!mobile) await page.setViewportSize({ width: w, height: 900 });
    const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(400); }
    await go(page, 'board'); await page.waitForTimeout(500);
    if (mobile) { const fh = page.locator('.fph').first(); if (await fh.count()) { await fh.click(); await page.waitForTimeout(300); } }   // 휴대폰: 층을 펼쳐야 칸이 보임
    for (const stale of [false, true]) {
      if (stale) { await page.evaluate(() => { document.querySelectorAll('link[rel=stylesheet][href*="ui-a.css"]').forEach(l => { l.disabled = true; }); }); await page.waitForTimeout(200); }
      const m = await page.evaluate(box);
      const name = tag + (stale ? ' · ui-a.css 없음(옛 CSS 흉내)' : '');
      rec(name + ' 배치도 칸이 판 상자 안에만', m.plans > 0 && m.items > 0 && m.out === 0 && m.svg === 0 && m.ex.length === 0, JSON.stringify(m));
      if (!stale) rec(name + ' 칸이 판 위 숫자 칸을 덮지 않음', m.over === 0, '겹침 ' + m.over);
    }
    rec(tag + ' 오류 없음', !log.filter(x => !/cdnjs|Failed to load resource|ERR_TUNNEL|net::/.test(x)).length, log.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
