// 2026-12-17 현황판 배치도(시안 v3.1 — 대표 결정 262~267 · "v3.1로 진행"): 기본 보기 = 배치도, [블록]으로 바꾸면 예전 칸 그대로
//   PC: 층 막대 · 동마다 실제 배치(본관 A동 · B동, 신관), 우리 객실 = 누르면 객실 창, 타 운영사 = 점선 자리(누를 수 없음)
//   휴대폰: 층 목록 → 누른 층만 펼침(복도 세로 · 칸 44 이상), 칸 안 성함 없음(263 — 방을 누르면). 밝은 · 어두운 판(266 = 다), 화면 옆 넘침 0. 가짜 자료
const { S, chromium, open, go } = require('./ui-common.js'); const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const SHOT = process.env.SHOT;
const theme = (page, t) => page.evaluate(t => { localStorage.setItem('opsFrameUi:theme', t); }, t);
(async () => {
  const b = await chromium.launch();
  for (const [mobile, t] of [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']]) {
    const tag = (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '밝은' : '어두운');
    const { ctx, page, log } = await open(b, { role: 'fo', mobile, bmode: '' });
    await theme(page, t); await page.reload(); await page.waitForTimeout(700);
    const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    await go(page, 'board'); await page.waitForTimeout(500);
    const m = await page.evaluate(() => ({
      fp: !!document.querySelector('.fpw'), pressed: (document.querySelector('[data-bmode="fp"]') || {}).ariaPressed,
      ours: document.querySelectorAll('.fpw .fpc[data-room]').length, other: document.querySelectorAll('.fpw .fpc.other').length,
      ov: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme,
      names: [...document.querySelectorAll('.fpw .fpnm')].filter(e => e.getBoundingClientRect().width > 0).length,
      small: [...document.querySelectorAll('.fpw .fpc[data-room], .fpw .fph, .fprule button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && innerWidth <= 600 && (r.height < 43.5 || r.width < 43.5); }).length,
      spill: [...document.querySelectorAll('.fpw .fpc[data-room] > *')].filter(e => { const p = e.parentElement.getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width > 0 && (r.right > p.right + 1 || r.bottom > p.bottom + 1); }).length
    }));
    if (SHOT && mobile) await page.evaluate(() => { const e = document.querySelector('.fpw'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 8); });
    if (SHOT) await page.screenshot({ path: `${SHOT}/fp-${mobile ? 'phone' : 'pc'}-${t}.png`, fullPage: !mobile });
    rec(tag + ' 기본 = 배치도', m.fp && m.pressed === 'true', JSON.stringify(m));
    rec(tag + ' 칸(우리 객실 · 타 운영사 자리)', m.ours > 0 && (mobile || m.other > 0), `우리 ${m.ours} · 자리 ${m.other}`);
    rec(tag + ' 화면 옆 넘침 0 · 칸 밖 글 0', m.ov <= 0 && m.spill === 0, `넘침 ${m.ov} · 칸 밖 ${m.spill}`);
    rec(tag + ' 밝기 설정 따름', m.theme === (t === 'day' ? 'light' : 'dark'), m.theme);
    if (mobile) {
      rec(tag + ' 누르는 칸 44 이상 · 칸 안 성함 없음(263)', m.small === 0 && m.names === 0, `작은 칸 ${m.small} · 성함 ${m.names}`);
      const before = await page.locator('.fph[aria-expanded="true"]').count();
      const h = page.locator('.fph[aria-expanded="false"]').first(); const fl = await h.getAttribute('data-fpo'); await h.click(); await page.waitForTimeout(300);
      const after = await page.evaluate(fl => ({ open: (document.querySelector('.fph[aria-expanded="true"]') || {}).dataset?.fpo, n: document.querySelectorAll('.fph[aria-expanded="true"]').length, rot: !!document.querySelector('.fpg.rot') }), fl);
      rec(tag + ' 층을 누르면 그 층만 펼침(복도 세로)', before === 1 && after.n === 1 && after.open === fl && after.rot, JSON.stringify(after));
    } else {
      const fl = await page.locator('.fprule button[aria-pressed="false"]').first().getAttribute('data-fpf');
      await page.locator(`[data-fpf="${fl}"]`).click(); await page.waitForTimeout(300);
      rec(tag + ' 층 막대로 층 바꿈', await page.locator(`[data-fpf="${fl}"][aria-pressed="true"]`).count() === 1, fl);
    }
    await page.locator('.fpw .fpc[data-room]').first().click(); await page.waitForTimeout(500);
    rec(tag + ' 방을 누르면 객실 창', await page.evaluate(() => !!(document.getElementById('dlg') || {}).open));
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    await page.locator('[data-bmode="grid"]').click(); await page.waitForTimeout(400);
    const g = await page.evaluate(() => ({ rt: document.querySelectorAll('.rt[data-room]').length, fp: !!document.querySelector('.fpw'), mem: localStorage.getItem('opsFrameUi:bmode') }));
    if (SHOT && t === 'day') { if (mobile) await page.evaluate(() => { const e = document.querySelector('.bsecs'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 8); }); await page.screenshot({ path: `${SHOT}/before-${mobile ? 'phone' : 'pc'}-block.png`, fullPage: !mobile }); }
    rec(tag + ' [블록] = 예전 칸 그대로 · 고른 보기 기억', g.rt > 0 && !g.fp && /grid/.test(g.mem || ''), JSON.stringify(g));
    await page.locator('[data-bmode="fp"]').click(); await page.waitForTimeout(300);
    rec(tag + ' 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
    await ctx.close();
  }
  await b.close();
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
