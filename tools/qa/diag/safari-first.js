// qa:skip 진단 전용(합치지 않음): 첫 화면 안내(404 · 답 없음)를 Safari 엔진에서 하나씩 따로 열어 본다 — 동시에 여는 시험에서만 틀리는지. run-all이 ui-first-lib 자리에서 부른다
const { chromium } = require('playwright'); const U = 'http://127.0.0.1:8765/gate.html?env=staging', T00 = Date.now(), say = (...a) => console.log('[D] ' + String(Date.now() - T00).padStart(6) + ' ' + a.join(' '));
const st = () => { const w = document.getElementById('gWait'); return { t: Math.round(performance.now()), rs: document.readyState, fail: typeof window.OPS_GATEFAIL, w: w ? w.dataset.fail || 'wait' : 'gone', css: [...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.getAttribute('href').slice(0, 24) + (l.sheet ? '+' : '-')).join(' ') }; };
(async () => { const b = await chromium.launch();
  const one = async (k, i) => { const c = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'ko-KR' }); let hit = 0;
    await c.route(/supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' })); await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await c.route(/web\/vendor\/supabase-js-/, r => { hit++; if (k === '404') return r.fulfill({ status: 404, body: 'no' }); });
    const p = await c.newPage(); await p.goto(U, { waitUntil: 'commit' }).catch(() => {}); let v; const t0 = Date.now();
    while (Date.now() - t0 < 14000) { v = await p.evaluate(st).catch(e => ({ e: e.message.slice(0, 80) })); if (v.w === (k === '404' ? '1' : '2')) break; await p.waitForTimeout(500); }
    console.log(`[${v.w === (k === '404' ? '1' : '2') ? 'PASS' : 'FAIL'}] F-${k} ${i} — ${Date.now() - t0}ms 요청 ${hit} ${JSON.stringify(v)}`); await c.close(); };
  for (let i = 1; i <= 4; i++) await one('404', '하나씩'); for (let i = 1; i <= 2; i++) await one('hang', '하나씩');
  await Promise.all([...Array(7)].flatMap((_, i) => [one('404', '동시'), one('hang', '동시')]));
  await b.close(); process.exit(0); })().catch(e => { console.log('ERR ' + e.message); process.exit(1); });
