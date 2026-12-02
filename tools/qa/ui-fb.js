// 2026-12-02 사용자 제보: (1) TV 보기를 켠 채 다른 화면으로 가면 상단 메뉴가 통째로 사라짐 (2) 청소 요청을 눌러도 저장됐는지 알 수 없음
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const toastOf = page => page.evaluate(() => { const t = document.getElementById('opsToast'); return t ? { on: /\bon\b/.test(t.className), cls: t.className, text: t.textContent } : { on: false, cls: '', text: '' }; });
(async () => {
  const b = await chromium.launch();
  { // (1) 관리자: 운영 상황판 TV 보기 → 청소·재실로 이동 → 머리·메뉴가 다시 보여야 한다
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T13:00:00+09:00' });
    await page.click('[data-ctl="tv"]'); await page.waitForTimeout(300);
    const hid = await page.evaluate(() => getComputedStyle(document.querySelector('header')).display);
    await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(400);
    const s = await page.evaluate(() => ({ tv: document.body.classList.contains('ctltv'), head: getComputedStyle(document.querySelector('header')).display, back: !!document.querySelector('.backbar') && getComputedStyle(document.querySelector('.backbar')).display !== 'none' }));
    rec('TV 보기 켠 채 다른 화면 → 상단 메뉴 다시 보임', hid === 'none' && !s.tv && s.head !== 'none' && s.back, `TV 중 머리 ${hid} → 이동 후 TV ${s.tv} · 머리 ${s.head} · 돌아가기 줄 ${s.back}`);
    rec('오류 없음(관리자)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // (2) 프론트: 재실 청소 요청 저장 → 화면 아래 "저장됨" 확인 문구, 잘못 넣으면 빨간 안내
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    await page.click('#menuBtn'); await page.waitForTimeout(300);
    await page.locator('[data-tab="svc"]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    const row = page.locator('#sv-stay .srow', { has: page.locator('[data-svc="edit"]') }).first();
    const id = await row.locator('[data-svc="edit"]').getAttribute('data-id');
    await row.locator('[data-svc="edit"]').click(); await page.waitForTimeout(300);
    await page.fill('#rf-' + id, '14:00'); await page.fill('#rt-' + id, '11:00');
    await page.locator(`[data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(300);
    const bad = await toastOf(page);
    rec('잘못된 시간 → 빨간 안내(화면 아래)', bad.on && /hot/.test(bad.cls) && /끝 시각/.test(bad.text), `${bad.cls} · "${bad.text.slice(0, 40)}"`);
    await page.fill('#rf-' + id, '11:00'); await page.fill('#rt-' + id, '13:00');
    await page.locator(`[data-svc="req"][data-id="${id}"]`).click(); await page.waitForTimeout(400);
    const ok = await toastOf(page);
    rec('요청 저장 → "저장됨 · 키핑 화면에 올라갔습니다"', ok.on && /\bok\b/.test(ok.cls) && /11:00~13:00/.test(ok.text) && /저장됨/.test(ok.text) && /키핑 화면/.test(ok.text), `"${ok.text.slice(0, 80)}"`);
    // 퇴실 완료도 같은 확인 문구
    const co = page.locator('[data-svc="co"]').filter({ visible: true }).first();
    if (await co.count()) { await co.click(); await page.waitForTimeout(400); const t = await toastOf(page); rec('퇴실 완료 → 확인 문구', t.on && /퇴실 완료 — 저장됨/.test(t.text), `"${t.text.slice(0, 80)}"`); }
    rec('오류 없음(프론트)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
