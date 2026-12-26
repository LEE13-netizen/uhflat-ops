// 그림 다시 만들기: node tools/mock/walkin-530/render.js (저장소 맨 위에서). 가짜 자료만
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), T = { '.css': 'text/css', '.js': 'text/javascript' };
const src = fs.readFileSync(ROOT + '/index.html', 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link[^>]*fonts\.g[^>]*>/g, '');
const head = src.slice(0, src.search(/<body/)), links = [...src.matchAll(/<link rel="stylesheet" href="web[^>]+>/g)].map(m => m[0]).join('');
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/') { r.setHeader('content-type', 'text/html;charset=utf-8'); return r.end(head + '<body>' + links + '<script src="/tools/mock/walkin-530/mock.js"></script></body></html>'); }
  const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f)); });
srv.listen(0, '127.0.0.1', async () => {
  const b = await chromium.launch(), port = srv.address().port; let bad = 0;
  for (const [n, s, pc, theme] of [['phone-1-list', 'list', 0, 'dark'], ['phone-2-form', 'form', 0, 'dark'], ['phone-3-done', 'done', 0, 'dark'], ['phone-4-move', 'move', 0, 'dark'], ['phone-5-states', 'states', 0, 'dark'], ['phone-6-taken', 'taken', 0, 'dark'], ['pc-1-form', 'form', 1, 'dark'], ['pc-2-move', 'move', 1, 'dark'], ['pc-3-states', 'states', 1, 'dark'], ['pc-4-form-day', 'form', 1, 'light']]) {
    const p = await b.newPage({ viewport: pc ? { width: 1280, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: 2 }); p.on('pageerror', e => { bad++; console.log(n, e.message); });
    await p.goto(`http://127.0.0.1:${port}/?s=${s}&pc=${pc}`); await p.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme); await p.waitForTimeout(200);
    const o = await p.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, h: Math.round(Math.max(...[...document.querySelectorAll('.sheet,.arrcard')].map(e => e.getBoundingClientRect().bottom))), top: Math.round(Math.min(0, ...[...document.querySelectorAll('.sheet')].map(e => e.getBoundingClientRect().top))), small: innerWidth < 500 ? [...document.querySelectorAll('.sheet button,.arrnew,.chg,.f-tag .btn')].filter(e => e.getBoundingClientRect().height < 44).map(e => e.textContent.slice(0, 12)) : [] }));
    console.log(n, JSON.stringify(o)); await p.screenshot({ path: path.join(__dirname, n + '.png') }); await p.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
});
