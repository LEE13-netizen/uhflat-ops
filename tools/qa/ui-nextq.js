// 2026-12-03 다음 할 일 오른쪽 "이어서 할 일"(종류별로 나눠 작게, 줄마다 바로 처리) · 본관/신관 고르면 업무가 나뉨 · 보낸→받는 부서 색
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const ids = (page, stay) => page.evaluate(([T, stay]) => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).filter(([i, s]) => s.stay === stay).map(([i]) => i); }, [T, stay]);
const cur = (page, id) => page.evaluate(([T, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, [T, id]);
const card = page => page.evaluate(() => {
  const c = document.querySelector('.nextc'); if (!c) return null;
  return { no: (c.querySelector('.nx-no') || {}).textContent || '', t: (c.querySelector('.nx-t p') || {}).textContent || '',
    groups: [...c.querySelectorAll('.nq-g')].map(g => ({ k: [...g.classList].find(x => x.startsWith('nq-') && x !== 'nq-g'), n: +(g.querySelector('.nq-n') || {}).textContent, rows: [...g.querySelectorAll('li .nq-no')].map(e => e.textContent) })),
    chips: [...c.querySelectorAll('.nx-bc [data-rb]')].map(e => ({ id: e.dataset.rb, on: e.getAttribute('aria-pressed') === 'true', n: +((e.querySelector('b') || {}).textContent || 0) })),
    qx: c.querySelector('.nx-q') ? c.querySelector('.nx-q').getBoundingClientRect().x : null, mx: c.querySelector('.nx-main').getBoundingClientRect().x, w: c.getBoundingClientRect().width };
});
const total = c => (c.no ? 1 : 0) + c.groups.reduce((a, g) => a + g.n, 0);
(async () => {
  const b = await chromium.launch();
  // 1) 프론트: 키핑 답 기다림 2(본관·신관) · 받은 업무 3(본관·신관·위치 없음, 하나는 긴급) · 입실 가능 확인 1 → 오른쪽에 종류별로
  {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    const outs = await ids(page, '퇴실·입실');
    const mainO = outs.filter(i => i.startsWith('main-')), annO = outs.filter(i => !i.startsWith('main-'));
    const [rA, rB, ackR] = [mainO[0], annO[0], annO[1]];
    const HK = { name: 'qa', uid: '', role: 'HK' }, FO = { name: 'qa', uid: '', role: 'FO' };
    await page.evaluate(async ([T, a, b2, k, HK, FO]) => {
      await OPS.Svc.stillIn(T, a, null, HK); await OPS.Svc.stillIn(T, b2, null, HK);
      const g = () => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[T + '__' + k];
      await OPS.Svc.checkout(T, k, null, FO, { no: k.split('-')[1], b: k.split('-')[0] });
      await OPS.Svc.start(T, k, g(), HK); await OPS.Svc.cleaned(T, k, g(), HK); await OPS.Svc.done(T, k, g(), HK, 0, 0);
      window.__guardRole = 'HK';
      try {
        await OPS.Core.createTask({ kind: 'issue', title: '본관 손님 소음 문의', room: a.split('-')[1], building: a.split('-')[0], roomId: a, toDept: 'FO', priority: '긴급' }, HK);
        await OPS.Core.createTask({ kind: 'request', title: '신관 택시 요청', room: b2.split('-')[1], building: b2.split('-')[0], roomId: b2, toDept: 'FO', priority: '일반' }, HK);
        await OPS.Core.createTask({ kind: 'issue', title: '로비 분실 우산 문의', room: '', toDept: 'FO', priority: '일반' }, HK);
      } finally { window.__guardRole = ''; }
    }, [T, rA, rB, ackR, HK, FO]);
    await page.waitForTimeout(600);
    const c = await card(page);
    const gk = c.groups.map(g => g.k).join(',');
    rec('프론트: 맨 앞 1건 크게 + 오른쪽에 종류별 "이어서 할 일"', /손님 아직 있음/.test(c.t) && /nq-reply/.test(gk) && /nq-hot/.test(gk) && /nq-ack/.test(gk) && /nq-task/.test(gk) && c.qx > c.mx + c.w * 0.4,
      `맨 앞 ${c.no} "${c.t}" · 오른쪽 묶음 ${gk} · 오른쪽 시작 x=${Math.round(c.qx)} (카드 폭 ${Math.round(c.w)})`);
    rec('프론트: 순서 = 키핑 답 → 긴급 업무 → 입실 가능 확인 → 받은 업무', gk.indexOf('nq-reply') < gk.indexOf('nq-hot') && gk.indexOf('nq-hot') < gk.indexOf('nq-ack') && gk.indexOf('nq-ack') < gk.indexOf('nq-task'), gk);
    const all = c.chips.find(x => x.id === 'all'), m = c.chips.find(x => x.id === 'main'), a2 = c.chips.find(x => x.id === 'annex');
    rec('동 단추 숫자: 전체 = 카드 전체 건수, 본관 + 신관 = 전체 + 위치 없는 업무(양쪽에 보임)', all.n === total(c) && m.n + a2.n === all.n + 1, `전체 ${all.n}(카드 ${total(c)}) · 본관 ${m.n} · 신관 ${a2.n}`);
    // 본관을 누르면 본관 것 + 위치 없는 업무만
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(400);
    const cm = await card(page);
    const rowsM = [cm.no].concat(...cm.groups.map(g => g.rows));
    rec('본관 누르면: 본관 객실만 + 위치 없는 업무 · 단추 눌림 · 숫자 일치', cm.chips.find(x => x.id === 'main').on && rowsM.filter(x => x && x !== '위치 없음' && !/실$/.test(x)).every(x => x.startsWith('본관')) && rowsM.includes('위치 없음') && total(cm) === m.n,
      `맨 앞 ${cm.no} · 줄 ${rowsM.slice(0, 8).join(' / ')} · 합 ${total(cm)} = 단추 ${m.n}`);
    // 현황판 동 선택도 같이 바뀐다(한 선택)
    const boardSel = await page.evaluate(() => [...document.querySelectorAll('.card [data-rb][aria-pressed="true"]')].map(e => e.textContent.trim()));
    await page.locator('.nx-bc [data-rb="annex"]').click(); await page.waitForTimeout(400);
    const ca = await card(page);
    const rowsA = [ca.no].concat(...ca.groups.map(g => g.rows));
    rec('신관 누르면: 신관 객실만 + 위치 없는 업무 · 현황판 동 선택도 같이', rowsA.filter(x => x && x !== '위치 없음' && !/실$/.test(x)).every(x => x.startsWith('신관')) && boardSel.some(x => /본관/.test(x)), `줄 ${rowsA.slice(0, 8).join(' / ')} · 본관 고를 때 현황판 선택 ${boardSel.join(',')}`);
    // 오른쪽 작은 "확인" 단추로 바로 처리 → 저장되고 목록에서 빠짐
    const ackBtn = page.locator('.nq-ack li .btn.sm').first();
    const had = await ackBtn.count();
    if (had) { await ackBtn.click(); await page.waitForTimeout(500); }
    const s = await cur(page, ackR), c2 = await card(page);
    rec('오른쪽 "확인" 단추로 바로 처리: 입실 가능 확인 저장 · 목록에서 빠짐', had === 1 && !!(s && s.foAck) && !c2.groups.some(g => g.k === 'nq-ack'), `단추 ${had} · 저장 ${!!(s && s.foAck)} · 남은 묶음 ${c2.groups.map(g => g.k).join(',')}`);
    // 작업대: 동 단추로 업무가 나뉨 + 보낸→받는 부서 색
    await page.locator('.nx-bc [data-rb="all"]').click(); await page.waitForTimeout(300);
    await go(page, 'work');
    const wk = async () => page.evaluate(() => ({ titles: [...document.querySelectorAll('.lane .task .t')].map(e => e.textContent), chips: [...document.querySelectorAll('.hubb [data-rb]')].map(e => e.textContent.trim()),
      route: (() => { const r = document.querySelector('.lane .task .route'); return r ? { tags: [...r.querySelectorAll('.dct')].map(e => [...e.classList].find(x => /^dc-/.test(x))), svg: r.querySelectorAll('svg').length, bg: getComputedStyle(r.querySelector('.dct')).backgroundColor, txt: r.textContent } : null; })() }));
    const w0 = await wk();
    await page.locator('.hubb [data-rb="main"]').click(); await page.waitForTimeout(300); const wM = await wk();
    await page.locator('.hubb [data-rb="annex"]').click(); await page.waitForTimeout(300); const wA = await wk();
    const has = (w, s) => w.titles.some(x => x.includes(s));
    rec('작업대: 본관/신관 누르면 업무가 나뉨(위치 없는 업무는 양쪽)', has(w0, '소음') && has(w0, '택시') && has(wM, '소음') && !has(wM, '택시') && has(wA, '택시') && !has(wA, '소음') && has(wM, '우산') && has(wA, '우산'),
      `전체 ${w0.titles.length} · 본관 ${wM.titles.length} · 신관 ${wA.titles.length} · 단추 ${w0.chips.join(' / ')}`);
    rec('업무 카드: 보낸 부서 → 받는 부서 = 부서 색 + 그림', w0.route && w0.route.tags.join('>') === 'dc-HK>dc-FO' && w0.route.svg === 2 && w0.route.bg !== 'rgba(0, 0, 0, 0)' && /키핑 → 프론트/.test(w0.route.txt), JSON.stringify(w0.route));
    rec('오류 없음(프론트)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '없음');
    await page.locator('.hubb [data-rb="all"]').click();
    await ctx.close();
  }
  // 2) 키핑: 퇴실 완료 3실 → 맨 앞 1 + 오른쪽 2, 오른쪽 "시작"으로 바로 시작
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    const outs = (await ids(page, '퇴실·입실')).slice(0, 3);
    await page.evaluate(async ([T, L]) => { for (const id of L) await OPS.Svc.checkout(T, id, null, { name: 'qa', uid: '', role: 'FO' }, { no: id.split('-')[1], b: id.split('-')[0] }); }, [T, outs]);
    await page.waitForTimeout(500);
    const c = await card(page), g = c.groups.find(x => x.k === 'nq-hk');
    const btn = page.locator('.nq-hk li .btn.sm').first(); const nm = await page.locator('.nq-hk li .nq-no').first().textContent();
    await btn.click(); await page.waitForTimeout(500);
    const id = outs.find(x => nm.endsWith(x.split('-')[1])); const s = await cur(page, id);
    rec('키핑: 오른쪽에 이어서 할 청소 · 작은 "시작" 단추로 바로 시작', g && g.n === 2 && !!(s && s.start), `맨 앞 ${c.no} · 오른쪽 ${g && g.n}건 · ${nm} 시작 저장 ${!!(s && s.start)}`);
    rec('오류 없음(키핑)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '없음');
    await ctx.close();
  }
  // 3) 휴대폰: 오른쪽 목록은 아래로, 가로 넘침 없음
  {
    const { ctx, page } = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T11:30:00+09:00' });
    const c = await card(page);
    const closed = await page.evaluate(() => { const q = document.querySelector('.nx-q'); return !!q && !q.open && q.getBoundingClientRect().height < 80; });
    await page.locator('.nx-q > summary').click(); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { const q = document.querySelector('.nx-q'), m = document.querySelector('.nx-main'); return { over: document.documentElement.scrollWidth > innerWidth + 1, below: q && q.getBoundingClientRect().top >= m.getBoundingClientRect().bottom - 1, bh: q && Math.min(...[...q.querySelectorAll('.btn.sm')].map(e => e.getBoundingClientRect().height)) }; });
    rec('휴대폰: 이어서 할 일은 접힌 채 아래로(누르면 펼침) · 넘침 없음 · 단추 높이 40px 이상', c && closed && r.below && !r.over && r.bh >= 39.5, `처음 접힘 ${closed} · ` + JSON.stringify(r));
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
