// 2026-12-08 키핑 · 재고 · 분실물(desk) 린넨 재고 줄이 휴대폰 폭에서 옆으로 넘치지 않음
//   원인: 재고 줄(form[data-stock])이 flex가 아니라 "세탁·건조 중" 칸의 flex:1이 듣지 않고, 칸 폭이 글꼴마다 다른 기본 폭(20글자)으로 정해졌다.
//   GitHub Actions 러너(다른 글꼴)에서 hk/desk +19px로 드러남(ui-scen X8). 실제 휴대폰도 글꼴에 따라 같을 수 있다.
//   ① 390px에서 넘침 0 ② 글꼴이 아주 넓어도(칸 기본 폭을 120글자로 키워 흉내) 칸이 줄 안에 머묾 · 넘침 0 ③ 저장은 그대로 됨
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T10:00:00+09:00' });
  await page.click('#menuBtn:visible, #rail .rmenu:visible'); await page.waitForTimeout(350);
  await page.locator('[data-tab="desk"]').filter({ visible: true }).first().click(); await page.waitForTimeout(600);
  const m = () => page.evaluate(() => {
    const out = { over: document.documentElement.scrollWidth - innerWidth, rows: [] };
    document.querySelectorAll('form[data-stock]').forEach(f => { const i = f.querySelector('input[id^="sd-"]'), fr = f.getBoundingClientRect(), ir = i.getBoundingClientRect(); out.rows.push({ id: i.id, inRow: ir.right <= fr.right + 0.5 && ir.left >= fr.left - 0.5, w: Math.round(ir.width), fw: Math.round(fr.width), flex: getComputedStyle(f).display }); });
    return out;
  });
  const a = await m();
  rec('390px: 재고 줄 넘침 0 · 줄이 flex(세탁·건조 칸이 남은 폭을 씀)', a.rows.length >= 1 && a.over <= 2 && a.rows.every(r => r.inRow && r.flex === 'flex'), JSON.stringify(a));
  await page.evaluate(() => document.querySelectorAll('form[data-stock] input[id^="sd-"]').forEach(i => i.setAttribute('size', '120')));   // 넓은 글꼴 흉내(기본 폭이 커짐)
  await page.waitForTimeout(100);
  const w = await m();
  rec('글꼴이 아주 넓어도(칸 기본 폭 120글자) 세탁·건조 칸이 줄 안에 머묾 · 넘침 0', w.rows.every(r => r.inRow) && w.over <= 2, JSON.stringify(w));
  // 저장은 그대로(큰 · 작은 · 세탁·건조 중)
  const f = page.locator('form[data-stock]').first();
  await f.locator('input[id^="sb-"]').fill('7'); await f.locator('input[id^="ss-"]').fill('3'); await f.locator('input[id^="sd-"]').fill('시험 세탁 2');
  await f.locator('button[type=submit]').click(); await page.waitForTimeout(500);
  const saved = await page.evaluate(() => (document.getElementById('view').innerText || '').includes('재고를 저장했습니다'));
  rec('재고 저장은 그대로 됨', saved, String(saved));
  rec('화면 오류 없음', !log.some(l => /pageerror/.test(l)), log.filter(l => /pageerror/.test(l)).slice(0, 2).join(' | ') || '0');
  await ctx.close(); await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})();
