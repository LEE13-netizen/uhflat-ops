// 2026-12-21 결정 417: PIN 숫자판을 누르면 짧은 진동(navigator.vibrate(10)). 진동이 없거나 막혀도 오류 없이 PIN은 그대로 들어감.
// 로그인 · 가입 신청 · 첫 로그인 PIN 바꾸기 창. 서버(Supabase)는 시험 안 대역으로만. 휴대폰 폭 390.
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = process.env.GATE_URL || 'http://127.0.0.1:8765/gate.html';
const UID = '11111111-1111-1111-1111-111111111111';
const prof = must => ({ user_id: UID, login_id: 'qa', name: '시험', title: '', role: 'staff', active: true, must_change_pin: must, dept_id: 1, departments: { code: 'FO', name: '프론트' } });
const stub = must => `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},insert:async function(){return{error:null}},maybeSingle:async function(){return{data:${JSON.stringify(prof(must))}}},then:function(r){r({data:[]})}};
return{rpc:async function(n){return n==='ops_login_cfg'?{data:{legacy:false,signup:true},error:null}:{data:null,error:{message:'x'}}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{data:{user:{id:'${UID}'}},error:null}}},from:function(){return q}}}};`;
// vib: 'rec' = 부른 값을 적음 · 'none' = 진동 없음(아이폰 Safari처럼) · 'throw' = 브라우저가 막고 오류를 냄
async function gate(b, { vib = 'rec', must = false, login = 403 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', hasTouch: true, isMobile: true });
  await ctx.addInitScript(v => {
    window.__vib = [];
    if (v === 'none') { try { delete Navigator.prototype.vibrate; } catch (e) {} try { Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true }); } catch (e) {} }
    else Object.defineProperty(navigator, 'vibrate', { configurable: true, value: function (x) { window.__vib.push(x); if (v === 'throw') throw new Error('blocked'); return true; } });
  }, vib);
  const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: stub(must) }));
  await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route('**/functions/v1/login', r => r.fulfill(login === 200 ? { status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'a', refresh_token: 'r' }) } : { status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'PIN이 맞지 않습니다' }) }));
  await ctx.route('**/functions/v1/signup', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, login_id: 'qa' }) }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(GATE); await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
const tap = async (page, s) => { for (const k of s) { await page.click(`.gpad [data-k="${k}"]`); await page.waitForTimeout(40); } await page.waitForTimeout(200); };
const vib = page => page.evaluate(() => window.__vib.slice());
const dots = page => page.locator('#gDots i.on, .gdots i.on').count();
(async () => {
  const b = await chromium.launch();
  { // 1) 로그인 숫자판: 누를 때마다 vibrate(10) · 지움 · ← 포함 · 이름 칸 입력 · 부서 고르기는 진동 없음
    const { ctx, page, errs } = await gate(b);
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(250);
    const v0 = (await vib(page)).length;
    await page.fill('#gId', 'qa'); await tap(page, '12'); const d = await dots(page);
    await tap(page, 'B'); await tap(page, 'C');
    const v = await vib(page);
    rec('로그인 숫자판 누름마다 진동 10(숫자 · ← · 지움), 부서 고르기 · 이름 칸은 진동 없음', v0 === 0 && v.length === 4 && v.every(x => x === 10) && d === 2, `부서 ${v0} · 숫자판 ${JSON.stringify(v)} · 점 ${d}`);
    rec('오류 없음(1)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // 2) 가입 신청 숫자판도 진동
    const { ctx, page } = await gate(b);
    await page.click('[data-gdept="FO"]'); await page.click('#gSignup'); await page.waitForTimeout(250);
    await page.fill('#gSuName', '김철수'); await page.click('.gnext'); await page.waitForTimeout(300);
    await tap(page, '246');
    const v = await vib(page);
    rec('가입 신청 숫자판 진동', v.length === 3 && v.every(x => x === 10), JSON.stringify(v));
    await ctx.close();
  }
  { // 3) 진동이 없는 기기(아이폰 Safari처럼) · 브라우저가 막아 오류를 내는 경우 → 조용히 넘어가고 PIN은 그대로 들어감
    for (const mode of ['none', 'throw']) {
      const { ctx, page, errs } = await gate(b, { vib: mode });
      await page.click('[data-gdept="FO"]'); await page.waitForTimeout(250);
      await page.fill('#gId', 'qa'); await tap(page, '135');
      const d = await dots(page), has = await page.evaluate(() => typeof navigator.vibrate);
      rec(`진동 ${mode === 'none' ? '없음' : '막힘(오류)'} → 오류 없이 PIN 입력 그대로`, d === 3 && !errs.length, `vibrate ${has} · 점 ${d} · 오류 ${errs.join(' | ') || '없음'}`);
      await ctx.close();
    }
  }
  { // 4) 첫 로그인 PIN 바꾸기 창 숫자판도 진동
    const { ctx, page, errs } = await gate(b, { must: true, login: 200 });
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(250);
    await page.fill('#gId', 'qa'); await tap(page, '135790'); await page.waitForTimeout(1200);
    const onChange = await page.locator('#gate #cOut').count();
    const n0 = (await vib(page)).length;
    await tap(page, '24');
    const v = (await vib(page)).slice(n0);
    rec('PIN 바꾸기 창 숫자판 진동', onChange === 1 && v.length === 2 && v.every(x => x === 10), `창 ${onChange} · ${JSON.stringify(v)}`);
    rec('오류 없음(4)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
