// 휴대폰 [글자 크게](가+)에서 창 · 붙는 띠 · 채팅 칸이 화면 안에 드는지(2026-12-28 대표 지시, 질문 570 "각 칸들 출력들 잘되어있는지 전체점검")
//   [글자 크게]는 화면 전체를 1.15배로 키운다. 창 폭 100vw도 같이 커져 390px 휴대폰에서 창이 448px — 닫기 ×가 화면 밖으로 나가고 글 오른쪽이 잘렸다. 미마감 띠는 맨 위가 아니라 84px 아래에 떠 있었다
//   ① 창(객실 · 업무 · 근무 끝 · 문제 알리기 · 폐기) 좌우 · 닫기 ×가 화면 안 ② 내렸을 때 미마감 띠가 맨 위 ③ 채팅 칸 높이 ≤ 화면 ④ 보통 크기에서는 창 폭 그대로
//   ⑤~⑩ 룸메이드 카드 · 띠 칩 누르는 자리 · 진행 숫자 · 객실 창 단추 줄 · 가로 화면 숫자 · 배정판 긴 이름 · ⑪ 시설 카드 긴 글(아래 줄마다 설명)
const { chromium } = require('./ui-common.js'), { boot, goTab } = require('./ui-slim.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const dlg = p => p.evaluate(async () => { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (!d) return null; await Promise.allSettled(d.getAnimations().map(a => a.finished));   // 휴대폰 창은 아래에서 올라옴 — 멈춘 뒤에 잰다
  const r = d.getBoundingClientRect(), x = d.querySelector('#dlgX,.x'), q = x && x.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), b: Math.round(r.bottom), x: q ? Math.round(q.right) : 0, h: Math.round(r.height), W: innerWidth, H: innerHeight }; });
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
    // ⑦ 미마감 띠 칩의 누르는 자리 44px(접힘 · 펼침) · 펼친 진행 숫자가 잘리지 않음 ⑧ 객실 창 [커맨드 센터]와 ×가 같은 줄 ⑨ 가로 화면에서 숫자가 이름 위에 겹치지 않음 ⑩ 배정판의 긴 이름
    const hits = p => p.evaluate(() => [...document.querySelectorAll('#openbar .ob')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map(e => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2; let n = 0; for (let y = r.top - 14; y < r.bottom + 14; y++) { const k = document.elementFromPoint(x, y); if (k && k.closest('.ob') === e) n++; } return { t: e.textContent.trim().slice(0, 12), n }; }));
    for (const [W, H] of [[360, 740], [390, 844]]) {
      b.newContext = o => nc({ ...o, viewport: { width: W, height: H }, isMobile: true, hasTouch: true });
      const { ctx, page } = await boot(b, { auth: { dept: 'FO', role: 'staff', allowed: ['FO'] }, w: W, h: H }); await goTab(page, 'work'); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
      const h0 = await hits(page); rec(`⑦ ${W} · 띠 칩 누르는 자리 44px 이상`, h0.length > 1 && h0.every(x => x.n >= 43), JSON.stringify(h0));
      const more = await page.evaluate(() => { const e = document.querySelector('#openbar .ob.more'); if (e && e.offsetWidth) e.click(); return !!e; }); await page.waitForTimeout(300); const h1 = await hits(page);
      rec(`⑦ ${W} · 펼쳐도 44px 이상`, more && h1.every(x => x.n >= 43), JSON.stringify(h1));
      await goTab(page, 'center'); await page.evaluate(() => { const o = document.getElementById('openbar'); if (![...o.querySelectorAll('.obpt')].some(e => e.offsetWidth)) for (const c of ['.ob.more', '.ob.obpgt']) { const e = o.querySelector(c); if (e && e.offsetWidth && ![...o.querySelectorAll('.obpt')].some(x => x.offsetWidth)) e.click(); } }); await page.waitForTimeout(300);
      const cut = await page.evaluate(() => [...document.querySelectorAll('#openbar .obpt')].filter(e => e.offsetWidth).map(e => e.textContent.trim().slice(0, 16) + ' ' + (e.scrollWidth - e.clientWidth))); rec(`⑦ ${W} · 펼친 진행 숫자가 잘리지 않음`, cut.length > 0 && cut.every(x => +x.split(' ').pop() <= 1), cut.join(' | '));
      await goTab(page, 'board'); await page.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), f = document.querySelector('#view .fph'); if (f && !document.querySelector('#view .fpc')) f.click(); await w(300); const e = [...document.querySelectorAll('#view .fpc:not(.other)')].find(x => x.checkVisibility()); e.click(); await w(300); const s = document.querySelector('.fpsh button[data-room]'); if (s) s.click(); }); await page.waitForTimeout(400);
      const y = await page.evaluate(() => ['.x', '.dlghome'].map(c => { const e = document.querySelector('#dlgBody>' + c); return e ? Math.round(e.getBoundingClientRect().top) : null; })); rec(`⑧ ${W} · 객실 창 ×와 커맨드 센터 단추가 같은 줄`, y[0] !== null && y[0] === y[1], y.join(' · ')); await ctx.close();
    }
    for (const title of ['하우스맨', '']) {
      b.newContext = o => nc({ ...o, viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
      const { ctx, page } = await boot(b, { role: 'hk', auth: { dept: 'HK', role: title ? 'staff' : 'dept_admin', title, head: !title, admin: !title, homeB: 'main', hbKnown: true, allowed: ['HK'] }, w: 844, h: 390 }); await goTab(page, 'center'); await page.waitForTimeout(400);
      const g = await page.evaluate(() => [...document.querySelectorAll('.cckpi .kp,.cckpi .chst')].filter(e => e.offsetWidth).map(e => { const a = e.querySelector('.kn,span').getBoundingClientRect(), c = e.querySelector('b').getBoundingClientRect(), q = e.getBoundingClientRect(); return { t: e.textContent.trim().slice(0, 12), gap: Math.round(c.left - a.right), over: Math.round(c.right - q.right) }; }));
      rec(`⑨ 가로 844 · ${title || '키핑 부서장'} · 숫자가 이름과 겹치거나 칸을 넘지 않음`, g.length > 3 && g.every(x => x.gap >= 0 && x.over <= 0) && (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, JSON.stringify(g));
      if (!title) { await page.setViewportSize({ width: 360, height: 740 }); await goTab(page, 'svc'); const NAME = 'Mohammad Abdullah Rahman Khan';
        await page.evaluate(async nm => { const D = '2026-12-02', rd = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, ids = Object.keys(rd).filter(k => k.startsWith('main-') && /퇴실|연박/.test(rd[k].stay || '')).slice(0, 6); window.__guardRole = 'MG'; for (const id of ids) await OPS.Svc.setAsg(D, id, (await OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'MG', name: '관리', uid: 'u-mg' }, nm, 'u-x'); window.__guardRole = ''; }, NAME); await page.waitForTimeout(500);
        await page.evaluate(() => { const e = document.querySelector('[data-asgopen]'); if (e) e.click(); }); await page.waitForTimeout(500);
        for (const wide of [0, 1]) { if (wide) await page.addStyleTag({ content: '.asgtile span{letter-spacing:.09em!important}' });   // 기기마다 글꼴 폭이 다르다(GitHub 글꼴에서 네 낱말 이름이 세 줄을 넘었다)
        const t = await page.evaluate(nm => { const L = [...document.querySelectorAll('.asgtile span')].filter(e => nm.startsWith(e.textContent.trim().slice(0, 6)) && e.textContent.trim().length > 5); return { n: L.length, cut: L.filter(e => e.scrollHeight > e.clientHeight + 2).length }; }, NAME); rec('⑩ 360 · 배정판 칸에 네 낱말 이름이 다 보임' + (wide ? '(글자가 넓은 기기)' : ''), t.n > 0 && !t.cut, JSON.stringify(t)); } }
      await ctx.close();
    }
    // ⑪ 시설 카드: 두 줄을 넘는 업무 글은 단추 아래 카드 전체 폭으로 끝까지, 짧은 글 카드는 그대로(대표 답 "둘 다 고치기")
    for (const [W, en] of [[360, 0], [360, 1], [390, 0]]) {
      b.newContext = o => nc({ ...o, viewport: { width: W, height: 780 }, isMobile: true, hasTouch: true });
      const { ctx, page, log } = await boot(b, { role: 'fm', auth: { dept: 'FM', role: 'staff', allowed: ['FM'] }, w: W, h: 780 });
      await page.evaluate(async en => { if (en) OPS.I18n.set('en'); window.__guardRole = 'FO'; const mk = (room, title) => OPS.Core.createTask({ kind: 'repair', title, room, building: 'main', roomId: 'main-' + room, toDept: 'FM', priority: '일반' }, { name: '김직원', uid: '', role: 'FO' });
        await mk('1108', en ? 'Light' : '전등 교체'); await mk('1206', en ? 'Water leaks from the pipe under the sink and the floor is wet. The guest asked us to come after 7 pm. Bring a towel' : '화장실 세면대 아래 배관에서 물이 조금씩 새서 바닥이 젖어 있고, 손님이 저녁 7시 이후에 방문해 달라고 하셨습니다. 수건으로 막아 두었습니다'); window.__guardRole = ''; }, en); await page.waitForTimeout(700);
      const see = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#fsView .fsrow.fm')].map(r => { const q = r.getBoundingClientRect(), x = r.querySelector('.fsx'), X = x.getBoundingClientRect(), a = r.querySelector('.fsa').getBoundingClientRect(); return [r.querySelector('.fsn').textContent.trim(), { long: r.classList.contains('long'), cut: Math.max(...[...x.querySelectorAll('span')].map(e => e.scrollHeight - e.clientHeight)), w: Math.round(100 * X.width / q.width), below: X.top >= a.bottom - 1, h: Math.round(q.height), over: document.documentElement.scrollWidth - innerWidth }]; })));
      const ok = v => v['1206'] && v['1206'].long && v['1206'].cut <= 2 && v['1206'].w >= 85 && v['1206'].below && v['1206'].over <= 1 && !v['1108'].long && !v['1108'].below;
      const v = await see(); rec(`⑪ 시설 ${W}${en ? ' 영어' : ''} · 긴 글은 단추 아래 끝까지 · 짧은 글 카드는 그대로`, ok(v), JSON.stringify(v));
      if (W === 390) { await page.setViewportSize({ width: 1000, height: 780 }); await page.waitForTimeout(300); const w1 = await see(); await page.setViewportSize({ width: 390, height: 780 }); await page.waitForTimeout(300); const w2 = await see(); rec('⑪ 화면을 돌리면 다시 맞춤(넓으면 단추 옆 · 좁으면 아래)', ok(w2) && w1['1206'].cut <= 2 && !!w1['1206'].long === w1['1206'].below, JSON.stringify([w1['1206'], w2['1206']])); }
      await ctx.close();
    }
  } catch (e) { rec('시험 실행', false, e.stack); }
  await b.close(); console.log(`\n${R.filter(Boolean).length} / ${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1);
})();
