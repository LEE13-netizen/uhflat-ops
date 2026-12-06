// 2026-12-04 인수 확인 본관/신관 따로(대표 승인안)
//   본관 업무 = 본관 근무자, 신관 업무 = 신관 근무자, 위치 없는 업무 = 부서 공통(그 근무에 먼저 확인한 기록에 들어감)
//   야간 파트(본관·신관 모두 보는 직원) = 한 번에 두 동 확인 · 기록은 동별 / 부서장 = 고른 동을 "대신 확인" / 예전 기록(동 없음) = 부서 전체
// 준비: 주간(10:00)에 프론트로 업무 3건(본관 객실 · 신관 객실 · 위치 없음) → 야간(23:00, 근무 시작 22:00 뒤) 화면에서 "넘어온 것"
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const URL = 'http://127.0.0.1:8765/local.html', DAY = '2026-12-02T10:00:00+09:00', NIGHT = Date.parse('2026-12-02T23:00:00+09:00');
const pickRole = async (page, name) => { const k = page.locator('#lock button:visible', { hasText: name }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(700); } };
const card = page => page.evaluate(() => { const c = [...document.querySelectorAll('.carryc')].find(x => /넘어온 것/.test((x.querySelector('h2') || {}).textContent || '')); if (!c) return null;
  const t = c.textContent; return { main: /본관 소음 문의/.test(t), annex: /신관 택시 요청/.test(t), common: /공통 비품 확인/.test(t), btn: ((c.querySelector('[data-handoff]') || {}).textContent || '').trim() }; });
const hos = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:handoffs') || '{}')).sort((a, b) => a.at - b.at)
  .map(h => `${h.b || '-'}:${(h.items || []).length}${(h.items || []).some(i => i.c) ? 'c' : ''}${h.proxy ? ':대신' : ''}`));
