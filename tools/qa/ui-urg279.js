// 2026-12-18 대표 결정 279 = 나: 미마감 줄의 「프론트가 답할 것」은 시각과 상관없이 늘 긴급(빨강 · 앞쪽).
//            나머지 기준은 그대로(표에 없는 항목 = 보통 · 회색). 278 = 가(청소 단계 색 그대로)는 코드 변경 없음.
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const bar = page => page.evaluate(() => { const b = document.getElementById('openbar'); if (!b || b.hidden) return null;
  return { hot: b.classList.contains('hot'), k: !!b.querySelector('.obk'), items: [...b.querySelectorAll('.ob')].map(e => ({ set: e.dataset.bfset || '', hot: e.classList.contains('hot'), t: e.textContent.trim() })) }; });
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
  const out = await page.evaluate(T => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).filter(([i, s]) => s.stay === '퇴실·입실').map(([i]) => i)[0]; }, T);
  await page.evaluate(async ([T, id]) => { await OPS.Svc.stillIn(T, id, null, { name: 'qa', uid: '', role: 'HK' });
    window.__guardRole = 'HK'; try { await OPS.Core.createTask({ kind: 'request', title: '객실 수건 요청', room: id.split('-')[1], building: id.split('-')[0], roomId: id, toDept: 'FO', priority: '일반' }, { name: 'qa', uid: '', role: 'HK' }); } finally { window.__guardRole = ''; } }, [T, out]);
  await page.waitForTimeout(900);
  const B = await bar(page);
  const rp = B && B.items.find(x => x.set === 'reply');
  rec('10:00(입실 2시간 전보다 이른 시각)에도 「프론트가 답할 것」 = 긴급(빨강) · 맨 앞 묶음 · "긴급" 머리표', !!rp && rp.hot && B.k && B.items.findIndex(x => x.set === 'reply') <= B.items.filter(x => x.hot).length - 1,
    B ? B.items.map(x => (x.hot ? '!' : '·') + x.set).join(' ') : '줄 없음');
  rec('나머지 기준 그대로: 표에 없는 항목은 보통(회색)으로 남음', !!B && B.items.some(x => !x.hot), B ? B.items.filter(x => !x.hot).map(x => x.set).join(',') : '');
  if (process.env.CAP) await page.locator('#openbar').screenshot({ path: process.env.CAP });
  rec('콘솔 오류 없음', !log.some(l => /pageerror/.test(l)), log.slice(0, 2).join(' | '));
  await ctx.close(); await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
