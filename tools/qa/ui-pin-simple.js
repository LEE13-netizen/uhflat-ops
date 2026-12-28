// 2026-12-28 대표 결정 580 "[4. 청소 직원 PIN 변경]": 룸메이드 · 시설 직원의 단순 화면에서 본인 PIN 변경
//   ① 로그아웃 옆 [PIN 변경] / [Change PIN] — 44px 이상 · 넘침 0 · 영어 화면 한글 0(360 · 390 · PC) ② 공용 계정에는 없음
//   ③ 취소 = 하던 화면 · 하던 자리 그대로 ④ 지금 PIN 틀림 = 안내 + 처음부터 · 새 PIN 두 번이 다름 · 연결 끊김 ⑤ 바꿈 = change-pin에 지금 PIN · 새 PIN만 보냄 → 하던 화면 · PIN은 기기에 남지 않음
// 서버는 대역(실제 확인은 시험 DB에서 손으로 — tools/qa/pin-pledge-staging.js). 이름 · PIN은 지어낸 것.
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const STUB = (dept, pin) => `(function(){var PROF=${pin ? 'null' : `{user_id:'u-qa',login_id:'qa',name:'QA',title:'',role:'staff',active:true,must_change_pin:false,dept_id:1,departments:{code:'${dept}',name:'시험'},lead:false,home_b:''}`};
function q(tbl){var one=false;var p=new Proxy(function(){},{get:function(t,k){if(k==='then'){var v=tbl==='profiles'?(one?PROF:PROF?[PROF]:[]):(one?null:[]);return function(r,j){return Promise.resolve({data:v,error:null}).then(r,j)}}
if(k==='maybeSingle'||k==='single')return function(){one=true;return p};return function(){return p}},apply:function(){return p}});return p}
function ch(){var c={on:function(){return c},subscribe:function(f){setTimeout(function(){f&&f('SUBSCRIBED')},30);return c},unsubscribe:function(){},send:function(){}};return c}
window.supabase={createClient:function(){var u={id:'u-qa',email:'qa@x',app_metadata:{dept:'${dept}'}},s={user:u,access_token:'t'};return{auth:{getSession:async function(){return{data:{session:s}}},getUser:async function(){return{data:{user:u}}},
onAuthStateChange:function(){return{data:{subscription:{unsubscribe:function(){}}}}},signOut:async function(){return{}},setSession:async function(){return{}}},
from:q,rpc:function(){return q('rpc')},channel:ch,removeChannel:function(){},removeAllChannels:function(){},functions:{invoke:async function(){return{data:null,error:null}}},storage:{from:function(){return q('st')}}}}};})();`;
async function boot(b, { dept = 'HK', w = 390, h = 844, lang = 'ko', shared = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', hasTouch: w < 700 }), srv = { posts: [], ans: null, net: false };
  await ctx.route('**/web/vendor/supabase-js-*', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB(dept, shared) }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/supabase\.co\//, r => { const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'POST' && /functions\/v1\/change-pin/.test(r.request().url())) { srv.posts.push(JSON.parse(r.request().postData())); if (srv.net) return r.abort(); const [s, j] = srv.ans; return r.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(j) }); }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: '{}' }); });
  await ctx.addInitScript(l => { sessionStorage.setItem('ops-auth-staging', '1'); sessionStorage.setItem('ops-last-staging', String(Date.now())); sessionStorage.setItem('ops.pledge:u-qa', '3'); localStorage.setItem('opsFrameUi:lang', l); ['FO', 'HK', 'FM', 'MG'].forEach(x => localStorage.setItem('opsFrameUi:guided:' + x, '1')); }, lang);
  const page = await ctx.newPage(), alerts = [], errs = []; page.on('dialog', d => { alerts.push(d.message()); d.accept(); }); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:8765/gate.html?env=staging'); if (!shared) await page.waitForSelector('#fsView', { state: 'attached', timeout: 20000 }); await page.waitForFunction(() => document.getElementById('gate').hidden, null, { timeout: 20000 });
  return { ctx, page, srv, alerts, errs };
}
const type = async (page, pin) => { for (const d of pin) await page.evaluate(k => document.querySelector(`#gate .gpad [data-k="${k}"]`).click(), d); await page.waitForTimeout(150); };
const G = page => page.evaluate(() => { const g = document.getElementById('gate'); return { open: !g.hidden, over: g.classList.contains('over'), txt: g.hidden ? '' : g.innerText, fs: !!document.getElementById('fsView'), y: Math.round(scrollY) }; });
const kor = t => (t.replace(/한국어|시험( 환경)?/g, '').match(/[가-힣]+/g) || []).join();
(async () => {
  const b = await chromium.launch();
  try {
    const CASES = [['HK', 390, 844, 'ko'], ['HK', 360, 640, 'en'], ['FM', 390, 844, 'ko'], ['FM', 360, 640, 'en'], ['HK', 1280, 800, 'ko']];
    const one = async ([dept, w, h, lang]) => {
      const T = `${dept === 'HK' ? '룸메이드' : '시설'} ${w} ${lang} `, en = lang === 'en', { ctx, page, srv, alerts, errs } = await boot(b, { dept, w, h, lang });
      const a = await page.evaluate(() => { const p = document.querySelectorAll('[data-fspin]'), l = document.querySelector('[data-fslogout]'), r = p[0] && p[0].getBoundingClientRect(); return { n: p.length, t: p[0] && p[0].textContent, h: r && Math.round(r.height), same: !!(p[0] && l && p[0].parentNode === l.parentNode), over: document.documentElement.scrollWidth - innerWidth }; });
      rec(T + '① 로그아웃 옆 단추 하나 · 44px 이상 · 넘침 0', a.n === 1 && a.t === (en ? 'Change PIN' : 'PIN 변경') && a.h >= 44 && a.same && a.over <= 0, JSON.stringify(a));
      await page.waitForTimeout(2000); await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(150);   /* 뒤늦게 그려지는 줄(아래 단추 줄)이 자리 잡은 뒤 */ const y0 = (await G(page)).y; if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/pin-${dept}-${w}-btn.png` });
      await page.evaluate(() => document.querySelector('[data-fspin]').click()); await page.waitForTimeout(300); const o = await G(page); if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/pin-${dept}-${w}-open.png` });
      await page.evaluate(() => document.getElementById('cCancel').click()); await page.waitForTimeout(150); const c = await G(page);
      rec(T + '③ 창이 뜨고 [취소] = 하던 화면 · 하던 자리 · 서버로 보낸 것 없음', o.open && o.over && o.fs && (en ? !kor(o.txt) && /Current 6-digit PIN/.test(o.txt) : /지금 PIN 6자리/.test(o.txt)) && !c.open && c.fs && c.y === y0 && !srv.posts.length, JSON.stringify([kor(o.txt), c, y0]));
      await page.click('[data-fspin]'); srv.ans = [401, { error: '현재 PIN이 맞지 않습니다.' }]; await type(page, '135790'); await type(page, '246813'); await type(page, '246813'); await page.waitForTimeout(300); const x = await G(page);
      rec(T + '④ 지금 PIN 틀림 → 안내 · 지금 PIN부터 다시', x.open && (en ? /Your current PIN is wrong/.test(x.txt) && !kor(x.txt) : /현재 PIN이 맞지 않습니다/.test(x.txt) && /지금 PIN 6자리/.test(x.txt)), x.txt.replace(/\s+/g, ' ').slice(0, 160));
      await type(page, '135791'); await type(page, '246813'); await type(page, '246814'); const m = await G(page), n1 = srv.posts.length;
      srv.ans = [400, { error: '같은 숫자만 반복한 PIN은 쓸 수 없습니다.' }]; await type(page, '777777'); await type(page, '777777'); await page.waitForTimeout(300); const s = await G(page);
      srv.net = true; await type(page, '246813'); await type(page, '246813'); await page.waitForTimeout(400); const f = await G(page); srv.net = false;
      rec(T + '④ 새 PIN 두 번이 다름(보내지 않음) · 쉬운 PIN 거절 · 연결 끊김 = 창 그대로 + 안내' + (en ? '(영어)' : ''), n1 === 1 && (en ? !kor(m.txt + s.txt + f.txt) && /do not match/.test(m.txt) && /repeated digit/.test(s.txt) && /internet/.test(f.txt) : /다릅니다/.test(m.txt) && /반복한/.test(s.txt) && /인터넷/.test(f.txt)), kor(m.txt + s.txt + f.txt).slice(0, 120));
      srv.ans = [200, { ok: true }]; await type(page, '246813'); await type(page, '246813'); await page.waitForTimeout(400); const k = await G(page), last = srv.posts[srv.posts.length - 1];
      const mem = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href, document.documentElement.outerHTML.length]));
      rec(T + '⑤ 바꿈 → 지금 · 새 PIN만 보냄(누구 것인지는 로그인으로) → 한 줄 알림 → 하던 화면 · PIN이 기기에 남지 않음 · 오류 0', !k.open && k.fs && Object.keys(last).sort().join() === 'current_pin,new_pin' && alerts.length === 1 && (en ? !kor(alerts[0]) : /바꿨습니다/.test(alerts[0])) && !/135791|246813/.test(mem) && !errs.length, JSON.stringify([alerts, errs.slice(0, 2), k.open]));
      await ctx.close();
    };
    await Promise.all(CASES.slice(0, 3).map(one)); await Promise.all(CASES.slice(3).map(one));
    const { ctx, page } = await boot(b, { shared: true }); const z = await page.evaluate(() => [document.querySelectorAll('[data-fspin]').length, [...document.querySelectorAll('button')].filter(x => x.textContent.trim() === 'PIN 변경').length, OPS.Auth.kind]);
    rec('② 공용 계정에는 [PIN 변경]이 없음', z[0] === 0 && z[1] === 0 && z[2] === 'legacy', z.join()); await ctx.close();
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
