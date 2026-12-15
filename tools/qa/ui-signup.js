// 2026-12-02 가입 신청 · 관리자 승인: 로그인 화면(부서 고르기 유지) → 가입 신청(이름 → PIN → 한 번 더) → 승인 대기 안내
// 서버(Supabase)는 시험 안에서 대역으로: ops_login_cfg(공용 PIN 스위치) · functions/v1/signup · functions/v1/login
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = 'http://127.0.0.1:8765/gate.html';
const stub = legacy => `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},maybeSingle:async function(){return{data:null}},then:function(r){r({data:[]})}};
return{rpc:async function(n){return n==='ops_login_cfg'?{data:{legacy:${legacy},signup:true},error:null}:{data:null,error:{message:'x'}}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},from:function(){return q}}}};`;
async function gate(b, { legacy = true, signup } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const errs = [], sent = [];
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: stub(legacy) }));
  await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route('**/functions/v1/signup', r => { const body = JSON.parse(r.request().postData() || '{}'); sent.push(body); const res = (signup || (() => ({ status: 200, body: { ok: true, login_id: body.name } })))(body); r.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(res.body) }); });
  await ctx.route('**/functions/v1/login', r => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: '가입 승인 대기 중입니다. 관리자(SYSTEM OWNER 또는 부서장)가 승인하면 들어올 수 있습니다.', pending: true }) }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(GATE); await page.waitForTimeout(1200);
  return { ctx, page, errs, sent };
}
const keys = async (page, s) => { for (const k of s) { await page.click(`.gpad [data-k="${k}"]`); await page.waitForTimeout(40); } await page.waitForTimeout(250); };
const gmsg = page => page.evaluate(() => [...document.querySelectorAll('#gate .gmsg')].map(x => x.textContent.trim()).join(' | '));
(async () => {
  const b = await chromium.launch();
  { // 1) 부서 고르기 유지 · 프론트/키핑/시설에만 가입 신청 · 공용 PIN 버튼은 서버 스위치를 따른다
    const { ctx, page, errs } = await gate(b, { legacy: true });
    const depts = await page.locator('[data-gdept]').count();
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300);
    const hk = { su: await page.locator('#gSignup').count(), lg: await page.locator('#gLegacy').count() };
    await page.click('#gBack'); await page.click('[data-gdept="MG"]'); await page.waitForTimeout(300);
    const mg = await page.locator('#gSignup').count();
    rec('부서 고르기 유지 · 키핑에 가입 신청 · SYSTEM OWNER에는 없음', depts === 4 && hk.su === 1 && mg === 0, `부서 ${depts} · 키핑 가입 ${hk.su} · OWNER 가입 ${mg}`);
    rec('공용 PIN 켜짐 → 공용 PIN 버튼 보임', hk.lg === 1, `버튼 ${hk.lg}`);
    rec('오류 없음(켜짐)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { const { ctx, page } = await gate(b, { legacy: false });
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
    const lg = await page.locator('#gLegacy').count();
    rec('공용 PIN 꺼짐(서버 스위치) → 공용 PIN 버튼 없음', lg === 0, `버튼 ${lg}`);
    await ctx.close(); }
  { // 2) 가입 신청: 이름 → PIN(규칙 검사) → 한 번 더(다르면 처음부터) → 보냄 → 승인 대기 안내
    const { ctx, page, errs, sent } = await gate(b);
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(250);
    await page.click('#gSignup'); await page.waitForTimeout(250);
    const f0 = await page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, pad: document.querySelectorAll('.gpad').length }));
    // 2026-12-12 0061(결정 200 ① · 2026-12-15 대표 지시): 키핑은 가입 때 담당 동을 고른다 — 안 고르면 다음으로 못 감
    await page.fill('#gSuName', '홍 길동'); await page.click('.gnext'); await page.waitForTimeout(250);
    const hb0 = { m: await gmsg(page), pad: await page.locator('.gpad').count(), b: await page.locator('[data-subld]').count() };
    rec('가입(키핑): 담당 동(본관 · 신관)을 안 고르면 "담당 동을 골라 주십시오" · 키패드 없음', hb0.b === 2 && /담당 동을 골라/.test(hb0.m) && hb0.pad === 0, JSON.stringify(hb0));
    await page.click('[data-subld="main"]'); await page.waitForTimeout(200);
    await page.click('.gnext'); await page.waitForTimeout(250);
    const s1 = await page.locator('.gsuh').innerText();
    await keys(page, '123456'); const m1 = await gmsg(page);
    rec('가입: 이름 먼저(키패드 없음) → 2/3 PIN · 연속 숫자 막음', f0.focus === 'gSuName' && f0.pad === 0 && /2 \/ 3/.test(s1) && /연속/.test(m1), `${JSON.stringify(f0)} · ${s1.replace(/\s+/g, ' ')} · ${m1.slice(0, 40)}`);
    await keys(page, '135790'); const s2 = await page.locator('.gsuh').innerText();
    await keys(page, '135791'); const m2 = await gmsg(page), s3 = await page.locator('.gsuh').innerText();
    rec('가입: 두 번 다르면 처음 PIN부터 다시', /3 \/ 3/.test(s2) && /다릅니다/.test(m2) && /2 \/ 3/.test(s3) && !sent.length, `${s2.replace(/\s+/g, ' ')} → ${m2.slice(0, 30)} → ${s3.replace(/\s+/g, ' ')}`);
    await keys(page, '135790'); await keys(page, '135790'); await page.waitForTimeout(300);
    const done = await page.evaluate(() => (document.querySelector('.gdone') || {}).innerText || '');
    rec('가입: 보낸 값(부서·담당 동·이름·PIN) · 승인 대기 안내', sent.length === 1 && sent[0].dept_code === 'HK' && sent[0].home_b === 'main' && sent[0].name === '홍 길동' && sent[0].pin === '135790' && /가입 신청을 보냈습니다/.test(done) && /승인하면/.test(done), `${JSON.stringify(sent[0] || {}).replace(/"pin":"\d+"/, '"pin":"******"')} · ${done.replace(/\s+/g, ' ').slice(0, 60)}`);
    await page.click('#gSuDone'); await page.waitForTimeout(250);
    const back = await page.evaluate(() => ({ id: (document.getElementById('gId') || {}).value, m: document.querySelector('#gate .gmsg').textContent }));
    // 승인 전 로그인 → 서버가 거절(승인 대기) → 그대로 안내
    await keys(page, '135790'); await page.waitForTimeout(300); const m3 = await gmsg(page);
    rec('가입 후 로그인 화면(이름 채워짐) · 승인 전 로그인 → "승인 대기 중"', back.id === '홍 길동' && /승인 대기 중/.test(m3), `이름 "${back.id}" · ${m3.slice(0, 40)}`);
    rec('오류 없음(가입)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // 3) 같은 이름(서버 409) → 이름 단계로 돌아가 안내
    const { ctx, page } = await gate(b, { signup: () => ({ status: 409, body: { error: "같은 이름의 계정이 이미 있습니다. 다른 사람이면 '홍길동2'처럼 숫자를 붙여 주십시오." } }) });
    await page.click('[data-gdept="FO"]'); await page.click('#gSignup'); await page.waitForTimeout(200);
    await page.fill('#gSuName', '김철수'); await page.press('#gSuName', 'Enter'); await page.waitForTimeout(250);
    await keys(page, '246802'); await keys(page, '246802'); await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ ro: (document.getElementById('gSuName') || {}).readOnly, m: document.querySelector('#gate .gmsg').textContent }));
    rec('같은 이름 → 이름 단계로 · "홍길동2처럼" 안내', r.ro === false && /홍길동2/.test(r.m), JSON.stringify(r).slice(0, 90));
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
