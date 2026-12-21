// 지금 | 새 나란히 그림(compare-<화면>-<pc|phone>-<day|navy>.png). capture-now.js · render.js를 먼저 돌린다.
// 지금 그림은 화면 첫 부분만(PC 1800px · 휴대폰 2400px 높이까지) 잘라 붙인다.
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
(async () => {
  const b = await chromium.launch();
  for (const s of ['month', 'daily', 'db', 'clean']) for (const d of ['pc', 'phone']) for (const t of ['day', 'navy']) {
    const w = d === 'pc' ? 1440 : 390, cap = d === 'pc' ? 1800 : 2400;
    const img = f => 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, f)).toString('base64');
    const bg = t === 'navy' ? '#0A1428' : '#F7F7F7', ink = t === 'navy' ? '#E8EEF8' : '#1D1D1F';
    const html = `<body style="margin:0;background:${bg};color:${ink};font:700 22px system-ui"><div style="display:flex;gap:24px;padding:16px">` +
      [['지금', `now-${s}-${d}-${t}.png`], ['새(시안 v7)', `new-${s}-${d}-${t}.png`]].map(([l, f]) => `<div style="width:${w}px"><div style="padding:6px 0 10px">${l}</div><div style="max-height:${cap}px;overflow:hidden;border:1px solid rgb(128 128 128/.4)"><img src="${img(f)}" style="width:${w}px;display:block"></div></div>`).join('') + '</div></body>';
    const p = await b.newPage({ viewport: { width: w * 2 + 56, height: 900 }, deviceScaleFactor: 1 });
    await p.setContent(html); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(__dirname, `compare-${s}-${d}-${t}.png`), fullPage: true }); await p.close();
  }
  await b.close();
})();
