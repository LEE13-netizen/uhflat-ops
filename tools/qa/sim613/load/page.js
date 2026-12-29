// 한 직원의 창 하나. 실제 로그인 토큰을 넣고 index.html을 그대로 연다.
const pw = require('playwright');
async function open(browser, srv, port, user, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.w || 1440, height: o.h || 900 }, isMobile: !!o.mobile, hasTouch: !!o.mobile, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true, userAgent: o.mobile ? pw.devices['iPhone 13'].userAgent : undefined, serviceWorkers: 'block' });
  const SES = JSON.stringify(srv.session(user));
  await ctx.addInitScript(([ses, o, seed]) => {
    try { if (!sessionStorage.getItem('sim-in')) { sessionStorage.setItem('sim-in', '1'); sessionStorage.setItem('ops-auth-prod', ses); sessionStorage.setItem('ops-last-prod', String(Date.parse(o.time || '2026-12-31T10:00:00+09:00'))); } } catch (e) {}
    try { localStorage.setItem('opsFrameUi:introOff', '1'); if (!localStorage.getItem('sim-ui')) { localStorage.setItem('sim-ui', '1'); ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (o.theme) localStorage.setItem('opsFrameUi:theme', o.theme); if (o.lang) localStorage.setItem('opsFrameUi:lang', o.lang); if (o.size) localStorage.setItem('opsFrameUi:size', 'lg'); } } catch (e) {}
    let s = seed >>> 0; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    window.__ext = []; const ext = k => { window.__ext.push(k); if (window.__ext.length > 200) window.__ext.shift(); };
    window.open = u => { ext('open:' + String(u).slice(0, 60)); return null; }; window.print = () => ext('print');
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { ext('clip:' + (t || '').length); }, write: async () => ext('clip'), readText: async () => '' }, configurable: true }); } catch (e) {}
    try { navigator.vibrate = () => true; } catch (e) {}
    try { if (window.Notification) window.Notification.requestPermission = async () => 'denied'; } catch (e) {}
  }, [SES, o, (o.seed || 1) >>> 0]);
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000); const log = [];
  page.on('pageerror', e => log.push({ k: 'pageerror', t: String(e.message || e).slice(0, 300), s: String(e.stack || '').split('\n').slice(1, 5).map(x => x.trim().replace(/http:\/\/127[^/]*\//, '').replace(/\?v=dev/, '')).join(' < ') }));
  page.on('console', m => { if (m.type() === 'error') log.push({ k: 'console', t: m.text().slice(0, 300), u: (m.location() || {}).url }); });
  page.on('dialog', d => { log.push({ k: 'dialog', t: d.type() + ': ' + d.message().slice(0, 200) }); (o.dialog ? o.dialog(d) : d.accept()).catch(() => {}); });
  page.on('download', d => { d.cancel().catch(() => {}); });
  await page.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  // REALTIMER=1: 타이머는 브라우저 것 그대로, 날짜만 옮김(가짜 시계는 밀린 타이머를 모두 따라 돌려 멈춤이 부풀려짐)
  if (process.env.REALTIMER) await page.addInitScript(off => { const D = Date; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } }; }, new Date(o.time || '2026-12-31T10:00:00+09:00').getTime() - Date.now());
  else await page.clock.install({ time: new Date(o.time || '2026-12-31T10:00:00+09:00') });
  await page.goto(`http://127.0.0.1:${port}/?env=prod`);
  await page.waitForFunction(() => window.OPS && OPS.Auth && document.getElementById('gate') && document.getElementById('gate').hidden, null, { timeout: 9000 }).catch(() => log.push({ k: 'boot', t: '업무 화면이 안 열림' }));
  await page.waitForTimeout(700);
  return { ctx, page, log };
}
module.exports = { open };
