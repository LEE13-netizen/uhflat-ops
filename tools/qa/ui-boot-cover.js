// 2026-12-21 새로고침 · 첫 접속 때 깨진 화면이 잠깐 보이던 것(Ops 11 전달 대표 지적 "새로고침하거나 접속하거나 할떄 이전 화면들 꺠져서 로딩되는건 못고치는거 ?")
//   원인(재현 그림으로 확인): 로그인 · 새로고침 직후 로딩 판을 바로 걷고 화면 파일 33개를 하나씩 받는 동안, 앱이 손대기 전 HTML 뼈대
//   (예전 머리줄 "1인 시험판" · "작성자 이름" 칸 · 빈 시계 "--:--:--" · "저장소 연결 중" · 빈 본문)가 보였다 + 자료 오기 전 0 화면 + 다크 모드도 첫 장면은 주간 색.
//   ① 새로고침(저장된 로그인): 화면 파일을 받는 동안 100ms마다 봐도 "판이 걷혔는데 업무 화면이 비어 있음"이 한 번도 없음 · 판이 걷힐 때 업무 · 객실 자료를 이미 받음
//   ② 판이 걷힌 뒤 머리줄 · 업무 화면이 보이고 판 안 글자는 지워짐
//   ③ 다크 모드: 맨 아래 로그인 스크립트(web/auth.js)가 돌기 전부터 data-theme=dark
//   ④ 화면 파일 하나를 못 받으면 알림 창(alert) 없이 판에 "받지 못했습니다" + [다시 불러오기], 판은 걷히지 않음
//   ⑤ 5초 넘게 걸리면 판에 "평소보다 오래 걸립니다" + [다시 불러오기] → 다 받으면 판이 걷힘
//   ⑥ 자료가 끝내 안 오면(서버 응답 없음) 화면 파일을 다 받은 뒤 8초에 판을 걷음(앱 안 연결 안내가 이어 받음) — 판에 갇히지 않음
// 서버(Supabase)는 대역(가짜 라이브러리)이 대신 답한다. 이름 · 값은 모두 지어낸 것이다. 실제 Safari · 아이폰 확인은 대표 몫(PR 설명).
const { chromium } = require('playwright');
const GATE = 'http://127.0.0.1:8765/gate.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
// 가짜 Supabase: 어떤 질의든 받아 빈 목록(직원 표는 시험 직원 1명). hang = 업무 자료(ops_docs) 질의는 끝내 답하지 않음
const STUB = hang => `(function(){var PROF={user_id:'u-qa',login_id:'qa',name:'시험직원',title:'',role:'staff',active:true,must_change_pin:false,dept_id:1,departments:{code:'FO',name:'프론트'},lead:false,home_b:''};
function q(tbl){var one=false;var p=new Proxy(function(){},{get:function(t,k){if(k==='then'){if(${hang ? 'tbl===\'ops_docs\'' : 'false'})return function(){};var v=tbl==='profiles'?(one?PROF:[PROF]):(one?null:[]);return function(r,j){return Promise.resolve({data:v,error:null}).then(r,j)}}
if(k==='maybeSingle'||k==='single')return function(){one=true;return p};return function(){return p}},apply:function(){return p}});return p}
function ch(){var c={on:function(){return c},subscribe:function(f){setTimeout(function(){f&&f('SUBSCRIBED')},30);return c},unsubscribe:function(){},send:function(){}};return c}
window.supabase={createClient:function(){var u={id:'u-qa',email:'qa@x',app_metadata:{}},s={user:u,access_token:'t'};return{auth:{getSession:async function(){return{data:{session:s}}},getUser:async function(){return{data:{user:u}}},
onAuthStateChange:function(){return{data:{subscription:{unsubscribe:function(){}}}}},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},
from:q,rpc:function(){return q('rpc')},channel:ch,removeChannel:function(){},removeAllChannels:function(){},functions:{invoke:async function(){return{data:null,error:null}}},storage:{from:function(){return q('st')}}}}};})();`;
const APP = /\/(js|web|settle)\/[^?]+\.js\?v=/;   // 로그인 뒤 web/auth.js가 하나씩 싣는 화면 파일(OPS_APP_SCRIPTS — 주소 끝에 ?v=판)
async function boot(b, { theme = 'day', delay = 40, fail = '', hang = false, libDelay = 0 } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => setTimeout(() => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB(hang) }), libDelay));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await ctx.route(/supabase\.co\//, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await ctx.route(APP, r => { if (fail && r.request().url().includes(fail)) return r.abort(); setTimeout(() => r.continue().catch(() => {}), delay); });   // 휴대폰 망처럼 파일마다 늦게
  await ctx.addInitScript(th => { sessionStorage.setItem('ops-last-staging', String(Date.now())); sessionStorage.setItem('ops.pledge:u-qa', '3');   /* 같은 창 새로고침: 이 로그인에서 서약 동의함(판 3 = web/pledge.js) */
    localStorage.setItem('opsFrameUi:theme', th); ['FO', 'HK', 'FM', 'MG'].forEach(x => localStorage.setItem('opsFrameUi:guided:' + x, '1')); }, theme);
  const page = await ctx.newPage(); const alerts = [], errs = [];
  page.on('dialog', d => { alerts.push(d.message()); d.accept(); }); page.on('pageerror', e => errs.push(e.message));
  return { ctx, page, alerts, errs };
}
// 지금 화면: 판이 보이나 · 판 글자 · 업무 화면에 그려진 것이 있나 · 머리줄이 보이나 · 앱이 자료를 받았나
const look = page => page.evaluate(() => { const g = document.getElementById('gate'), v = document.getElementById('view'), h = document.querySelector('body>header');
  return { cover: !!(g && !g.hidden && getComputedStyle(g).display !== 'none'), gtext: g ? g.innerText.replace(/\s+/g, ' ').trim() : '', view: v ? v.children.length : 0,
    head: !!(h && h.getBoundingClientRect().height > 0 && getComputedStyle(h).display !== 'none'), theme: document.documentElement.dataset.theme || '', boot: !!(g && g.classList.contains('gboot')) }; });

