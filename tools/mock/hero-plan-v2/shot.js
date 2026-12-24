const { chromium } = require('playwright'), p = require('path');
(async () => { const b = await chromium.launch(); const only = process.argv[2];
  for (const [n, q, ph] of [['a-main', 'v=a'], ['a-main-chat', 'v=a&chat'], ['a-annex', 'v=a&b=annex'], ['a-card', 'v=a&card'], ['b-main', 'v=b'], ['b-main-chat', 'v=b&chat'], ['b-annex', 'v=b&b=annex'], ['a-main-morning', 'v=a&am'], ['b-main-morning', 'v=b&am'], ['a-main-morning-line', 'v=a&am&line'], ['phone', 'v=b&phone', 1]]) { if (only && !n.includes(only)) continue;
    const pg = await b.newPage({ viewport: ph ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2 }); pg.on('pageerror', e => console.log(n, e.message));
    await pg.goto('file://' + p.join(__dirname, 'index.html') + '?' + q); await pg.waitForTimeout(150); await pg.screenshot({ path: p.join(__dirname, n + '.png') }); await pg.close(); }
  await b.close(); })();
