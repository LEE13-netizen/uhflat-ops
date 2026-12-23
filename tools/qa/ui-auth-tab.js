// qa:skip run-all이 supabase-js 경로를 넘겨 따로 돌림(5번 끝 "ui-auth-tab")
// [web] 2026-12-03 로그인은 이 창(탭)에만: 새 창·다른 기기·카톡 링크 = 로그인 화면, 같은 창 새로고침 = 유지, 오래 안 쓴 창·예전 영구 로그인 = 로그인 화면
// 실제 supabase-js(UMD)를 쓰고 서버 응답만 대신 준다. 사용: node ui-auth-tab.js <supabase.js 경로> (gate.html은 run-all이 띄운 8765 서버)
const { chromium } = require('playwright'); const fs = require('fs');
const LIB = fs.readFileSync(process.argv[2], 'utf8'); const URL = process.env.GATE_URL || 'http://127.0.0.1:8765/gate.html';
// 2026-12-21 로딩 판(web/auth.js bootCover, #729): 업무 화면은 자료를 받아 그린 뒤에야 판이 걷힌다(실시간 연결이 막힌 시험 환경은 최대 8초).
//   그래서 정해진 시간을 기다린 뒤에도 로딩 판(gboot)이 떠 있으면 걷힐 때까지 더 기다린다(최대 10초). 서약 · 로그인 화면은 gboot가 아니라 영향 없음
const settle = async (page, ms) => { await page.waitForTimeout(ms); for (let i = 0; i < 40; i++) { const b = await page.evaluate(() => { const g = document.getElementById('gate'); return !!(g && !g.hidden && g.classList.contains('gboot')); }).catch(() => false); if (!b) return; await page.waitForTimeout(250); } };
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const UID = '11111111-1111-1111-1111-111111111111';
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated', aud: 'authenticated' }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'qa@staff.uhc.internal', app_metadata: { kind: 'staff' }, user_metadata: {} };
const PROF = { user_id: UID, login_id: 'qa', name: '시험', title: '', role: 'staff', active: true, must_change_pin: false, dept_id: 1, departments: { code: 'FO', name: '프론트' } };
async function ctxNew(b) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'ko-KR' });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/supabase\.co\//, r => { const u = r.request().url(), m = r.request().method();
    const j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return j({});
    if (/functions\/v1\/login/.test(u)) return j({ access_token: jwt(), refresh_token: 'r-' + Date.now() });
    if (/auth\/v1\/user/.test(u)) return j(USER);
    if (/auth\/v1\/token/.test(u)) return j({ access_token: jwt(), refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, user: USER });
    if (/auth\/v1\/logout/.test(u)) return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' });
    if (/auth\/v1\/health/.test(u)) return j({ name: 'GoTrue' });
    if (/rest\/v1\/rpc\/ops_login_cfg/.test(u)) return j({ legacy: false, signup: true });
    if (/rest\/v1\/profiles/.test(u)) return j(/user_id=eq/.test(u) ? [PROF] : []);
    if (/rest\/v1\/staff_pledges/.test(u)) return r.request().method() === 'POST' ? r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' }) : j([{ version: 999 }]);   // 보호 서약 기록 저장(서약 화면 자체는 ui-pledge가 본다)
    if (/rest\/v1\//.test(u)) return j([]);
    return r.abort(); });
  return ctx;
}
const state = page => page.evaluate(() => ({ gate: !document.getElementById('gate').hidden, who: (document.getElementById('loginWho') || {}).textContent || '',
  tab: Object.keys(sessionStorage).filter(k => k.startsWith('ops-')), dev: Object.keys(localStorage).filter(k => k.startsWith('ops-auth')) }));
