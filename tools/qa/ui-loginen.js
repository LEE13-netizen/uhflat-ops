// 2026-12-07 로그인 화면 영문 전환(대표 결정 12-07 · Ops 전달 "메인 로그인 화면도 영문 버전 전환 필요함") — web/auth.js GT · tr · #gLang
//   ① 처음은 한국어 · 머리줄에 [EN] 단추(44px 이상) ② 누르면 부서 고르기 · 이름+PIN · 가입 신청 · 안내 문장이 영어로(한글이 남지 않음)
//   ③ 서버가 돌려주는 안내(승인 대기 · PIN 틀림 + 남은 횟수 · 잠금 n분)도 아는 문장은 영어로 · 모르는 문장은 한글 그대로(숨기지 않음)
//   ④ 이 기기에 저장(새로고침해도 유지 · 앱 안 EN/한국어와 같은 칸) ⑤ 적던 이름은 전환해도 그대로 ⑥ 휴대폰 폭에서 넘치지 않음
//   서버(Supabase)는 시험 안에서 대역으로. 서버 함수 · DB는 바꾸지 않았다. 이름은 지어낸 것
const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = 'http://127.0.0.1:8765/gate.html';
const stub = `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},maybeSingle:async function(){return{data:null}},then:function(r){r({data:[]})}};
return{rpc:async function(n){return n==='ops_login_cfg'?{data:{legacy:true,signup:true},error:null}:{data:null,error:{message:'x'}}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},from:function(){return q}}}};`;
async function gate(b, { mobile, logins = [] } = {}) {
  const ctx = await b.newContext({ viewport: mobile ? { width: 390, height: 800 } : { width: 1440, height: 900 }, locale: 'ko-KR' });
  const errs = [], sent = []; let n = 0;
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: stub }));
  await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route('**/functions/v1/signup', r => { const body = JSON.parse(r.request().postData() || '{}'); sent.push(body); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, login_id: body.name }) }); });
  await ctx.route('**/functions/v1/login', r => { const res = logins[Math.min(n++, logins.length - 1)] || { status: 401, body: { error: '이름(아이디) 또는 PIN이 맞지 않습니다.' } }; r.fulfill({ status: res.status, contentType: 'application/json', body: JSON.stringify(res.body) }); });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(GATE); await page.waitForTimeout(1200);
  return { ctx, page, errs, sent };
}
const keys = async (page, s) => { for (const k of s) { await page.click(`.gpad [data-k="${k}"]`); await page.waitForTimeout(40); } await page.waitForTimeout(300); };
const gmsg = page => page.evaluate(() => [...document.querySelectorAll('#gate .gmsg')].map(x => x.textContent.trim()).join(' | '));
// 로그인 칸(오른쪽)에 남은 한글: 부서 칸의 작은 한글 이름 · 언어 단추 · 환경 이름(설정값) · 사람이 적은 이름은 뺀다
const hangul = page => page.evaluate(() => {
  const m = document.querySelector('#gate .gmain') || document.querySelector('#gate .gbox'); if (!m) return ['(화면 없음)'];
  const c = m.cloneNode(true); c.querySelectorAll('.lkd small, .gdh small, #gLang, .genv, .gdone span').forEach(x => x.remove());
  const t = c.textContent + ' ' + [...c.querySelectorAll('[placeholder],[aria-label]')].map(e => (e.getAttribute('placeholder') || '') + ' ' + (e.getAttribute('aria-label') || '')).join(' ');
  return (t.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 6);
});
const lang = page => page.evaluate(() => localStorage.getItem('opsFrameUi:lang') || '');
(async () => {
  const b = await chromium.launch();
  { // ================= 데스크톱 =================
    const { ctx, page, errs, sent } = await gate(b, { logins: [
      { status: 403, body: { error: '가입 승인 대기 중입니다. 관리자(SYSTEM OWNER 또는 부서장)가 승인하면 들어올 수 있습니다.', pending: true } },
      { status: 401, body: { error: '이름(아이디) 또는 PIN이 맞지 않습니다.', remaining: 3 } },
      { status: 423, body: { error: '계정이 잠겼습니다. 12분 뒤 다시 시도하거나 부서 관리자에게 요청하십시오.' } },
      { status: 500, body: { error: '시험용: 사전에 없는 서버 안내입니다.' } }] });
    const k0 = await page.evaluate(() => { const e = document.getElementById('gLang'), r = e ? e.getBoundingClientRect() : {}; return { t: e ? e.textContent.trim() : '', h: Math.round(r.height || 0), w: Math.round(r.width || 0), q: (document.querySelector('.lkq') || {}).textContent || '', b: [...document.querySelectorAll('.lkd b')].map(x => x.textContent).join(',') }; });
    rec('처음은 한국어 · 머리줄에 [EN] 단추(44px 이상) · 부서 이름 한글', k0.t === 'EN' && k0.h >= 44 && k0.w >= 44 && /부서를 선택해 주십시오/.test(k0.q) && k0.b === '프론트,키핑,시설' && (await lang(page)) !== 'en', JSON.stringify(k0));
    await page.click('#gLang'); await page.waitForTimeout(300);
    const e0 = await page.evaluate(() => ({ t: document.getElementById('gLang').textContent.trim(), q: document.querySelector('.lkq').textContent, b: [...document.querySelectorAll('.lkd b')].map(x => x.textContent).join(','), s: [...document.querySelectorAll('.lkd small')].map(x => x.textContent).join(','), own: document.getElementById('gOwner').textContent.trim(), foot: document.querySelector('.gfoot').textContent, clock: document.getElementById('gClock').textContent, html: document.documentElement.lang, depts: document.querySelectorAll('[data-gdept]').length }));
    const h0 = await hangul(page);
    rec('[EN] 1번 → 부서 고르기가 영어로: 안내 · 부서 이름(영어 크게 · 한글 작게) · SYSTEM OWNER login · 잠금 안내 · 시계', e0.t === '한국어' && e0.q === 'Choose your department' && e0.b === 'Front Office,Housekeeping,Engineering' && e0.s === '프론트,키핑,시설' && e0.own === 'SYSTEM OWNER login' && /press Lock/.test(e0.foot) && !/[가-힣]/.test(e0.clock) && e0.html === 'en' && e0.depts === 4, `${e0.q} · ${e0.b} · ${e0.own} · ${e0.clock}`);
    rec('부서 고르기(영문): 한글이 남지 않음 · 이 기기에 저장(lang = en)', h0.length === 0 && (await lang(page)) === 'en', h0.length ? '남은 한글: ' + h0.join(' | ') : '없음');
    // 이름 + PIN
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300);
    const e1 = await page.evaluate(() => ({ back: document.getElementById('gBack').textContent.trim(), lab: document.querySelector('.gid span').textContent, ph: document.getElementById('gId').placeholder, m: document.querySelector('#gate .gmsg').textContent, clr: document.querySelector('.gpad [data-k="C"]').textContent, su: document.getElementById('gSignup').textContent.replace(/\s+/g, ' ').trim(), lg: (document.getElementById('gLegacy') || {}).textContent || '', dh: document.querySelector('.gdh b').textContent }));
    const h1 = await hangul(page);
    rec('이름 + PIN 화면(영문): 뒤로 · Name · 안내 · Clear · 가입 신청 · 공용 PIN 단추 모두 영어 · 한글 0', /Choose department again/.test(e1.back) && e1.lab === 'Name' && /6-digit PIN/.test(e1.m) && e1.clr === 'Clear' && e1.su === 'First time here? Sign up' && /shared PIN/.test(e1.lg) && e1.dh === 'Housekeeping' && h1.length === 0, h1.length ? '남은 한글: ' + h1.join(' | ') : `${e1.back} · ${e1.m} · ${e1.su} · ${e1.lg}`);
    // 적던 이름은 전환해도 그대로
    await page.fill('#gId', '마리아'); await page.click('#gLang'); await page.waitForTimeout(250);
    const keepKo = await page.evaluate(() => ({ id: document.getElementById('gId').value, m: document.querySelector('#gate .gmsg').textContent }));
    await page.click('#gLang'); await page.waitForTimeout(250);
    const keepEn = await page.evaluate(() => document.getElementById('gId').value);
    rec('적던 이름은 언어를 바꿔도 그대로(한국어 → 다시 영어)', keepKo.id === '마리아' && /이름을 적고 PIN 6자리/.test(keepKo.m) && keepEn === '마리아', `${keepKo.id} · ${keepKo.m}`);
    // 서버 안내 4가지
    await keys(page, '135790'); const m1 = await gmsg(page);
    rec('서버 안내(승인 대기) → 영어', /waiting for approval/.test(m1) && !/[가-힣]/.test(m1), m1.slice(0, 90));
    await keys(page, '135790'); const m2 = await gmsg(page);
    rec('서버 안내(이름 · PIN 틀림 + 남은 횟수) → 영어 "… (3 more tries before lock)"', /Wrong name \(login ID\) or PIN\. \(3 more tries before lock\)/.test(m2) && !/[가-힣]/.test(m2), m2);
    await keys(page, '135790'); const m3 = await gmsg(page);
    rec('서버 안내(잠금 12분) → 영어 · 숫자 그대로', /locked\. Try again in 12 min/.test(m3) && !/[가-힣]/.test(m3), m3);
    await keys(page, '135790'); const m4 = await gmsg(page);
    rec('사전에 없는 서버 안내는 숨기지 않고 한글 그대로 보임(한계)', /시험용: 사전에 없는 서버 안내입니다\./.test(m4), m4);
    // 가입 신청
    await page.click('#gSignup'); await page.waitForTimeout(250);
    const s0 = await page.evaluate(() => ({ h: document.querySelector('.gsuh').textContent.replace(/\s+/g, ' ').trim(), m: document.querySelector('#gate .gmsg').textContent, next: document.querySelector('.gnext').textContent, back: document.getElementById('gSuBack').textContent.trim() }));
    const hs0 = await hangul(page);
    if (await page.locator('[data-subld]').count()) { await page.click('[data-subld]'); await page.waitForTimeout(200); }   // 2026-12-12 0061: 키핑은 가입 때 담당 동을 고름
    await page.fill('#gSuName', '마리아'); await page.click('.gnext'); await page.waitForTimeout(250);
    await keys(page, '123456'); const sm1 = await gmsg(page);
    await keys(page, '135790'); await keys(page, '135791'); const sm2 = await gmsg(page);
    rec('가입 신청(영문): 1 / 3 안내 · Next · 연속 숫자 · 두 번 다름 안내가 영어', /Sign up 1 \/ 3/.test(s0.h) && /press Next/.test(s0.m) && s0.next === 'Next' && /Back to login/.test(s0.back) && hs0.length === 0 && /Sequential digits/.test(sm1) && /do not match/.test(sm2), `${s0.h} · ${sm1} · ${sm2}` + (hs0.length ? ' · 남은 한글: ' + hs0.join(' | ') : ''));
    await keys(page, '135790'); await keys(page, '135790'); await page.waitForTimeout(300);
    const done = await page.evaluate(() => (document.querySelector('.gdone') || {}).innerText || ''), hd = await hangul(page);
    rec('가입 신청 보냄(영문): "Sign-up request sent" · 승인 안내 영어 · 보낸 값은 그대로(부서 코드 · 이름 · PIN)', /Sign-up request sent/.test(done) && /Housekeeping head approves/.test(done) && hd.length === 0 && sent.length === 1 && sent[0].dept_code === 'HK' && sent[0].name === '마리아' && sent[0].pin === '135790', done.replace(/\s+/g, ' ').slice(0, 110) + (hd.length ? ' · 남은 한글: ' + hd.join(' | ') : ''));
    // 새로고침해도 영어 · 다시 누르면 한국어
    await page.reload(); await page.waitForTimeout(1200);
    const r1 = await page.evaluate(() => ({ q: (document.querySelector('.lkq') || {}).textContent || '', t: document.getElementById('gLang').textContent.trim(), html: document.documentElement.lang }));
    await page.click('#gLang'); await page.waitForTimeout(250);
    const r2 = await page.evaluate(() => ({ q: document.querySelector('.lkq').textContent, t: document.getElementById('gLang').textContent.trim(), b: [...document.querySelectorAll('.lkd b')].map(x => x.textContent).join(','), html: document.documentElement.lang }));
    rec('새로고침해도 영어 유지 → [한국어] 1번이면 한국어로 돌아옴(lang = ko)', r1.q === 'Choose your department' && r1.t === '한국어' && r1.html === 'en' && /부서를 선택해 주십시오/.test(r2.q) && r2.t === 'EN' && r2.b === '프론트,키핑,시설' && r2.html === 'ko' && (await lang(page)) === 'ko', `${r1.q} → ${r2.q}`);
    rec('오류 없음(데스크톱)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 휴대폰 390px =================
    const { ctx, page, errs } = await gate(b, { mobile: true });
    await page.click('#gLang'); await page.waitForTimeout(300);
    const z0 = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: Math.round(document.getElementById('gLang').getBoundingClientRect().height), vis: (() => { const r = document.getElementById('gLang').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 0; })() }));
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300);
    const z1 = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: Math.round(document.getElementById('gLang').getBoundingClientRect().height), pad: Math.round(Math.min(...[...document.querySelectorAll('.gpad button')].map(e => e.getBoundingClientRect().height))) }));
    rec('휴대폰 390px(영문): 부서 고르기 · 이름 + PIN 화면 모두 옆으로 넘치지 않음 · [한국어] 단추 44px 이상 · 화면 안', z0.over <= 0 && z0.h >= 44 && z0.vis && z1.over <= 0 && z1.h >= 44, `넘침 ${z0.over}/${z1.over} · 단추 ${z0.h}/${z1.h}px · 숫자판 ${z1.pad}px`);
    await page.screenshot({ path: process.env.S + '/shots/loginen-m.png' });
    rec('오류 없음(휴대폰)', !errs.length, errs.join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
