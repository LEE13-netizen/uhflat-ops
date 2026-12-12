// 2026-12-12 DB 규칙 0061 담당 동(대표 결정 200 = 가 · 201 = 가, "각각 신관 본관. 각동마다 상주")
//   ① 룸메이드(담당 동 main): 근무 시작 단추가 본관만
//   ② 키핑 책임자(lead, 담당 동 annex): 신관만 — 책임자도 한 동(키핑 전원 한 동)
//   ③ 키핑 부서장(담당 동 main): 본관만 — 부서장도 동마다 한 명
//   ④ 담당 동이 빈 룸메이드: "키핑 부서장에게 요청" 안내(201 = 가, 막지 않음 — 두 동 단추 그대로)
//   ⑤ 담당 동이 빈 키핑 부서장: "SYSTEM OWNER에게 요청" 안내(부서장의 동은 OWNER만 정함)
//   ⑥ 직원 관리(담당 동 main 키핑 부서장): [정보 수정] 담당 동 고르기 = 본관만("정하지 않음" 없음) · 저장 때 home_b=main
//   ⑦ 직원 관리(OWNER): 두 동 + "정하지 않음"
//   가짜 이름 · 가짜 계정만 쓴다. 서버 함수는 시험 안에서 대역으로
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const login = (page, o) => page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, o).then(() => paint(page));
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(600); };
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
// 보이는 단추만(닫힌 창 안에 남은 앞 시험의 단추는 세지 않음)
const dutyBs = page => page.evaluate(() => [...new Set([...document.querySelectorAll('[data-duty="start"][data-dutyb], [data-workb]')].filter(e => e.getClientRects().length && !e.closest('dialog:not([open])')).map(b => b.dataset.dutyb || b.dataset.workb))].sort().join(','));
const askTxt = page => page.evaluate(() => [...document.querySelectorAll('.fshb0')].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
const P = (id, name, dept, o) => Object.assign({ user_id: id, login_id: name, name, title: '', dept_id: 'd-' + dept, role: 'staff', lead: false, active: true, pending: false }, o || {});
// 직원 관리 대역(ui-clean-name.js와 같은 방식). auth = 이 화면을 연 사람
const mount = (page, me, auth, staff) => page.evaluate(([me, auth, staff]) => {
  const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
  staff.forEach(s => { s.created_at = iso; });
  window.__upd = [];
  window.OPS.callFn = async (fn, b) => {
    if (b.action === 'list') return { status: 200, data: { me, staff: staff.map(x => ({ ...x })), settings: {} } };
    if (b.action === 'update') window.__upd.push(JSON.parse(JSON.stringify(b)));
    return { status: 200, data: { ok: true } };
  };
  const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = auth;
  if (!document.querySelector('script[src="web/staff.js"]')) { const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc); }
}, [me, auth, staff]);
const openPanel = async page => { await page.waitForTimeout(600); await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); }); await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); };
const opts = page => page.evaluate(() => { const f = document.getElementById('spEdit'); return f && f.elements.home_b ? [...f.elements.home_b.options].map(o => o.value || '(없음)').join(',') : null; });
(async () => {
  const b = await chromium.launch();
  const logs = [];
  // ① 룸메이드 main
  { const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' }); logs.push(log);
    await login(page, { uid: 'u-r', name: '가메이드', title: '룸메이드', homeB: 'main' }); await noDlg(page);
    const v = await dutyBs(page); rec('① 룸메이드(담당 동 본관): 근무 시작 단추 = 본관만', v === 'main', v || '단추 없음');
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    rec('① 휴대폰 폭: 가로로 밀리지 않음', m.sw <= m.cw, JSON.stringify(m));
    // ④ 같은 화면, 담당 동 없음
    await login(page, { uid: 'u-r', name: '가메이드', title: '룸메이드', homeB: '' }); await noDlg(page);
    const v4 = await dutyBs(page), t4 = await askTxt(page);
    rec('④ 담당 동 빈 룸메이드: 두 동 단추 그대로(201 막지 않음) + "키핑 부서장에게" 안내', v4 === 'annex,main' && /키핑 부서장에게/.test(t4), `${v4} | ${t4}`); }
  // ② 책임자 annex · ③ 부서장 main · ⑤ 부서장 담당 동 없음 (전체 화면)
  { const { page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' }); logs.push(log);
    await login(page, { uid: 'u-l', name: '나책임', title: '책임자', lead: true, homeB: 'annex' }); await noDlg(page);
    const v2 = await dutyBs(page); rec('② 키핑 책임자(담당 동 신관): 신관만', v2 === 'annex', v2 || '단추 없음');
    await login(page, { uid: 'u-h', name: '다팀장', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: 'main' }); await noDlg(page);
    const v3 = await dutyBs(page); rec('③ 키핑 부서장(담당 동 본관): 본관만', v3 === 'main', v3 || '단추 없음');
    await login(page, { uid: 'u-h', name: '다팀장', title: '하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: '' }); await noDlg(page);
    const t5 = await askTxt(page); rec('⑤ 담당 동 빈 키핑 부서장: "SYSTEM OWNER에게" 안내', /SYSTEM OWNER에게/.test(t5), t5 || '안내 없음'); }
  // ⑥ ⑦ 직원 관리
  { const { page, log } = await open(b, { role: 'hk', time: '2026-12-10T15:00:00+09:00' }); logs.push(log);
    const staff = [P('u-h', '다팀장', 'hk', { role: 'dept_admin', title: '하우스키핑 팀장', home_b: 'main' }), P('u-r1', '라메이드', 'hk', { title: '룸메이드', home_b: null }), P('u-r2', '마메이드', 'hk', { title: '룸메이드', home_b: 'main' })];
    await mount(page, { user_id: 'u-h', role: 'dept_admin', dept_id: 'd-hk' }, { kind: 'personal', uid: 'u-h', name: '다팀장', dept: 'HK', owner: false, head: true, lead: false, admin: true, allowed: ['HK'], homeB: 'main', hbKnown: true }, staff);
    await openPanel(page);
    await page.locator('#staffPanel [data-sp="edit"][data-u="u-r1"]').click(); await page.waitForTimeout(300);
    const o6 = await opts(page); rec('⑥ 키핑 부서장(본관) [정보 수정] 담당 동 고르기 = 본관만', o6 === 'main', o6 || '칸 없음');
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const up = await page.evaluate(() => window.__upd.slice(-1)[0] || null);
    rec('⑥ 담당 동 없던 직원 저장 → home_b="main"', up && up.user_id === 'u-r1' && up.home_b === 'main', JSON.stringify(up));
    await page.evaluate(() => { const c = document.querySelector('#staffPanel [data-sp="close"]'); if (c) c.click(); });
    await mount(page, { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, { kind: 'personal', uid: 'owner1', name: '관리자', dept: 'MG', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, staff.concat([P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' })]));
    await openPanel(page);
    await page.locator('#staffPanel [data-sp="edit"][data-u="u-r2"]').click(); await page.waitForTimeout(300);
    const o7 = await opts(page); rec('⑦ OWNER [정보 수정] 담당 동 고르기 = 정하지 않음 + 두 동', o7 === '(없음),main,annex' || o7 === '(없음),annex,main', o7 || '칸 없음'); }
  const bad = logs.flat().filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