const holine = page => page.evaluate(() => [...document.querySelectorAll('.hol')].map(e => e.textContent.trim()).join(' | '));
async function setup(b) {
  const r = await open(b, { role: 'fo', time: DAY }); await r.page.waitForTimeout(400);
  await r.page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'], ids = Object.keys(d.rooms);
    const m = ids.find(i => i.startsWith('main-')), a = ids.find(i => i.startsWith('annex-'));
    window.__guardRole = 'HK';
    try { const u = { name: '키핑A', uid: '', role: 'HK' };
      await OPS.Core.createTask({ kind: 'issue', title: '본관 소음 문의', room: m.split('-')[1], building: 'main', roomId: m, toDept: 'FO', priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '신관 택시 요청', room: a.split('-')[1], building: 'annex', roomId: a, toDept: 'FO', priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '공통 비품 확인', room: '', building: '', toDept: 'FO', priority: '일반' }, u);
    } finally { window.__guardRole = ''; }
  });
  return r;
}
// 야간 탭 열기: 시험 설정(staff = 일반 직원 흉내, uid = 야간 파트 지정용) 후 23:00 시계로
async function night(ctx, { staff, uid, plus = 0 }) {
  const p = await ctx.newPage(); await p.clock.install({ time: new Date(NIGHT + plus * 60000) });
  await p.addInitScript(([s, u]) => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:FO', u || '박프론트');
    s ? localStorage.setItem('opsFrameUi:staffTest', '1') : localStorage.removeItem('opsFrameUi:staffTest');
    u ? localStorage.setItem('opsFrameUi:staffTestUid', u) : localStorage.removeItem('opsFrameUi:staffTestUid'); }, [staff, uid]);
  const log = []; p.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); p.on('console', m => { if (m.type() === 'error') log.push('error: ' + m.text().slice(0, 200)); });
  await p.goto(URL + '#fo'); await p.waitForTimeout(800); await pickRole(p, '프론트'); await p.waitForTimeout(600);
  p.__log = log; return p;
}
const startB = async (p, b) => { const x = p.locator(`#dlg [data-dutyb="${b}"], #dlg [data-workb="${b}"]`).first(); if (await x.count()) { await x.click(); await p.waitForTimeout(700); } };
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch();
  { // ① 본관 근무자 → ② 신관 근무자 → 기록(보관함)
    const { ctx, page } = await setup(b); await page.close();
    const p = await night(ctx, { staff: true }); await startB(p, 'main'); await go(p, 'work');
    const c1 = await card(p);
    rec('본관 근무자: 넘어온 것 = 본관 업무 + 위치 없는 공통 업무(신관 업무 없음) · 단추 "본관 인수 확인 (2건)"',
      c1 && c1.main && c1.common && !c1.annex && /본관 인수 확인 \(2건\)/.test(c1.btn), JSON.stringify(c1));
    // 2026-12-06 프론트 일반 직원은 신관으로 바꿔 볼 수 있다 — 그래도 인수 확인은 근무 동(본관) 몫이고 "대신 확인"이 아니다
    await p.locator('[data-rb="annex"]').filter({ visible: true }).first().click(); await p.waitForTimeout(500);
    const c1v = await card(p), note1 = await p.evaluate(() => (document.querySelector('.bwork.away') || {}).textContent || '');
    rec('본관 근무자가 신관을 보는 중에도: 넘어온 것 · 인수 확인 단추는 본관 몫 그대로', c1v && c1v.main && c1v.common && !c1v.annex && /본관 인수 확인 \(2건\)/.test(c1v.btn) && /신관 보는 중/.test(note1), JSON.stringify(c1v) + ' · ' + note1);
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(700);
    const h1 = await hos(p), c1b = await card(p), l1 = await holine(p);
    rec('누르면 본관 기록 1건(공통 포함 2건) · 카드 사라짐 · "본관 인수 확인" 줄', h1.join(',') === 'main:2c' && !c1b && /본관 인수 확인/.test(l1) && !/대신/.test(l1), `기록 ${h1.join(',')} · 카드 ${!!c1b} · ${l1}`);
    const p2 = await night(ctx, { staff: true, uid: '', plus: 10 }); await startB(p2, 'annex'); await go(p2, 'work');
    const c2 = await card(p2);
    rec('신관 근무자(그 뒤): 신관 업무만(본관 · 공통은 본관이 이미 확인) · "신관 인수 확인 (1건)"', c2 && c2.annex && !c2.main && !c2.common && /신관 인수 확인 \(1건\)/.test(c2.btn), JSON.stringify(c2));
    await p2.locator('[data-handoff]').first().click(); await p2.waitForTimeout(700);
    const h2 = await hos(p2);
    rec('신관 기록이 따로 1건(본관 기록은 그대로)', h2.join(',') === 'main:2c,annex:1', h2.join(','));
    await go(p2, 'rooms'); await p2.locator('[data-ak="hand"]').first().click(); await p2.waitForTimeout(500);
    const arch = await p2.evaluate(() => [...document.querySelectorAll('.arow .at')].map(e => e.textContent.trim()).filter(x => /인수 확인/.test(x)).join(' | '));
    rec('보관함 인수인계: 동 이름이 붙은 두 줄', /본관 인수 확인 · 넘겨받은 2건/.test(arch) && /신관 인수 확인 · 넘겨받은 1건/.test(arch), arch);
    rec('콘솔 오류 없음(①②)', ![...p.__log, ...p2.__log].length, [...p.__log, ...p2.__log].slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ③ 야간 파트(본관·신관 모두) — 한 번에 두 동, 기록은 동별
    const { ctx, page } = await setup(b);
    await page.evaluate(async () => { window.__guardRole = 'MG'; try { await OPS.Store.set('settings', 'main', Object.assign({}, (JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main) || {}, { bothB: ['test:김야간'], updatedAt: Date.now() })); } finally { delete window.__guardRole; } });
    await page.close();
    const p = await night(ctx, { staff: true, uid: '김야간' }); await startB(p, 'main'); await closeDlg(p); await go(p, 'work');
    const c = await card(p);
    rec('야간 파트: 두 동 + 공통 모두 · 단추 "본관·신관 인수 확인 (3건)"', c && c.main && c.annex && c.common && /본관·신관 인수 확인 \(3건\)/.test(c.btn), JSON.stringify(c));
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(800);
    const h = await hos(p), l = await holine(p);
    rec('한 번 누름 → 동별 기록 2건(본관 = 본관 + 공통, 신관 = 신관) · 대신 확인 아님 · 두 줄 표시', h.join(',') === 'main:2c,annex:1' && !(await card(p)) && /본관 인수 확인/.test(l) && /신관 인수 확인/.test(l), `${h.join(',')} · ${l}`);
    rec('콘솔 오류 없음(③)', !p.__log.length, p.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ④ 부서장(시험 모드 기본 = 부서장급) — 고른 동을 대신 확인 · ⑤ 예전 기록(동 없음) = 부서 전체
    const { ctx, page } = await setup(b); await page.close();
    const p = await night(ctx, { staff: false }); await closeDlg(p); await go(p, 'work');
    await p.locator('[data-rb="annex"]').first().click(); await p.waitForTimeout(500);
    const c = await card(p);
    rec('부서장: 신관을 고르면 신관 업무 + 공통 · "신관 인수 확인 (2건)" · 대신 확인 안내', c && c.annex && c.common && !c.main && /신관 인수 확인 \(2건\)/.test(c.btn) && await p.locator('.carryc', { hasText: '대신 확인' }).count() > 0, JSON.stringify(c));
    await p.locator('[data-handoff]').first().click(); await p.waitForTimeout(700);
    const h = await hos(p), l = await holine(p);
    rec('부서장 대신 확인 기록(신관, 대신 표시) · 줄에 "(대신 확인)"', h.join(',') === 'annex:2c:대신' && /신관 인수 확인 .*\(대신 확인\)/.test(l), `${h.join(',')} · ${l}`);
    await p.locator('[data-rb="main"]').first().click(); await p.waitForTimeout(500);
    const c2 = await card(p);
    rec('본관으로 바꾸면 본관 업무는 아직 남음(공통은 이미 확인)', c2 && c2.main && !c2.common && !c2.annex, JSON.stringify(c2));
    // 예전 형식 기록(동 없음) — 배포 전 같은 근무에 남긴 것 → 부서 전체 확인으로 보고 카드 없음
    await p.evaluate(async () => { window.__guardRole = 'FO'; try { await OPS.Store.add('handoffs', { dept: 'FO', at: Date.now(), shiftStart: 0, by: '옛기록', uid: '', role: 'FO', items: [] }); } finally { window.__guardRole = ''; } });
    await p.waitForTimeout(600);
    const c3 = await card(p), l3 = await holine(p);
    rec('예전 기록(동 없음)이 있으면 부서 전체 확인 → 카드 없음 · "부서 전체 인수 확인" 줄', !c3 && /부서 전체 인수 확인/.test(l3), `카드 ${JSON.stringify(c3)} · ${l3}`);
    rec('콘솔 오류 없음(④⑤)', !p.__log.length, p.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
