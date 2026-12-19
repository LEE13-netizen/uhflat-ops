// 2026-12-03 다음 할 일 오른쪽 "이어서 할 일"(종류별로 나눠 작게, 줄마다 바로 처리, 남은 N건 펼쳐 보기)
//            부서 화면은 본관/신관 중 하나만(전체 없음, 한 번 고르면 모든 화면 같이 · 기기에 기억) · 운영 요약만 두 동을 한 번에
//            처리 대기 카드가 많으면 중요한 순 6장 + "남은 N건 보기" · 보낸→받는 부서 색
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const ids = (page, stay) => page.evaluate(([T, stay]) => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).filter(([i, s]) => s.stay === stay).map(([i]) => i); }, [T, stay]);
const cur = (page, id) => page.evaluate(([T, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, [T, id]);
const card = page => page.evaluate(() => {
  const c = document.querySelector('.nextc'); if (!c) return null;
  return { no: (c.querySelector('.nx-no') || {}).textContent || '', t: (c.querySelector('.nx-t p') || {}).textContent || '',
    groups: [...c.querySelectorAll('.nq-g')].map(g => ({ k: [...g.classList].find(x => x.startsWith('nq-') && x !== 'nq-g'), n: +(g.querySelector('.nq-n') || {}).textContent, rows: [...g.querySelectorAll('li .nq-no')].map(e => e.textContent) })),
    chips: [...c.querySelectorAll('.nx-bc [data-rb]')].map(e => ({ id: e.dataset.rb, on: e.getAttribute('aria-pressed') === 'true', n: +((e.querySelector('b') || {}).textContent || 0), hot: !!e.querySelector('.nb-hot') })),
    qx: c.querySelector('.nx-q') ? c.querySelector('.nx-q').getBoundingClientRect().x : null, mx: c.querySelector('.nx-main').getBoundingClientRect().x, w: c.getBoundingClientRect().width };
});
const total = c => (c.no ? 1 : 0) + c.groups.reduce((a, g) => a + g.n, 0);
const rowsOf = c => [c.no].concat(...c.groups.map(g => g.rows)).filter(x => x && x !== '위치 없음' && !/실$/.test(x));
const HK = { name: 'qa', uid: '', role: 'HK' }, FO = { name: 'qa', uid: '', role: 'FO' };
async function seed(page, rA, rB, ackR) {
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
}
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    const outs = await ids(page, '퇴실·입실');
    const mainO = outs.filter(i => i.startsWith('main-')), annO = outs.filter(i => !i.startsWith('main-'));
    const [rA, rB, ackR] = [mainO[0], annO[0], annO[1]];
    await seed(page, rA, rB, ackR);
    // 1) 처음: 전체 · 본관 · 신관(2026-12-07 프론트는 동을 나누지 않는다 — "전체"로 시작), 두 동 객실이 함께
    const c = await card(page);
    const gk = c.groups.map(g => g.k).join(',');
    rec('프론트 동 단추: 전체 · 본관 · 신관 · 처음 전체 · 두 동 객실 + 위치 없는 업무 · 전체 숫자 = 카드 건수', c.chips.map(x => x.id).join(',') === 'all,main,annex' && c.chips[0].on && rowsOf(c).some(x => x.startsWith('본관')) && rowsOf(c).some(x => x.startsWith('신관')) && c.groups.some(g => g.rows.includes('위치 없음')) && c.chips[0].n === total(c),
      `단추 ${c.chips.map(x => x.id + (x.on ? '*' : '') + ' ' + x.n).join(',')} · 카드 ${total(c)} · 줄 ${rowsOf(c).slice(0, 6).join(' / ')}`);
    rec('맨 앞 1건 크게 + 오른쪽에 종류별 "이어서 할 일"(키핑 답 → 긴급 → 받은 업무 순)', /손님 아직 있음/.test(c.t) && /nq-hot/.test(gk) && /nq-task/.test(gk) && gk.indexOf('nq-hot') < gk.indexOf('nq-task') && c.qx > c.mx + c.w * 0.4, `맨 앞 ${c.no} "${c.t}" · 오른쪽 ${gk}`);
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(400);   // 본관으로 좁혀 보기
    const cM = await card(page), m = cM.chips.find(x => x.id === 'main'), a2 = cM.chips.find(x => x.id === 'annex');
    rec('본관으로 좁히면 본관 객실만 · 보고 있는 동 숫자 = 카드 건수 · 다른 동(신관)에 급한 일 있으면 빨간 "급함" 표시', rowsOf(cM).every(x => x.startsWith('본관')) && m.on && m.n === total(cM) && a2.hot && !m.hot, `본관 ${m.n}(카드 ${total(cM)}) · 신관 ${a2.n} 급함 ${a2.hot} · 줄 ${rowsOf(cM).slice(0, 4).join(' / ')}`);
    // 2) 신관을 누르면 → 다음 할 일·현황판·청소·재실·처리 대기 모두 신관
    await page.locator('.nx-bc [data-rb="annex"]').click(); await page.waitForTimeout(400);
    const ca = await card(page);
    const boardSel = await page.evaluate(() => [...document.querySelectorAll('[data-rb][aria-pressed="true"]')].map(e => e.textContent.trim().split(' ')[0]));
    const strip = await page.locator('.hs-t').textContent().catch(() => '');
    rec('신관 누르면: 신관 객실만 + 위치 없는 업무 · 현황판 동 선택·호텔 한 줄도 신관', rowsOf(ca).length && rowsOf(ca).every(x => x.startsWith('신관')) && boardSel.every(x => x === '신관') && /^신관 지금/.test(strip),
      `줄 ${rowsOf(ca).slice(0, 6).join(' / ')} · 눌린 단추 ${boardSel.join(',')} · 한 줄 "${strip.slice(0, 20)}"`);
    // 오른쪽 "확인"으로 바로 처리
    const ackBtn = page.locator('.nq-ack li .btn.sm').first(); const had = await ackBtn.count();
    if (had) { await ackBtn.click(); await page.waitForTimeout(500); }
    const s = await cur(page, ackR), c2 = await card(page);
    rec('오른쪽 "확인" 단추로 바로 처리: 저장 · 목록에서 빠짐', had === 1 && !!(s && s.foAck) && !c2.groups.some(g => g.k === 'nq-ack'), `단추 ${had} · 저장 ${!!(s && s.foAck)}`);
    await go(page, 'svc');
    const svcSel = await page.evaluate(() => [...document.querySelectorAll('[data-svcb][aria-pressed="true"]')].map(e => e.textContent.trim().split(' ')[0]));
    await go(page, 'work');
    const wk = async () => page.evaluate(() => ({ titles: [...document.querySelectorAll('.lane .task .t')].map(e => e.textContent), chips: [...document.querySelectorAll('.hubb [data-rb]')].map(e => e.dataset.rb + (e.getAttribute('aria-pressed') === 'true' ? '*' : '')),
      route: (() => { const r = document.querySelector('.lane .task .route'); return r ? { tags: [...r.querySelectorAll('.dct')].map(e => [...e.classList].find(x => /^dc-/.test(x))), svg: r.querySelectorAll('svg').length, bg: getComputedStyle(r.querySelector('.dct')).backgroundColor, txt: r.textContent } : null; })() }));
    const wA = await wk();
    await page.evaluate(() => document.querySelectorAll('details.hubmore').forEach(d => { d.open = true; }));   // 2026-12-17 흐름 명확화 9: 동 칩은 [더 거르기] 안
    await page.locator('.hubb [data-rb="main"]').click(); await page.waitForTimeout(300); const wM = await wk();
    const has = (w, x) => w.titles.some(y => y.includes(x));
    rec('청소·재실·처리 대기도 같은 동: 신관이면 신관 업무만(위치 없는 업무는 양쪽) · 프론트는 전체 단추도 있음', svcSel.join() === '신관' && wA.chips.join() === 'all,main,annex*' && has(wA, '택시') && !has(wA, '소음') && has(wA, '우산') && has(wM, '소음') && !has(wM, '택시') && has(wM, '우산'),
      `청소·재실 ${svcSel} · 처리 대기 단추 ${wA.chips} · 신관 ${wA.titles.length}건 · 본관 ${wM.titles.length}건`);
    rec('업무 카드: 보낸 부서 → 받는 부서 = 부서 색 + 그림', wM.route && wM.route.tags.join('>') === 'dc-HK>dc-FO' && wM.route.svg === 2 && wM.route.bg !== 'rgba(0, 0, 0, 0)' && /키핑 → 프론트/.test(wM.route.txt), JSON.stringify(wM.route));
    // 3) 처리 대기 카드가 많으면: 중요한 순 6장 + 남은 N건 보기
    await page.evaluate(async ([a]) => {
      window.__guardRole = 'HK';
      try {
        for (let i = 1; i <= 8; i++) await OPS.Core.createTask({ kind: 'issue', title: '일반 문의 ' + i, room: a.split('-')[1], building: a.split('-')[0], roomId: a, toDept: 'FO', priority: '일반' }, { name: 'qa', uid: '', role: 'HK' });
        await OPS.Core.createTask({ kind: 'issue', title: '나중에 온 주의 건', room: a.split('-')[1], building: a.split('-')[0], roomId: a, toDept: 'FO', priority: '주의' }, { name: 'qa', uid: '', role: 'HK' });
      } finally { window.__guardRole = ''; }
    }, [rA]);
    await page.waitForTimeout(500);
    const lane = () => page.evaluate(() => { const l = document.querySelector('.lane.l-new'); return { n: +l.querySelector('h2 .c').textContent, cards: [...l.querySelectorAll('.task .t')].map(e => e.textContent), btn: (l.querySelector('.lane-more') || {}).textContent || '' }; });
    const l1 = await lane();
    if (l1.btn) { await page.locator('.lane.l-new .lane-more').click(); await page.waitForTimeout(300); }
    const l2 = await lane();
    rec('처리 대기 카드 많으면: 중요한 순 6장(긴급 → 주의 → 오래된 일반) + "남은 N건 보기"로 전부', l1.cards.length === 6 && /긴급/.test(l1.cards[0]) && /주의/.test(l1.cards[1]) && l1.btn === `남은 ${l1.n - 6}건 보기` && l2.cards.length === l1.n,
      `${l1.n}건 중 ${l1.cards.length}장 · 앞 2장 ${l1.cards.slice(0, 2).map(x => x.slice(0, 14)).join(' / ')} · "${l1.btn}" → ${l2.cards.length}장`);
    // 4) 운영 요약만 두 동을 한 번에(처음 전체), 부서 화면 선택은 그대로
    await go(page, 'board'); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('[data-tab="ctl"]').click()); await page.waitForTimeout(500);
    const ctl = await page.evaluate(() => ({ all: !!document.querySelector('[data-ctlrb="all"][aria-pressed="true"]'), blds: document.querySelectorAll('.ctl-b').length, rbAll: document.querySelectorAll('[data-rb="all"]').length }));
    rec('운영 요약: 처음부터 두 동 전체(본관·신관 객실 단면 둘 다)', ctl.all && ctl.blds === 2, JSON.stringify(ctl));
    rec('오류 없음(프론트)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '없음');
    // 5) 새로고침해도 고른 동 기억(이 기기)
    await page.evaluate(() => document.querySelector('.nx-bc [data-rb="annex"]') ? 0 : 0);
    await go(page, 'board');
    await page.locator('.nx-bc [data-rb="annex"]').click().catch(() => {}); await page.waitForTimeout(300);
    await page.reload(); await page.waitForTimeout(800);
    const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    const cr = await card(page);
    rec('새로고침해도 고른 동(신관) 그대로', cr && cr.chips.find(x => x.id === 'annex').on, cr ? cr.chips.map(x => x.id + (x.on ? '*' : '')).join(',') : '카드 없음');
    await ctx.close();
  }
  // 6) 퇴실 시간 지난 방이 많을 때: 오른쪽 묶음 3줄 + "남은 N건 보기"로 전부 펼쳐 바로 처리
  {
    const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T11:40:00+09:00' });
    const g0 = (await card(page)).groups.find(g => g.k === 'nq-pre');
    await page.locator('.nq-pre [data-nqall]').click(); await page.waitForTimeout(300);
    const g1 = (await card(page)).groups.find(g => g.k === 'nq-pre');
    const btn = await page.locator('.nq-pre [data-nqall]').textContent();
    rec('오른쪽 묶음: 3줄 + "남은 N건 보기" → 전부 펼침(각 줄 단추)', g0 && g0.rows.length === 3 && g1.rows.length === g1.n && /접기/.test(btn), `${g0 && g0.n}건 · 처음 ${g0 && g0.rows.length}줄 → ${g1 && g1.rows.length}줄 · "${btn}"`);
    await ctx.close();
  }
  // 7) 키핑: 동 단추(전체 없음) · 오른쪽 "시작"으로 바로 시작
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    const outs = (await ids(page, '퇴실·입실')).filter(i => i.startsWith('main-')).slice(0, 3);
    await page.evaluate(async ([T, L]) => { for (const id of L) await OPS.Svc.checkout(T, id, null, { name: 'qa', uid: '', role: 'FO' }, { no: id.split('-')[1], b: id.split('-')[0] }); }, [T, outs]);
    await page.waitForTimeout(500);
    const c = await card(page), g = c.groups.find(x => x.k === 'nq-hk');
    const nm = await page.locator('.nq-hk li .nq-no').first().textContent();
    await page.locator('.nq-hk li .btn.sm').first().click(); await page.waitForTimeout(500);
    const id = outs.find(x => nm.endsWith(x.split('-')[1])); const s = await cur(page, id);
    rec('키핑: 본관/신관 단추(전체 없음) · 오른쪽 이어서 할 청소 · 작은 "시작"으로 바로 시작', c.chips.map(x => x.id).join() === 'main,annex' && g && g.n === 2 && !!(s && s.start), `단추 ${c.chips.map(x => x.id).join()} · 오른쪽 ${g && g.n}건 · ${nm} 시작 ${!!(s && s.start)}`);
    rec('오류 없음(키핑)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '없음');
    await ctx.close();
  }
  // 8) 관리자는 전체 단추 그대로(두 동 한 번에)
  {
    const { ctx, page } = await open(b, { role: 'mg', time: '2026-12-02T10:00:00+09:00' });
    await go(page, 'work');
    const ch = await page.evaluate(() => [...document.querySelectorAll('.hubb [data-rb]')].map(e => e.dataset.rb));
    rec('관리자 처리 대기: 전체/본관/신관(전체 있음)', ch.join() === 'all,main,annex', ch.join());
    await ctx.close();
  }
  // 9) 휴대폰: 이어서 할 일은 접힌 채 아래로, 넘침 없음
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
