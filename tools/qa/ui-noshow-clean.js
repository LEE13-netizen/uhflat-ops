// 2027-01-02 대표 지시 642: 노쇼 방은 정비가 없다 — 청소표 · 메이드 할 일에서 빠지고 맨 아래 「노쇼 · 정비 없음」 한 줄로 남는다
//   ① 빠짐: 1박 노쇼(A) · 오늘 다시 입실(B) · 예약표에서 이미 정리(C) · 2박째(F) · 3박 노쇼의 퇴실 예정일(J) · 청소표 완료 칸에 「노쇼」(I)
//   ② 안 빠짐: 앞 손님 정비가 안 끝난 방(D) · 보통 퇴실(E) · 늦게 온 손님([입실] 기록, G) · 이미 청소를 시작한 방(H) · 시작(K) · 완료(L)한 뒤 청소표에 「노쇼」가 적힌 방
//   ③ [정비 필요] 1번 → 방이 돌아오고 객실 창 [되돌리기]로 다시 빠짐(기록은 남음) ④ 룸메이드: 카드 없이 한 줄 · 남은 방 수에서 빠짐 · [정비 필요] 단추 없음 ⑤ 영어 화면 · 오류 없음 · 좁은 화면 넘침 없음
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 420)}`); };
const D = '2026-12-02', Y = '2026-12-01', Y2 = '2026-11-30', Y3 = '2026-11-29', C = {}; 'ABCDEFGHIJ'.split('').forEach((k, i) => { C[k] = 'main-' + (301 + i); }); C.J = 'main-401'; C.K = 'main-402'; C.L = 'main-403';
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
async function set(p, role) {
  await p.evaluate(([D, Y, Y2, Y3, C]) => {
    const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), w = (c, v) => localStorage.setItem(K + c, JSON.stringify(v)), rd = g('roomDays'), sv = {}, T = Date.parse(D + 'T09:00:00+09:00'), by = { by: '가프론트', uid: 'u-f', role: 'FO' }, ns = { at: T - 8 * 36e5, ...by };
    [Y, Y2, Y3, D].forEach(d => { rd[d] = Object.assign({ date: d }, rd[d]); rd[d].rooms = Object.assign({}, rd[d].rooms); });
    const day = (d, k, s) => { if (s) rd[d].rooms[C[k]] = { stay: s, clean: /^퇴실/.test(s) ? '객실청소' : s === '연박' ? '재실청소' : '' }; else delete rd[d].rooms[C[k]]; };
    const svc = (d, k, o) => { const id = C[k]; sv[d + '__' + id] = Object.assign({ date: d, roomId: id, propertyId: 'p1', updatedAt: T }, sv[d + '__' + id], o); };
    for (const k in C) { day(Y2, k, null); day(Y, k, '입실'); day(D, k, '퇴실'); svc(D, k, { asg: { to: 'u-m', name: '가메이드', at: T - 1e3, by: '가부서장' } }); }
    day(D, 'B', '퇴실·입실'); day(Y, 'C', null); day(D, 'C', null); day(Y, 'D', '퇴실·입실'); day(Y2, 'D', '연박'); svc(Y, 'D', { co: { at: T - 22 * 36e5, ...by } });
    day(Y2, 'F', '입실'); day(Y, 'F', '연박'); day(D, 'F', '연박'); svc(Y2, 'F', { ns }); day(Y3, 'J', '입실'); day(Y2, 'J', '연박'); day(Y, 'J', '연박'); svc(Y3, 'J', { ns });
    for (const k of 'ABCDGH') svc(Y, k, { ns });
    svc(Y, 'G', { ci: { at: T - 7 * 36e5, ...by } }); svc(D, 'H', { co: { at: T, ...by }, start: { at: T + 1e3, by: '가메이드', uid: 'u-m', role: 'HK' } });
    rd[D].cleanSheet = Object.assign({}, rd[D].cleanSheet); rd[D].assign = Object.assign({}, rd[D].assign); rd[D].noshow = { [C.I]: 1, [C.K]: 1, [C.L]: 1 }; { const z = { by: '가메이드', uid: 'u-m', role: 'HK' }; svc(D, 'K', { co: { at: T, ...by }, start: { at: T + 1e3, ...z } }); svc(D, 'L', { co: { at: T, ...by }, start: { at: T + 1e3, ...z }, cleaned: { at: T + 2e3, ...z }, done: { at: T + 3e3, kind: '객실청소', ...z } }); }
    for (const k in C) { rd[D].cleanSheet[C[k]] = k === 'F' ? '재실청소' : '객실청소'; rd[D].assign[C[k]] = '가메이드'; }
    w('roomDays', rd); w('roomSvc', sv); }, [D, Y, Y2, Y3, C]);
  await p.reload(); await p.waitForTimeout(1000); const k = p.locator('#lock button:visible', { hasText: role }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(500); } await shut(p);
}
const look = p => p.evaluate(C => { const o = {}; for (const k in C) { const e = document.querySelector(`tr[data-ctrow="${C[k]}"],[data-fsrow="${C[k]}"]`), n = document.querySelector(`tbody[data-ctns="${C[k]}"]`); o[k] = (e ? 'ROW ' : '') + (n ? 'NS ' : '') + ((n || e || {}).innerText || ''); } return o; }, C);
const kinds = o => Object.keys(o).map(k => k + (/^ROW NS/.test(o[k]) ? '!' : /^ROW/.test(o[k]) ? '1' : /^NS/.test(o[k]) ? 'n' : '0')).join('');
const svcOf = (p, id) => p.evaluate(k => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[k] || {}, D + '__' + id);
(async () => {
  const b = await chromium.launch();
  { const { page: p, log } = await open(b, { role: 'fo', time: D + 'T11:20:00+09:00' }); await p.setViewportSize({ width: 1440, height: 900 });
    await set(p, '프론트'); await go(p, 'svc'); await p.waitForTimeout(800); await shut(p);
    const a = await look(p); rec('① ② 프론트 표: 노쇼 여섯 방은 줄 대신 아래 한 줄, 나머지 여섯 방은 그대로', kinds(a) === 'AnBnCnD1E1FnG1H1InJnK1L1', kinds(a) + ' ' + a.A + ' / ' + a.I);
    rec('① 한 줄에 「노쇼 · 정비 없음」 · 까닭 · [정비 필요]', ['A', 'B', 'C', 'F', 'I', 'J'].every(k => /노쇼 · 정비 없음/.test(a[k]) && /정비 필요/.test(a[k])) && /청소표/.test(a.I), a.B + ' / ' + a.F);
    const low = await p.evaluate(() => { const r = [...document.querySelectorAll('tbody.ctgrp[data-ctroom]')].pop(), n = document.querySelector('tbody.ctns'); return !!(r.compareDocumentPosition(n) & 4); }); rec('① 표 맨 아래에 있음', low);
    await p.click(`tbody[data-ctns="${C.A}"] [data-svc="nswork"]`); await p.waitForTimeout(700); await shut(p); const a2 = await look(p), d2 = await svcOf(p, C.A);
    rec('③ [정비 필요] 1번 → 그 방만 줄로 돌아옴 · 누가 눌렀는지 남음', kinds(a2) === 'A1BnCnD1E1FnG1H1InJnK1L1' && d2.nsw && d2.nsw.by, kinds(a2) + JSON.stringify(d2.nsw));
    await p.click(`tr[data-ctrow="${C.A}"] button.ctroom`); await p.waitForTimeout(600);
    const un = p.locator('#dlg [data-svc="nsnone"]'), has = await un.count(); if (has) { await un.first().click(); await p.waitForTimeout(700); } await shut(p); const a3 = await look(p), d3 = await svcOf(p, C.A);
    rec('③ 객실 창 [되돌리기] → 다시 빠지고 이력 두 줄은 남음', has && kinds(a3) === 'AnBnCnD1E1FnG1H1InJnK1L1' && !d3.nsw && (d3.log || []).filter(x => /정비 필요/.test(x.act || '')).length === 2, has + kinds(a3) + JSON.stringify((d3.log || []).map(x => x.act)));
    // ⑥ 청소표를 다시 읽는 경우: [정비 필요]는 「노쇼」가 그대로 적혀 있어도 유지 · 「노쇼」를 지우면 줄이 돌아옴
    const sheet = ns => p.evaluate(async ([D, ns]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const c = await OPS.Store.get('roomDays', D), n = Object.assign({}, c, { noshow: ns, src: Object.assign({}, c.src, { clean: { file: '구글 연동', at: Date.now() } }) }); delete n.id; await OPS.Store.set('roomDays', D, n); window.__guardRole = g || ''; }, [D, ns]).then(() => p.waitForTimeout(700));
    await p.click(`tbody[data-ctns="${C.I}"] [data-svc="nswork"]`); await p.waitForTimeout(600); await shut(p); await sheet({ [C.I]: 1, [C.K]: 1, [C.L]: 1, [C.E]: 1 }); const a4 = await look(p);
    rec('⑥ [정비 필요] 뒤 청소표를 다시 읽어도 유지 · 새로 적힌 「노쇼」(305)는 빠짐', kinds(a4) === 'AnBnCnD1EnFnG1H1I1JnK1L1', kinds(a4)); await sheet({}); const a5 = await look(p); rec('⑥ 청소표에서 「노쇼」를 지우면 줄이 돌아옴', kinds(a5) === 'AnBnCnD1E1FnG1H1I1JnK1L1', kinds(a5));
    // ⑧ 청소표의 「노쇼」만 있는 방은 어젯밤을 본다: 어제 [입실] 기록(307) · 어제 재실청소(305) = 묵은 손님이 있음 → 줄로 남음. 어제도 「노쇼」면 이어진 노쇼 → 빠짐
    const yday = o => p.evaluate(async ([Y, o]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const c = await OPS.Store.get('roomDays', Y), n = Object.assign({}, c, o, { src: Object.assign({}, c.src, { clean: { file: '구글 연동', at: Date.now() } }) }); delete n.id; await OPS.Store.set('roomDays', Y, n); window.__guardRole = g || ''; }, [Y, o]).then(() => p.waitForTimeout(700));
    await yday({ cleanSheet: { [C.E]: '재실청소' } }); await sheet({ [C.E]: 1, [C.G]: 1, [C.L]: 1 }); const b1 = await look(p); await yday({ noshow: { [C.E]: 1 } }); const b2 = await look(p); await yday({ cleanSheet: {}, noshow: {} }); const b3 = await look(p);
    rec('⑧ 어젯밤 묵은 방은 청소표에 「노쇼」가 있어도 남음 · 어제도 「노쇼」면 빠짐', /^ROW/.test(b1.E) && /^ROW/.test(b1.G) && /^NS/.test(b2.E) && /^NS/.test(b3.E), [b1, b2, b3].map(kinds).join(' ')); await sheet({});
    // ⑦ 같은 밤 다른 손님에게 다시 판 방(서버 noshow_resold) = 빼지 않음
    await p.evaluate(id => { const q = { select() { return q; }, eq() { return q; }, order() { return q; }, in() { return q; }, then(f) { return Promise.resolve({ data: [] }).then(f); } }; OPS.SB = { from: () => q, rpc: async n => n === 'noshow_resold' ? { data: [id] } : { data: null, error: { message: 'x' } } }; }, C.A); await p.clock.fastForward(11 * 60e3); await sheet({ [C.B]: 1 }); await p.waitForTimeout(900); const a6 = await look(p);
    rec('⑦ 같은 밤 다시 판 방(301)은 퇴실 청소 줄로 남음', /^ROW/.test(a6.A) && /^NS/.test(a6.C), kinds(a6));
    rec('⑤ 프론트 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join()); await p.context().close(); }
  for (const en of [0, 1, 2]) { const { page: p, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T11:20:00+09:00' });
    if (en === 1) await p.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await set(p, /키핑|Housekeeping/);
    await p.evaluate(async ez => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-m', name: '가메이드', active: true, role: 'staff', departments: { code: 'HK' } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      OPS.SB = { from: () => q }; OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: '가메이드', title: ez ? '룸메이드 간편' : '룸메이드', lock() {} }; const n = document.getElementById('myName'); if (n) n.value = '가메이드';
      const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }, en === 2);
    await p.waitForTimeout(700); await shut(p); await p.evaluate(() => { const n = document.querySelector('[data-fsasgok]'); if (n) n.click(); }); await p.waitForTimeout(500);
    const a = await look(p), z = await p.evaluate(() => { const t = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }; return { line: t('[data-nsline]'), sum: t('.fssum'), btn: document.querySelectorAll('[data-svc="nswork"]').length, over: document.documentElement.scrollWidth - innerWidth }; });
    if (!en) { rec('④ 룸메이드: 노쇼 방 카드 없음 · 한 줄에 여섯 호수', kinds(a) === 'A0B0C0D1E1F0G1H1I0J0K1L0' && /301 · 302 · 303 · 306 · 309 · 401/.test(z.line) && /노쇼 · 정비 없음/.test(z.line), kinds(a) + ' ' + z.line);
      rec('④ 남은 방 5 · [정비 필요] 단추 없음(부서장 · 프론트만)', /남은 방 5/.test(z.sum) && z.btn === 0, JSON.stringify(z)); }
    else if (en === 2) rec('④ 간편 화면: 노쇼 방 카드 없음 · 한 줄', !/^ROW/.test(a.A + a.F) && /301/.test(z.line) && /청소하지 마세요/.test(z.line) && !(await p.locator(`.ez [data-fsrow="${C.A}"]`).count()) && !!(await p.locator(`.ez [data-fsrow="${C.E}"]`).count()), kinds(a) + z.line);
    else rec('⑤ 영어 화면: 한 줄도 영어', /301/.test(z.line) && !/[가-힣]/.test(z.line), z.line);
    rec('⑤ 휴대폰 옆 넘침 · 오류 없음', z.over <= 0 && !log.some(x => /pageerror/.test(x)), z.over + log.filter(x => /pageerror/.test(x)).slice(0, 2).join()); await p.context().close(); }
  await b.close(); const ok = R.length === 17 && R.every(Boolean); console.log(ok ? 'ALL PASS' : 'FAIL ' + R.length); process.exit(ok ? 0 : 1);
})();
