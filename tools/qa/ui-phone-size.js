// 휴대폰 [글자 크게](가+)에서 창 · 붙는 띠 · 채팅 칸이 화면 안에 드는지(2026-12-28 대표 지시, 질문 570 "각 칸들 출력들 잘되어있는지 전체점검")
//   [글자 크게]는 화면 전체를 1.15배로 키운다. 창 폭 100vw도 같이 커져 390px 휴대폰에서 창이 448px — 닫기 ×가 화면 밖으로 나가고 글 오른쪽이 잘렸다. 미마감 띠는 맨 위가 아니라 84px 아래에 떠 있었다
//   ① 창(객실 · 업무 · 근무 끝 · 문제 알리기 · 폐기) 좌우 · 닫기 ×가 화면 안 ② 내렸을 때 미마감 띠가 맨 위 ③ 채팅 칸 높이 ≤ 화면 ④ 보통 크기에서는 창 폭 그대로
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const dlg = p => p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (!d) return null; const r = d.getBoundingClientRect(), x = d.querySelector('#dlgX,.x'), q = x && x.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), b: Math.round(r.bottom), x: q ? Math.round(q.right) : 0, h: Math.round(r.height), W: innerWidth, H: innerHeight }; });
const shut = p => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const fits = m => !!m && m.l >= -1 && m.r <= m.W + 1 && m.x <= m.W + 1 && m.b <= m.H + 1 && m.h <= m.H;
(async () => {
  const b = await chromium.launch(), nc = b.newContext.bind(b);
  try {
    for (const [W, H] of [[390, 844], [360, 740]]) for (const big of [true, false]) {
      b.newContext = o => nc({ ...o, viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
      const nm = `${W} ${big ? '글자 크게' : '보통'}`, { ctx, page, log } = await boot(b, { auth: { dept: 'FO', role: 'staff', allowed: ['FO'] }, w: W, h: H });
      if (big) await page.evaluate(() => document.getElementById('sizeBtn').click()); await page.waitForTimeout(300);
      const L = [['업무', 'work', '#view [data-open]'], ['근무 끝', 'shift', '#view [data-hvsend]']];
      for (const [n, t, s] of L) { await goTab(page, t); const ok = await page.evaluate(s => { const e = [...document.querySelectorAll(s)].find(x => x.checkVisibility()); if (e) e.click(); return !!e; }, s); await page.waitForTimeout(300); const m = await dlg(page); rec(`① ${nm} · ${n} 창이 화면 안 · 닫기 ×도 화면 안`, ok && fits(m), JSON.stringify(m)); await shut(page); }
      await goTab(page, 'board'); await page.evaluate(() => { const f = document.querySelector('#view .fph'); if (f && !document.querySelector('#view .fpc')) f.click(); }); await page.waitForTimeout(300);
      await page.evaluate(() => { const e = [...document.querySelectorAll('#view .fpc:not(.other)')].find(x => x.checkVisibility()); if (e) e.click(); }); await page.waitForTimeout(300);
      await page.evaluate(() => { const e = document.querySelector('.fpsh button[data-room]'); if (e) e.click(); }); await page.waitForTimeout(300);
      const m = await dlg(page); rec(`① ${nm} · 객실 창이 화면 안 · 닫기 ×도 화면 안`, fits(m), JSON.stringify(m)); if (!big) rec(`④ ${nm} · 객실 창은 화면 폭 그대로`, m && m.r - m.l === W, m && m.r - m.l); await shut(page);
      await goTab(page, 'svc'); await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(250);
      const top = await page.evaluate(() => Math.round(document.getElementById('openbar').getBoundingClientRect().top)); rec(`② ${nm} · 청소표를 내리면 미마감 띠가 화면 맨 위`, Math.abs(top) <= 2, top + 'px');
      await goTab(page, 'center'); await page.evaluate(() => { const x = document.querySelector('[data-ccmode="chat"]'); if (x) x.click(); }); await page.waitForTimeout(400);
      const c = await page.evaluate(() => { const p = document.querySelector('.chatpane.embed').getBoundingClientRect(), o = document.getElementById('openbar').getBoundingClientRect(); return { pane: Math.round(p.height), bar: Math.round(o.height), H: innerHeight }; }); rec(`③ ${nm} · 채팅 칸 + 미마감 띠가 한 화면`, c.pane + c.bar <= c.H, JSON.stringify(c));
      rec(`${nm} · 가로 밀림 · 화면 오류 없음`, (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1 && !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join('|') || '0'); await ctx.close();
    }
    for (const [role, dept, S] of [['hk', 'HK', ['[data-fsopen="rep"]', '[data-lgnew]', '[data-fsopen="help"]']], ['fm', 'FM', ['[data-fsopen]']]]) {   // 단순 화면
      b.newContext = o => nc({ ...o, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
      const { ctx, page } = await boot(b, { role, auth: { dept, role: 'staff', title: dept === 'HK' ? '룸메이드' : '', homeB: 'main', hbKnown: true, allowed: [dept] }, w: 360, h: 740 });
      await page.evaluate(() => { localStorage.setItem('opsFrameUi:size', 'lg'); document.documentElement.dataset.size = 'lg'; }); await page.waitForTimeout(200); let n = 0;
      for (const s of S) { const ok = await page.evaluate(s => { const e = [...document.querySelectorAll('#view ' + s)].find(x => x.checkVisibility()); if (e) e.click(); return !!e; }, s); if (!ok) continue; await page.waitForTimeout(300); const m = await dlg(page); if (!m) continue; n++; rec(`① 단순 화면(${dept}) 글자 크게 · ${s} 창이 화면 안`, fits(m), JSON.stringify(m)); await shut(page); await page.waitForTimeout(100); }
      rec(`단순 화면(${dept}) 창을 하나 이상 열어 봄`, n > 0, n); await ctx.close();
    }
    // ⑤ 룸메이드 카드: 왼쪽 글(청소 종류 · 당일 입실 · 단계)이 단추에 가리지 않고 자기 칸 안(글꼴이 조금 넓은 기기에서도) ⑥ 긴 이름이 머리의 단추 밑으로 들어가지 않음
    for (const [W, en, big] of [[360, true, false], [390, true, false], [360, false, true], [360, true, true]]) {
      b.newContext = o => nc({ ...o, viewport: { width: W, height: 800 }, isMobile: true, hasTouch: true });
      const { ctx, page } = await boot(b, { role: 'hk', auth: { dept: 'HK', role: 'staff', title: '룸메이드', name: 'Maria Christina Santos-Villanueva', homeB: 'main', hbKnown: true, allowed: ['HK'] }, w: W, h: 800 });
      await page.evaluate(async ([en, big]) => { const D = '2026-12-02', rd = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, ids = Object.keys(rd).filter(k => k.startsWith('main-') && /퇴실|연박/.test(rd[k].stay || '')).slice(0, 8);
        window.__guardRole = 'MG'; for (const id of ids) await OPS.Svc.setAsg(D, id, (await OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'MG', name: '관리', uid: 'u-mg' }, OPS.Auth.name, 'u-me'); window.__guardRole = '';
        if (big) { localStorage.setItem('opsFrameUi:size', 'lg'); document.documentElement.dataset.size = 'lg'; } if (en) document.querySelector('[data-fslang]').click(); }, [en, big]); await page.waitForTimeout(600);
      const m = await page.evaluate(() => { const box = e => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter(r => r.width > 1); }, hit = (a, r) => Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2;
        const rows = [...document.querySelectorAll('.fs .fsrow')].filter(e => e.querySelector('.fsa button')), bad = []; rows.forEach(w => { const B = [...w.querySelectorAll('.fsa button')].map(x => x.getBoundingClientRect()); w.querySelectorAll('.fsi *').forEach(e => { if ([...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()) && box(e).some(r => B.some(q => hit(r, q)) || r.right > w.querySelector('.fsi').getBoundingClientRect().right + 1)) bad.push(e.textContent.trim().slice(0, 20)); }); });
        const n = document.querySelector('.fsh .fsme'), nb = n.getBoundingClientRect(), clip = getComputedStyle(n).overflowX !== 'visible', nt = box(n).map(r => ({ left: r.left, right: clip ? Math.min(r.right, nb.right) : r.right, top: r.top, bottom: clip ? Math.min(r.bottom, nb.bottom) : r.bottom })), over = [...document.querySelectorAll('.fsh button')].filter(x => x.checkVisibility() && nt.some(r => hit(r, x.getBoundingClientRect()))).length; return { rows: rows.length, bad: [...new Set(bad)], name: Math.round(nb.width), over, x: document.documentElement.scrollWidth - innerWidth }; });
      const nm = `룸메이드 ${W} ${en ? '영어' : '한국어'}${big ? ' 글자 크게' : ''}`; rec(`⑤ ${nm} · 카드 글이 단추에 가리지 않음`, m.rows >= 3 && !m.bad.length, `카드 ${m.rows} · 가린 글 ${m.bad.join(', ') || 0}`); rec(`⑥ ${nm} · 긴 이름이 머리 단추와 겹치지 않음 · 가로 밀림 없음`, m.over === 0 && m.name > 60 && m.x <= 1, JSON.stringify({ over: m.over, name: m.name, x: m.x })); await ctx.close();
    }
  } catch (e) { rec('시험 실행', false, e.stack); }
  await b.close(); console.log(`\n${R.filter(Boolean).length} / ${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1);
})();
