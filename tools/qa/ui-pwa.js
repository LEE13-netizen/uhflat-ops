// 앱 설치(홈 화면 아이콘) 시험 — 2026-12-21 Ops 11 지시(안드로이드 크롬에서 홈 화면 추가가 브라우저 바로가기로 생김)
//   ① 실제 index.html: 크롬 설치 판정(CDP Page.getInstallabilityErrors) 오류 0 · 매니페스트 읽기 오류 0
//   ② 아이콘: any 192 · 512, maskable 192 · 512 따로("any maskable" 한 줄 섞어 쓰기 없음)
//   ③ 페이지를 열면 서비스 워커가 [알림 받기]와 같은 주소(sw.js?env=…) · 같은 범위로 등록됨, 다시 열면 그 워커가 페이지를 맡음
//   ④ 이미 등록이 있으면 바꾸지 않음([알림 받기]가 정한 env 그대로)
//   ⑤ 서비스 워커는 캐시하지 않음: 화면 파일을 바꾸면 다시 열 때 새 파일(배포 버전 OPS_V 갱신과 같은 경로)
// 이 시험이 보지 못하는 것: 실제 안드로이드 크롬의 [앱 설치] 메뉴 · 홈 화면 아이콘 모양(대표 실기기 확인 목록)
//   시험 서버: run-all의 시험 사이트(local.html)에는 index.html · manifest · sw.js · 아이콘이 없어, 이 시험이 저장소 폴더를 그대로 내주는 작은 서버를 따로 띄운다(빈 포트)
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
// 저장소 폴더: 저장소에서 바로 돌리면 ../.., run-all이 시험 파일을 임시 폴더(S)로 복사해 돌리면 S/site/web 연결이 가리키는 곳의 위
const ROOT = [path.resolve(__dirname, '../..'), process.env.S && (() => { try { return path.dirname(fs.realpathSync(path.join(process.env.S, 'site', 'web'))); } catch (e) { return ''; } })()]
  .find(d => d && fs.existsSync(path.join(d, 'manifest.webmanifest')));
if (!ROOT) { console.error('저장소 폴더(manifest.webmanifest)를 찾지 못함'); process.exit(1); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let BASE = '';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const regs = p => p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => [r.scope, (r.active || r.waiting || r.installing || {}).scriptURL]));
const waitReg = async p => { for (let i = 0; i < 40; i++) { const r = await regs(p); if (r.length && r[0][1]) return r; await p.waitForTimeout(150); } return regs(p); };

(async () => {
  const srv = http.createServer((q, res) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    const f = path.join(ROOT, path.normalize(u)); if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(d); });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); BASE = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  { const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage();
    await p.goto(BASE + '/index.html', { waitUntil: 'load' });
    const r = await waitReg(p);
    const c = await ctx.newCDPSession(p);
    const inst = await c.send('Page.getInstallabilityErrors'), man = await c.send('Page.getAppManifest');
    rec('① 크롬 설치 판정 오류 0', inst.installabilityErrors.length === 0, JSON.stringify(inst));
    rec('① 매니페스트 읽기 오류 0', man.errors.length === 0 && /manifest\.webmanifest$/.test(man.url), JSON.stringify(man.errors));
    const m = JSON.parse(man.data || '{}'), ic = m.icons || [];
    const has = (s, pu) => ic.some(i => i.sizes === s && i.purpose === pu);
    rec('② 아이콘 any 192·512 + maskable 192·512 따로', has('192x192', 'any') && has('512x512', 'any') && has('192x192', 'maskable') && has('512x512', 'maskable') && !ic.some(i => /\s/.test(i.purpose || '')), JSON.stringify(ic));
    rec('③ 페이지를 열면 sw.js?env=staging · 범위 /', r.length === 1 && r[0][0] === BASE + '/' && r[0][1] === BASE + '/sw.js?env=staging', JSON.stringify(r));
    await p.reload({ waitUntil: 'load' });
    rec('③ 다시 열면 서비스 워커가 페이지를 맡음 · 화면 정상', await p.evaluate(() => !!navigator.serviceWorker.controller) && await p.evaluate(() => !!window.OPS_CONFIG), '');
    // ⑤ 캐시 없음: 같은 범위의 다른 주소를 서비스 워커가 맡은 상태에서 두 번 열어 서버가 두 번 응답하는지(가로채기 = 네트워크 그대로)
    let hits = 0; await ctx.route('**/sw-nocache-probe.html*', rt => { hits++; rt.fulfill({ status: 200, contentType: 'text/html', body: '<p>v' + hits + '</p>' }); });
    await p.goto(BASE + '/sw-nocache-probe.html', { waitUntil: 'load' }); const t1 = await p.textContent('p');
    await p.goto(BASE + '/sw-nocache-probe.html', { waitUntil: 'load' }); const t2 = await p.textContent('p');
    rec('⑤ 캐시 없음: 다시 열면 서버의 새 내용', t1 === 'v1' && t2 === 'v2' && hits === 2, `${t1} → ${t2} (${hits})`);
    await ctx.close(); }
  { const ctx = await b.newContext({ ...devices['Pixel 7'] }); const p = await ctx.newPage();
    await p.goto(BASE + '/sw.js', { waitUntil: 'load' });
    await p.evaluate(() => navigator.serviceWorker.register('sw.js?env=prod', { scope: './' }));
    await p.goto(BASE + '/index.html', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const r = await regs(p);
    rec('④ 이미 등록(env=prod)이 있으면 그대로 둠', r.length === 1 && r[0][1] === BASE + '/sw.js?env=prod', JSON.stringify(r));
    await ctx.close(); }
  await b.close(); srv.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
