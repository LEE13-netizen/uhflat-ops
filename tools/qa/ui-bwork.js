// 2026-12-03 근무 건물 고정: 근무 시작 때 본관/신관을 고르고, 부서장급이 아니면 그 건물 화면만(바꾸는 단추 없음).
// 2026-12-07 대표 결정(Ops 전달): ① 프론트는 근무 동을 나누지 않는다 — 직급과 상관없이 근무 시작 때 동을 묻지 않고, 두 동 전체("전체")로 시작한다.
//            ② 키핑은 본관 · 신관 가운데 하나를 골라야만 목록이 나온다(룸메이드 · 책임 매니저 · 부서장). 고르기 전에는 "근무 동을 골라 주세요"만.
//            ③ 하우스맨(직함)도 한 동(2026-12-12 결정 200 = 가 — 예전 "두 동 전체" 예외 없앰). ④ 설정의 지정 목록(bothB)은 "프론트 야간 파트" 표시로만 쓴다(키핑을 넣어도 한 동만).
//            시험: 로그인 없는 시험 모드는 모두 부서장처럼 보이므로 staffTest=1 로 일반 직원을, staffTestHead=1 로 키핑 부서장을, staffTestTitle 로 직함을 흉내 낸다
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const URL = 'http://127.0.0.1:8765/local.html', TIME = '2026-12-02T10:00:00+09:00';
const pickRole = async (page, name) => { const k = page.locator('#lock button:visible', { hasText: name }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(700); } };
// 2026-12-07 인수인계 정리: [근무 끝] → 인수인계 창 → [인수인계하고 근무 끝](남은 일이 있으면 이유 필수)
const hvEnd = async pg => { if (await pg.locator('#dlg[open] #hvForm').count()) { if (await pg.locator('#hvWhy').count()) await pg.fill('#hvWhy', '시험: 다음 근무에서 이어서'); await pg.click('#hvForm button[type=submit]'); await pg.waitForTimeout(600); } };
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? { text: d.textContent.replace(/\s+/g, ' '), start: [...d.querySelectorAll('[data-dutyb]')].map(e => e.dataset.dutyb + ':' + e.textContent.trim()), one: d.querySelectorAll('[data-duty="start"]:not([data-dutyb])').length, workb: [...d.querySelectorAll('[data-workb]')].map(e => e.dataset.workb) } : null; });
const ui = page => page.evaluate(() => ({ chips: document.querySelectorAll('[data-rb],[data-svcb],[data-pb]').length, bw: [...document.querySelectorAll('.bwork')].map(e => e.textContent.trim()),
  rows: [...document.querySelectorAll('.nextc .nx-no, .nextc .nq-no')].map(e => e.textContent.trim()).filter(x => /^(본관|신관)/.test(x)), bar: !!document.querySelector('.dutycell[data-ds="off"]'), barHide: !!document.querySelector('[data-duty="hide"]'), barB: [...document.querySelectorAll('.dutycell [data-dutyb]')].map(e => e.dataset.dutyb),
  barAny: document.querySelectorAll('.dutycell button').length, barOne: document.querySelectorAll('.dutycell [data-duty="start"]:not([data-dutyb])').length, gate: !!document.querySelector('.bgate'), gateB: [...document.querySelectorAll('.bgate [data-dutyb]')].map(e => e.dataset.dutyb), gateW: [...document.querySelectorAll('.bgate [data-workb]')].map(e => e.dataset.workb),
  rt: [...new Set([...document.querySelectorAll('.rt[data-room]')].map(e => e.dataset.room.split('-')[0]))].sort().join(','), rb: [...new Set([...document.querySelectorAll('[data-rb][aria-pressed="true"]')].map(e => e.dataset.rb))].join(','),
  list: document.querySelectorAll('.rt[data-room], .nextc, .svcrow, [data-svcrow], .list .row').length }));
