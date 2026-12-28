// 2026-12-23 전체 재검수(대표 결정 467 = 가) B5 · B8 · B9 · B13 · B14 · B15 · B16 · B17 — 부서장 · 하우스맨 · 시설
//   ① B5 담당 이름이 계정과 안 맞으면 「오늘 배정 완료」가 아님 · 누르면 배정 화면(2026-12-28 맞추기 상자는 없앰 — 「직원 관리」에서) · 계정으로 정한 방은 셈 ② B8 인스펙 항목이 비어도 룸메이드는 [입실 가능]을 못 누름 → 부서장 카드에 나옴
//   ③ B13 [다시 청소] = 누름 1번 · 담당 「내 방」 새 내용 · 이력 ④ B9 추가 기입 동시 저장 · 20줄 넘어도 합계 ⑤ B14 다른 수리가 남은 방 [판매 중지 풀기] 경고 ⑥ B16 하우스맨 안내 글 ⑦ B17 「이번 달」 = 한국 시각
//   이름 · 수량은 지어낸 값. 로컬 저장 — 운영 DB는 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const doc = (P, id) => P.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || {}, D + '__' + id);
const noDlg = async P => { await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await P.waitForTimeout(250); };
const paint = async P => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.backend.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await P.waitForTimeout(500); };
const ROST = [['u-m', '가메이드', 'HK'], ['u-h', '나팀장', 'HK'], ['u-s', '다하우스', 'HK'], ['u-e', '라시설', 'FM']];
const login = async (P, o) => { await P.evaluate(([o, ROST]) => {
  window.__cn = window.__cn || {}; const R0 = ROST.map(([user_id, name, c]) => ({ user_id, name, active: true, departments: { code: c }, clean_name: window.__cn[user_id] || '' }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: R0 }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q }; window.OPS.callFn = async (f, x) => { if (x.clean_name) { window.__cn[x.user_id] = x.clean_name; R0.forEach(u => { if (u.user_id === x.user_id) u.clean_name = x.clean_name; }); } return { status: 200, data: {} }; };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', title: '', lock() {} }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name; }, [o, ROST]); await paint(P); await noDlg(P); await P.waitForTimeout(400); };
const MAID = { uid: 'u-m', name: '가메이드', title: '룸메이드' }, HEAD = { uid: 'u-h', name: '나팀장', head: true, title: '부서장' }, HM = { uid: 'u-s', name: '다하우스', title: '하우스맨' };
const T = (P, s) => P.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, s);
const start = async P => { for (const s of ['[data-duty="start"]', '[data-dutystart]']) { await P.evaluate(s => { const e = document.querySelector('#fsView ' + s); if (e) e.click(); }, s); await P.waitForTimeout(400); } await noDlg(P); };
(async () => {
  const b = await chromium.launch();
  const { page: P, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' }); P.setDefaultTimeout(6000);
  const ids = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort(), all: Object.keys(r) }; }, D);
  const [O1, O2] = ids.out;
  // ---- ① B5: 모든 방의 청소표 담당 = 계정에 없는 이름
  await P.evaluate(async ([D, all]) => { const a = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D]; a.assign = {}; all.forEach(k => { a.assign[k] = '없는이름'; }); window.__guardRole = 'MG'; await window.OPS.Store.set('roomDays', D, a); window.__guardRole = ''; }, [D, ids.all]);
  await login(P, HEAD); await go(P, 'svc'); await P.waitForTimeout(700);
  let t = await T(P, '.asge');
  rec('①-1 담당 이름이 계정과 안 맞음 → "배정 완료"가 아니라 "계정과 안 맞는 담당 n실 — 룸메이드 화면에 안 나옴"', !/완료/.test(t) && /계정과 안 맞는 담당 \d+실 — 룸메이드 화면에 안 나옴/.test(t) && await P.locator('.asge.need').count() === 1, t);
  await P.locator('.asge').first().click(); await P.waitForTimeout(300);
  rec('①-2 누르면 배정 화면 · 맨 아래에 맞추는 곳(「직원 관리」 → [정보 수정] → 청소표 이름)', await P.locator('#asgBoard').count() === 1 && /「직원 관리」 → 그 직원 \[정보 수정\] → 청소표 이름/.test(await T(P, '.asgb-foot')), await T(P, '.asgb-foot'));
  await P.locator('[data-asgclose]').click(); await P.waitForTimeout(300);
  rec('①-3 「청소표 이름 중 계정 없는 이름」 상자 없음(대표 지시 "이칸 아예 없애버려")', await P.locator('#asgGap,.asgap,[data-asgmatch]').count() === 0 && !/계정 없는 이름|계정 고르기/.test(await P.evaluate(() => document.body.innerText)), '');
  await P.evaluate(() => window.OPS.callFn('staff-admin', { action: 'update', user_id: 'u-m', clean_name: '없는이름' })); await P.evaluate(() => window.OPS.rosterReload()); await paint(P); await P.waitForTimeout(500); t = await T(P, '.asge');
  rec('①-4 이름을 계정에 맞추면 "오늘 배정 완료"', /배정 완료/.test(t), t);
  const none = await P.evaluate(() => { const x = document.createElement('button'); x.dataset.gotab = 'board'; x.dataset.bfset = 'c-insp'; document.getElementById('view').append(x); x.click(); return { t: (document.querySelector('.bfline') || {}).textContent || '', card: !!document.getElementById('inspWait') }; });
  rec('⑧-0 인스펙 대기 방이 없으면(카드가 안 나옴) 예전처럼 배치도 거르기', /인스펙 대기/.test(none.t) && !none.card, JSON.stringify(none));
  // ---- ② B8: 인스펙 항목 없음 + 린넨 기준표만
  await P.evaluate(async ([D, O1, O2]) => { const St = window.OPS.Store, Sv = window.OPS.Svc, g = async id => (await St.get('roomSvc', D + '__' + id)) || null, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '나팀장', uid: 'u-h' }, M = { role: 'HK', name: '가메이드', uid: 'u-m' };
    for (const id of [O1, O2]) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', 'u-m'); await Sv.start(D, id, await g(id), M);
      await Sv.cleaned(D, id, await g(id), M, { kind: '객실청소', rtype: '', ln: { large: 2, small: 2, mode: 'std' }, lnc: { m: 'std', dev: [], cnt: [] }, dirty: id === O1 }); } window.__guardRole = ''; }, [D, O1, O2]);
  await login(P, MAID); await start(P); await P.waitForTimeout(500);
  const row = await P.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); return r ? { t: r.textContent.replace(/\s+/g, ' '), go: r.querySelectorAll('.fsgo').length } : null; }, O1);
  rec('②-1 인스펙 항목이 비어 있어도 룸메이드 줄 = "인스펙 대기 — 부서장 · 하우스맨 확인"(입실 가능 단추 없음)', row && row.go === 0 && /인스펙 대기 — 부서장 · 하우스맨 확인/.test(row.t), row && row.t);
  for (const [nm, who] of [['부서장', HEAD], ['하우스맨', HM]]) { await login(P, who); await go(P, 'svc'); await P.waitForTimeout(600); const c = await T(P, '#inspWait');
    rec(`②-2 ${nm} 「인스펙 대기」에 그 방 · 체크 목록 없음 · [✔ 입실 가능] · [다시 청소]`, c.includes(O1.split('-')[1]) && /체크 목록 없음/.test(c) && /입실 가능/.test(c) && /다시 청소/.test(c), c);
    if (nm === '하우스맨') { const m = await T(P, '.minebar'); rec('⑥ B16 하우스맨 "내 방 0" 안내가 이름 표기를 확인하라고 하지 않음', !/이름 표기/.test(m) && /\[전체\]를 누르세요/.test(m), m); } }
  // ---- ⑧ 2026-12-24 Ops 11기: 「인스펙 대기 n」(띠 · 숫자 칸)을 누르면 배치도가 아니라 단추가 있는 「인스펙 대기」 카드로 바로(휴대폰 · PC, 하우스맨 · 부서장)
  const landed = () => P.evaluate(() => { const c = document.getElementById('inspWait'); if (!c) return { card: false }; const r = c.getBoundingClientRect(), k = c.querySelector('button'), kr = k && k.getBoundingClientRect(), hit = kr && document.elementFromPoint(kr.x + kr.width / 2, kr.y + kr.height / 2);
    return { card: true, top: Math.round(r.top), seen: !!(hit && k.contains(hit)), bf: !!document.querySelector('.bfline') }; });
  for (const [nm, who, w, h] of [['하우스맨 휴대폰', HM, 390, 844], ['부서장 PC', HEAD, 1440, 900]]) { await P.setViewportSize({ width: w, height: h }); await login(P, who); await go(P, 'board'); await P.waitForTimeout(500);
    const chip = P.locator('#openbar [data-bfset="c-insp"]').first(); if (!await chip.isVisible().catch(() => false)) { await P.locator('#openbar [data-obmore]').first().click().catch(() => {}); await P.waitForTimeout(300); }
    const ct = await T(P, '#openbar [data-bfset="c-insp"]'); await chip.click(); await P.waitForTimeout(500); const g = await landed(), c = await T(P, '#inspWait h2');
    rec(`⑧ ${nm}: 띠 「${ct}」 누름 1번 → 「인스펙 대기」 카드 단추가 가려지지 않고 보임 · 숫자 같음`, g.card && g.seen && !g.bf && /\d/.test(ct) && ct.replace(/\D/g, '') === c.replace(/\D/g, ''), JSON.stringify(g) + ' / ' + c); }
  await P.setViewportSize({ width: 1440, height: 900 }); await login(P, HM); await go(P, 'svc'); await P.waitForTimeout(500);
  // ---- ③ B13
  await P.locator(`[data-reask="${O1}"]`).click(); await P.waitForTimeout(250); await P.fill('#reWhy', '욕실 바닥 010-1234-5678'); await P.locator('#dlg [data-recl]').click(); await P.waitForTimeout(900);
  let d1 = await doc(P, O1);
  rec('③-1 [다시 청소] → 시작 · 청소 끝이 비고 누가 · 어디가 남음 · 전화번호 가림 · 이력 한 줄 · 더티룸 이어짐', !d1.start && !d1.cleaned && d1.redo && d1.redo.by === '다하우스' && /욕실 바닥/.test(d1.redo.why) && !/1234/.test(JSON.stringify(d1.redo) + d1.log[0].act) && d1.redo.dirty === true && /^다시 청소/.test(d1.log[0].act), JSON.stringify(d1.redo) + d1.log[0].act);
  await login(P, MAID); await P.waitForTimeout(400); const nw = await T(P, '#fsView .fsnews'), r2 = await T(P, `[data-fsrow="${O1}"]`);
  rec('③-2 담당 룸메이드: 새 내용 카드에 그 방 · 줄에 "다시 청소 욕실 바닥" · [▶ 시작]', nw.includes(O1.split('-')[1]) && /다시 청소/.test(r2) && /욕실 바닥/.test(r2) && /▶ 시작/.test(r2), nw + ' / ' + r2);
  // 체크 목록이 있는 방의 인스펙 창에도 [다시 청소]
  await P.evaluate(async ([D, id]) => { const St = window.OPS.Store, H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste('가짜 항목 1\n가짜 항목 2')).cfg; c = H.zoneFrom(c, c.items[0].id, '가짜 구역'); c.items.forEach(x => { x.to = 'hk'; x.when = 'all'; }); window.__guardRole = 'MG'; await St.set('linenCfg', H.DOC, H.forSave(c, null, { on: true }, D));
    window.__guardRole = 'HK'; await window.OPS.Svc.inspM(D, id, await St.get('roomSvc', D + '__' + id), { role: 'HK', name: '가메이드', uid: 'u-m' }, { v: 1, kind: 'out', t0: Date.now() - 6e5, n: 2, ok: c.items.map(x => x.id), bad: [] }); window.__guardRole = ''; }, [D, O2]);
  await login(P, HEAD); await go(P, 'svc'); await P.waitForTimeout(500); await P.locator(`[data-inspfin="${O2}"]`).first().click(); await P.waitForTimeout(300);
  const f0 = await P.evaluate(() => [...document.querySelectorAll('#dlg .acts button')].map(x => x.textContent.trim()).join(' | ')); await P.locator('#dlg [data-recl]').click(); await P.waitForTimeout(900); const d2 = await doc(P, O2);
  rec('③-3 인스펙 창에서 [다시 청소] 누름 1번(다시 할 곳 비워도 됨) · 룸메이드 체크도 비움', /인스펙 완료/.test(f0) && /다시 청소/.test(f0) && !d2.cleaned && !d2.inspM && !!d2.redo && !d2.redo.why, f0);
  // ---- ④ B9
  const add = await P.evaluate(async ([D, id]) => { const St = window.OPS.Store, Sv = window.OPS.Svc, k = D + '__' + id; window.__guardRole = 'HK'; const A = { role: 'HK', name: '가메이드', uid: 'u-m' }, B = { role: 'HK', name: '다하우스', uid: 'u-s' };
    const old = await St.get('roomSvc', k); await Sv.lnAdd(D, id, old, A, { large: 1 }); await Sv.lnAdd(D, id, old, B, { large: 2 }); const two = await St.get('roomSvc', k), s2 = window.OPS.HkLinen.addSum(two);
    for (let i = 0; i < 23; i++) await Sv.lnAdd(D, id, await St.get('roomSvc', k), A, { small: 1 }); const s25 = window.OPS.HkLinen.addSum(await St.get('roomSvc', k)); window.__guardRole = ''; return { n2: s2.n, l2: s2.large, who: two.lnAdd.map(x => x.by).join(), n25: s25.n, l25: s25.large, s25: s25.small }; }, [D, O2]);
  rec('④-1 같은 옛 화면에서 두 사람이 저장 → 두 줄 다 남음(1 + 2 = 3장)', add.n2 === 2 && add.l2 === 3 && /다하우스,가메이드/.test(add.who), JSON.stringify(add));
  rec('④-2 25번 적어도 합계에서 빠지지 않음', add.n25 === 25 && add.l25 === 3 && add.s25 === 23, JSON.stringify(add));
  // ---- ⑦ B17
  const ym = await P.evaluate(() => { const L = window.OPS.LinenLedger, now = Date.parse('2026-12-31T16:00:00Z'); const mk = (at, id, q) => [{ id, b: 'main', kind: 'discard', item: 'large', qty: q, why: '', at, by_uid: 'x', by_name: '가' }, { id: 'r' + id, b: 'main', kind: 'ok', ref: id, at, by_uid: 'y', by_name: '나' }];
    const h = rows => { const d = document.createElement('div'); d.innerHTML = L.card({ rows, now, can: { write: true, review: true, cfg: true }, uid: 'x' }); return (d.querySelector('.lgmon') || {}).textContent || ''; }; return [h(mk('2026-12-31T15:30:00Z', 'a', 7)), h(mk('2026-12-31T14:30:00Z', 'b', 9))]; });
  rec('⑦ B17 한국 1월 1일 01:00: 00:30 폐기는 이번 달 · 전날 23:30 폐기는 지난달', /7/.test(ym[0]) && !/9/.test(ym[1]), ym.join(' / '));
  rec('①~④ 화면 오류 0', !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join());
  { // ---- ⑤ B14 시설 단순 화면(휴대폰)
    const { page: F, log: L2 } = await open(b, { role: 'fm', mobile: true, time: D + 'T10:00:00+09:00' }); F.setDefaultTimeout(6000); await F.setViewportSize({ width: 360, height: 740 });
    await F.evaluate(async id => { const St = window.OPS.Store, no = id.split('-')[1]; window.__guardRole = 'MG'; for (const [k, ti, s] of [['fx1', '가짜 전등', '진행 중'], ['fx2', '가짜 누수', '접수']]) await St.set('tasks', k, { title: ti, room: no, roomId: id, b: 'main', toDept: 'FM', fromDept: 'FO', priority: '보통', status: s, createdAt: Date.now() - 6e5, updatedAt: Date.now(), propertyId: 'main', kind: '' });
      await St.set('ooo', id, { on: true, roomId: id, why: '가짜 수리', at: Date.now(), by: '라시설', role: 'FM' }); window.__guardRole = 'FM'; }, O1);
    await login(F, { dept: 'FM', allowed: ['FM'], uid: 'u-e', name: '라시설', homeB: '' }); await F.waitForTimeout(500);
    const b0 = F.locator('[data-fmopen="ooo"][data-id="fx1"]'); const has = await b0.count(); if (has) { await b0.first().click(); await F.waitForTimeout(300); }
    const o1 = await T(F, '#dlg'); await F.locator('#dlg [data-code="off"]').click(); await F.waitForTimeout(400); const w = await T(F, '#warnDlg'); await F.locator('#warnDlg [data-warn="0"]').click(); await F.waitForTimeout(300);
    const on = await F.evaluate(id => JSON.parse(localStorage.getItem('opsFrame:v1:ooo'))[id].on, O1);
    rec('⑤-1 다른 수리가 남은 방 [판매 중지 풀기] 창에 "아직 풀지 마세요" · 누르면 경고 창 · [취소] = 판매 중지 그대로', has && /아직 풀지 마세요/.test(o1) && /끝나지 않은 시설 업무 2건/.test(w) && on === true, o1 + ' / ' + w);
    await noDlg(F);
    await F.locator('[data-fmact="done"][data-id="fx1"], [data-fmopen="done"][data-id="fx1"]').first().click(); await F.waitForTimeout(300); await F.locator('#dlg [data-fmpick="done"]').first().click(); await F.waitForTimeout(1000);
    const o2 = await T(F, '#dlg[open]'), first = await F.evaluate(() => { const x = document.querySelector('#dlg[open] .fsgrid button'); return x ? x.textContent.trim() : ''; });
    rec('⑤-2 완료 보고 뒤 묻는 창도 "아직 풀지 마세요 · 1건" · 첫 단추 = [그대로 두기]', /아직 풀지 마세요/.test(o2) && /1/.test(o2) && /그대로 두기/.test(first), o2);
    await noDlg(F); await F.evaluate(async () => { window.__guardRole = 'MG'; await window.OPS.Store.update('tasks', 'fx2', { status: '진행 중', updatedAt: Date.now() }); window.__guardRole = 'FM'; }); await F.waitForTimeout(500);
    await F.locator('[data-fmopen="done"][data-id="fx2"]').first().click(); await F.waitForTimeout(300); await F.locator('#dlg [data-fmpick="done"]').first().click(); await F.waitForTimeout(1000); const o3 = await T(F, '#dlg[open]');
    await F.locator('#dlg [data-code="off"]').click(); await F.waitForTimeout(700); const on3 = await F.evaluate(id => JSON.parse(localStorage.getItem('opsFrame:v1:ooo'))[id].on, O1);
    rec('⑤-3 마지막 수리까지 완료 보고하면 경고 없이 1번에 풀림(완료 대기는 남은 수리가 아님)', !/아직 풀지 마세요/.test(o3) && on3 === false && !(await F.locator('#warnDlg[open]').count()), o3);
    rec('⑤ 화면 오류 0', !L2.filter(x => /pageerror/.test(x)).length, L2.filter(x => /pageerror/.test(x)).join());
  }
  await b.close(); console.log(`합계 ${R.filter(Boolean).length}/${R.length}`); process.exit(R.every(Boolean) ? 0 : 1);
})();