(async () => {
  const b = await chromium.launch();
  { // ① ② 새로고침(저장된 로그인) — 파일마다 60ms 늦게
    const { ctx, page, alerts, errs } = await boot(b, { delay: 60 });
    await page.goto(GATE + '?env=staging', { waitUntil: 'commit' });
    const t0 = Date.now(); let bad = [], frames = 0, coverSeen = 0, lift = 0;
    while (Date.now() - t0 < 9000) { const s = await look(page).catch(() => null); if (s) { frames++; if (s.cover) coverSeen++;
      if (!s.cover && s.view === 0) bad.push(Date.now() - t0 + 'ms');   // 판이 걷혔는데 업무 화면이 비어 있음 = 깨진 뼈대가 보인 장면
      if (!s.cover && !lift) { lift = Date.now() - t0; break; } }
      await page.waitForTimeout(100); }
    rec('① 새로고침: 화면 파일을 받는 동안 판이 덮여 있고, 판이 걷힌 장면에 빈 업무 화면이 한 번도 없음', coverSeen >= 3 && !bad.length && lift > 0, `장면 ${frames} · 판 ${coverSeen} · 걷힘 ${lift}ms · 빈 화면 ${bad.join(',') || '없음'}`);
    const got = await page.evaluate(() => { const v = document.getElementById('view'); return { txt: v ? v.innerText.length : 0 }; });
    const s = await look(page);
    rec('② 판이 걷힌 뒤 머리줄 · 업무 화면이 보이고 판 안 글자는 지워짐 · 알림 창 · 화면 오류 없음', !s.cover && s.head && got.txt > 20 && !s.gtext && !alerts.length && !errs.length, JSON.stringify({ ...s, txt: got.txt, alerts, errs: errs.slice(0, 2) }));
    await ctx.close();
  }
  { // ③ 다크 모드: Supabase 라이브러리(그 뒤 web/auth.js)를 1.5초 늦게 줘도 그 전부터 data-theme=dark
    const { ctx, page } = await boot(b, { theme: 'night', libDelay: 1500 });
    await page.goto(GATE + '?env=staging', { waitUntil: 'commit' });
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ th: document.documentElement.dataset.theme, auth: !!(window.OPS && window.OPS.SB), bg: getComputedStyle(document.getElementById('gate')).backgroundColor }));
    rec('③ 다크 모드: 로그인 스크립트가 돌기 전부터 data-theme=dark(첫 장면이 주간 색으로 그려지지 않음)', s.th === 'dark' && !s.auth, JSON.stringify(s));
    await ctx.close();
  }
  { // ④ 화면 파일 하나를 못 받음
    const { ctx, page, alerts } = await boot(b, { fail: 'js/desk.js' });
    await page.goto(GATE + '?env=staging', { waitUntil: 'commit' }); await page.waitForTimeout(3000);
    const s = await look(page), btn = await page.locator('#gate #gReload').count();
    rec('④ 화면 파일 하나를 못 받으면 알림 창 없이 판에 안내 + [다시 불러오기], 판은 걷히지 않음(반쯤 깨진 화면 안 보임)', s.cover && btn === 1 && /받지 못했습니다/.test(s.gtext) && !alerts.length, JSON.stringify({ ...s, btn, alerts }));
    await ctx.close();
  }
  { // ⑤ 느린 망: 파일마다 300ms(33개 ≈ 10초)
    const { ctx, page } = await boot(b, { delay: 300 });
    await page.goto(GATE + '?env=staging', { waitUntil: 'commit' }); await page.waitForTimeout(5600);
    const s1 = await look(page), btn = await page.locator('#gate #gReload').count();
    rec('⑤-1 5초 넘게 걸리면 판에 "평소보다 오래 걸립니다" + [다시 불러오기]', s1.cover && btn === 1 && /평소보다 오래/.test(s1.gtext), JSON.stringify({ ...s1, btn }));
    let s2 = s1; for (let i = 0; i < 80 && s2.cover; i++) { await page.waitForTimeout(250); s2 = await look(page); }
    rec('⑤-2 다 받으면 판이 걷히고 업무 화면', !s2.cover && s2.view > 0 && s2.head, JSON.stringify(s2));
    await ctx.close();
  }
  { // ⑥ 자료가 끝내 안 옴
    const { ctx, page } = await boot(b, { hang: true });
    await page.goto(GATE + '?env=staging', { waitUntil: 'commit' }); await page.waitForTimeout(4000);
    const s1 = await look(page);
    let s2 = s1, t = 0; for (; t < 80 && s2.cover; t++) { await page.waitForTimeout(250); s2 = await look(page); }
    rec('⑥ 자료가 안 오면 기다리다(판 유지) 화면 파일을 다 받은 뒤 8초 안팎에 판을 걷음 — 판에 갇히지 않음', s1.cover && !s2.cover && s2.view > 0, `4초 판 ${s1.cover} · 그 뒤 ${t * 250}ms에 걷힘 ${!s2.cover}`);
    await ctx.close();
  }
  await b.close();
  const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})();
