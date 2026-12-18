// 2026-12-18 대표 지적 "운영요약 본관카드 숫자 짤린다" — 운영 요약 · 현황판 흐름 띠의 숫자 칸 넘침 0
//   숫자를 가장 긴 값(세 자리 · 네 자리 · "104 / 104")으로 바꿔 넣고, 휴대폰 360 · 390 · 태블릿 768 · PC 1280 · 1440, [전체 · 본관 · 신관]에서
//   숫자 글자가 자기 칸(.bb-n · .ctl-kpi · .ctl-pp · .ctl-m) 밖으로 나가지 않는지 본다. 가짜 자료
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BIG = s => s.replace(/\d+(\.\d+)?/g, m => m.includes('.') ? '99.9' : m.length >= 3 ? '1,234' : '104');
(async () => {
  const b = await chromium.launch();
  for (const [w, mobile] of [[360, true], [390, true], [768, false], [1280, false], [1440, false]]) {
    const { ctx, page } = await open(b, { role: 'mg', mobile, bmode: '' });
    await page.setViewportSize({ width: w, height: 900 });
    await page.evaluate(() => { const e = [...document.querySelectorAll('.viewsw [data-tab="ctl"]')].find(x => x.offsetParent); if (e) e.click(); }); await page.waitForTimeout(700);
    for (const flt of ['전체', '본관', '신관']) {
      await page.evaluate(t => { const e = [...document.querySelectorAll('.ctl .chips button')].find(x => x.offsetParent && x.textContent.trim() === t); if (e) e.click(); }, flt); await page.waitForTimeout(500);
      const r = await page.evaluate(src => { const big = eval(src), out = []; let n = 0;
        document.querySelectorAll('.bb-n b, .ctl-kpi b, .ctl-pp b, .ctl-m b').forEach(e => { if (!e.offsetParent) return;
          const t = e.firstChild && e.firstChild.nodeType === 3 ? e.firstChild : null; if (!t || !/\d/.test(t.textContent)) return;
          t.textContent = big(t.textContent); const sm = e.querySelector('small'); if (sm) sm.textContent = big(sm.textContent); n++;
          const box = e.closest('.bb-n, .ctl-kpi, .ctl-pp, .ctl-m').getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(e); const rr = rg.getBoundingClientRect();
          if (rr.right > box.right + 0.5 || rr.left < box.left - 0.5) out.push(e.parentElement.className + ' 「' + e.textContent.trim() + '」 ' + Math.round(rr.right - box.right) + 'px'); });
        return { n, out }; }, BIG.toString());
      rec(`${w}px ${flt}: 운영 요약 숫자 칸 넘침 0(긴 숫자로 바꿔 ${r.n}칸)`, r.n > 0 && !r.out.length, r.out.slice(0, 3).join(' | ') || '넘침 없음');
    }
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n결과: ${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
