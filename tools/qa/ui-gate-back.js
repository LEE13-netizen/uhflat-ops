// 2026-12-21 대표 지시(Ops 11기 "로그인창 뒤로가기 구현시켜줘"): 휴대폰 · 브라우저 뒤로가기 = 로그인 화면의 한 단계 전
// 부서 고르기 ← 이름 · PIN ← 가입 신청 1/3 ← 2/3 ← 3/3 · 공용 PIN. 첫 화면에서는 사이트를 떠남. 로그인 성공 뒤 뒤로가기로 로그인 단계에 돌아오지 않음.
// 서버(Supabase)는 시험 안에서 대역으로만(운영 · 시험 DB에 쓰지 않음). 휴대폰 폭 390.
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = process.env.GATE_URL || 'http://127.0.0.1:8765/gate.html';
const UID = '11111111-1111-1111-1111-111111111111';
const PROF = { user_id: UID, login_id: 'qa', name: '시험', title: '', role: 'staff', active: true, must_change_pin: false, dept_id: 1, departments: { code: 'FO', name: '프론트' } };
const stub = `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},insert:async function(){return{error:null}},maybeSingle:async function(){return{data:${JSON.stringify(PROF)}}},then:function(r){r({data:[]})}};
return{rpc:async function(n){return n==='ops_login_cfg'?{data:{legacy:true,signup:true},error:null}:{data:null,error:{message:'x'}}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{data:{user:{id:'${UID}'}},error:null}}},from:function(){return q}}}};`;
async function gate(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', hasTouch: true, isMobile: true });
  const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: stub }));
  await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route('**/functions/v1/login', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ access_token: 'a', refresh_token: 'r' }) }));
  await ctx.route('**/functions/v1/signup', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, login_id: 'qa' }) }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('about:blank'); await page.goto(GATE); await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
