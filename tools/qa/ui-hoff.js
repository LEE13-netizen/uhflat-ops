// 2026-12-04 인수인계 받기(예전 이름 "인수 확인") 본관/신관 따로(대표 승인안)
//   2026-12-07 인수인계 정리: 카드 이름 "넘어온 것" → 「인수인계 받기」, 단추 "○○ 인수 확인 (n건)" → [확인했습니다](동 · 건수는 카드 글에), 줄 "인수 확인" → "인수인계 받음"
//   본관 업무 = 본관 근무자, 신관 업무 = 신관 근무자, 위치 없는 업무 = 부서 공통(그 근무에 먼저 확인한 기록에 들어감)
//   야간 파트(본관·신관 모두 보는 직원) = 한 번에 두 동 확인 · 기록은 동별 / 부서장 = 고른 동을 "대신 확인" / 예전 기록(동 없음) = 부서 전체
// 2026-12-07 근무 동 규칙이 바뀜(대표 결정): 프론트 = 동을 나누지 않음(전 직급이 두 동 한 번에) · 키핑 = 한 동만(부서장도)
//   → 동별 인수 확인(①②)은 키핑 근무자로, "한 번에 두 동"(③)은 프론트 일반 직원으로, "대신 확인"(④)은 동이 고정되지 않은 계정(시험 기본 = SYSTEM OWNER급)으로 본다
// 준비: 주간(10:00)에 받는 부서로 업무 3건(본관 객실 · 신관 객실 · 위치 없음) → 야간(23:00, 근무 시작 22:00 뒤) 화면에서 "넘어온 것"
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const URL = 'http://127.0.0.1:8765/local.html', DAY = '2026-12-02T10:00:00+09:00', NIGHT = Date.parse('2026-12-02T23:00:00+09:00');
const pickRole = async (page, name) => { const k = page.locator('#lock button:visible', { hasText: name }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(700); } };
const card = page => page.evaluate(() => { const c = document.querySelector('#hvIn'); if (!c || !c.querySelector('[data-handoff]')) return null;
  const t = c.textContent, T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
  return { main: /본관 소음 문의/.test(t), annex: /신관 택시 요청/.test(t), common: /공통 비품 확인/.test(t), btn: T(c.querySelector('[data-handoff]')), h2: T(c.querySelector('h2')), n: T(c.querySelector('.hvoh')), where: T(c.querySelector('.sub.hint b')) }; });
const hos = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:handoffs') || '{}')).sort((a, b) => a.at - b.at)
  .map(h => `${h.b || '-'}:${(h.items || []).length}${(h.items || []).some(i => i.c) ? 'c' : ''}${h.proxy ? ':대신' : ''}`));
