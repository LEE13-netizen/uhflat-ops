// 2026-12-18 체크리스트 화면 v3(Ops 10기 — docs/v3-적용-전수표.md "체크리스트 | F K S M"): 모양만, 기능 · 순서 · 권한 · 누름 수 그대로
//   프론트 · 키핑 · 시설 · 관리 × PC · 휴대폰 × 주간 · 다크: 안내 카드 v3 규칙(tools/qa/v3-rules.js) 걸림 0 · 화면 옆 넘침 0 · 카드 안 글 넘침 0
//   · 글자 대비 4.5 · PC 메뉴 「준비 중」 칸 v3 걸림 0 · 휴대폰 누르는 칸 44. 가짜 자료
const { chromium, open, go } = require('./ui-common.js');
const { audit, group } = require('./v3-rules.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const SHOT = process.env.SHOT;
const LOW = () => {   // 화면 안 글자 대비 4.5 미만(ui-roomdlg-v3와 같은 셈)
  const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = e => { const st = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none' && !/^linear-gradient\(rgba?\([^)]*\), ?rgba?\([^)]*\)\)$/.test(s.backgroundImage)) return null; const b = rgb(s.backgroundColor); if (b && b.a > 0) { st.push(b); if (b.a >= 1) break; } } let c = { r: 255, g: 255, b: 255 }; for (let i = st.length - 1; i >= 0; i--) { const b = st[i]; c = { r: b.r * b.a + c.r * (1 - b.a), g: b.g * b.a + c.g * (1 - b.a), b: b.b * b.a + c.b * (1 - b.a) }; } return c; };
  const out = [], roots = [document.querySelector('.later-box'), innerWidth > 900 ? document.getElementById('laterTabs') : null].filter(Boolean);
  for (const root of roots) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const t = w.currentNode; if (!t.textContent.trim()) continue; const e = t.parentElement, r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 1 || s.visibility === 'hidden' || +s.opacity < .05) continue;
      const fg = rgb(s.color), bg = bgOf(e); if (!fg || !bg) continue; const col = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }; const L1 = lum(col), L2 = lum(bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
      if (cr < 4.5) out.push((e.className || e.tagName) + ' «' + t.textContent.trim().slice(0, 16) + '» ' + cr.toFixed(2)); } }
  return out;
};
(async () => {
  const b = await chromium.launch();
  for (const role of ['fo', 'hk', 'fm', 'mg']) for (const [mobile, t] of [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']]) {
    const tag = role.toUpperCase() + ' ' + (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '주간' : '다크');
    const { ctx, page, log } = await open(b, { role, mobile });
    await page.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), t); await page.reload(); await page.waitForTimeout(700);
    const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role];
    const pick = page.locator('#lock button:visible', { hasText: NAME }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    // 휴대폰은 「준비 중」 메뉴가 숨겨져 있어(index.html ≤900px) 메뉴 단추를 코드로 누른다 — 화면 모양만 본다
    if (!(await go(page, 'check'))) await page.evaluate(() => document.querySelector('[data-tab="check"]').click());
    await page.waitForTimeout(400);
    const has = await page.evaluate(() => !!document.querySelector('.later-box'));
    rec(tag + ' 체크리스트 안내 카드 열림', has);
    if (!has) { await ctx.close(); continue; }
    if (!mobile) { await page.evaluate(() => { const s = document.querySelector('.later-box'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 80); }); }
    const a = await audit(page, '.later-box');
    rec(tag + ' 안내 카드 v3 걸림 0', a.cand > 0 && a.bad === 0, a.cand + '곳 중 ' + a.bad + ' · ' + group(a.items).slice(0, 4).map(i => i.k + ' ' + i.el + ' ' + i.d).join(' / '));
    if (!mobile) {
      if (!(await page.locator('#side.open, .side.open, aside.open').count())) { const m = page.locator('#menuBtn, #rail .rmenu').filter({ visible: true }).first(); if (await m.count()) { await m.click(); await page.waitForTimeout(450); }   /* 2026-12-19 결정 367: PC(1100px 이상)는 왼쪽 메뉴 줄 [전체 메뉴] = 같은 서랍 */ }
      const s = await audit(page, '#laterTabs');
      rec(tag + ' 메뉴 「준비 중」 칸 v3 걸림 0', s.cand > 0 && s.bad === 0, s.cand + '곳 중 ' + s.bad + ' · ' + group(s.items).slice(0, 4).map(i => i.k + ' ' + i.el + ' ' + i.d).join(' / '));
    }
    const g = await page.evaluate(() => { const box = document.querySelector('.later-box'), br = box.getBoundingClientRect();
      return { ov: document.documentElement.scrollWidth - innerWidth, spill: [...box.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > br.right + 1 || r.left < br.left - 1); }).length,
        small: innerWidth <= 600 ? [...box.querySelectorAll('button, a, select, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).length : 0 }; });
    rec(tag + ' 화면 옆 넘침 0 · 카드 안 글 넘침 0 · 휴대폰 누르는 칸 44', g.ov <= 0 && g.spill === 0 && g.small === 0, JSON.stringify(g));
    const low = await page.evaluate(LOW);
    rec(tag + ' 글자 대비 4.5 미만 0곳', low.length === 0, low.slice(0, 6).join(' / '));
    if (SHOT && role === 'fo') { if (!mobile) await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => document.querySelector('#side,.side') && document.querySelector('#side,.side').classList.remove('open')); await page.locator('.later-box').screenshot({ path: `${SHOT}/check-${mobile ? 'phone' : 'pc'}-${t}.png` }); }
    rec(tag + ' 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
    await ctx.close();
  }
  await b.close();
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