const keys = async (page, s) => { for (const k of s) { await page.click(`.gpad [data-k="${k}"]`); await page.waitForTimeout(40); } await page.waitForTimeout(250); };
const back = async page => { await page.evaluate(() => history.back()); await page.waitForTimeout(450); };
// 지금 화면 이름: pick · personal · legacy · su1 · su2 · su3 · done · pledge · other
const scr = page => page.evaluate(() => {
  const g = document.getElementById('gate'); if (!g || g.hidden) return 'app';
  if (g.querySelector('#gPledge')) return 'pledge';
  if (g.querySelector('.lkd')) return 'pick';
  if (g.querySelector('.gdone')) return 'done';
  const h = g.querySelector('.gsuh'); if (h) return 'su' + ((h.textContent.match(/(\d) \/ 3/) || [])[1] || '?');
  if (g.querySelector('#gPersonal')) return 'legacy';
  if (g.querySelector('#gIdForm')) return 'personal';
  return 'other';
});
const hs = page => page.evaluate(() => ({ st: JSON.stringify(history.state), len: history.length, url: location.href }));
(async () => {
  const b = await chromium.launch();
  { // 1) 부서 고르기 → 이름 · PIN → 뒤로가기 = 부서 고르기 → 한 번 더 = 사이트를 떠남
    const { ctx, page, errs } = await gate(b);
    const s0 = await scr(page);
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
    const s1 = await scr(page), h1 = await hs(page);
    await back(page); const s2 = await scr(page), h2 = await hs(page);
    rec('이름 · PIN 화면에서 뒤로가기 → 부서 고르기(사이트에 남음)', s0 === 'pick' && s1 === 'personal' && s2 === 'pick' && /gate\.html/.test(h2.url), `${s0} → ${s1} → 뒤로 → ${s2} · 기록 ${h1.st}`);
    await back(page); const u3 = page.url();
    rec('부서 고르기에서 뒤로가기 → 브라우저 기본(사이트를 떠남)', u3 === 'about:blank', u3);
    rec('오류 없음(1)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // 2) 화면 단추 [← 부서 다시 고르기]로 돌아오면 쌓은 칸도 걷힘 → 뒤로가기 1번에 떠남
    const { ctx, page } = await gate(b);
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300);
    await page.click('#gBack'); await page.waitForTimeout(800);
    const s = await scr(page); await back(page);
    rec('화면 단추로 부서 고르기 → 뒤로가기 1번에 떠남(남은 칸 없음)', s === 'pick' && page.url() === 'about:blank', `${s} · ${page.url()}`);
    await ctx.close();
  }
  { // 3) 가입 신청 3/3 → 2/3 → 1/3 → 이름 · PIN → 부서 고르기 (이름 · 담당 동은 남고 넣던 PIN은 비움, 기록에 PIN 없음)
    const { ctx, page, errs } = await gate(b);
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(250);
    await page.click('#gSignup'); await page.waitForTimeout(250);
    await page.fill('#gSuName', '홍길동'); await page.click('[data-subld="main"]'); await page.waitForTimeout(150);
    await page.click('.gnext'); await page.waitForTimeout(300);
    const lab2 = (await page.locator('#gSuBack').innerText()).trim();
    await keys(page, '135790');
    const s3 = await scr(page), lab3 = (await page.locator('#gSuBack').innerText()).trim(), h3 = await hs(page);
    await keys(page, '13');   // 3/3에서 두 자리 넣다가 뒤로
    await back(page);
    const a = await page.evaluate(() => ({ dots: document.querySelectorAll('#gDots i.on').length, name: (document.getElementById('gSuName') || {}).value }));
    const s4 = await scr(page);
    rec('가입 3/3에서 뒤로가기 → 2/3(넣던 PIN 비움 · 이름 그대로)', s3 === 'su3' && s4 === 'su2' && a.dots === 0 && a.name === '홍길동', `${s3} → ${s4} · 점 ${a.dots} · 이름 ${a.name}`);
    await back(page);
    const c = await page.evaluate(() => ({ ro: (document.getElementById('gSuName') || {}).readOnly, name: (document.getElementById('gSuName') || {}).value, b: (document.querySelector('[data-subld][aria-pressed="true"]') || {}).dataset }));
    const s5 = await scr(page);
    rec('2/3에서 뒤로가기 → 1/3(이름 · 담당 동 그대로, 고칠 수 있음)', s5 === 'su1' && c.ro === false && c.name === '홍길동' && c.b && c.b.subld === 'main', `${s5} · ${JSON.stringify(c)}`);
    // 1/3 → 다시 2/3 → 3/3까지 가도 처음 PIN을 다시 받는다(지난 PIN이 남지 않음)
    await page.click('.gnext'); await page.waitForTimeout(300); const s6 = await scr(page);
    rec('1/3 → [다음] → 2/3 (지난 PIN 없이 새로)', s6 === 'su2' && (await page.locator('#gDots i.on').count()) === 0, s6);
    await back(page); await back(page); const s7 = await scr(page);
    await back(page); const s8 = await scr(page);
    rec('1/3 → 뒤로 = 이름 · PIN → 뒤로 = 부서 고르기', s7 === 'personal' && s8 === 'pick', `${s7} → ${s8}`);
    const all = JSON.stringify(h3) + JSON.stringify(await hs(page));
    rec('기록(history state · 주소)에 PIN 숫자 없음', !/135790|13579/.test(all) && /\{"gate":1\}|null/.test(h3.st), h3.st);
    rec('화면 단추 이름(한 화면 하나): 2/3 = "← 이름 다시 적기" · 3/3 = "← PIN 처음부터 다시"', lab2 === '← 이름 다시 적기' && lab3 === '← PIN 처음부터 다시', `${lab2} · ${lab3}`);
    rec('오류 없음(3)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // 4) 가입 화면 단추도 한 단계 전: 3/3 [←] → 2/3, 2/3 [←] → 1/3, 1/3 [←] → 로그인
    const { ctx, page } = await gate(b);
    await page.click('[data-gdept="FO"]'); await page.click('#gSignup'); await page.waitForTimeout(250);
    await page.fill('#gSuName', '김철수'); await page.click('.gnext'); await page.waitForTimeout(300);
    await keys(page, '246802');
    const w = [await scr(page)];
    await page.click('#gSuBack'); await page.waitForTimeout(250); w.push(await scr(page));
    await page.click('#gSuBack'); await page.waitForTimeout(250); w.push(await scr(page));
    const nm = await page.inputValue('#gSuName');
    await page.click('#gSuBack'); await page.waitForTimeout(250); w.push(await scr(page));
    rec('가입 화면 단추 [←] = 한 단계 전(3/3 → 2/3 → 1/3 → 로그인)', w.join('>') === 'su3>su2>su1>personal' && nm === '김철수', `${w.join(' > ')} · 이름 ${nm}`);
    await back(page); const s = await scr(page);
    rec('그 뒤 뒤로가기 → 부서 고르기', s === 'pick', s);
    await ctx.close();
  }
  { // 5) 가입 완료 화면 · 공용 PIN 화면에서 뒤로가기 → 이름 · PIN
    const { ctx, page } = await gate(b);
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(250);
    await page.click('#gLegacy'); await page.waitForTimeout(250); const l = await scr(page);
    await back(page); const l2 = await scr(page);
    rec('공용 PIN 화면에서 뒤로가기 → 이름 · PIN', l === 'legacy' && l2 === 'personal', `${l} → ${l2}`);
    await page.click('#gSignup'); await page.waitForTimeout(250);
    await page.fill('#gSuName', '김철수'); await page.click('.gnext'); await page.waitForTimeout(300);
    await keys(page, '246802'); await keys(page, '246802'); await page.waitForTimeout(400);
    const d = await scr(page); await back(page); const d2 = await scr(page);
    const m = await page.evaluate(() => document.querySelector('#gate .gmsg').textContent);
    rec('가입 완료 화면에서 뒤로가기 → 이름 · PIN("승인되면" 안내)', d === 'done' && d2 === 'personal' && /승인되면/.test(m), `${d} → ${d2} · ${m}`);
    await ctx.close();
  }
  { // 6) 로그인 성공 → 로그인 단계 칸을 걷어 냄 → 서약 화면에서 뒤로가기 = 로그인 단계가 아니라 사이트를 떠남
    const { ctx, page, errs } = await gate(b);
    const h0 = await hs(page);
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(250);
    await page.fill('#gId', 'qa'); await keys(page, '135790'); await page.waitForTimeout(1500);
    const s = await scr(page), h = await hs(page);
    rec('로그인 성공 뒤 지금 칸 = 로그인 단계 칸이 아님(걷어 냄)', (s === 'pledge' || s === 'app') && h.st === 'null', `${s} · 기록 ${h0.len} → ${h.len} · state ${h.st}`);
    await back(page); const u = page.url();
    rec('로그인 성공 뒤 뒤로가기 → 로그인 단계로 안 돌아감(사이트를 떠남)', u === 'about:blank', u);
    rec('오류 없음(6)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // 7) 앞으로가기로 다시 들어와도 첫 화면에서 한 번에 떠남(칸이 엉키지 않음)
    const { ctx, page } = await gate(b);
    await page.click('[data-gdept="FM"]'); await page.waitForTimeout(250);
    await back(page); await page.evaluate(() => history.forward()); await page.waitForTimeout(450);
    const s = await scr(page);
    await page.click('[data-gdept="FM"]'); await page.waitForTimeout(250); const s1 = await scr(page);
    await back(page); const s2 = await scr(page);
    rec('앞으로가기 뒤에도 이름 · PIN ← 뒤로 = 부서 고르기', s === 'pick' && s1 === 'personal' && s2 === 'pick', `${s} → ${s1} → ${s2}`);
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
