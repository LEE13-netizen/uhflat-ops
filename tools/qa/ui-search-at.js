// 2026-12-12 대표 검수 ⑥ "pc 프론트에서 화면이 전환되진않음 검색할시 상단 고정" (js/app.js findAt · js/search.js to.at)
//   분실물은 「재고·분실물」 맨 아래 칸이라, 메뉴는 바뀌어도 화면 맨 위(수건 재고)만 보여 바뀌지 않은 것처럼 보였다.
//   ① PC(1366) · 휴대폰(390)에서 "분실물" Enter · 결과 누르기 → 분실물 칸이 화면 안(위쪽)에 보이고 잠깐 테두리
//   ② "10월 7일 518호 분실물"(호수 + 날짜 + 종류) → 분실물 칸 + 찾기 칸 518 · 발견일 거르기
//   ③ 위로 둘 곳이 없는 항목("불출")은 지금처럼 맨 위
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const seen = page => page.evaluate(() => { const c = document.getElementById('lostCard'); if (!c) return { has: false }; const r = c.getBoundingClientRect(); return { has: true, top: Math.round(r.top), inView: r.top >= 0 && r.top < innerHeight * 0.6, hit: c.classList.contains('findhit'), y: Math.round(scrollY), lq: (document.getElementById('lSearch') || {}).value || '' }; });
async function ask(page, q, how) {
  await page.locator('#findBtn').click(); await page.waitForTimeout(400); await page.fill('#findQ', q); await page.waitForTimeout(300);
  if (how === 'enter') await page.keyboard.press('Enter'); else await page.locator('#findList button').first().click();
  await page.waitForTimeout(500);
}
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [w, mob] of [[1366, false], [390, true]]) {
    const { page, log } = await open(b, { role: 'fo', mobile: mob }); if (!mob) await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(500); await closeDlg(page);
    for (const how of ['enter', 'click']) {
      await ask(page, '분실물', how); const s = await seen(page);
      rec(`① ${w}px "분실물" ${how === 'enter' ? 'Enter' : '결과 누르기'} → 분실물 칸이 화면 위쪽에 보임 + 잠깐 테두리`, s.has && s.inView && s.hit && s.y > 0, JSON.stringify(s));
      await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('[data-tab="board"]').first().evaluate(e => e.click()).catch(() => {}); await page.waitForTimeout(300);
    }
    await ask(page, '10월 7일 518호 분실물', 'enter'); let s = await seen(page);
    rec(`② ${w}px "10월 7일 518호 분실물" → 분실물 칸 + 찾기 칸 518`, s.has && s.inView && s.lq === '518', JSON.stringify(s));
    await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('[data-tab="board"]').first().evaluate(e => e.click()).catch(() => {}); await page.waitForTimeout(300);
    await ask(page, '불출', 'enter'); const y = await page.evaluate(() => Math.round(scrollY));
    rec(`③ ${w}px "불출" → 처리 대기 맨 위(전과 같음)`, y === 0, 'scrollY ' + y);
    errs.push(...log.filter(x => /pageerror/.test(x))); await page.context().close();
  }
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} 통과`); process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