const duty = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}'); return Object.values(o).sort((a, b) => a.at - b.at).map(e => e.type + ':' + (e.b || '')); });
const both = rows => rows.some(x => x.startsWith('본관')) && rows.some(x => x.startsWith('신관'));
async function setup(b, staff, role = 'fo', title = '') {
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
  await r.page.evaluate(([s, RU, ME, TT]) => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:' + RU, ME); if (RU === 'HK') localStorage.setItem('opsFrameUi:hkMe', ME); if (s === 'head') localStorage.setItem('opsFrameUi:staffTestHead', '1'); else if (s) localStorage.setItem('opsFrameUi:staffTest', '1'); if (TT) localStorage.setItem('opsFrameUi:staffTestTitle', TT); }, [staff, RU, ME, title]);
  // 시험 준비 중(옛 화면)에 창이 먼저 떠서 "이번 근무에 물어봄"이 남는 것을 지우고 새로 연다
  await r.ctx.addInitScript(RU => { if (!sessionStorage.getItem('qaAskReset')) { sessionStorage.setItem('qaAskReset', '1'); localStorage.removeItem('opsFrameUi:dutyAsk:' + RU); } }, RU);   // 탭마다 처음 한 번만
  await r.page.reload(); await r.page.waitForTimeout(900); await pickRole(r.page, NAME); await r.page.waitForTimeout(600);
  r.NAME = NAME; return r;
}
const awayOf = u => u.bw.filter(x => /보는 중/.test(x));
const alertOf = page => page.evaluate(() => { const a = document.getElementById('alert'); return a && a.style.display !== 'none' ? a.textContent : ''; });
(async () => {
  const b = await chromium.launch();
  { // 프론트 일반 직원(2026-12-07~): 근무 동을 묻지 않는다 · 두 동 전체로 시작 · 동 단추로 좁혀 볼 수는 있다
    const { ctx, page, log, rooms } = await setup(b, true);
    const d0 = await dlg(page);
    rec('프론트 직원 · 근무 시작 창: "근무 시작" 단추 하나 · 본관/신관 단추 없음', d0 && d0.one === 1 && !d0.start.length, d0 ? `근무 시작 ${d0.one} · 동 단추 ${d0.start.length}` : '창 없음');
    const u0 = await ui(page);
    rec('프론트 직원 · 시작 전: 화면이 막히지 않음(안내 카드 없음) · 근무 칸에 동 단추 없음 · 늘 보임(닫기 없음, 결정 542) · 보는 동 = 전체', !u0.gate && u0.bar && !u0.barHide && !u0.barB.length && u0.barOne === 1 && u0.rb === 'all' && !u0.bw.length, `안내 ${u0.gate} · 줄 ${u0.bar} 닫기 ${u0.barHide} · 동 단추 ${u0.barB.length} · 보는 동 ${u0.rb}`);
    await page.locator('#dlg [data-duty="start"]').click(); await page.waitForTimeout(700);
    const u1 = await ui(page), d1 = await duty(page);
    rec('근무 시작 → 창 닫힘 · 근무 기록에 동 없음 · 다음 할 일에 본관 · 신관 모두 · 줄마다 동 이름 · 다른 동 알림 없음',
      !(await dlg(page)) && d1.join(',') === 'start:' && both(u1.rows) && u1.chips > 0 && !u1.bw.length && !u1.bar && u1.rb === 'all',
      `기록 ${d1.join(',')} · 줄 ${u1.rows.slice(0, 4).join(' / ')} · 이름표 ${u1.bw.join(',') || '없음'} · 보는 동 ${u1.rb}`);
    const top = await alertOf(page);
    rec('맨 위 긴급 줄: 본관 긴급(소음 문의)이 보임(두 동 전체 기준)', /소음 문의/.test(top), `긴급 줄 "${top}"`);
    // 본관으로 좁혀 보기
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(500);
    const u2 = await ui(page);
    rec('본관 단추 → 본관만 · "보는 중" 알림 없음(근무 동이 없으므로) · 근무 기록은 그대로', u2.rows.length > 0 && u2.rows.every(x => x.startsWith('본관')) && !u2.bw.length && (await duty(page)).join(',') === 'start:', `줄 ${u2.rows.slice(0, 3).join(' / ')} · 이름표 ${u2.bw.join(',') || '없음'}`);
    // 다른 부서에서 온 것 · 긴급 줄: 본관만 보고 있어도 두 동 것 모두
    await page.evaluate(async () => { window.__guardRole = 'HK'; try { const a = { name: '키핑A', uid: '', role: 'HK' };
      await OPS.Core.createTask({ kind: 'request', title: '신관 수건 문의', room: '', building: 'annex', toDept: 'FO', priority: '일반' }, a); } finally { window.__guardRole = ''; } });
    await page.waitForTimeout(600);
    await page.evaluate(() => { const c = document.querySelector('[data-obfold="in"][aria-expanded="false"]'); if (c) c.click(); });   // 결정 473: 띠 칩을 눌러 펼침
    const inMain = await page.locator('.inbar .inb').allTextContents(), top2 = await alertOf(page);
    rec('다른 부서에서 온 줄 · 맨 위 긴급 줄: 본관만 보고 있어도 신관 업무가 빠지지 않음', inMain.some(x => /신관 (택시|수건)/.test(x)) && /소음 문의/.test(top2), `줄 ${inMain.join(' | ') || '없음'} · 긴급 줄 "${top2}"`);
    // 전체로 돌아가기 · 본관에만 있는 호수 검색
    await go(page, 'board'); await page.locator('[data-rb="all"]').filter({ visible: true }).first().click(); await page.waitForTimeout(400);
    const u2b = await ui(page);
    await page.fill('#rq', rooms.mOnly); await page.waitForTimeout(400);
    const sr = await page.evaluate(no => ({ away: (document.querySelector('.bawayl') || {}).textContent || '', hit: [...document.querySelectorAll('.rt[data-room]')].filter(e => e.offsetParent && e.dataset.room.endsWith('-' + no)).map(e => e.dataset.room).join(',') }), rooms.mOnly);
    await page.fill('#rq', ''); await page.waitForTimeout(300);
    rec('현황판 "전체": 본관 · 신관 객실이 함께 · 본관에만 있는 호수 검색도 바로 나옴', u2b.rb === 'all' && u2b.rt === 'annex,main' && !sr.away && /^main-/.test(sr.hit), `보는 동 ${u2b.rb} · 객실 동 ${u2b.rt} · 검색 ${rooms.mOnly} → ${sr.hit || '없음'}`);
    const tabs = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); tabs[t] = (x.chips > 0 ? '단추' : '없음') + '/' + (x.gate ? '막힘' : '열림') + '/' + (x.bw.length ? '이름표' : '없음'); }
    rec('현황판·청소·재실·처리 대기: 동 단추가 있고 막히지 않음 · 근무 동 이름표 없음', Object.values(tabs).every(v => v === '단추/열림/없음'), JSON.stringify(tabs));
    // 다시 읽기(같은 탭) → 창 안 뜸
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '프론트'); await page.waitForTimeout(600);
    const u3r = await ui(page);
    rec('새로 고침(같은 로그인): 창 안 뜸 · 안내 카드 없음 · 동 단추 있음', !(await dlg(page)) && !u3r.gate && u3r.chips > 0, `창 ${!!(await dlg(page))} · 안내 ${u3r.gate} · 칩 ${u3r.chips}`);
    // 다시 로그인(새 탭) → 건물을 묻지 않는다
    const p2 = await ctx.newPage(); await p2.clock.install({ time: new Date(Date.parse(TIME) + 30 * 60000) });  /* 탭마다 시계가 따로 → 앞 탭(근무 시작)보다 뒤 시각 */ await p2.goto(URL + '#fo'); await p2.waitForTimeout(800); await pickRole(p2, '프론트'); await p2.waitForTimeout(700);
    const d2 = await dlg(p2), u3 = await ui(p2), d3 = await duty(p2);
    rec('다시 로그인(새 탭): 건물을 묻는 창 없음 · 전체로 시작 · 근무 기록은 그대로(시작 1건)', !d2 && u3.rb === 'all' && both(u3.rows) && d3.join(',') === 'start:', `창 ${d2 ? d2.text.slice(0, 40) : '없음'} · 보는 동 ${u3.rb} · 기록 ${d3.join(',')}`);
    // 근무 끝 → 근무 시작 줄(동 단추 없음)
    await go(p2, 'shift'); await p2.locator('#dutyCard [data-duty="end"]').first().click(); await p2.waitForTimeout(600); await hvEnd(p2); await go(p2, 'board');
    const u4 = await ui(p2), d4 = await duty(p2);
    rec('근무 끝 → 기록 끝 · 근무 시작 줄에 "근무 시작" 하나(동 단추 없음)', d4.join(',') === 'start:,end:' && u4.bar && !u4.barB.length && u4.barOne === 1, `기록 ${d4.join(',')} · 줄 ${u4.bar} · 동 단추 ${u4.barB.length}`);
    rec('콘솔 오류 없음', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 키핑 일반 직원: 동을 고르기 전에는 목록이 나오지 않는다 · 고른 뒤에는 그 동만(바꾸는 단추 없음)
    const { ctx, page, log, rooms } = await setup(b, true, 'hk');
    const d0 = await dlg(page);
    rec('키핑 직원 · 근무 시작 창: "본관 근무 시작" · "신관 근무 시작" 두 단추', d0 && d0.start.join(',') === 'main:본관 근무 시작,annex:신관 근무 시작' && !d0.one, d0 ? d0.start.join(' / ') : '창 없음');
    await page.locator('#dlg [data-dutyask="later"]').click(); await page.waitForTimeout(400);   // "나중에" — 고르지 않고 닫아도 목록은 나오지 않아야 한다
    const pre = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); pre[t] = (x.gate ? '안내' : '없음') + '/' + x.gateB.join('+') + '/목록 ' + x.list + '/칩 ' + x.chips + '/근무 칸 단추 ' + x.barAny; }
    rec('키핑 직원 · 고르기 전: 현황판·청소·재실·처리 대기 모두 "근무 동을 골라 주세요"만 · 목록 0 · 동 단추 0 · 근무 시작 단추를 근무 칸에 겹쳐 보이지 않음', Object.values(pre).every(v => v === '안내/main+annex/목록 0/칩 0/근무 칸 단추 0'), JSON.stringify(pre));
    // 고르기 전에는 긴급 줄 · 다른 부서에서 온 줄도 보이지 않는다(프론트가 키핑으로 보낸 본관 긴급 1건)
    await page.evaluate(async () => { window.__guardRole = 'FO'; try { await OPS.Core.createTask({ kind: 'request', title: '본관 긴급 수건', room: '', building: 'main', toDept: 'HK', priority: '긴급' }, { name: '프론트A', uid: '', role: 'FO' }); } finally { window.__guardRole = ''; } });
    await page.waitForTimeout(700);
    const preHot = { top: await alertOf(page), inbar: await page.locator('.inbar').count(), toast: await page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.trim() : ''; }) };
    rec('키핑 직원 · 고르기 전: 긴급 줄 · 다른 부서에서 온 줄 · 새 업무 알림도 없음', !preHot.top && preHot.inbar === 0 && !preHot.toast, JSON.stringify(preHot));
    await go(page, 'shift'); const sh = await page.evaluate(() => ({ gate: !!document.querySelector('.bgate'), card: !!document.querySelector('#dutyCard') }));
    rec('고르기 전에도 교대(근무 시작) 화면은 열림', !sh.gate && sh.card, JSON.stringify(sh));
    await go(page, 'board'); await page.locator('.bgate [data-dutyb="annex"]').click(); await page.waitForTimeout(700);
    const tabs = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); tabs[t] = x.chips + '/' + (x.bw[0] || '') + '/' + (x.gate ? '안내' : '열림'); }
    const postHot = { top: await alertOf(page), inbar: (await page.locator('.inbar .inb').allTextContents()).join(' | ') };
    rec('신관을 고른 뒤: 본관 긴급은 신관 근무자에게 보이지 않음(지금 규칙 그대로)', !/본관 긴급 수건/.test(postHot.top) && !/본관 긴급 수건/.test(postHot.inbar), JSON.stringify(postHot));
    rec('안내 카드의 "신관 근무 시작" → 근무 기록에 신관 · 현황판·청소·재실·처리 대기에 바꾸는 단추 0 · 모두 "신관 근무"', Object.values(tabs).every(v => v === '0/신관 근무/열림') && (await duty(page)).join(',') === 'start:annex', JSON.stringify(tabs) + ' · 기록 ' + (await duty(page)).join(','));
    await go(page, 'board'); const ub = await ui(page);
    await page.fill('#rq', rooms.mOnly); await page.waitForTimeout(400);
    const away = await page.evaluate(() => ({ away: (document.querySelector('.bawayl') || {}).textContent || '', pressed: (document.querySelector('.bwork') || {}).textContent || '' }));
    await page.fill('#rq', ''); await page.waitForTimeout(300);
    rec('키핑 직원(신관): 현황판에 신관 객실만 · 본관에만 있는 호수 검색 → 신관 그대로 + "본관에 있습니다" 알림', ub.rt === 'annex' && /본관에 있습니다/.test(away.away) && /신관/.test(away.pressed) && !/보는 중/.test(away.pressed), `객실 동 ${ub.rt} · 검색 ${rooms.mOnly} → "${away.away.trim()}" · ${away.pressed}`);
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    const u2 = await ui(page);
    rec('키핑 직원: 새로 고침 → 창 안 뜸 · 신관 그대로 · 단추 없음', !(await dlg(page)) && u2.bw.includes('신관 근무') && u2.chips === 0 && !u2.gate, `창 ${!!(await dlg(page))} · ${u2.bw.join(',')} · 칩 ${u2.chips}`);
    // 설정의 지정 목록(bothB)에 키핑 직원이 들어 있어도(예전 값) 한 동만
    await page.evaluate(async () => { localStorage.setItem('opsFrameUi:staffTestUid', '김키핑'); window.__guardRole = 'MG'; try { const S = OPS.Store, C = OPS.COL.settings; const cur = await S.get(C, 'main').catch(() => null); if (cur) await S.update(C, 'main', { bothB: ['test:김키핑'], updatedAt: Date.now() }); else await S.set(C, 'main', { bothB: ['test:김키핑'], updatedAt: Date.now() }); } finally { window.__guardRole = ''; } });
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(600);
    await go(page, 'board'); const u3 = await ui(page);
    const saved = await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).join(','); });
    rec('예전 지정 목록(bothB)에 키핑 직원이 있어도 한 동만(동 단추 0 · 신관 객실만)', saved === 'test:김키핑' && u3.chips === 0 && u3.rt === 'annex' && u3.bw.includes('신관 근무'), `목록 ${saved} · 칩 ${u3.chips} · 객실 동 ${u3.rt}`);
    // 근무 끝 → 다시 안내 카드
    await go(page, 'shift'); await page.locator('#dutyCard [data-duty="end"]').first().click(); await page.waitForTimeout(600); await hvEnd(page); await go(page, 'board');
    const u4 = await ui(page);
    rec('근무 끝 → 다시 "근무 동을 골라 주세요"(목록 0)', u4.gate && u4.list === 0 && u4.gateB.join(',') === 'main,annex', `안내 ${u4.gate} · 목록 ${u4.list}`);
    rec('콘솔 오류 없음(키핑)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 키핑 부서장(팀장)도 한 동만 고른다
    const { ctx, page, log } = await setup(b, 'head', 'hk');
    const d0 = await dlg(page);
    await page.locator('#dlg [data-dutyask="later"]').click(); await page.waitForTimeout(400);
    await go(page, 'board'); const u0 = await ui(page);
    rec('키핑 부서장 · 고르기 전: 근무 시작 창에 두 동 단추 · 현황판은 "근무 동을 골라 주세요"만(목록 0 · 동 단추 0)', d0 && d0.start.length === 2 && u0.gate && u0.list === 0 && u0.chips === 0, `창 단추 ${d0 ? d0.start.length : '-'} · 안내 ${u0.gate} · 목록 ${u0.list} · 칩 ${u0.chips}`);
    await page.locator('.bgate [data-dutyb="main"]').click(); await page.waitForTimeout(700);
    const tabs = {};
    for (const t of ['board', 'svc', 'work']) { await go(page, t); const x = await ui(page); tabs[t] = x.chips + '/' + (x.bw[0] || '') + '/' + (x.gate ? '안내' : '열림'); }
    await go(page, 'board'); const u1 = await ui(page);
    rec('키핑 부서장 · 본관 근무 시작 → 본관만(바꾸는 단추 0 · "본관 근무") · 현황판에 본관 객실만', Object.values(tabs).every(v => v === '0/본관 근무/열림') && u1.rt === 'main' && (await duty(page)).join(',') === 'start:main', JSON.stringify(tabs) + ' · 객실 동 ' + u1.rt);
    // 운영 요약(부서장 보기 전환)도 고른 동만
    await go(page, 'board'); const sw = await page.locator('.viewsw [data-tab="ctl"]').count();
    if (sw) { await page.locator('.viewsw [data-tab="ctl"]').click(); await page.waitForTimeout(500); }
    const c1 = await page.evaluate(() => ({ chips: document.querySelectorAll('[data-ctlrb]').length, bw: (document.querySelector('.ctl-h .bwork') || {}).textContent || '', h: !!document.querySelector('.ctl-h') }));
    rec('키핑 부서장 · 운영 요약: 동 고르기 단추 없음 · "본관 근무"(본관만)', sw === 1 && c1.h && c1.chips === 0 && /본관 근무/.test(c1.bw), `전환 단추 ${sw} · ${JSON.stringify(c1)}`);
    rec('콘솔 오류 없음(키핑 부서장)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 하우스맨(직함): 2026-12-12 대표 결정 200 = 가("키핑관련부서느 전체 한동만 관리") — 다른 키핑처럼 동을 고르고 그 동만(두 동 예외 없앰)
    const { ctx, page, log } = await setup(b, true, 'hk', '하우스맨');
    const d0 = await dlg(page);
    await page.locator('#dlg [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(700);
    await go(page, 'board'); const u0 = await ui(page);
    const hasAll = await page.locator('[data-rb="all"]').filter({ visible: true }).count();
    const u1 = await ui(page);
    rec('하우스맨(결정 200): 근무 시작 = 본관 · 신관 두 단추 · 본관 고르면 현황판에 본관 객실만 · "전체" 단추 없음 · 근무 기록에 동 main', d0 && d0.start.length === 2 && hasAll === 0 && u1.rt === 'main' && (await duty(page)).join(',') === 'start:main', `창 ${d0 ? d0.one + '/' + d0.start.length : '-'} · 전체 단추 ${hasAll} · 객실 동 ${u1.rt} · 보는 동 ${u1.rb} · 근무 ${(await duty(page)).join(',')}`);
    rec('콘솔 오류 없음(하우스맨)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 프론트 부서장급(시험 모드 기본): 일반 직원과 같다 — 동을 묻지 않고 전체로 시작, 동 단추로 좁혀 본다
    const { ctx, page } = await setup(b, false);
    const d0 = await dlg(page);
    await page.locator('#dlg [data-duty="start"]').click(); await page.waitForTimeout(700);
    const u1 = await ui(page);
    await page.locator('.nx-bc [data-rb="main"]').click(); await page.waitForTimeout(400);
    const u2 = await ui(page);
    rec('프론트 부서장: 근무 시작 단추 하나 · 전체로 시작(본관 · 신관 줄 모두) · 본관 눌러 좁혀 보기 · 알림 없음', d0 && d0.one === 1 && !d0.start.length && u1.chips > 0 && !u1.bw.length && both(u1.rows) && u2.rows.every(x => x.startsWith('본관')) && !u2.bw.length,
      `칩 ${u1.chips} · 줄 ${u1.rows.slice(0, 3).join(' / ')} → 본관 줄 ${u2.rows.slice(0, 2).join(' / ')} · 알림 ${u2.bw.length}`);
    await ctx.close();
  }
  { // 설정 "프론트 야간 파트" 카드: 프론트 직원만 나오고, 켜면 지정 목록(bothB)에 들어간다
    const { ctx, page, log } = await setup(b, true);
    await page.evaluate(async () => { window.__guardRole = 'MG'; try { await OPS.Store.add(OPS.COL.staff, { name: '박프론트', dept: 'FO', active: true, propertyId: 'p1', createdAt: Date.now() }); await OPS.Store.add(OPS.COL.staff, { name: '김키핑', dept: 'HK', active: true, propertyId: 'p1', createdAt: Date.now() }); } finally { window.__guardRole = ''; } });
    const mg = await ctx.newPage(); await mg.clock.install({ time: new Date(TIME) }); await mg.goto(URL + '#mg'); await mg.waitForTimeout(800); await pickRole(mg, '관리자'); await mg.waitForTimeout(500);
    await go(mg, 'settings');
    const card = await mg.evaluate(() => { const c = document.querySelector('.bothc'); return c ? { h: c.querySelector('h2').textContent.trim(), L: [...c.querySelectorAll('[data-bothb]')].map(e => e.dataset.bothb + (e.checked ? '*' : '')) } : null; });
    await mg.locator('[data-bothb="test:박프론트"]').check(); await mg.waitForTimeout(700);
    const saved = await mg.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).join(','); });
    await mg.locator('[data-bothb="test:박프론트"]').uncheck(); await mg.waitForTimeout(700);
    const saved2 = await mg.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).join(','); });
    rec('설정 "프론트 야간 파트" 카드(관리자): 프론트 직원만 나옴(키핑 없음) · 켜면 저장 · 끄면 비움', card && /^프론트 야간 파트/.test(card.h) && card.L.join(',') === 'test:박프론트' && saved === 'test:박프론트' && saved2 === '',
      `카드 "${card && card.h}" ${card && card.L.join(',')} · 저장 ${saved} → ${saved2 || '비움'}`);
    rec('콘솔 오류 없음(지정 시험)', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
