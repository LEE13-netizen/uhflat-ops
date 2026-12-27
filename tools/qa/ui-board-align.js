// PC 배치도 칸 맞춤(2026-12-25 대표 지시 "카드 위치 안맞는거"): 세 건물 윗선 차이 2px 이하 · 호수가 칸 밖으로 나간 칸 0 · 업무 수 동그라미와 글자 겹침 0 · 「투숙…」 같은 잘림 0
//   본문 폭 1,100 · 1,270 · 1,600에서 「현황판 크게」 · 「같이」 · 운영판. 두 번째 바퀴 = Safari 「최소 글꼴 크기 12」 흉내(대표 맥 화면의 원인 — 글자가 칸에 맞춰 줄지 않음)
//   ALIGN_SHOT = 그림을 둘 폴더(없으면 안 찍음) · ALIGN_THEME = day | dark
//   2026-12-27(541)부터 [기존 배치]를 고른 기기의 화면 — 새 배치의 폭 · 최소 글꼴 점검은 ui-hero-all
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 500)}`); };
const SHOT = process.env.ALIGN_SHOT || '';
const look = page => page.evaluate(() => {
  const box = e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }, lines = e => { const L = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const g = document.createRange(); g.selectNodeContents(w.currentNode); const f = parseFloat(getComputedStyle(w.currentNode.parentElement).fontSize) * .45; L.push(...[...g.getClientRects()].map(r => ({ left: r.left, right: r.right, top: (r.top + r.bottom) / 2 - f, bottom: (r.top + r.bottom) / 2 + f }))); } return L; }, /* lines = 글자가 실제로 차지하는 높이(글꼴 상자의 위아래 빈틈 제외) */ seen = e => e && e.getClientRects().length > 0, out = { cut: [], hit: [], dots: [], nm: [0, 0], nmBad: [] };
  const C = [...document.querySelectorAll('.fpgeo .fpc')].filter(seen);
  C.forEach(e => { const n = e.querySelector('.fpn'), w = e.querySelector('.fpw2'), b = e.querySelector('.ccbdg'), a = box(n), r = e.getBoundingClientRect();
    if (a.left < r.left || a.right > r.right || a.top < r.top || a.bottom > r.bottom) out.cut.push(n.textContent);
    if (seen(w) && (w.scrollWidth > w.clientWidth + 1 || box(w).bottom > r.bottom)) out.dots.push(n.textContent + ' ' + w.textContent);
    const m = e.querySelector('.fpnm'); if (m && e.closest('.cc1b')) { out.nm[1]++; if (seen(m)) { out.nm[0]++; const k0 = lines(m)[0], k = { ...k0, right: Math.min(k0.right, m.getBoundingClientRect().right) }, B = b && b.getBoundingClientRect(), x = (p, q) => p.right > q.left + .5 && p.left < q.right - .5 && p.bottom > q.top && p.top < q.bottom; if ((/nmA|nmB/.test(m.className) && k.right > r.right) || k.bottom > r.bottom || lines(n).concat(w.querySelector('em') && getComputedStyle(w.querySelector('em')).display === 'none' ? [] : lines(w)).some(q => x(k, q)) || (B && x(k, B))) out.nmBad.push(n.textContent + m.textContent + m.className); } }
    if (seen(b)) { const q = b.getBoundingClientRect(); [n, w].forEach(t => { if (!seen(t)) return; if (lines(t).some(k => k.right > q.left && k.left < q.right && k.bottom > q.top && k.top < q.bottom)) out.hit.push(n.textContent + ' ' + t.className); }); } });
  const gap = [...document.querySelectorAll('.opsr:not(.hd),.ccflr')].map(r => [...r.querySelectorAll('rect.ow')].map(x => x.getBoundingClientRect().top)), L = [...document.querySelectorAll('.fpgeo')].map(g => { const l = g.querySelector('.fpgl.top'), w = g.querySelector('rect.ow'); return l && w ? w.getBoundingClientRect().top - box(l).bottom : 9; });
  return Object.assign(out, { body: document.getElementById('view').clientWidth, n: C.length, bdg: document.querySelectorAll('.fpgeo .ccbdg').length, no: Math.min(...C.map(e => parseFloat(getComputedStyle(e.querySelector('.fpn')).fontSize))), bld: Math.max(...gap.map(x => x.length)), gap: Math.max(0, ...gap.filter(x => x.length > 1).map(x => Math.max(...x) - Math.min(...x))), lab: Math.min(...L), one: !!document.querySelector('.cc1b'), row: (r => r.length > 1 ? r[1].getBoundingClientRect().top - r[0].getBoundingClientRect().top : 0)([...document.querySelectorAll('.opsr:not(.hd)')]), top: document.querySelector('#openbar').getBoundingClientRect().height + 57 });
});
(async () => {
  for (const min of [0, 12]) {
    const b = await chromium.launch(min ? { args: ['--blink-settings=minimumFontSize=' + min] } : {});
    try {
      const { ctx, page, log } = await boot(b, { old: true, w: 1920, h: 950 });
      await page.evaluate(async th => { if (th === 'day') document.getElementById('themeBtn').click();
        const NM = ['홍길동', '김가짜', '남궁가명', 'SMITH, JOHN', '이시험', 'ALEXANDERSON, MARY']; const map = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach((r, k) => { map[r.b + '-' + r.no] = { in: NM[k % 6], out: NM[(k + 1) % 6] }; }); OPS.Guest = Object.assign({}, OPS.Guest, { can: () => true, board: () => ({ map }) });   // 지어낸 성함
        window.__guardRole = 'HK'; let i = 0; const M = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms;   // 여섯 방에 하나씩 업무(1 · 3건, 몇 방은 긴급) — 지어낸 자료
        for (const r of Object.values(M)) { if (i++ % 6) continue; for (let k = 0; k < (i % 4 ? 1 : 3); k++) await OPS.Core.createTask({ kind: 'etc', title: '시험 ' + r.no + k, room: r.no, building: r.b, toDept: 'FM', priority: i % 30 === 1 ? '긴급' : '보통' }, { role: 'HK', name: '시험메이드', uid: 'u-2', dept: 'HK' }); } window.__guardRole = ''; }, process.env.ALIGN_THEME || '');
      for (const want of [1100, 1270, 1600]) for (const m of ['map', 'both', 'board']) {
        await goTab(page, m === 'board' ? 'board' : 'center'); if (m !== 'board') await page.evaluate(m => document.querySelector(`[data-ccmode="${m}"]`).click(), m);
        // 본문 폭이 want가 되는 창 폭을 찾음(왼쪽 메뉴 · 여백까지). 「같이」는 옆에 채팅이 있어 창 폭만 같게
        if (m === 'map') { let w = want + 240; for (let k = 0; k < 4; k++) { await page.setViewportSize({ width: w, height: 950 }); await page.waitForTimeout(150); const g = want - await page.evaluate(() => document.getElementById('view').clientWidth); if (Math.abs(g) < 3) break; w += g; } }
        await page.waitForTimeout(300); const r = await look(page), nm = `${min ? '최소 글꼴 12 · ' : ''}폭 ${want} ${{ map: '현황판 크게', both: '같이', board: '운영판' }[m]}`;
        if (SHOT) { await page.evaluate(m => { const e = [...document.querySelectorAll('.opsr:not(.hd),.ccflr')].find(r => /13F/.test(r.textContent)); if (e && m !== 'both') { const s = document.querySelector('.opsscroll'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 150); if (s) s.scrollLeft = 0; } }, m); await page.waitForTimeout(200); await page.screenshot({ path: `${SHOT}/${min ? 'min12-' : ''}${want}-${m}.png` }); }
        rec(`${nm}: 호수 칸 밖 0 · 11px 이상`, r.n > 0 && !r.cut.length && r.no >= 11, JSON.stringify({ body: r.body, one: r.one, n: r.n, no: r.no, cut: r.cut.slice(0, 6) }));
        if (r.one) for (const k of [0, 1]) { await page.locator('.ccbsw button').nth(k).click(); await page.waitForTimeout(250); const q = await look(page); rec(`${nm} ${k ? '신관' : '본관'} 한 동: 900px 화면에 네 층 이상 · 글자 잘림 0 · 성함이 칸 안에(겹침 0, 빠진 칸 10% 이하)`, q.row > 0 && q.row * 4 <= 900 - q.top && !q.cut.length && !q.dots.length && !q.hit.length && q.lab > 0 && !q.nmBad.length && q.nm[0] >= q.nm[1] * .9, JSON.stringify([+q.row.toFixed(1), q.top, q.cut.slice(0, 4), q.dots.slice(0, 4), q.hit.slice(0, 4), q.lab, '성함 ' + q.nm.join('/'), q.nmBad.slice(0, 5)])); if (SHOT && !k) { await page.evaluate(() => { const e = [...document.querySelectorAll('.opsr')].find(r => /12F/.test(r.textContent)); scrollTo(0, e.getBoundingClientRect().top + scrollY - 130); }); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOT}/${min ? 'min12-' : ''}${want}-main.png` }); } }
        rec(`${nm}: 업무 수 동그라미와 호수 · 상태 겹침 0`, (m === 'board' || r.bdg > 0) && !r.hit.length, JSON.stringify([r.bdg, r.hit.slice(0, 6)]));
        rec(`${nm}: 상태 글자 잘림 0`, !r.dots.length, r.dots.slice(0, 6).join(' | '));
        rec(`${nm}: 건물 윗선 차이 2px 이하 · 동 이름이 벽에 안 걸림`, r.gap <= 2 && r.lab > 0 && (m !== 'board' || r.bld === 3), JSON.stringify([r.bld, +r.gap.toFixed(2), +r.lab.toFixed(1)]));
      }
      const c = await page.evaluate(() => { scrollTo(0, 260); const o = getComputedStyle(document.querySelector('#openbar')); return [o.backgroundColor, o.borderTopLeftRadius]; });
      rec('붙어 있는 미마감 띠 바탕 불투명 · 모서리로 안 비침', /^rgb\(/.test(c[0]) && parseFloat(c[1]) === 0, c.join(' '));
      if (!min) { await page.setViewportSize({ width: 2050, height: 950 }); await goTab(page, 'center'); await page.evaluate(() => document.querySelector('[data-ccmode="map"]').click()); await page.waitForTimeout(400); const r = await look(page); rec('넓은 창 「현황판 크게」 두 동(세 건물)도 같음', !r.one && r.bld === 3 && r.gap <= 2 && !r.cut.length && !r.hit.length && !r.dots.length, JSON.stringify(r)); if (SHOT) await page.screenshot({ path: SHOT + '/wide-map.png' }); }
      rec('화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ')); await ctx.close();
    } finally { await b.close(); }
  }
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
