// 2026-12-23 로그인 = 우주 공간(대표 지시, 시안 7 — docs/로그인-우주인트로.md): 그림이 로그인을 막지 않는지
//   (2026-12-23 결정 491 = 나: 로그인 화면이 새로 뜰 때마다. 로그아웃 · 알림 접속은 ui-auth-tab 9번)
//   ① 여는 순간: 인트로가 돌고 그동안 부서 단추는 잠김 → 6초 뒤 저절로 열림 · 남는 단추 · 움직임 없음 ② 다시 열어도 인트로 · 같은 화면 안(부서 ↔ PIN · 뒤로 · 언어 · PIN 틀림)에서는 없음 · 예전 "처음 한 번" 값은 지움
//   ③ [건너뛰기] · 화면 누르기 · Esc로 바로 끝남 ④ 움직임 줄이기면 인트로 없음 · 멈춘 그림 ⑤ PIN을 눌러도 캔버스 하나를 계속 씀
//   ⑥ 캔버스를 못 쓰는 기기 · 그리다 오류 · 파일을 못 받음 → 로그인은 그대로 됨 ⑦ 휴대폰: 부서 단추 셋 · SYSTEM OWNER가 첫 화면에 다 들어옴
//   ⑧ 서버 응답 없음이면 휴대폰에서도 까닭이 보임 ⑨ 저장된 로그인이 없으면 첫 장면부터 검은 바탕(흰 화면 번쩍임 없음)
const fs = require('fs'); const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const STUB = eval(fs.readFileSync(__dirname + '/ui-login-v3.js', 'utf8').match(/const STUB = (`[\s\S]*?`);/)[1]);
const URL = 'http://127.0.0.1:8765/gate.html';
async function gate(b, { intro = false, motion = 'no-preference', phone = false, up = true, before, block, lib = 0 } = {}) {
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 664 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone, locale: 'ko-KR', reducedMotion: motion });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => setTimeout(() => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB }), lib));
  await ctx.route('**/auth/v1/health', r => up ? r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) : r.abort());
  await ctx.route('**/functions/v1/login', r => r.fulfill({ status: r.request().method() === 'OPTIONS' ? 200 : 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"PIN이 맞지 않습니다","remaining":4}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  if (block) await ctx.route(block, r => r.abort());
  if (before) await ctx.addInitScript(before);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL + (intro ? '?intro=1' : ''), { waitUntil: lib ? 'commit' : 'load' }); if (!lib) await page.waitForSelector('[data-gdept]', { state: 'attached' });
  return { ctx, page, errs };
}
const look = page => page.evaluate(() => { const S = window.OPS_SPACE && OPS_SPACE.state(), m = document.querySelector('.gmain'), lk = document.querySelector('.gb-lk');
  return { on: !!(S && S.on), intro: !!(S && S.intro), inert: !!m.inert, skip: !!document.getElementById('gSkip'), sky: document.querySelectorAll('.gsky canvas').length, op: +getComputedStyle(m).opacity, tf: getComputedStyle(lk).transform }; });
