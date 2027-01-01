// 2027-01-01 실제 index.html의 읽는 순서 그대로(로그인 전: web/staff.js 등 → 로그인 뒤: OPS_APP_SCRIPTS) 여는 시험. 다른 화면 시험의 local.html은 js/model.js를 먼저 읽어, 로그인 전에 읽히는 파일이 window.OPS의 업무 값을 읽는 순간에 쓰면 멈추는 것을 못 잡았다(#1034에서 「직원·권한」이 통째로 안 나올 뻔함)
//   ① 로그인 전에 읽히는 파일이 모두 오류 없이 읽힘 ② 부서장 로그인 → [직원·권한] → 직함 목록 · 가입 승인 · [정보 수정] ③ 직함 「룸메이드 간편」으로 로그인 → 간편 화면 ④ 「룸메이드」는 보통 화면
//   진짜 supabase-js(web/vendor)를 쓰고 서버 응답만 대신 준다. 가짜 계정 · 가짜 이름
const { chromium } = require('playwright'), URL = process.env.GATE_URL || 'http://127.0.0.1:8765/gate.html';
const R = []; const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : n).replace(/\s+/g, ' ').slice(0, 500)}`); };
const T0 = Date.parse('2026-12-02T08:00:00+09:00'); // 화면 시계(정한 시각에서 계속 흐름)와 토큰 만료를 같은 시각으로
const UID = '11111111-1111-1111-1111-111111111111', EZ = '룸메이드 간편', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp: Math.floor(T0 / 1000) + 3600, role: 'authenticated', aud: 'authenticated' }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'qa@staff.uhc.internal', app_metadata: { kind: 'staff' }, user_metadata: {} };
const DEPTS = [{ id: 1, code: 'FO', name: '프론트' }, { id: 2, code: 'HK', name: '키핑' }, { id: 3, code: 'FM', name: '시설' }];
const P = (id, name, o) => Object.assign({ user_id: id, login_id: name, name, title: '룸메이드', dept_id: 2, role: 'staff', lead: false, active: true, pending: false, clean_name: null, home_b: 'main', created_at: '2026-12-01T00:00:00Z', guard: null }, o);
async function open(b, me, mobile) {
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, locale: 'ko-KR' } : { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }), calls = [], errs = [];
  const staff = [P(UID, me.name, me), P('u-1', '가메이드', {}), P('p-1', '새신청', { active: false, pending: true, title: '' })], prof = Object.assign({ must_change_pin: false, departments: { code: 'HK', name: '키핑' } }, staff[0]);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/supabase\.co\//, r => { const q = r.request(), u = q.url(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, one = /vnd\.pgrst\.object/.test(q.headers().accept || ''), j = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
    if (q.method() === 'OPTIONS') return j({});
    if (/functions\/v1\/login/.test(u)) return j({ access_token: jwt(), refresh_token: 'r' });
    if (/functions\/v1\/staff-admin/.test(u)) { const x = q.postDataJSON(), s = staff.find(y => y.user_id === x.user_id); if (x.action === 'list') return j({ me: staff[0], staff, settings: {} }); calls.push(x); if (x.action === 'approve') Object.assign(s, { active: true, pending: false, title: x.title }); if (x.action === 'update') Object.assign(s, { title: x.title == null ? s.title : x.title }); return j({ ok: true }); }
    if (/auth\/v1\/user/.test(u)) return j(USER); if (/auth\/v1\/token/.test(u)) return j({ access_token: jwt(), refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, user: USER });
    if (/rpc\/ops_login_cfg/.test(u)) return j({ legacy: false, signup: true });
    if (/rest\/v1\/profiles/.test(u)) return j(/user_id=eq/.test(u) ? (one ? prof : [prof]) : staff.filter(x => x.active).map(x => Object.assign({ departments: { code: 'HK' } }, x)));
    if (/rest\/v1\/departments/.test(u)) return j(DEPTS); if (/rest\/v1\/staff_pledges/.test(u)) return q.method() === 'POST' ? r.fulfill({ status: 201, headers: H, body: '' }) : j([{ version: 999 }]);
    if (/rest\/v1\/rpc/.test(u)) return j(null); return j([]); });
  const page = await ctx.newPage(); await page.clock.install({ time: new Date(T0) }); page.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 2).join('').trim())); page.on('dialog', d => d.accept());
  await page.goto(URL); await page.waitForSelector('[data-gdept="HK"]', { timeout: 20000 }); return { ctx, page, calls, errs };
}
async function login(page) {
  await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300); await page.fill('#gId', 'qa'); for (const d of '123456') await page.click(`.gpad button:has-text("${d}")`); await page.waitForTimeout(400);
  const go = page.locator('#gGo, .gpad button:has-text("확인"), button:has-text("들어가기")').first(); if (await go.count() && await go.isEnabled()) await go.click().catch(() => {});
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(300); if (await page.locator('#gPlChk').count()) { await page.click('.gpl-c'); await page.click('#gPlGo'); continue; } if (await page.evaluate(() => document.getElementById('gate').hidden && !!(window.OPS && window.OPS.Svc))) break; }
  await page.waitForTimeout(1500);
}
(async () => {
  const b = await chromium.launch();
  { const { ctx, page, calls, errs } = await open(b, { name: '가부서장', title: '본관 하우스키핑 팀장', role: 'dept_admin' });
    const pre = await page.evaluate(() => ({ n: [...document.scripts].filter(s => s.src).length, app: !!(window.OPS && window.OPS.EZ_TITLE), staff: !!window.OPS_STAFF }));
    rec('① 로그인 전에 읽히는 파일이 모두 오류 없이 읽힘(업무 파일은 아직 안 읽힌 때)', !errs.length && pre.staff && !pre.app && pre.n > 15, JSON.stringify(pre) + ' ' + errs.join(' | '));
    await login(page); rec('② 부서장 로그인 → 업무 화면', await page.evaluate(() => document.getElementById('gate').hidden), errs.join(' | '));
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); const has = await page.locator('#staffBtn').count(); if (has) await page.evaluate(() => document.getElementById('staffBtn').click()); await page.waitForTimeout(1500);
    rec('② [직원·권한] 단추가 있고 누르면 창이 열림', has === 1 && await page.locator('#staffPanel .sp-t').count() >= 1, (await page.locator('#staffPanel').innerText().catch(() => '')).slice(0, 120));
    const L = async s => page.locator(s + ' option').allInnerTexts().catch(() => []), a = has ? await L('#spPend .sp-pt') : []; rec('② 가입 승인: 직함 목록에 「룸메이드 간편」', a.join() === '직함 고르기,룸메이드,' + EZ + ',하우스맨', a.join());
    if (a.length) { await page.locator('#spPend .sp-pt').selectOption(EZ); await page.waitForTimeout(300); await page.locator('#spPend [data-sp="approve"]').click(); await page.waitForTimeout(900); } rec('② 가입 승인이 됨', calls.some(x => x.action === 'approve' && x.title === EZ), JSON.stringify(calls.splice(0)));
    if (a.length) { await page.locator('#staffPanel [data-sp="edit"][data-u="u-1"]').click(); await page.waitForTimeout(300); await page.locator('#spETitle').selectOption(EZ); await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900); } rec('② [정보 수정]이 됨', calls.some(x => x.action === 'update' && x.title === EZ), JSON.stringify(calls));
    rec('② 끝까지 오류 없음', !errs.length, errs.join(' | ')); await ctx.close(); }
  for (const [T, ez] of [[EZ, true], ['룸메이드', false]]) { const { ctx, page, errs } = await open(b, { name: '가메이드', title: T }, true); await login(page); const v = await page.evaluate(() => ({ ez: document.querySelectorAll('.ez').length, fs: document.querySelectorAll('.fs').length }));
    rec(`${ez ? '③' : '④'} 직함 「${T}」 로그인 → ${ez ? '간편' : '보통'} 화면`, (v.ez > 0) === ez && (ez || v.fs > 0) && !errs.length, JSON.stringify(v) + errs.join(' | ')); if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/real-${ez ? 'ez' : 'plain'}.png` }); await ctx.close(); }
  await b.close(); const n = R.filter(x => !x).length; console.log(`== 실제 읽는 순서: ${R.length - n}/${R.length} 통과 ==`); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.stack); process.exit(1); });
