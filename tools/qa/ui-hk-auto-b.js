// 2026-12-18 대표 결정 283(키핑은 한 동 고정 — 근무 동을 고르는 화면 없음)
//   ① 담당 동 본관 룸메이드 · ② 담당 동 신관 룸메이드: [근무 시작] 1개, 동 단추 없음 · 누르면 그 동으로 근무 시작 · 고르기 화면 없음
//   ③ 담당 동이 빈 룸메이드 · 오늘 내 방이 신관에만: [근무 시작] 1개(신관) · 누르면 신관 · "담당 동을 정해 주세요" 안내는 그대로(결정 201)
//   ④ 담당 동 빈 · 내 방 없음: 지금처럼 두 동 고르기 + "잘못 골랐으면 [근무 끝]" 안내
//   ⑤ 담당 동 빈 · 내 방이 두 동에 섞임: 두 동 고르기 + 안내
//   ⑥ 하우스맨(전체 화면, 담당 동 신관) · ⑦ 키핑 부서장(담당 동 본관): [근무 시작] 1개
//   ⑧ 프론트: 영향 없음(동을 묻지 않는 [근무 시작])
//   휴대폰 폭 넘침 0 · 화면 오류 0. 가짜 이름 · 가짜 계정만
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const login = (page, o) => page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() { window.__locked = true; } }, o);
}, o).then(() => paint(page));
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(700); };
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
// 보이는 근무 시작 · 동 단추(닫힌 창 안 것은 세지 않음)
const btns = page => page.evaluate(() => [...document.querySelectorAll('[data-duty="start"], [data-workb]')].filter(e => e.getClientRects().length && !e.closest('dialog:not([open])')).map(b => (b.dataset.dutyb || b.dataset.workb || '-') + ':' + b.innerText.replace(/\s+/g, ' ').trim()));
const txt = page => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
// 오늘 배정(청소표 담당)을 roomDays assign에 넣는다
const assign = (page, map) => page.evaluate(async ([D, map]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const d = await window.OPS.Store.get('roomDays', D) || {}; await window.OPS.Store.merge('roomDays', D, { assign: Object.assign({}, d.assign || {}, map) }); window.__guardRole = g; }, [D, map]);
const rooms = page => page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const k = Object.keys(r).filter(x => r[x].stay); return { main: k.filter(x => x.startsWith('main-')).slice(0, 3), annex: k.filter(x => x.startsWith('annex-')).slice(0, 3) }; }, D);
const startAndB = async page => { const ok = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-duty="start"]')].find(x => x.getClientRects().length && !x.closest('dialog:not([open])')); if (!e) return false; e.click(); return true; }); await page.waitForTimeout(900); await noDlg(page);
  return { ok, b: await page.evaluate(() => { const d = (Object.values(window.__dutyDbg || {})); return null; }), gate: /근무 동을 골라/.test(await txt(page)), wb: await page.evaluate(() => (document.querySelector('.fswb') || {}).innerText || '') }; };
