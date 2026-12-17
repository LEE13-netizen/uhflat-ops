// 2026-12-17 객실 창 · 확인 창 · 현황판 [블록] v3(테크 + 아이폰, 공통 기준 v2 토큰 위 — Ops 9기 지시, 대표 기준 "딱 보면 바로 오우"): 모양만, 기능 · 권한 · 성함 규칙 그대로
//   PC · 휴대폰 × 주간 · 다크: [블록] 칸 넘침 0 · 객실 창 열림/닫힘 · 창이 화면 안 · 창 안 옆 넘침 0 · 휴대폰 누르는 칸 44 · 휴대폰은 아래에서 올라오는 창(바닥에 붙음). 가짜 자료
const { S, chromium, open, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const SHOT = process.env.SHOT;
(async () => {
  const b = await chromium.launch();
  for (const [mobile, t] of [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']]) {
    const tag = (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '주간' : '다크');
    const { ctx, page, log } = await open(b, { role: 'fo', mobile });
    await page.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), t); await page.reload(); await page.waitForTimeout(700);
    const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    await go(page, 'board'); await page.waitForTimeout(500);
    const g = await page.evaluate(() => ({ rt: document.querySelectorAll('.rt[data-room]').length, ov: document.documentElement.scrollWidth - innerWidth,
      spill: [...document.querySelectorAll('.rt[data-room] > *')].filter(e => { const p = e.parentElement.getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width > 0 && (r.right > p.right + 1 || r.bottom > p.bottom + 1); }).length }));
    rec(tag + ' [블록] 칸 · 화면 옆 넘침 0 · 칸 밖 글 0', g.rt > 0 && g.ov <= 0 && g.spill === 0, JSON.stringify(g));
    if (SHOT) { await page.evaluate(() => { const e = document.querySelector('.bsecs'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 8); }); await page.screenshot({ path: `${SHOT}/block-${mobile ? 'phone' : 'pc'}-${t}.png` }); }
    const id = await page.evaluate(() => { const e = [...document.querySelectorAll('.rt[data-room]')].find(x => x.classList.contains('bs-in')) || document.querySelector('.rt[data-room]'); return e.dataset.room; });
    await page.locator(`.rt[data-room="${id}"]`).click(); await page.waitForTimeout(700);
    const d = await page.evaluate(() => { const dl = document.getElementById('dlg'), r = dl.getBoundingClientRect(), body = document.getElementById('dlgBody');
      return { open: dl.open, top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom), left: Math.round(r.left), right: Math.round(innerWidth - r.right), ov: body.scrollWidth - body.clientWidth,
        small: innerWidth <= 600 ? [...body.querySelectorAll('button, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio])')].filter(e => { const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 && q.height < 43.5; }).map(e => (e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().height)).slice(0, 5) : [] }; });
    rec(tag + ' 객실 창 열림 · 화면 안 · 옆 넘침 0', d.open && d.top >= 0 && d.bottom >= -1 && d.left >= 0 && d.right >= 0 && d.ov <= 0, JSON.stringify(d));
    if (mobile) rec(tag + ' 객실 창 = 아래에서 올라오는 창(바닥에 붙음) · 누르는 칸 44', Math.abs(d.bottom) <= 1 && d.small.length === 0, JSON.stringify(d));
    const low = await page.evaluate(() => {   // 창 안 글자 대비 4.5(반투명 바탕은 섞어서, 그림 바탕 · 비활성은 뺌 — ui-d-contrast와 같은 셈)
      const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
      const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
      const bgOf = e => { const st = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none' && !/^linear-gradient\(rgba?\([^)]*\), ?rgba?\([^)]*\)\)$/.test(s.backgroundImage)) return null; const b = rgb(s.backgroundColor); if (b && b.a > 0) { st.push(b); if (b.a >= 1) break; } } let c = { r: 255, g: 255, b: 255 }; for (let i = st.length - 1; i >= 0; i--) { const b = st[i]; c = { r: b.r * b.a + c.r * (1 - b.a), g: b.g * b.a + c.g * (1 - b.a), b: b.b * b.a + c.b * (1 - b.a) }; } return c; };
      const out = [], seen = new Set(), w = document.createTreeWalker(document.getElementById('dlgBody'), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const t = w.currentNode; if (!t.textContent.trim()) continue; const e = t.parentElement; if (!e || seen.has(e)) continue; seen.add(e); const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 1 || s.visibility === 'hidden' || +s.opacity < .05 || e.closest('[disabled],[aria-disabled=true]') || e.closest('input,textarea,select')) continue;
        const fg = rgb(s.color), bg = bgOf(e); if (!fg || !bg) continue; const col = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }; const L1 = lum(col), L2 = lum(bg), cr = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
        if (cr < 4.5) out.push((e.className || e.tagName) + ' «' + t.textContent.trim().slice(0, 16) + '» ' + cr.toFixed(2)); }
      return out; });
    rec(tag + ' 객실 창 글자 대비 4.5 미만 0곳', low.length === 0, low.slice(0, 6).join(' / '));
    if (SHOT) await page.screenshot({ path: `${SHOT}/room-${mobile ? 'phone' : 'pc'}-${t}.png` });
    await page.locator('#dlg .x').first().click(); await page.waitForTimeout(400);
    rec(tag + ' [×]로 닫힘', await page.evaluate(() => !document.getElementById('dlg').open));
    rec(tag + ' 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
    await ctx.close();
  }
  await b.close();
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