const open = s => !s.intro && !s.inert && !s.skip && s.op === 1 && s.tf === 'none';
const login = async page => { await page.click('[data-gdept="FO"]', { timeout: 3000 }); await page.fill('#gId', '직원A'); await page.click('.gpad [data-k="1"]'); await page.click('.gpad [data-k="2"]'); return page.evaluate(() => document.querySelectorAll('#gDots i.on').length); };
(async () => {
  const b = await chromium.launch();
  { const { ctx, page, errs } = await gate(b, { intro: true });
    await page.waitForTimeout(700); const a = await look(page); await page.waitForTimeout(6600); const z = await look(page); await page.reload(); await page.waitForTimeout(500); const r = await look(page);
    rec('① 로그인 화면을 열면 인트로: 그동안 부서 단추 잠김 + [건너뛰기] → 저절로 열림', a.on && a.intro && a.inert && a.skip && open(z), JSON.stringify({ a, z }));
    rec('② 다시 열면 또 인트로', r.on && r.intro && r.skip, JSON.stringify(r));
    await page.keyboard.press('Escape'); await page.waitForTimeout(80); const seen = []; const mark = async n => { await page.waitForTimeout(120); const s = await look(page); seen.push([n, s.intro || s.skip || s.inert]); };
    await page.click('#gLang'); await mark('언어'); await page.click('#gLang'); await mark('언어 되돌림'); await page.click('[data-gdept="HK"]'); await mark('부서'); await page.fill('#gId', '직원A'); for (const k of '135792') await page.click(`.gpad [data-k="${k}"]`); await page.waitForFunction(() => /맞지 않/.test(document.getElementById('gate').innerText), null, { timeout: 5000 }); await mark('PIN 틀림');
    await page.click('#gBack'); await mark('뒤로'); await page.click('[data-gdept="FO"]'); await mark('다른 부서'); await page.goBack(); await mark('휴대폰 뒤로가기');
    rec('② 같은 로그인 화면 안에서는 다시 나오지 않음(언어 · 부서 · PIN 틀림 · 뒤로)', seen.length === 7 && seen.every(x => !x[1]), JSON.stringify(seen));
    rec('① ② 화면 오류 없음', !errs.length, errs[0] || '없음'); await ctx.close(); }
  for (const [n, f] of [['[건너뛰기]', p => p.click('#gSkip')], ['화면 누르기', p => p.mouse.click(300, 400)], ['Esc', p => p.keyboard.press('Escape')]]) {
    const { ctx, page } = await gate(b, { intro: true }); await page.waitForTimeout(400); const a = await look(page); await f(page); await page.waitForTimeout(80); const z = await look(page), d = await login(page);
    rec(`③ ${n} → 바로 끝나고 부서 → PIN 입력`, a.intro && open(z) && d === 2, JSON.stringify({ z, d })); await ctx.close(); }
  { const { ctx, page } = await gate(b, { intro: true, motion: 'reduce' }); await page.waitForTimeout(400); const a = await look(page), d1 = await page.evaluate(() => OPS_SPACE.state().drawing), px = () => page.evaluate(() => document.querySelector('.gsky canvas').toDataURL().length), x = await px(); await page.waitForTimeout(500); const y = await px();
    rec('④ 움직임 줄이기: 인트로 없음 · 멈춘 그림', a.on && open(a) && !d1 && x === y && x > 20000, JSON.stringify({ d1, x, y })); await ctx.close(); }
  { const { ctx, page, errs } = await gate(b); await page.evaluate(() => { window.__cv = document.querySelector('.gsky canvas'); }); const d = await login(page);
    const s = await page.evaluate(() => ({ same: window.__cv === document.querySelector('.gsky canvas'), n: document.querySelectorAll('.gsky').length, id: document.getElementById('gId').value })); await page.click('#gBack'); await page.waitForTimeout(200);
    const p = await page.evaluate(() => document.querySelectorAll('[data-gdept]').length);
    rec('⑤ PIN을 누르는 동안 캔버스 하나 유지 · 적은 이름 남음 · 뒤로 돌아옴', d === 2 && s.same && s.n === 1 && /^직원a$/i.test(s.id) && p === 4 && !errs.length, JSON.stringify({ d, ...s, p, errs })); await ctx.close(); }
  for (const [n, o] of [['캔버스를 못 쓰는 기기', { before: () => { HTMLCanvasElement.prototype.getContext = () => null; } }], ['그리다 오류', { before: () => { CanvasRenderingContext2D.prototype.createRadialGradient = () => { throw new Error('qa'); }; } }], ['그림 파일을 못 받음', { block: /space-intro\.js/ }]]) {
    const { ctx, page, errs } = await gate(b, { intro: true, ...o }); await page.waitForTimeout(500); const s = await look(page), d = await login(page);
    rec(`⑥ ${n} → 로그인은 그대로 됨`, !s.on && open(s) && d === 2 && !errs.length, JSON.stringify({ s, d, errs })); await ctx.close(); }
  { const { ctx, page } = await gate(b, { phone: true }); await page.waitForTimeout(300);
    const m = await page.evaluate(() => { const st = (document.querySelector('.envstrip') || { offsetHeight: 0 }).offsetHeight; /* 시험 환경 띠는 운영 화면에 없다 */ return { last: Math.round(document.getElementById('gOwner').getBoundingClientRect().bottom) - st, vh: innerHeight, st, sc: -st + document.getElementById('gate').scrollHeight - document.getElementById('gate').clientHeight, over: document.documentElement.scrollWidth > innerWidth }; });
    rec('⑦ 휴대폰 390×664: 부서 셋 · SYSTEM OWNER가 첫 화면 안 · 스크롤 0 · 가로 넘침 0', m.last <= m.vh && m.sc <= 1 && !m.over, JSON.stringify(m)); await ctx.close(); }
  { const { ctx, page } = await gate(b, { phone: true, up: false }); await page.waitForTimeout(500);
    const t = await page.evaluate(() => { const g = document.querySelector('.gcon .glog'); return { v: g.getBoundingClientRect().height > 0, t: g.innerText.replace(/\s+/g, ' ').slice(0, 120) }; });
    rec('⑧ 휴대폰 · 서버 응답 없음 → 까닭이 보임', t.v && /OFFLINE/.test(t.t) && /응답 없음/.test(t.t), JSON.stringify(t)); await ctx.close(); }
  { const { ctx, page } = await gate(b, { lib: 1500 }); await page.waitForTimeout(500); const c = await page.evaluate(() => getComputedStyle(document.getElementById('gate')).backgroundColor);
    rec('⑨ 저장된 로그인 없음: 로그인 스크립트가 오기 전부터 검은 바탕', c === 'rgb(3, 4, 6)', c); await ctx.close(); }
  { // ⑩ 창이 가려진 동안 뜬 로그인 화면(자동 잠금)은 다시 볼 때 인트로 · 예전 값("1")이 남은 기기에서도 나옴
    const { ctx, page } = await gate(b, { intro: true, before: () => { localStorage.setItem('opsFrameUi:intro', '1'); window.__hid = true; Object.defineProperty(document, 'hidden', { get: () => window.__hid }); } }); await page.waitForTimeout(400); const a = await look(page);
    await page.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(300); const z = await look(page), old = await page.evaluate(() => localStorage.getItem('opsFrameUi:intro')); await page.waitForTimeout(6900); const e = await look(page);
    rec('⑩ 가려진 창: 다시 볼 때 인트로 → 저절로 열림 · 예전 "처음 한 번" 값은 지움', a.on && !a.intro && z.intro && old === null && open(e), JSON.stringify({ a: a.intro, z: z.intro, old, e: open(e) })); await ctx.close(); }
  await b.close(); const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
