// 2026-12-03 근무 건물 고정: 근무 시작 때 본관/신관을 고르고, 부서장급이 아니면 그 건물 화면만(바꾸는 단추 없음).
// 2026-12-06 대표 지시: 프론트 일반 직원은 근무 동을 고르고 시작하되 화면에서 본관/신관을 바꿔 볼 수 있다(인수 확인 · 새 업무 알림 · 긴급 알림은 근무 동 기준 그대로).
//            키핑 · 시설 일반 직원은 지금처럼 근무 동 화면만.
//            근무 중이면 근무 시작 창은 다시 안 뜨고, 다시 로그인(새 탭)하면 건물만 고른다. 근무 끝을 누르면 건물도 비운다.
//            시험: 로그인 없는 시험 모드는 모두 부서장처럼 보이므로 staffTest=1 로 일반 직원을 흉내 낸다
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const URL = 'http://127.0.0.1:8765/local.html', TIME = '2026-12-02T10:00:00+09:00';
const pickRole = async (page, name) => { const k = page.locator('#lock button:visible', { hasText: name }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(700); } };
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? { text: d.textContent.replace(/\s+/g, ' '), start: [...d.querySelectorAll('[data-dutyb]')].map(e => e.dataset.dutyb + ':' + e.textContent.trim()), workb: [...d.querySelectorAll('[data-workb]')].map(e => e.dataset.workb) } : null; });
const ui = page => page.evaluate(() => ({ chips: document.querySelectorAll('[data-rb],[data-svcb],[data-pb]').length, bw: [...document.querySelectorAll('.bwork')].map(e => e.textContent.trim()),
  rows: [...document.querySelectorAll('.nextc .nx-no, .nextc .nq-no')].map(e => e.textContent.trim()).filter(x => /^(본관|신관)/.test(x)), bar: !!document.querySelector('.dutybar'), barHide: !!document.querySelector('.dutybar [data-duty="hide"]'), barB: [...document.querySelectorAll('.dutybar [data-dutyb]')].map(e => e.dataset.dutyb) }));
