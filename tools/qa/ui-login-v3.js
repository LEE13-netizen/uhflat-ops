// 2026-12-17 로그인 · 가입 v3(테크 + 아이폰, 대표 결정 — Ops 9기 전달): 모양만 바뀌고 칸 · 순서 · 글자는 그대로인지,
// 누르는 칸 44 · 넘침 0 · 글자 대비 4.5(밝게 · 어둡게) · 움직임 줄이기면 움직임 끔 · 시계 글자 그대로
const { chromium } = require('./ui-common.js');
const { devices } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = 'http://127.0.0.1:8765/gate.html';
const STUB = `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},maybeSingle:async function(){return{data:null}},then:function(r){r({data:[]})}};
return{rpc:async function(n){return n==='ops_login_cfg'?{data:{legacy:true,signup:true},error:null}:{data:null,error:{message:'x'}}},auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},from:function(){return q}}}};`;
async function gate(b, { mobile = false, motion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ ...(mobile ? devices['iPhone 13'] : { viewport: { width: 1440, height: 900 } }), locale: 'ko-KR', reducedMotion: motion });
  const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB }));
  await ctx.route('**/auth/v1/health', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(GATE); await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
// 화면 상태 하나를 잼: 넘침 · 44px 미만 단추 · 글자 대비(글자 색 vs 그 칸의 바탕 — 반투명 바탕은 아래 바탕 위에 섞어 계산)
const probe = page => page.evaluate(() => {
  const P = c => { const m = (c.match(/[\d.]+/g) || []).map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
  const L = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const mix = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  const bgOf = el => { const st = []; for (let e = el; e; e = e.parentElement) { const c = P(getComputedStyle(e).backgroundColor); if (c.a > 0) st.push(c); if (c.a >= 1) break; }
    let out = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) out = mix(st[i], out); return out; };
  const low = [];
  for (const el of document.querySelectorAll('.gmain .gmsg, .gmain .gid > span, .gmain .lkd b, .gmain .lkd small, .gmain .gdh b, .gmain .gdh small, .gmain .gback, .gmain .gfoot, .gmain .gowner, .gmain .gclock b, .gmain .gclock span, .gmain .lkq, .gmain .gpad button, .gmain .gsubb, .gmain .gnext, .gmain .gsuh, .gmain .gsignup')) {
    const r = el.getBoundingClientRect(); if (!r.width || !el.textContent.trim()) continue;
    const fg = P(getComputedStyle(el).color), bg = bgOf(el), x = L(mix(fg, bg)), y = L(bg), cr = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    if (cr < 4.5) low.push(`${el.className || el.tagName}:${cr.toFixed(2)}`);
  }
  const small = [...document.querySelectorAll('#gate button, #gate input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 44; }).map(e => `${e.className || e.id}:${Math.round(e.getBoundingClientRect().height)}`);
  return { over: document.documentElement.scrollWidth > innerWidth + 1, small, low };
});
const walk = async (page, dark) => {
  const out = {};
  if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  out.pick = await probe(page);
  await page.click('[data-gdept="FO"]'); await page.waitForTimeout(400); out.pin = await probe(page);
  await page.click('#gSignup'); await page.waitForTimeout(400); out.su = await probe(page);
  await page.fill('#gSuName', '직원B'); await page.click('.gnext'); await page.waitForTimeout(400); out.su2 = await probe(page);
  return out;
};
(async () => {
  const b = await chromium.launch();
  for (const [tag, mobile] of [['PC', false], ['휴대폰', true]]) for (const dark of [false, true]) {
    const { ctx, page, errs } = await gate(b, { mobile, motion: 'reduce' });   // 치수는 움직임이 끝난 모양으로 잰다(떠오름 중에는 0.985배라 44가 43.x로 잡힘)
    const o = await walk(page, dark), all = Object.entries(o);
    const bad = all.filter(([, v]) => v.over || v.small.length || v.low.length).map(([k, v]) => `${k} ${v.over ? '넘침 ' : ''}${v.small.join(',')} ${v.low.join(',')}`);
    rec(`${tag} ${dark ? '어둡게' : '밝게'}: 부서 → PIN → 가입 1 · 2단계 — 넘침 0 · 누르는 칸 44 이상 · 글자 대비 4.5 이상`, !bad.length, bad.join(' | ') || '모두 맞음');
    rec(`${tag} ${dark ? '어둡게' : '밝게'}: 오류 없음`, !errs.length, errs.slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 유리 카드 · 시계 글자 그대로 · 화면이 바뀔 때만 움직임(키패드 누를 때는 안 움직임)
    const { ctx, page } = await gate(b);
    const c0 = await page.evaluate(() => ({ t: document.getElementById('gClock').textContent, big: getComputedStyle(document.querySelector('#gClock b')).fontSize, gin: document.querySelector('.gmain .gbox').classList.contains('gin'), art: document.querySelectorAll('.gsky canvas').length }));
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(400);
    const c1 = await page.evaluate(() => { const g = document.querySelector('.gmain .gbox'), s = getComputedStyle(g); return { gin: g.classList.contains('gin'), glass: /rgba\(11, 13, 17, 0\.94\)/.test(s.backgroundColor), anim: s.animationName }; });
    await page.click('.gpad [data-k="1"]'); await page.waitForTimeout(200);
    const c2 = await page.evaluate(() => document.querySelector('.gmain .gbox').classList.contains('gin'));
    rec('시계 글자 그대로("10:46 · 12월 17일 (목)" 꼴) · 시각만 크게', /^\d\d:\d\d · \d{1,2}월 \d{1,2}일 \([일월화수목금토]\)$/.test(c0.t) && parseFloat(c0.big) >= 56, `${c0.t} · ${c0.big}`);
    rec('도면 그림(장식) = 우주 공간 캔버스 하나(2026-12-23 시안 7 — 못 쓰는 기기는 예전 도면, ui-space-intro ⑥)', c0.art === 1, `${c0.art}`);
    rec('PIN 카드 = 어두운 판(움직이는 바탕 위라 흐림 유리 대신, 2026-12-23) · 화면이 바뀔 때만 떠오름(키패드 누를 때는 그대로)', c0.gin && c1.gin && c1.glass && c1.anim === 'gin' && !c2, JSON.stringify({ c0: c0.gin, ...c1, keyAfter: c2 }));
    await ctx.close();
  }
  { // 기기 "움직임 줄이기" → 떠오름 · 상태 점 숨쉬기 · 도면 점 깜빡임 · 빛줄 모두 끔
    const { ctx, page } = await gate(b, { motion: 'reduce' });
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(400);
    const a = await page.evaluate(() => [...document.querySelectorAll('#gate *')].map(e => [e, getComputedStyle(e).animationName, getComputedStyle(e, '::after').animationName]).filter(([, x, y]) => (x && x !== 'none') || (y && y !== 'none')).map(([e, x, y]) => `${e.className.baseVal ?? e.className}:${x}/${y}`));
    rec('움직임 줄이기 → 움직임 0', !a.length, a.slice(0, 4).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