const fit = page => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
(async () => {
  const b = await chromium.launch();
  const logs = [];
  const one = async (role, mobile) => { const o = await open(b, { role, mobile, time: D + 'T10:00:00+09:00' }); logs.push(o.log); return o.page; };
  // ① ② 담당 동 있음
  for (const [hb, nm] of [['main', '본관'], ['annex', '신관']]) {
    const page = await one('hk', true);
    await login(page, { uid: 'u-' + hb, name: '가메이드' + hb, title: '룸메이드', homeB: hb }); await noDlg(page);
    const v = await btns(page);
    rec(`${hb === 'main' ? '①' : '②'} 담당 동 ${nm}: 동 단추 없이 [근무 시작] 1개`, v.length === 1 && v[0].startsWith(hb + ':근무 시작'), v.join(' | ') || '단추 없음');
    const r = await startAndB(page);
    rec(`${hb === 'main' ? '①' : '②'} 누르면 ${nm} 근무 · 고르기 화면 없음`, r.ok && !r.gate && r.wb === nm && (await btns(page)).length === 0, `${JSON.stringify(r)} · 남은 단추 ${(await btns(page)).join(',')}`);
    rec(`${hb === 'main' ? '①' : '②'} 휴대폰 폭 넘침 0`, await fit(page), '');
  }
  // ③ ④ ⑤ 담당 동 빈 룸메이드
  { const page = await one('hk', true), R0 = await rooms(page);
    rec('③ 준비: 시험 방(본관 · 신관)', R0.main.length && R0.annex.length, JSON.stringify(R0));
    await login(page, { uid: 'u-e', name: '나메이드', title: '룸메이드', homeB: '' }); await noDlg(page);
    // ④ 내 방 없음
    const v4 = await btns(page), t4 = await txt(page);
    rec('④ 빈 담당 동 · 내 방 없음: 두 동 고르기 + "[근무 끝]" 안내', v4.length === 2 && /잘못 골랐으면 \[근무 끝\]/.test(t4), v4.join(' | '));
    // ③ 내 방이 신관에만
    await assign(page, Object.fromEntries(R0.annex.slice(0, 2).map(id => [id, '나메이드']))); await paint(page); await noDlg(page);
    const v3 = await btns(page), t3 = await txt(page);
    rec('③ 빈 담당 동 · 내 방 신관에만: [근무 시작] 1개(신관) · 담당 동 안내 그대로', v3.length === 1 && v3[0].startsWith('annex:근무 시작') && /담당 동이 정해지지 않았습니다/.test(t3) && !/잘못 골랐으면/.test(t3), v3.join(' | '));
    // ⑤ 두 동 섞임
    await assign(page, { [R0.main[0]]: '나메이드' }); await paint(page); await noDlg(page);
    const v5 = await btns(page), t5 = await txt(page);
    rec('⑤ 빈 담당 동 · 내 방 두 동 섞임: 두 동 고르기 + 안내', v5.length === 2 && /잘못 골랐으면 \[근무 끝\]/.test(t5), v5.join(' | '));
    // ③ 이어서: 섞임을 풀고 신관만 → 근무 시작 → 신관
    await assign(page, { [R0.main[0]]: '' }); await paint(page); await noDlg(page);
    const r = await startAndB(page);
    rec('③ [근무 시작] → 신관 근무 · 고르기 화면 없음', r.ok && !r.gate && r.wb === '신관', JSON.stringify(r));
    rec('③ 휴대폰 폭 넘침 0', await fit(page), ''); }
  // ⑥ 하우스맨 · ⑦ 키핑 부서장(전체 화면)
  { const page = await one('hk', false);
    await login(page, { uid: 'u-hm', name: '다하우스', title: '하우스맨', homeB: 'annex' }); await noDlg(page);
    const v6 = await btns(page); rec('⑥ 하우스맨(담당 동 신관): [근무 시작] 1개', v6.length >= 1 && v6.every(x => x.startsWith('annex:근무 시작')), v6.join(' | '));
    await login(page, { uid: 'u-hd', name: '라팀장', title: '하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: 'main' }); await noDlg(page);
    const v7 = await btns(page); rec('⑦ 키핑 부서장(담당 동 본관): [근무 시작] 1개', v7.length >= 1 && v7.every(x => x.startsWith('main:근무 시작')), v7.join(' | ')); }
  // ⑧ 프론트
  { const page = await one('fo', true);
    await page.evaluate(() => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } }; window.OPS.SB = { from: () => q }; window.OPS.Auth = { kind: 'personal', uid: 'u-fo', name: '마프론트', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], lock() {} }; });
    await paint(page); await noDlg(page);
    const v8 = await btns(page); rec('⑧ 프론트: 동을 묻지 않는 [근무 시작](영향 없음)', v8.length >= 1 && v8.every(x => x.startsWith('-:근무 시작')), v8.join(' | '));
    rec('⑧ 휴대폰 폭 넘침 0', await fit(page), ''); }
  const bad = logs.flat().filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const n = R.filter(x => !x).length; console.log(`\n${R.length - n}/${R.length} 통과`); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
