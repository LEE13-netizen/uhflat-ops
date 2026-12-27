// 2026-12-19 대표 지시(Ops 10기 전달, 원문 "모바일 두번 터치되면 확대되는거 없애줄래? 그냥 손가락 벌려서 확대하는기능은 냅둬도되는데")
//   ① 모든 화면(앱 · 정산 4화면 · 옛 야간 검수 na/)의 html = touch-action: manipulation(두 번 누르기 확대만 끔)
//   ② viewport에 user-scalable=no · maximum-scale 없음(두 손가락 확대 · 접근성 그대로)
//   ③ 사진 크게 보기(.pv)는 자기 touch-action: none 그대로
//   ④ 두 번 누르기 확대 · 두 손가락 확대 자체는 자동 시험으로 볼 수 없다 — 헤드리스 브라우저는 고치기 전에도 두 번 누르기로 커지지 않고,
//      두 손가락 흉내(CDP)도 화면을 키우지 않았다(2026-12-19 확인). 그래서 대표 아이폰 확인 목록으로 돌리고, 여기서는 ①~③ · ⑤만 본다
//   ⑤ 두 번 누르기가 이제 "누름 두 번"으로 들어가므로 [근무 시작]을 빠르게 두 번 눌러도 기록 1개(이중 저장 막기 그대로)
//   WebKit(Safari 엔진)으로도: QA_BROWSER=webkit NODE_OPTIONS="--require $PWD/tools/qa/browser-pick.js" node tools/qa/ui-dbltap.js
const { chromium } = require('./ui-common.js');
const { devices } = require('playwright');
const BASE = 'http://127.0.0.1:8765/';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const WK = (process.env.QA_BROWSER || '').toLowerCase() === 'webkit';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); } catch (e) {} });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept(d.type() === 'prompt' ? '시험메이드' : undefined));
  // ①② 페이지마다
  const pages = ['local.html#hk', 'settle/index.html', 'settle/db.html', 'settle/clean.html', 'settle/month.html', 'na/index.html'];
  const got = [];
  for (const u of pages) {
    const r = await page.goto(BASE + u).catch(e => null); await page.waitForTimeout(300);
    const v = await page.evaluate(() => ({ ta: getComputedStyle(document.documentElement).touchAction, vp: [...document.querySelectorAll('meta[name=viewport]')].map(m => m.content).join(' | ') }));
    got.push({ u, s: r && r.status(), ...v });
  }
  rec('① 모든 화면 html touch-action = manipulation', got.every(g => g.ta === 'manipulation'), JSON.stringify(got.map(g => g.u + ':' + g.s + ':' + g.ta)));
  rec('② viewport에 user-scalable=no · maximum-scale 없음(두 손가락 확대 그대로)', got.every(g => g.vp && !/user-scalable\s*=\s*(no|0)|maximum-scale/i.test(g.vp)), JSON.stringify(got.map(g => g.vp)));
  // 앱(키핑 휴대폰)
  await page.clock.install({ time: new Date('2026-12-02T10:00:00+09:00') });
  await page.goto(BASE + 'local.html#hk'); await page.waitForTimeout(700);
  const k = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(600); }
  const pv = await page.evaluate(() => { const d = document.createElement('div'); d.className = 'pv'; document.body.appendChild(d); const t = getComputedStyle(d).touchAction; d.remove(); return t; });
  rec('③ 사진 크게 보기(.pv)는 touch-action: none 그대로', pv === 'none', pv);
  // ⑤ [근무 시작] 두 번 빠르게 눌러도 근무 시작 기록 1개
  await page.locator('.dutycell [data-duty="ask"]:visible').first().click();   // 근무 칸(결정 542) → 이름 고르는 근무 시작 창
  await page.waitForTimeout(700);
  if (await page.locator('#dlg #dutyName').count()) await page.selectOption('#dlg #dutyName', '__new').catch(() => {});   // 이름 = 직접 입력(창에 '시험메이드')
  const btn = page.locator('#dlg [data-duty="start"]:visible').first();
  let n = -1, who = '';
  if (await btn.count()) {
    const bb = await btn.boundingBox();
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(90);
    if (await btn.count() && await btn.isVisible().catch(() => false)) { const b2 = await btn.boundingBox(); if (b2) await page.touchscreen.tap(b2.x + b2.width / 2, b2.y + b2.height / 2); }
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => { return Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}')).filter(x => x.date === '2026-12-02' && x.type === 'start' && x.name === '시험메이드'); });
    n = r.length; who = r.length + "개";
  }
  rec('⑤ [근무 시작]을 두 번 빠르게 눌러도 한 사람 근무 시작 기록 1개', n === 1, who || '단추 없음');
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 2).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f}/${R.length})` : `ALL PASS (${R.length})`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
