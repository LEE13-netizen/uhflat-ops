const { chromium } = require('playwright'), p = require('path');
(async () => { const b = await chromium.launch(); const only = process.argv[2];
  for (const [n, q, ph] of [['bg0-black','g=0'],['bg1-mid','g=1'],['bg2-light','g=2'],['main-chat','g=1&chat'],['annex','g=1&b=annex'],['annex-status','g=1&b=annex&st'],['main-status','g=1&st'],['morning-red','g=1&am'],['morning-line','g=1&am&line'],['phone','g=1&phone',1]]) { if (only && !n.includes(only)) continue;
    const pg = await b.newPage({ viewport: ph ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2 }); pg.on('pageerror', e => console.log(n, e.message));
    await pg.goto('file://' + p.join(__dirname, 'index.html') + '?' + q); await pg.waitForTimeout(150); await pg.screenshot({ path: p.join(__dirname, n + '.png') }); await pg.close(); }
  await b.close(); })();
