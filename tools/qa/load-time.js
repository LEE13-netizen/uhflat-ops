// qa:skip 재는 도구(판정 아님) — 첫 접속 · 새로고침에 몇 초가 어디에 쓰이는지 잰다(2026-12-27 대표 지시 "새로고침하거나 로딩하면 딜레이")
// 쓰는 법: node tools/qa/load-time.js <사이트 폴더(stamp.sh로 찍은 것)> [이름] [횟수]
//   준비: LT_SEED = tools/qa/seed.py가 만든 seed.json · LT_SB = @supabase/supabase-js 2.45.4 dist/umd/supabase.js(크기 · 읽는 시간을 실제와 같게)
// 서버: 이 파일 안의 HTTP/2 + gzip + ETag. GitHub Pages가 알려진 대로 보내는 max-age=600을 흉내 냄("10분 뒤" = 캐시가 지난 상태를 max-age=1로 만듦).
// 자료: 업무 서버(Supabase)는 대역 — 같은 HTTP/2 서버가 운영과 비슷한 크기(roomDays 20일 × 약 38KB)의 가짜 자료를 준다. 실시간 연결은 왕복 4번으로 봄(가정).
// 외부: supabase 라이브러리 원본도 같은 서버가 준다(가로채기를 쓰면 브라우저 캐시가 꺼져 새로고침 숫자가 틀림), 글꼴은 뺌.
// 망: 크롬 개발 도구의 늦추기(요청마다 왕복 시간 · 전체 속도). 휴대폰은 CPU도 4배 느리게.
const http2 = require('http2'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const SITE = path.resolve(process.argv[2] || '.'), NAME = process.argv[3] || 'site', N = +(process.argv[4] || 5);
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'lt-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', T + '/k', '-out', T + '/c', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
const spki = crypto.createHash('sha256').update(new crypto.X509Certificate(fs.readFileSync(T + '/c')).publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
const ymd = d => new Date(Date.now() + 9 * 36e5 + d * 864e5).toISOString().slice(0, 10);
const seed = JSON.parse(fs.readFileSync(process.env.LT_SEED, 'utf8')), rows = [], at = new Date(Date.now() - 36e5).toISOString();
for (const c of ['property', 'stayIndex']) for (const id of Object.keys(seed[c])) rows.push({ col: c, id, data: seed[c][id], updated_at: at });
const days = Object.values(seed.roomDays);
for (let i = -17; i <= 2; i++) { const d = { ...days[(i + 20) % days.length] }; const L = 38000 - JSON.stringify(d).length; if (L > 0) d.sheetPad = crypto.randomBytes(L / 6 | 0).toString('hex') + 'x'.repeat(L * 2 / 3 | 0); rows.push({ col: 'roomDays', id: ymd(i), data: d, updated_at: at }); }
let maxAge = 600, hits = [];
const MIME = { html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', webmanifest: 'application/manifest+json', json: 'application/json' }, C = {};
const srv = http2.createSecureServer({ key: fs.readFileSync(T + '/k'), cert: fs.readFileSync(T + '/c') }, (q, r) => {
  const u = new URL(q.url, 'https://localhost');
  if (u.pathname.startsWith('/api/')) {
    const cols = (u.searchParams.get('cols') || '').split(',').filter(Boolean);
    const b = zlib.gzipSync(JSON.stringify(rows.filter(x => cols.includes(x.col)).sort((a, z) => a.col < z.col ? -1 : a.col > z.col ? 1 : a.id < z.id ? -1 : 1)));
    r.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip', 'cache-control': 'no-store' }); return r.end(b);
  }
  const f = u.pathname === '/_sb.js' ? path.resolve(process.env.LT_SB) : path.join(SITE, u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname);
  if (!C[f]) { if ((u.pathname !== '/_sb.js' && !f.startsWith(SITE)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } let t = fs.readFileSync(f); if (f.endsWith('index.html')) t = String(t).replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*/, '/_sb.js').replace(/<link[^>]*fonts\.googleapis[^>]*>/g, ''); const b = zlib.gzipSync(t); C[f] = { b, e: '"' + crypto.createHash('md5').update(b).digest('hex') + '"' }; }
  const h = { 'cache-control': 'max-age=' + maxAge, etag: C[f].e, 'content-type': MIME[f.split('.').pop()] || 'application/octet-stream', 'content-encoding': 'gzip' };
  hits.push(u.pathname); if (q.headers['if-none-match'] === C[f].e) { delete h['content-encoding']; r.writeHead(304, h); return r.end(); }
  r.writeHead(200, h); r.end(C[f].b);
});
const STUB = rtt => `;(function(){var PROF={user_id:'u-qa',login_id:'qa',name:'시험직원',title:'',role:'staff',active:true,must_change_pin:false,dept_id:1,departments:{code:'FO',name:'프론트'},lead:false,home_b:''};
function q(tbl){var one=false,cols=[],none=false;var p=new Proxy(function(){},{get:function(t,k){if(k==='then')return function(a,b){return fetch('/api/'+tbl+'?cols='+(tbl==='ops_docs'&&!none?cols.join(','):'')).then(function(r){return r.json()}).then(function(l){return{data:tbl==='profiles'?(one?PROF:[PROF]):one?(l[0]||null):l,error:null}}).then(a,b)};
if(k==='maybeSingle'||k==='single')return function(){one=true;return p};return function(x,y){if(k==='in'&&x==='col')cols=y;if(k==='eq'&&x==='col')cols=[y];if(k==='gte'||(k==='eq'&&x!=='col'))none=true;return p}}});return p}
function ch(){var c={on:function(){return c},subscribe:function(f){setTimeout(function(){f&&f('SUBSCRIBED')},${rtt * 4});return c},unsubscribe:function(){},send:function(){}};return c}
window.supabase={createClient:function(){var u={id:'u-qa',email:'qa@x',app_metadata:{}},s={user:u,access_token:'t'};return{auth:{getSession:async function(){return{data:{session:s}}},getUser:async function(){return{data:{user:u}}},onAuthStateChange:function(){return{data:{subscription:{unsubscribe:function(){}}}}},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},
from:q,rpc:function(n){return q('rpc')},channel:ch,removeChannel:function(){},removeAllChannels:function(){},functions:{invoke:async function(){return{data:null,error:null}}},storage:{from:function(){return q('st')}}}}};})();`;
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
(async () => {
  await new Promise(r => srv.listen(0, r)); const URLS = `https://localhost:${srv.address().port}/index.html?env=staging`;
  for (const net of [{ n: 'PC 와이파이(왕복 60ms · 50Mbps)', rtt: 60, bps: 50e6, cpu: 1 }, { n: '휴대폰 LTE(왕복 150ms · 10Mbps · CPU 4배 느림)', rtt: 150, bps: 10e6, cpu: 4 }]) {
    const out = { '첫 접속': [], '새로고침(10분 안)': [], '새로고침(10분 뒤)': [] };
    for (let i = 0; i < N; i++) {
      const dir = fs.mkdtempSync(T + '/p-');
      const ctx = await chromium.launchPersistentContext(dir, { args: ['--ignore-certificate-errors-spki-list=' + spki, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'], viewport: net.cpu > 1 ? { width: 390, height: 844 } : { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
      await ctx.addInitScript(({ stub }) => {
        sessionStorage.setItem('ops-last-staging', String(Date.now())); sessionStorage.setItem('ops-auth-qa', '1'); sessionStorage.setItem('ops.pledge:u-qa', '3'); ['FO', 'HK', 'FM', 'MG'].forEach(x => localStorage.setItem('opsFrameUi:guided:' + x, '1'));
        let real; Object.defineProperty(window, 'supabase', { configurable: true, get: () => real, set: v => { Object.defineProperty(window, 'supabase', { value: v, writable: true, configurable: true }); (0, eval)(stub); } });
        const M = window.__m = {}; const f = () => { const g = document.getElementById('gate'); if (g) { if (!M.boot && g.classList.contains('gboot')) M.boot = performance.now(); if (M.boot && !M.lift && g.hidden) M.lift = performance.now(); } if (!M.lift) requestAnimationFrame(f); }; f();
        addEventListener('ops-ready', () => { M.ready = performance.now(); });
      }, { stub: STUB(net.rtt) });
      const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: net.rtt, downloadThroughput: net.bps / 8, uploadThroughput: net.bps / 16 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: net.cpu });
      const run = async (k, go) => {
        hits = []; await go(); await page.waitForFunction(() => window.__m && window.__m.lift, null, { timeout: 90000 });
        const m = await page.evaluate(() => { const L = performance.getEntriesByType('resource'), a = L.filter(x => /js\/app\.js/.test(x.name)).pop(), d = L.filter(x => /api\/ops_docs\?cols=.*roomDays/.test(x.name))[0]; return { ...window.__m, app: a && a.responseEnd, d0: d && d.startTime, d1: d && d.responseEnd }; });
        out[k].push({ boot: m.boot, files: m.app - m.boot, start: m.d0 - m.app, data: m.d1 - m.d0, draw: m.lift - m.d1, all: m.lift, hits: hits.length });
      };
      maxAge = 600; await run('첫 접속', () => page.goto(URLS, { waitUntil: 'commit' })); await run('새로고침(10분 안)', () => page.reload({ waitUntil: 'commit' }));
      maxAge = 1; await cdp.send('Network.clearBrowserCache'); await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => window.__m && window.__m.lift, null, { timeout: 90000 }); await page.waitForTimeout(2500);
      await run('새로고침(10분 뒤)', () => page.reload({ waitUntil: 'commit' }));
      await ctx.close();
    }
    console.log(`\n[${NAME}] ${net.n} — 초, ${N}번 가운데 값\n| 상황 | 로그인 확인까지 | 업무 화면 파일 | 시작~자료 요청 | 자료 받기 | 그리기 | **첫 화면까지** | 서버에 물은 파일 |\n|---|---|---|---|---|---|---|---|`);
    for (const k of Object.keys(out)) { const c = f => (med(out[k].map(x => x[f])) / 1000).toFixed(2); console.log(`| ${k} | ${c('boot')} | ${c('files')} | ${c('start')} | ${c('data')} | ${c('draw')} | **${c('all')}** | ${med(out[k].map(x => x.hits))} |`); }
  }
  srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
