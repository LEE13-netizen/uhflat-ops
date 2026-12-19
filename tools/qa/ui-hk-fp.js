// 2026-12-19 대표 결정 341 = 가: 키핑 부서장 · 하우스맨도 운영판 배치도(자기 담당 동 모든 층)
//  칸 = 호수 + 상태 색 + 청소 단계(청소 대기 · 청소 중 · 인스펙 대기 · 입실 가능), 성함 없음(0028), 다른 동은 안 보임(200)
//  룸메이드(단순 화면)는 그대로 「내 방」, 프론트 칸은 그대로(청소 단계 없음). 가짜 자료만
const { open, go: go0, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const close = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const go = async (p, t) => { await close(p); await go0(p, t); await p.waitForTimeout(500); await close(p); await p.waitForTimeout(200); };
const login = (page, o) => page.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-x', name: '가짜', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], homeB: 'main' }, o); }, o);
const SEED = [['main-1201', ['co']], ['main-1202', ['co', 'start']], ['main-1101', ['co', 'start', 'cleaned']], ['main-1104', ['co', 'start', 'cleaned', 'done']], ['main-801', ['co']], ['annex-801', ['co', 'start']]];
const seed = page => page.evaluate(([D, SEED]) => { const a = { at: Date.parse(D + 'T09:00:00+09:00'), by: '가짜' }, o = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}');
  SEED.forEach(([id, ks]) => { const v = { date: D, roomId: id }; ks.forEach(k => { v[k] = a; }); o[D + '__' + id] = v; }); localStorage.setItem('opsFrame:v1:roomSvc', JSON.stringify(o)); }, [D, SEED]);
const cells = page => page.evaluate(() => { const C = [...document.querySelectorAll('.fpw .fpc.ops:not(.other)')];
  const of = e => [...e.querySelectorAll('span')].some(s => s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().right > e.getBoundingClientRect().right + 1 || s.getBoundingClientRect().bottom > e.getBoundingClientRect().bottom + 1);
  const st = {}; C.forEach(e => { const s = e.querySelector('.fpstg'); if (s) st[(e.dataset.room || e.dataset.fps)] = s.textContent.trim(); });
  return { n: C.length, ids: C.map(e => e.dataset.room || e.dataset.fps), st, names: C.filter(e => e.querySelector('.fpnm:not(.fpstg):not(.fptyv)')).length, over: C.filter(of).length, xs: document.documentElement.scrollWidth - innerWidth }; });
(async () => {
  const b = await chromium.launch(), errs = [];
  // ---- 키핑 부서장 PC ----
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00', bmode: '' });
    await page.setViewportSize({ width: 1440, height: 900 }); await seed(page); await page.reload(); await page.waitForTimeout(800);
    await login(page, { head: true, role: 'dept_admin', admin: true, title: '부서장' }); await go(page, 'svc');
    const path = await page.locator('.viewsw [data-tab="board"]').count();
    await go(page, 'board'); const c = await cells(page);
    rec('H1 키핑 부서장: 「청소·재실」 위 [배치도] 1번 → 운영판 배치도', path === 1 && c.n > 50, `[배치도] ${path} · 우리 칸 ${c.n}`);
    rec('H2 담당 동(본관) 방만 · 신관 칸 0(결정 200)', c.ids.every(id => /^main-/.test(id)), `신관 ${c.ids.filter(id => !/^main-/.test(id)).length}`);
    rec('H3 칸 = 청소 단계(청소 대기 · 청소 중 · 인스펙 대기 · 입실 가능)', c.st['main-1201'] === '청소 대기' && c.st['main-1202'] === '청소 중' && c.st['main-1101'] === '인스펙 대기' && c.st['main-1104'] === '입실 가능', JSON.stringify(c.st));
    rec('H4 성함 0(0028) · 칸 안 글 넘침 0 · 가로 넘침 0', c.names === 0 && c.over === 0 && c.xs <= 0, `성함 ${c.names} · 넘침 ${c.over} · 가로 ${c.xs}`);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close();
  }
  // ---- 하우스맨 휴대폰 ----
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00', bmode: '', mobile: true });
    await seed(page); await page.reload(); await page.waitForTimeout(800);
    await login(page, { title: '하우스맨' }); await go(page, 'svc');
    const path = await page.locator('.viewsw [data-tab="board"]').count();
    await go(page, 'board'); const fl = await page.locator('.fpfl .fph').count();
    await page.locator('.fpfl .fph', { hasText: '8F' }).first().click(); await page.waitForTimeout(400);
    const c = await cells(page), note = await page.locator('.fpnote').first().innerText().catch(() => '');
    rec('M1 하우스맨 휴대폰: [배치도] 1번 → 모든 층 목록(누르면 펼침)', path === 1 && fl >= 10, `[배치도] ${path} · 층 ${fl}`);
    rec('M2 펼친 층 칸에 청소 단계 · 본관만 · 성함 0 · 넘침 0', c.st['main-801'] === '청소 대기' && !c.st['annex-801'] && c.ids.every(id => /^main-/.test(id)) && c.names === 0 && c.over === 0 && c.xs <= 0, JSON.stringify(c.st) + ` 넘침 ${c.over} 가로 ${c.xs}`);
    rec('M3 안내 글에 성함 없음(키핑은 성함을 못 봄)', !/성함/.test(note) && /청소/.test(note), note);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close();
  }
  // ---- 룸메이드(단순 화면) · 프론트 그대로 ----
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00', bmode: '', mobile: true });
    await seed(page); await page.reload(); await page.waitForTimeout(800); await login(page, { title: '' }); await go(page, 'svc');
    const v = await page.evaluate(() => ({ simple: document.body.classList.contains('fsimple'), stg: document.querySelectorAll('.fpstg').length }));
    rec('R1 룸메이드는 지금처럼 단순 화면(「내 방」) · 배치도 칸 없음', v.simple && v.stg === 0, JSON.stringify(v));
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close();
  }
  {
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00', bmode: '' });
    await page.setViewportSize({ width: 1440, height: 900 }); await seed(page); await page.reload(); await page.waitForTimeout(800); await go(page, 'board');
    const c = await cells(page);
    rec('F1 프론트 칸은 그대로(청소 단계 글 없음)', c.n > 50 && Object.keys(c.st).length === 0, `우리 칸 ${c.n} · 단계 ${Object.keys(c.st).length}`);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close();
  }
  rec('화면 오류 0', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`\n키핑 운영판 배치도: ${ok}/${R.length} 통과`); process.exit(ok === R.length ? 0 : 1);
})();