async function login(page) {
  await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
  await page.fill('#gId', 'qa'); for (const d of '123456') await page.click(`.gpad button:has-text("${d}")`);
  await page.waitForTimeout(400); const go = page.locator('#gGo, .gpad button:has-text("확인"), button:has-text("들어가기")').first(); if (await go.count() && await go.isEnabled()) await go.click().catch(() => {});
  await settle(page, 2500);
  // 2026-12-17 서약은 로그인마다 뜬다(대표 지시) — 체크 + [동의하고 시작] 1번 뒤 업무 화면
  if (await page.locator('#gPlChk').count()) { await page.click('.gpl-c'); await page.click('#gPlGo'); await settle(page, 2500); }
}
(async () => {
  const b = await chromium.launch();
  { const ctx = await ctxNew(b); const page = await ctx.newPage();
    await page.goto(URL); await page.waitForTimeout(1500);
    rec('1 처음 열기 → 로그인 화면', (await state(page)).gate, JSON.stringify(await state(page)));
    await login(page); const s1 = await state(page);
    rec('2 개인 계정 로그인 → 업무 화면 · 로그인은 이 창(sessionStorage)에만 · 기기(localStorage)엔 없음', !s1.gate && s1.tab.includes('ops-auth-staging') && !s1.dev.length, JSON.stringify(s1));
    await page.reload(); await settle(page, 2500); const s2 = await state(page);
    rec('3 같은 창 새로고침 → 로그인 유지', !s2.gate, JSON.stringify(s2));
    const p2 = await ctx.newPage(); await p2.goto(URL); await p2.waitForTimeout(2000); const s3 = await state(p2);
    rec('4 같은 브라우저 새 창(주소 붙여넣기·카톡 링크) → 로그인 화면', s3.gate, JSON.stringify(s3));
    // 5 탭 복원 흉내: 마지막 사용 시각을 2시간 전으로
    await ctx.addInitScript(() => { if (window.name === 'stale') { window.name = ''; sessionStorage.setItem('ops-last-staging', String(Date.now() - 2 * 3600e3)); } });
    await page.evaluate(() => { window.name = 'stale'; });
    await page.reload(); await settle(page, 3000); const s5 = await state(page);
    rec('5 오래 안 쓴 창(자동 잠금 시간 지남)을 다시 열면 → 로그인 화면 · 로그인 정보 지움', s5.gate && !s5.tab.includes('ops-auth-staging'), JSON.stringify(s5));
    await login(page); const s6a = await state(page);
    await page.evaluate(() => document.getElementById('lockBtn').click()); await settle(page, 2500); const s6 = await state(page);
    rec('6 잠금 버튼 → 로그인 화면 · 로그인 정보 지움', !s6a.gate && s6.gate && !s6.tab.includes('ops-auth-staging'), JSON.stringify(s6));
    await ctx.close(); }
  { // 7 예전 버전으로 기기에 영구 저장된 로그인(회사 PC 사례) → 새 버전에서는 로그인 화면 + 지움
    const ctx = await ctxNew(b);
    await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('__seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); } }, ['ops-auth-staging', JSON.stringify({ access_token: jwt(), refresh_token: 'old', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: USER })]);
    const page = await ctx.newPage(); await page.goto(URL); await settle(page, 2500); const s = await state(page);
    rec('7 예전 방식 영구 로그인이 남은 기기 → 로그인 화면 · 기기 저장 지움', s.gate && !s.dev.length, JSON.stringify(s));
    await ctx.close(); }
  { // 8 휴대폰
    const { devices } = require('playwright'); const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR' });
    await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB }));
    await ctx.route(/supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: /health/.test(r.request().url()) ? '{}' : '[]' }));
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());   // 다른 첫 화면 시험과 같게: 글꼴은 밖에서 받지 않는다(글꼴 서버가 응답 없이 막힌 환경에서 30초 멈춤)
    await ctx.addInitScript(k => localStorage.setItem(k, '{"access_token":"x","refresh_token":"y","expires_at":9999999999,"user":{"id":"u"}}'), 'ops-auth-staging');
    const page = await ctx.newPage(); await page.goto(URL); await page.waitForTimeout(2000);
    const s = await page.evaluate(() => !document.getElementById('gate').hidden);
    rec('8 휴대폰: 저장된 로그인이 있어도 첫 화면 = 로그인', s, String(s)); await ctx.close(); }
  { // 9 결정 491 = 나: 로그인 화면이 새로 뜰 때마다 인트로 — 실제 로그인 · 로그아웃 길(주소의 intro=1은 시험 사본의 인트로 끄기를 푸는 표시)
    const ctx = await ctxNew(b), page = await ctx.newPage(), I = () => page.evaluate(() => !!(window.OPS_SPACE && OPS_SPACE.state().intro)), to = async u => { await page.goto(u); await page.waitForSelector('[data-gdept]', { state: 'attached' }); await page.waitForTimeout(400); };
    const gateUp = async () => { await page.waitForSelector('[data-gdept]', { state: 'attached', timeout: 12000 }); await page.waitForTimeout(400); }, skip = () => page.keyboard.press('Escape');
    await to(URL + '?intro=1'); const a = await I(); await skip(); await login(page); const inA = !(await state(page)).gate;
    await page.reload(); await settle(page, 2500); const re = [(await state(page)).gate, await I()];
    await page.evaluate(() => document.getElementById('lockBtn').click()); await gateUp(); const out1 = await I(); await skip(); await login(page); const inB = !(await state(page)).gate;
    await page.evaluate(() => document.getElementById('lockBtn').click()); await gateUp(); const out2 = await I();
    rec('9-1 접속 = 인트로 → 로그인된 채 새로고침 = 없음 → 로그아웃 = 인트로 → 다시 로그인 · 로그아웃 = 인트로', a && inA && !re[0] && !re[1] && out1 && inB && out2, JSON.stringify({ a, inA, re, out1, inB, out2 }));
    // 안 써서 자동 잠금된 경우(startIdle이 부르는 것과 같은 lock(true))
    await skip(); await login(page); await page.evaluate(() => { sessionStorage.setItem('ops-last-staging', String(Date.now() - 2 * 3600e3)); }); await page.evaluate(() => { window.OPS.Auth.lock(true); }); await gateUp(); const auto = await I();
    rec('9-2 자동 잠금으로 로그인이 풀림 = 인트로', auto, String(auto));
    // 알림으로 들어온 접속은 건너뜀. 그 주소로 쓰다가 로그아웃하면 보통 접속처럼 인트로
    const c3 = await ctxNew(b), q = await c3.newPage(), J = () => q.evaluate(() => !!OPS_SPACE.state().intro), up = async () => { await q.waitForSelector('[data-gdept]', { state: 'attached', timeout: 12000 }); await q.waitForTimeout(400); };
    await q.goto(URL + '?intro=1&chat=12&push=7'); await up(); const p1 = await J(); await login(q); const inC = !(await state(q)).gate; await q.evaluate(() => document.getElementById('lockBtn').click()); await up(); const p2 = await J(), left = await q.evaluate(() => location.search);
    rec('9-3 알림을 눌러 접속 = 인트로 없음 → 쓰다가 로그아웃 = 인트로', !p1 && inC && p2, JSON.stringify({ p1, inC, p2, left })); await c3.close(); await ctx.close();
    const c4 = await ctxNew(b); await c4.addInitScript(([k, v]) => { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); sessionStorage.setItem(k, v); sessionStorage.setItem('ops-last-staging', String(Date.now() - 5 * 3600e3)); } }, ['ops-auth-staging', JSON.stringify({ access_token: jwt(), refresh_token: 'old', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: USER })]);
    const z = await c4.newPage(); let loads = 0; z.on('load', () => loads++); await z.goto(URL + '?intro=1&push=7'); await z.waitForSelector('[data-gdept]', { state: 'attached', timeout: 12000 }); await z.waitForTimeout(500);
    const st = await z.evaluate(() => ({ i: !!OPS_SPACE.state().intro, s: location.search })); rec('9-4 오래된 로그인이 남은 창에서 알림을 누름(한 번 더 새로고침됨) = 인트로 없음', !st.i && loads === 2, JSON.stringify({ ...st, loads })); await c4.close(); }
  await b.close(); process.exitCode = R.every(Boolean) ? 0 : 1;
})();