const duty = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}'); return Object.values(o).sort((a, b) => a.at - b.at).map(e => e.type + ':' + (e.b || '')); });
async function setup(b, staff, role = 'fo') {
  const RU = role.toUpperCase(), NAME = role === 'hk' ? '키핑' : '프론트', ME = role === 'hk' ? '김키핑' : '박프론트';
  const r = await open(b, { role, time: TIME }); await r.page.waitForTimeout(400);
  // 본관·신관에 프론트로 온 업무 하나씩(다음 할 일·다른 부서 줄에 나올 것)
  r.rooms = await r.page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'], ids = Object.keys(d.rooms);
    const m = ids.find(i => i.startsWith('main-')), a = ids.find(i => i.startsWith('annex-'));
    const aNo = new Set(ids.filter(i => i.startsWith('annex-')).map(i => i.split('-')[1]));
    const mOnly = ids.filter(i => i.startsWith('main-')).map(i => i.split('-')[1]).find(n => ![...aNo].some(x => x.startsWith(n)));
    window.__guardRole = 'HK';
    try { const u = { name: '키핑A', uid: '', role: 'HK' };
      await OPS.Core.createTask({ kind: 'issue', title: '본관 소음 문의', room: m.split('-')[1], building: 'main', roomId: m, toDept: 'FO', priority: '긴급' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '신관 택시 요청', room: a.split('-')[1], building: 'annex', roomId: a, toDept: 'FO', priority: '일반' }, u);
    } finally { window.__guardRole = ''; }
    return { m, a, mOnly };
  });
  await r.page.evaluate(([s, RU, ME]) => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:' + RU, ME); if (RU === 'HK') localStorage.setItem('opsFrameUi:hkMe', ME); if (s) localStorage.setItem('opsFrameUi:staffTest', '1'); }, [staff, RU, ME]);
  // 시험 준비 중(옛 화면)에 창이 먼저 떠서 "이번 근무에 물어봄"이 남는 것을 지우고 새로 연다
  await r.ctx.addInitScript(RU => { if (!sessionStorage.getItem('qaAskReset')) { sessionStorage.setItem('qaAskReset', '1'); localStorage.removeItem('opsFrameUi:dutyAsk:' + RU); } }, RU);   // 탭마다 처음 한 번만
  await r.page.reload(); await r.page.waitForTimeout(900); await pickRole(r.page, NAME); await r.page.waitForTimeout(600);
  r.NAME = NAME; return r;
}
const awayOf = u => u.bw.filter(x => /보는 중/.test(x));
(async () => {
  const b = await chromium.launch();
  { // 프론트 일반 직원(2026-12-06~): 근무 동을 고르고 시작 · 화면에서 본관/신관을 바꿔 볼 수 있다
    const { ctx, page, log, rooms } = await setup(b, true);
    const d0 = await dlg(page);
    rec('근무 시작 창: "본관 근무 시작" · "신관 근무 시작" 두 단추', d0 && d0.start.length === 2 && d0.start.join(',') === 'main:본관 근무 시작,annex:신관 근무 시작', d0 ? d0.start.join(' / ') : '창 없음');
    const u0 = await ui(page);
    rec('프론트 직원 · 고르기 전: 근무 시작 줄은 닫기 없이 건물 단추(근무 동은 꼭 고른다) · "근무 건물 고르기 전" 이름표는 없음', u0.bar && !u0.barHide && u0.barB.join(',') === 'main,annex' && !u0.bw.length, `줄 ${u0.bar} 닫기 ${u0.barHide} · ${u0.barB.join(',')} · 이름표 ${u0.bw.join(',') || '없음'}`);
    await page.locator('#dlg [data-dutyb="annex"]').click(); await page.waitForTimeout(700);
    const u1 = await ui(page), d1 = await duty(page);
    rec('신관 근무 시작 → 창 닫힘 · 근무 기록에 신관 · 다음 할 일 신관만 · 동 고르기 단추 있음 · 다른 동 알림 없음',
      !(await dlg(page)) && d1.join(',') === 'start:annex' && u1.rows.length > 0 && u1.rows.every(x => x.startsWith('신관')) && u1.chips > 0 && !u1.bw.length && !u1.bar,
      `기록 ${d1.join(',')} · 줄 ${u1.rows.slice(0, 4).join(' / ')} · 이름표 ${u1.bw.join(',') || '없음'} · 칩 ${u1.chips} · 시작 줄 ${u1.bar}`);
    const top = await page.evaluate(() => { const a = document.getElementById('alert'); return a && a.style.display !== 'none' ? a.textContent : ''; });
    const strip = await page.locator('.hs-t').textContent().catch(() => '');
    rec('맨 위 긴급 줄·호텔 한 줄: 본관 긴급(소음 문의)은 신관 근무자에게 안 보임', !/본관 소음/.test(top) && /^신관 지금/.test(strip) && !/긴급 업무/.test(strip), `긴급 줄 "${top}" · 한 줄 "${strip}"`);
    // 본관으로 바꿔 보기
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(500);
    const u2 = await ui(page);
    rec('본관 단추 → 본관 화면 · "본관 보는 중 · 근무 동은 신관" 알림 · 근무 기록은 그대로', u2.rows.length > 0 && u2.rows.every(x => x.startsWith('본관')) && awayOf(u2).some(x => /본관 보는 중/.test(x) && /근무 동은 신관/.test(x)) && (await duty(page)).join(',') === 'start:annex', `줄 ${u2.rows.slice(0, 3).join(' / ')} · ${awayOf(u2)[0] || '알림 없음'}`);
    const tabs = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); tabs[t] = (x.chips > 0 ? '단추' : '없음') + '/' + (awayOf(x).length ? '알림' : '없음'); }
    rec('현황판·청소·재실·작업대: 동 고르기 단추가 있고, 본관을 보는 동안 어디서나 알림이 보임', Object.values(tabs).every(v => v === '단추/알림'), JSON.stringify(tabs));
    const top2 = await page.evaluate(() => { const a = document.getElementById('alert'); return a && a.style.display !== 'none' ? a.textContent : ''; });
    // 다른 부서에서 온 것 · 긴급 줄: 본관을 보고 있어도 근무 동(신관) 것만
    await page.evaluate(async () => { window.__guardRole = 'HK'; try { const a = { name: '키핑A', uid: '', role: 'HK' };
      await OPS.Core.createTask({ kind: 'request', title: '본관 수건 문의', room: '206', building: 'main', roomId: 'main-206', toDept: 'FO', priority: '일반' }, a); } finally { window.__guardRole = ''; } });
    await page.waitForTimeout(600);
    const inMain = await page.locator('.inbar .inb').allTextContents();
    rec('다른 부서에서 온 줄 · 맨 위 긴급 줄: 본관을 보고 있어도 근무 동(신관) 업무만', inMain.some(x => /신관 택시/.test(x)) && !inMain.some(x => /본관 (수건|소음)/.test(x)) && !/본관 소음/.test(top2), `줄 ${inMain.join(' | ') || '없음'} · 긴급 줄 "${top2}"`);
    // 알림의 "신관으로" → 근무 동으로 돌아감
    await page.locator('.bwork.away [data-rbback]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    await go(page, 'board'); const u2b = await ui(page);
    const pressed = await page.evaluate(() => [...document.querySelectorAll('[data-rb][aria-pressed="true"]')].map(e => e.dataset.rb).filter(x => x !== 'all')[0] || '');
    rec('알림의 "신관으로" → 근무 동(신관)으로 돌아가고 알림이 사라짐', pressed === 'annex' && !awayOf(u2b).length, `보는 동 ${pressed} · 알림 ${awayOf(u2b).length}`);
    // 다른 건물 객실 검색 → 그 동으로 넘어가 보여 준다(부서장과 같은 동작) + 알림
    await page.fill('#rq', rooms.mOnly); await page.waitForTimeout(400);
    const sr = await page.evaluate(() => ({ away: (document.querySelector('.bawayl') || {}).textContent || '', note: (document.querySelector('.bwork.away') || {}).textContent || '', rb: [...new Set([...document.querySelectorAll('.rt[data-room]')].map(e => e.dataset.room.split('-')[0]))].join(',') }));
    await page.fill('#rq', ''); await page.waitForTimeout(300);
    rec('본관에만 있는 호수 검색 → 본관으로 넘어가 보여 줌 + "본관 보는 중" 알림', !sr.away && sr.rb === 'main' && /본관 보는 중/.test(sr.note), `검색 ${rooms.mOnly} → 보는 동 ${sr.rb} · ${sr.note}`);
    await page.locator('.bwork.away [data-rbback]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
    // 다시 읽기(같은 탭) → 창 안 뜸 · 신관 그대로
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '프론트'); await page.waitForTimeout(600);
    const u3r = await ui(page);
    rec('새로 고침(같은 로그인): 창 안 뜸 · 신관 그대로 · 동 고르기 단추 있음', !(await dlg(page)) && u3r.rows.every(x => x.startsWith('신관')) && !awayOf(u3r).length && u3r.chips > 0, `창 ${!!(await dlg(page))} · 줄 ${u3r.rows.slice(0, 2).join(' / ')} · 칩 ${u3r.chips}`);
    // 다시 로그인(새 탭) → 근무 시작이 아니라 건물만
    const p2 = await ctx.newPage(); await p2.clock.install({ time: new Date(Date.parse(TIME) + 30 * 60000) });  /* 탭마다 시계가 따로 → 앞 탭(근무 시작)보다 뒤 시각 */ await p2.goto(URL + '#fo'); await p2.waitForTimeout(800); await pickRole(p2, '프론트'); await p2.waitForTimeout(700);
    const d2 = await dlg(p2);
    rec('다시 로그인: 근무 시작 없이 본관/신관만 고르기(근무 시작 때 신관 표시)', d2 && d2.workb.join(',') === 'main,annex' && !d2.start.length && /근무 중/.test(d2.text) && /신관 근무 \(근무 시작 때\)/.test(d2.text), d2 ? d2.text.slice(0, 90) : '창 없음');
    await p2.locator('#dlg [data-workb="main"]').click(); await p2.waitForTimeout(600);
    const u3 = await ui(p2), d3 = await duty(p2);
    rec('본관을 고르면 본관 화면으로 시작(알림 없음) · 근무 기록은 그대로(시작 1건)', u3.rows.length > 0 && u3.rows.every(x => x.startsWith('본관')) && !awayOf(u3).length && u3.chips > 0 && d3.join(',') === 'start:annex', `줄 ${u3.rows.slice(0, 3).join(' / ')} · 알림 ${awayOf(u3).length} · 기록 ${d3.join(',')}`);
    // 근무 끝 → 건물 비움 → 근무 시작 줄(건물 단추)
    await go(p2, 'shift'); await p2.locator('#dutyCard [data-duty="end"]').first().click(); await p2.waitForTimeout(600); await go(p2, 'board');
    const u4 = await ui(p2), d4 = await duty(p2);
    rec('근무 끝 → 기록 끝 · 건물 단추가 있는 근무 시작 줄(닫기 없음)', d4.join(',') === 'start:annex,end:' && u4.bar && !u4.barHide && u4.barB.length === 2, `기록 ${d4.join(',')} · 줄 ${u4.bar} · 닫기 ${u4.barHide}`);
    rec('콘솔 오류 없음', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 키핑 일반 직원: 지금처럼 근무 동 화면만(바꾸는 단추 없음)
    const { ctx, page, log, rooms } = await setup(b, true, 'hk');
    const u0 = await ui(page);
    rec('키핑 직원 · 고르기 전: 건물 바꾸는 단추 없음 · "근무 건물 고르기 전" · 근무 시작 줄은 닫기 없이 건물 단추', u0.chips === 0 && /근무 건물 고르기 전/.test(u0.bw.join(',')) && u0.bar && !u0.barHide && u0.barB.join(',') === 'main,annex', `칩 ${u0.chips} · ${u0.bw.join(',')} · 줄 ${u0.bar} 닫기 ${u0.barHide}`);
    await page.locator('#dlg [data-dutyb="annex"]').click(); await page.waitForTimeout(700);
    const tabs = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); tabs[t] = x.chips + '/' + (x.bw[0] || ''); }
    rec('키핑 직원(신관 근무): 현황판·청소·재실·작업대에 바꾸는 단추 0 · 모두 "신관 근무"', Object.values(tabs).every(v => v === '0/신관 근무') && (await duty(page)).join(',') === 'start:annex', JSON.stringify(tabs));
    await go(page, 'board'); await page.fill('#rq', rooms.mOnly); await page.waitForTimeout(400);
    const away = await page.evaluate(() => ({ away: (document.querySelector('.bawayl') || {}).textContent || '', pressed: (document.querySelector('.bwork') || {}).textContent || '' }));
    await page.fill('#rq', ''); await page.waitForTimeout(300);
    rec('키핑 직원: 본관에만 있는 호수 검색 → 신관 그대로 + "본관에 있습니다" 알림', /본관에 있습니다/.test(away.away) && /신관/.test(away.pressed) && !/보는 중/.test(away.pressed), `검색 ${rooms.mOnly} → "${away.away.trim()}" · ${away.pressed}`);
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    const u2 = await ui(page);
    rec('키핑 직원: 새로 고침 → 창 안 뜸 · 신관 그대로 · 단추 없음', !(await dlg(page)) && u2.bw.includes('신관 근무') && u2.chips === 0, `창 ${!!(await dlg(page))} · ${u2.bw.join(',')} · 칩 ${u2.chips}`);
    rec('콘솔 오류 없음(키핑)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 부서장급(시험 모드 기본): 근무 시작에서 건물을 고르지만 화면에서 바꿀 수 있다
    const { ctx, page } = await setup(b, false);
    const d0 = await dlg(page);
    await page.locator('#dlg [data-dutyb="annex"]').click(); await page.waitForTimeout(700);
    const u1 = await ui(page);
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(400);
    const u2 = await ui(page);
    rec('부서장: 근무 시작 건물 고르기 → 신관으로 시작 · 동 단추 있음 · 본관 눌러 이동 가능(다른 동 알림은 일반 직원에게만)', d0 && d0.start.length === 2 && u1.chips > 0 && !u1.bw.length && u1.rows.every(x => x.startsWith('신관')) && u2.rows.every(x => x.startsWith('본관')) && !u2.bw.length,
      `칩 ${u1.chips} · 신관 줄 ${u1.rows.slice(0, 2).join(' / ')} → 본관 줄 ${u2.rows.slice(0, 2).join(' / ')} · 알림 ${u2.bw.length}`);
    await ctx.close();
  }
  { // 야간매니저 등: SYSTEM OWNER(시험 모드 관리자)가 설정에서 "본관·신관 모두"를 켜면 그 직원(키핑 직원으로 시험)은 동을 바꿀 수 있다
    const { ctx, page, log } = await setup(b, true, 'hk');
    await page.locator('#dlg [data-dutyb="annex"]').click(); await page.waitForTimeout(700);   // 신관 근무 시작
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:staffTestUid', '김키핑'); });
    await page.evaluate(async () => { window.__guardRole = 'MG'; try { await OPS.Store.add(OPS.COL.staff, { name: '박프론트', dept: 'FO', active: true, propertyId: 'p1', createdAt: Date.now() }); await OPS.Store.add(OPS.COL.staff, { name: '김키핑', dept: 'HK', active: true, propertyId: 'p1', createdAt: Date.now() }); } finally { window.__guardRole = ''; } });
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    const u0 = await ui(page);
    const mg = await ctx.newPage(); await mg.clock.install({ time: new Date(TIME) }); await mg.goto(URL + '#mg'); await mg.waitForTimeout(800); await pickRole(mg, '관리자'); await mg.waitForTimeout(500);
    await go(mg, 'settings');
    const card = await mg.evaluate(() => { const c = document.querySelector('.bothc'); return c ? [...c.querySelectorAll('[data-bothb]')].map(e => e.dataset.bothb + (e.checked ? '*' : '')) : null; });
    await mg.locator('[data-bothb="test:김키핑"]').check(); await mg.waitForTimeout(700);
    const saved = await mg.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).join(','); });
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    await go(page, 'board'); const u1 = await ui(page);
    await page.locator('[data-rb="main"]').filter({ visible: true }).first().click(); await page.waitForTimeout(400);
    const now = await page.evaluate(() => [...new Set([...document.querySelectorAll('.rt[data-room]')].map(e => e.dataset.room.split('-')[0]))].join(','));
    rec('설정 "본관·신관 모두 보는 직원" 카드(관리자) → 켜면 저장 · 그 직원은 동 단추 생기고 본관으로 이동 가능', card && card.includes('test:박프론트') && card.includes('test:김키핑') && saved === 'test:김키핑' && u0.chips === 0 && u1.chips > 0 && !u1.bw.length && now === 'main',
      `카드 ${card && card.join(',')} · 저장 ${saved} · 전 칩 ${u0.chips} → 후 칩 ${u1.chips} · 보는 동 ${now}`);
    await mg.locator('[data-bothb="test:김키핑"]').uncheck(); await mg.waitForTimeout(700);
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    await go(page, 'board'); const u3 = await ui(page);
    rec('끄면 다시 근무 건물(신관)만 · 동 단추 없음', u3.chips === 0 && u3.bw.includes('신관 근무'), `칩 ${u3.chips} · ${u3.bw.join(',')}`);
    rec('콘솔 오류 없음(지정 시험)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
