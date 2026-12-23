// UHC 브랜드 정리(2026-12-01): 로그인 첫 화면(브랜드 · 시스템 정보 · 실제 연결 상태) · 휴대폰 · 업무 화면 무채색 틀 · 글자 대비 · 신호등 색 그대로
const { open, chromium } = require('./ui-common.js');
const { devices } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const GATE = 'http://127.0.0.1:8765/gate.html';
// 시험에서는 인터넷 없이: Supabase 라이브러리는 "로그인 안 됨"만 돌려주는 대역으로 바꾼다
const STUB = `window.supabase={createClient:function(){var q={select:function(){return q},eq:function(){return q},in:function(){return q},order:function(){return q},maybeSingle:async function(){return{data:null}},then:function(r){r({data:[]})}};
return{auth:{getSession:async function(){return{data:{session:null}}},onAuthStateChange:function(){},signOut:async function(){return{}},signInWithPassword:async function(){return{error:{message:'stub'}}},setSession:async function(){return{}}},from:function(){return q}}}};`;
async function gate(b, { mobile = false, health = 'ok' } = {}) {
  const ctx = await b.newContext(mobile ? { ...devices['iPhone 13'], locale: 'ko-KR' } : { viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  const errs = [];
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB }));
  await ctx.route('**/auth/v1/health', r => health === 'ok' ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"name":"GoTrue"}' }) : r.abort('internetdisconnected'));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(GATE); await page.waitForTimeout(1500);
  return { ctx, page, errs };
}
// WCAG 대비(같은 계산식)
const contrastFn = () => {
  const rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
  const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  window.__cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  window.__tok = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
};
(async () => {
  const b = await chromium.launch();
  { // 1) PC 첫 화면: 브랜드 글자 · 시스템 정보 · 실제 서버 응답으로 CONNECTED · 왼쪽 브랜드/오른쪽 로그인
    const { ctx, page, errs } = await gate(b);
    const g = await page.evaluate(() => {
      const br = document.querySelector('.gbrand'), mn = document.querySelector('.gmain'), t = br ? br.innerText.replace(/\s+/g, ' ') : '';
      const r1 = br && br.getBoundingClientRect(), r2 = mn && mn.getBoundingClientRect();
      return { t, split: !!(r1 && r2 && r1.right <= r2.left + 1 && r1.width > 300), depts: document.querySelectorAll('[data-gdept]').length, st: (document.querySelector('[data-gsys]') || {}).dataset?.st,
        imgs: br ? br.querySelectorAll('img,svg image').length : -1, over: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    const need = ['UHC', 'URBAN HOST COMPANY', 'OPERATION SYSTEM', 'HOTEL INTEGRATED MANAGEMENT', 'BRANCH', 'SEOCHO', 'SYSTEM STATUS', 'CONNECTED', 'INTEGRATED'];
    const miss = need.filter(w => !g.t.includes(w));
    rec('PC 첫 화면: UHC · URBAN HOST COMPANY · OPERATION SYSTEM · HOTEL INTEGRATED MANAGEMENT · BRANCH SEOCHO · CONNECTED · INTEGRATED', !miss.length, miss.length ? '빠짐 ' + miss.join(', ') : g.t.slice(0, 120));
    rec('PC: 왼쪽 브랜드 · 오른쪽 부서 4칸 · 가로 넘침 없음', g.split && g.depts === 4 && !g.over, `나눔 ${g.split} · 부서 ${g.depts} · 넘침 ${g.over}`);
    rec('공식 로고·사진을 복제하지 않음(글자 워드마크 · 선 그림)', g.imgs === 0, `그림 ${g.imgs}`);
    // 부서를 눌러도 브랜드 화면이 유지되고 PIN 키패드가 보인다
    await page.click('[data-gdept="HK"]'); await page.waitForTimeout(300);
    const pin = await page.evaluate(() => ({ br: !!document.querySelector('.gbrand'), pad: document.querySelectorAll('.gpad button').length, id: document.activeElement && document.activeElement.id }));
    rec('부서 선택 → 브랜드 유지 + 이름 칸 · 키패드 12개', pin.br && pin.pad === 12 && pin.id === 'gId', JSON.stringify(pin));
    rec('오류 없음(첫 화면)', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 2) 서버가 응답하지 않으면 CONNECTED라고 하지 않는다
    const { ctx, page } = await gate(b, { health: 'down' });
    const s = await page.evaluate(() => { const e = document.querySelector('[data-gsys]'); return e ? { st: e.dataset.st, t: e.textContent } : null; });
    rec('서버 응답 없음 → OFFLINE(꾸밈 글자 아님)', s && s.st === 'down' && /OFFLINE/.test(s.t) && !/CONNECTED/.test(s.t), s ? `${s.st} · ${s.t}` : '없음');
    await ctx.close();
  }
  { // 3) 휴대폰: 위쪽 짧은 브랜드 띠 → 부서, PIN 화면에서 띠가 찌그러지지 않고 키패드 첫 줄이 화면 안
    const { ctx, page } = await gate(b, { mobile: true });
    const m = await page.evaluate(() => { const br = document.querySelector('.gbrand').getBoundingClientRect(), d = document.querySelector('[data-gdept]').getBoundingClientRect();
      return { band: Math.round(br.height), order: br.bottom <= d.top, fac: getComputedStyle(document.querySelector('.gb-fac')).display, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
    rec('휴대폰: 브랜드 띠(260px 이하, 2026-12-23부터 건물 자리 포함) → 부서 · 넘침 없음', m.band > 60 && m.band <= 260 && m.order && m.fac === 'block' && !m.over, JSON.stringify(m));
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
    const p = await page.evaluate(() => { const br = document.querySelector('.gbrand'), wm = document.querySelector('.gb-wm').getBoundingClientRect(), k = document.querySelector('.gpad button').getBoundingClientRect();
      return { band: Math.round(br.getBoundingClientRect().height), wm: Math.round(wm.height), key1: Math.round(k.bottom), vh: innerHeight, sc: document.getElementById('gate').scrollTop }; });
    rec('휴대폰 PIN: 띠 안 찌그러짐(워드마크 보임) · 키패드 첫 줄 화면 안 · 스크롤 0', p.band >= 70 && p.wm >= 30 && p.key1 <= p.vh && p.sc === 0, JSON.stringify(p));
    await ctx.close();
  }
  { // 4) 업무 화면: 머리 워드마크 · 기존 .mark small 유지(app.js가 씀) · 틀은 먹색 · 신호등·부서 색은 그대로
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    await page.addScriptTag({ content: `(${contrastFn})()` });
    await page.evaluate(() => { if (document.documentElement.dataset.theme !== 'light') document.getElementById('themeBtn').click(); }); await page.waitForTimeout(500);   // 아래 값은 주간에서 잰다(처음 화면은 다크)
    const h = await page.evaluate(() => {
      const wm = document.querySelector('.mark .wm'), sm = document.querySelector('.mark small'), bm = document.querySelector('#view .btn.main'), tab = document.querySelector('nav.tabs button[aria-selected=true]');
      const cs = ['--cs-pre-b', '--cs-wait-b', '--cs-ing-b', '--cs-chk-b', '--cs-ok-b'].map(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toUpperCase());
      return { wm: wm && wm.textContent, small: !!sm, btn: bm ? getComputedStyle(bm).backgroundColor : '', tab: tab ? getComputedStyle(tab).backgroundColor : '', brand: __tok('--brand'), cs,
        cr: { ink: __cr(__tok('--ink'), __tok('--bg')), muted: __cr(__tok('--muted'), __tok('--bg')), mutedCard: __cr(__tok('--muted'), __tok('--card')), onBrand: __cr(__tok('--on-brand'), __tok('--brand')), gold: __cr(__tok('--gold-ink'), __tok('--card')) } };
    });
    rec('머리: UHC 워드마크 + 기존 작은 글자(.mark small) 유지', h.wm === 'UHC' && h.small, `워드마크 ${h.wm} · small ${h.small}`);
// 2026-12-23 결정 481: 처음 화면 = 다크. 다크에서 흰 면(--brand)은 주 단추에만, 고른 탭은 밝은 회색 면 + 글자 대비 4.5 — 주간은 전처럼 둘 다 먹색
    const fr = () => page.evaluate(() => { const bm = document.querySelector('#view .btn.main'), tab = document.querySelector('nav.tabs button[aria-selected=true]'), g = e => e ? getComputedStyle(e).backgroundColor : ''; return { th: document.documentElement.dataset.theme, btn: g(bm), tab: g(tab), brand: __tok('--brand'), cr: tab ? __cr(getComputedStyle(tab).color, g(tab)) : 0 }; });
    const fDy = await fr(); await page.evaluate(() => document.getElementById('themeBtn').click()); await page.waitForTimeout(500); const fDk = await fr();
    rec('틀: 다크 = 주 단추만 밝은 면(--brand) · 고른 탭은 회색 면(주 단추와 다름, 글자 대비 4.5)', fDk.th === 'dark' && fDk.btn === fDk.brand && !!fDk.tab && fDk.tab === 'rgb(58, 58, 62)' && fDk.cr >= 4.5, JSON.stringify(fDk));
    rec('틀: 주간 = 주 단추 · 고른 탭 모두 먹색(--brand)', fDy.th === 'light' && fDy.btn === fDy.brand && fDy.tab === fDy.brand, JSON.stringify(fDy));
    rec('신호등 색 그대로(#D6D6D2 · #E0262B · #FFD60A · #FF9A1F · #39FF6A)', h.cs.join() === '#D6D6D2,#E0262B,#FFD60A,#FF9A1F,#39FF6A', h.cs.join(' '));
    const low = Object.entries(h.cr).filter(([k, v]) => v < 4.5);
    rec('주간 글자 대비 4.5 이상(본문 · 흐린 글자 · 먹색 단추 · 금색 글자)', !low.length, Object.entries(h.cr).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · '));
    // 야간(다크)에서도 먹색 단추 글자가 읽힌다
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.waitForTimeout(150);
    const dk = await page.evaluate(() => { const bm = document.querySelector('#view .btn.main'); return bm ? __cr(getComputedStyle(bm).color, getComputedStyle(bm).backgroundColor) : 0; });
    rec('야간 화면: 주 단추 글자 대비 4.5 이상', dk >= 4.5, dk.toFixed(1));
    rec('오류 없음(업무 화면)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // 5) 휴대폰 업무 화면: 머리 한 줄에 들어가고 넘침 없음
    const { ctx, page } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T10:00:00+09:00' });
    const m = await page.evaluate(() => { const t = document.querySelector('header .top').getBoundingClientRect(); return { h: Math.round(t.height), over: document.documentElement.scrollWidth > innerWidth + 1, wm: getComputedStyle(document.querySelector('.mark .wm')).display }; });
    rec('휴대폰 머리: 높이 90px 이하 · 넘침 없음 · 워드마크 보임', m.h <= 90 && !m.over && m.wm !== 'none', JSON.stringify(m));
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