const holine = page => page.evaluate(() => [...document.querySelectorAll('.hol')].map(e => e.textContent.trim()).join(' | '));
async function setup(b, to = 'FO') {
  const r = await open(b, { role: 'fo', time: DAY }); await r.page.waitForTimeout(400);
  await r.page.evaluate(async to => {
    const from = to === 'FO' ? 'HK' : 'FO';
    const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'], ids = Object.keys(d.rooms);
    const m = ids.find(i => i.startsWith('main-')), a = ids.find(i => i.startsWith('annex-'));
    window.__guardRole = from;
    try { const u = { name: from === 'HK' ? '키핑A' : '프론A', uid: '', role: from };
      await OPS.Core.createTask({ kind: 'issue', title: '본관 소음 문의', room: m.split('-')[1], building: 'main', roomId: m, toDept: to, priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '신관 택시 요청', room: a.split('-')[1], building: 'annex', roomId: a, toDept: to, priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '공통 비품 확인', room: '', building: '', toDept: to, priority: '일반' }, u);
    } finally { window.__guardRole = ''; }
  }, to);
  return r;
}
// 야간 탭 열기: 시험 설정(staff = 일반 직원 흉내, uid = 야간 파트 지정용) 후 23:00 시계로
async function night(ctx, { staff, uid, plus = 0, role = 'fo', name }) {   // name: 다른 근무자(2026-12-18 결정 283 — 같은 사람은 다시 로그인해도 근무 동을 다시 고르지 않음)
  const R0 = role.toUpperCase(), me = name || (role === 'hk' ? '김키핑' : '박프론트');
  const p = await ctx.newPage(); await p.clock.install({ time: new Date(NIGHT + plus * 60000) });
  await p.addInitScript(([s, u, R0, me]) => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:' + R0, u || me);
    s ? localStorage.setItem('opsFrameUi:staffTest', '1') : localStorage.removeItem('opsFrameUi:staffTest');
    u ? localStorage.setItem('opsFrameUi:staffTestUid', u) : localStorage.removeItem('opsFrameUi:staffTestUid'); }, [staff, uid, R0, me]);
  const log = []; p.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); p.on('console', m => { if (m.type() === 'error') log.push('error: ' + m.text().slice(0, 200)); });
  await p.goto(URL + '#' + role); await p.waitForTimeout(800); await pickRole(p, role === 'hk' ? '키핑' : '프론트'); await p.waitForTimeout(600);
  p.__log = log; return p;
}
const startB = async (p, b) => { let x = p.locator(`#dlg[open] [data-dutyb="${b}"], #dlg[open] [data-workb="${b}"]`).first(); if (!(await x.count())) x = p.locator(`.bgate [data-dutyb="${b}"], .dutycell [data-dutyb="${b}"]`).first(); if (await x.count()) { await x.click(); await p.waitForTimeout(700); } };   // 근무 시작 창이 이미 한 번 뜬 기기(같은 기기의 다른 근무자)면 화면의 단추
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch();
  { // ① 키핑 본관 근무자 → ② 키핑 신관 근무자 → 기록(보관함)
    const { ctx, page } = await setup(b, 'HK'); await page.close();
    const p = await night(ctx, { staff: true, role: 'hk' }); await startB(p, 'main'); await closeDlg(p); await go(p, 'work');
    const c1 = await card(p);
    rec('본관 근무자: 인수인계 받기 = 본관 업무 + 위치 없는 공통 업무(신관 업무 없음) · "넘겨받은 일 2" · 본관 몫 · 단추 [확인했습니다]',
      c1 && c1.main && c1.common && !c1.annex && c1.btn === '확인했습니다' && /넘겨받은 일 2/.test(c1.n) && c1.where === '본관' && /^인수인계 받기 2/.test(c1.h2), JSON.stringify(c1));
    // 2026-12-07 키핑은 한 동만: 다른 동으로 바꿔 보는 칩이 없다(근무 동 고정)
    const sw1 = await p.locator('[data-rb="annex"]').filter({ visible: true }).count();
    rec('키핑 본관 근무자: 신관으로 바꿔 보는 칩이 없음(한 동만)', sw1 === 0, `신관 칩 ${sw1}`);
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(700);
    const h1 = await hos(p), c1b = await card(p), l1 = await holine(p);
    rec('누르면 본관 기록 1건(공통 포함 2건) · 받기 단추 사라짐 · "본관 인수인계 받음" 줄', h1.join(',') === 'main:2c' && !c1b && /본관 인수인계 받음/.test(l1) && !/대신/.test(l1), `기록 ${h1.join(',')} · 카드 ${!!c1b} · ${l1}`);
    const p2 = await night(ctx, { staff: true, uid: '', plus: 10, role: 'hk', name: '이키핑' }); await startB(p2, 'annex'); await closeDlg(p2); await go(p2, 'work');
    const c2 = await card(p2);
    rec('신관 근무자(그 뒤): 신관 업무만(본관 · 공통은 본관이 이미 받음) · "넘겨받은 일 1" · 신관 몫', c2 && c2.annex && !c2.main && !c2.common && /넘겨받은 일 1/.test(c2.n) && c2.where === '신관' && c2.btn === '확인했습니다', JSON.stringify(c2));
    await p2.locator('[data-handoff]').first().click(); await p2.waitForTimeout(700);
    const h2 = await hos(p2);
    rec('신관 기록이 따로 1건(본관 기록은 그대로)', h2.join(',') === 'main:2c,annex:1', h2.join(','));
    await go(p2, 'rooms'); await p2.locator('[data-ak="hand"]').first().click(); await p2.waitForTimeout(500);
    const arch = await p2.evaluate(() => [...document.querySelectorAll('.arow .at')].map(e => e.textContent.trim()).filter(x => /인수인계 받음/.test(x)).join(' | '));
    rec('보관함 인수인계: 동 이름이 붙은 두 줄', /본관 인수인계 받음 · 넘겨받은 일 2건/.test(arch) && /신관 인수인계 받음 · 넘겨받은 일 1건/.test(arch), arch);
    rec('콘솔 오류 없음(①②)', ![...p.__log, ...p2.__log].length, [...p.__log, ...p2.__log].slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ③ 프론트 일반 직원(동을 나누지 않음) — 한 번에 두 동, 기록은 동별
    const { ctx, page } = await setup(b);
    await page.close();
    const p = await night(ctx, { staff: true }); const ask = await p.locator('#dlg [data-dutyb], #dlg [data-workb]').count(); await p.locator('#dlg [data-dutystart], #dlg .dacts button').first().click().catch(() => {}); await p.waitForTimeout(600); await closeDlg(p); await go(p, 'work');
    rec('프론트 근무 시작: 동을 묻지 않음(본관 · 신관 단추 없음)', ask === 0, `동 단추 ${ask}`);
    const c = await card(p);
    rec('프론트 일반 직원: 두 동 + 공통 모두 · "넘겨받은 일 3" · 본관·신관 몫 · 단추 [확인했습니다]', c && c.main && c.annex && c.common && /넘겨받은 일 3/.test(c.n) && c.where === '본관·신관' && c.btn === '확인했습니다', JSON.stringify(c));
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(800);
    const h = await hos(p), l = await holine(p);
    rec('한 번 누름 → 동별 기록 2건(본관 = 본관 + 공통, 신관 = 신관) · 대신 확인 아님 · 두 줄 표시', h.join(',') === 'main:2c,annex:1' && !(await card(p)) && /본관 인수인계 받음/.test(l) && /신관 인수인계 받음/.test(l), `${h.join(',')} · ${l}`);
    rec('콘솔 오류 없음(③)', !p.__log.length, p.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ④ 동이 고정되지 않은 계정(시험 기본 = SYSTEM OWNER급이 키핑 화면을 봄) — 고른 동을 대신 확인 · ⑤ 예전 기록(동 없음) = 부서 전체
    const { ctx, page } = await setup(b, 'HK'); await page.close();
    const p = await night(ctx, { staff: false, role: 'hk' }); await closeDlg(p); await go(p, 'work');
    await p.evaluate(() => document.querySelectorAll('details.hubmore').forEach(d => { d.open = true; }));   // 2026-12-17 흐름 명확화 9: 동 칩은 [더 거르기] 안
    await p.locator('[data-rb="annex"]').first().click(); await p.waitForTimeout(500);
    const c = await card(p);
    rec('동이 고정되지 않은 계정: 신관을 고르면 신관 업무 + 공통 · "넘겨받은 일 2" · 신관 몫 · 대신 확인 안내', c && c.annex && c.common && !c.main && /넘겨받은 일 2/.test(c.n) && c.where === '신관' && await p.locator('.carryc', { hasText: '대신 확인' }).count() > 0, JSON.stringify(c));
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(700);
    const h = await hos(p), l = await holine(p);
    rec('대신 확인 기록(신관, 대신 표시) · 줄에 "(대신 확인)"', h.join(',') === 'annex:2c:대신' && /신관 인수인계 받음 .*\(대신 확인\)/.test(l), `${h.join(',')} · ${l}`);
    await p.locator('[data-rb="main"]').first().click(); await p.waitForTimeout(500);
    const c2 = await card(p);
    rec('본관으로 바꾸면 본관 업무는 아직 남음(공통은 이미 확인)', c2 && c2.main && !c2.common && !c2.annex, JSON.stringify(c2));
    // 예전 형식 기록(동 없음) — 배포 전 같은 근무에 남긴 것 → 부서 전체 확인으로 보고 카드 없음
    await p.evaluate(async () => { window.__guardRole = 'HK'; try { await OPS.Store.add('handoffs', { dept: 'HK', at: Date.now(), shiftStart: 0, by: '옛기록', uid: '', role: 'HK', items: [] }); } finally { window.__guardRole = ''; } });
    await p.waitForTimeout(600);
    const c3 = await card(p), l3 = await holine(p);
    rec('예전 기록(동 없음)이 있으면 부서 전체가 받은 것 → 받기 단추 없음 · "부서 전체 인수인계 받음" 줄', !c3 && /부서 전체 인수인계 받음/.test(l3), `카드 ${JSON.stringify(c3)} · ${l3}`);
    rec('콘솔 오류 없음(④⑤)', !p.__log.length, p.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
