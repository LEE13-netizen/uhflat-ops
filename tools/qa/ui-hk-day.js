// 2026-12-17 Ops 9기 「오픈 전 전체 자동 점검」 C. 키핑 — 하루 업무 따라가기(본관 · 신관 각각, 휴대폰(아이폰 13 크기) · 360px · PC)
//   룸메이드(개인 계정, 담당 동 있음): 근무 시작 → 내 방 · 다른 동 안 보임 · 담당 없는 방 [이 방 내가 할게요] · 다른 동 방 억지로 눌러도 저장 안 됨
//     → 퇴실 방 [▶ 시작] → 인스펙 33항목(퇴실만 5 · 시작 때 1 포함) · 문제 [X] = 시설 업무 · 분실물 [등록] → 린넨 8품목 걷음 + [회수와 같음] · [더티룸]
//     → [✔ 청소 완료](청소 끝 + 더티룸) → [✔ 체크 끝 · 인스펙 대기] → 재실 방 [▶ 시작] → 인스펙 없음(2026-12-19 퇴실 정비만) · 수건만 → [✔ 청소 완료] → [근무 끝] 인수인계
//   키핑 부서장 · 하우스맨: 「인스펙 대기」 → 시설 업무 남은 방 = [✔ 인스펙 완료]만 / 없는 방 = [✔ 인스펙 완료 · 입실 가능] 1번(결정 223)
//   담당 동이 빈 키핑 계정: "담당 동을 정해 주세요" 안내(결정 201)
//   매 단계: 화면 오류 0 · 가로 넘침 0 · 서버 규칙 흉내 거절 0
//   시험 자료 · 항목 · 이름은 모두 지어낸 값. 로컬 저장 + 서버 규칙 흉내 — 실제 서버 · 실제 계정 · 운영 DB는 보지 않는다
//   VP=360 이면 360px 폭, VP=pc 이면 PC, 그 밖 아이폰 13 크기. BLD=annex 이면 신관(기본 본관)
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const ROSTER = [['u-m', '가메이드', 'HK'], ['u-o', '나메이드', 'HK'], ['u-h', '다팀장', 'HK'], ['u-hm', '라하우스', 'HK'], ['u-f', '마프론', 'FO']];
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const wide = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(500); };
const login = async (page, o) => { await page.evaluate(([o, ROSTER]) => {
  window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: '', lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]); await paint(page); };
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'), b = d.querySelector('.wkend, [data-inspfinok]'), T0 = s => String(s || '').replace(/\s+/g, ' ').trim();
  return { open: d.open, h: T0((d.querySelector('h3') || {}).textContent), end: b ? T0(b.textContent) : '', dis: b ? b.disabled : null, why: T0((d.querySelector('.wkwhy') || {}).textContent),
    cnt: T0((d.querySelector('.wksec.wkin h4 .ipc') || {}).textContent), t: T0(d.innerText).slice(0, 400) }; });
const rows = page => page.evaluate(() => [...document.querySelectorAll('#fsView .fsrow')].map(r => ({ id: r.dataset.fsrow, t: r.innerText.replace(/\s+/g, ' ').trim(), acts: [...r.querySelectorAll('[data-svc], [data-work]')].map(b => b.dataset.svc || 'work') })));
const vp = process.env.VP || 'ip', B = process.env.BLD === 'annex' ? 'annex' : 'main', OB = B === 'main' ? 'annex' : 'main';

(async () => {
  const b = await chromium.launch();
  const { page: P, log } = await open(b, { role: 'hk', mobile: vp !== 'pc', time: D + 'T10:00:00+09:00' });
  if (vp === '360') await P.setViewportSize({ width: 360, height: 740 });
  const info = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '')).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
  const out = info.out.filter(x => x.startsWith(B + '-')), stay = info.stay.filter(x => x.startsWith(B + '-')), oOut = info.out.filter(x => x.startsWith(OB + '-'));
  const [O1, O2, O3] = out, [S1] = stay, [X1] = oOut, no = id => id.split('-')[1];
  // ⓪ 시험 자료: 가짜 인스펙 33항목(구역 9 · 퇴실만 5 · 청소 시작 때 1 · 시설 4 · 분실물 1 · 글 1) + 린넨 기준표(8품목 · 타입별 표 없음 = 운영과 같은 모양)
  const cfg = await P.evaluate(async D => {
    const H = window.OPS.HkInsp, lines = Array.from({ length: 33 }, (_, i) => `가짜 항목 ${String(i + 1).padStart(2, '0')}`);
    let c = H.addItems({}, H.parsePaste(lines.join('\n'))).cfg;
    [[0, '가짜 현관'], [3, '가짜 화장실'], [10, '가짜 조명'], [12, '가짜 침실'], [15, '가짜 부엌'], [18, '가짜 거실'], [21, '가짜 TV'], [24, '가짜 벽'], [27, '가짜 기타']].forEach(([i, z]) => { c = H.zoneFrom(c, c.items[i].id, z); });
    c.items.forEach((x, i) => { x.to = [4, 11, 19, 25].includes(i) ? 'fm' : i === 1 ? 'lost' : i === 30 ? 'note' : 'hk'; x.when = [1, 16, 17, 22, 26].includes(i) ? 'out' : i === 13 ? 'pre' : 'all'; });
    const doc = H.forSave(c, null, { on: true }, D), ck = H.check(doc);
    window.__guardRole = 'MG';
    await window.OPS.Store.set('linenCfg', H.DOC, doc);
    const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 }, 4: { large: 4, small: 4, bed: 2 } }, types, short: {} });
    window.__guardRole = '';
    return { ok: ck.ok, n: doc.items.length, out: doc.items.filter(x => x.when === 'out').length, items: doc.items.map(x => ({ id: x.id, t: x.t, to: x.to, when: x.when })) };
  }, D);
  const iid = i => cfg.items[i].id;
  // 퇴실 · 재실 방 준비: 퇴실 확정(프론트) · 재실 요청(프론트) · 담당(부서장) — O1 · O2 · S1 = 가메이드, O3 = 담당 없음, 다른 동 X1 = 나메이드
  await P.evaluate(async ([D, B, O, S1, X1]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
    const g = async id => (await St.get('roomSvc', D + '__' + id)) || null;
    for (const id of [...O, X1]) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: id.split('-')[0] }); }
    window.__guardRole = 'FO'; await Sv.request(D, S1, await g(S1), FO, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' });
    for (const id of [O[0], O[1], S1]) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드', 'u-m'); }
    window.__guardRole = 'HK'; await Sv.setAsg(D, X1, await g(X1), HK, '나메이드', 'u-o');
    window.__guardRole = ''; }, [D, B, [O1, O2, O3], S1, X1]);
  rec(`⓪ 시험 자료(${B} · ${vp}): 인스펙 33항목(퇴실만 5) · 린넨 8품목 · 퇴실 3 · 재실 1 · 다른 동 퇴실 1`, cfg.ok && cfg.n === 33 && cfg.out === 5 && O1 && O2 && O3 && S1 && X1, `${cfg.n} · 퇴실만 ${cfg.out}`);

  // ① 담당 동이 빈 키핑 계정 = 안내(결정 201)
  await login(P, { uid: 'u-o', name: '나메이드', title: '룸메이드', homeB: '' }); await noDlg(P);
  const hb = T(await P.evaluate(() => document.body.innerText));
  rec('① 담당 동이 빈 키핑 계정: "담당 동을 정해 주세요" 안내(저장은 막지 않음, 결정 201)', /담당 동을 정해/.test(hb), (hb.match(/담당 동을[^.]{0,40}/) || [''])[0]);

  // ② 룸메이드(담당 동 = B): 근무 시작 → 내 방
  await login(P, { uid: 'u-m', name: '가메이드', title: '룸메이드', homeB: B }); await noDlg(P);
  const ds = P.locator(`#fsView .fsduty [data-duty="start"]`); const dsn = await ds.count();
  if (dsn) { await ds.first().click(); await P.waitForTimeout(800); await noDlg(P); }
  let v = await rows(P); const row = id => v.find(r => r.id === id) || { t: '', acts: [] };
  rec('② [근무 시작] 1번 → 내 방 목록: 내 퇴실 2 · 재실 1에 단계 단추 · 다른 동 방 없음', dsn === 1 && row(O1).acts.length && row(O2).acts.length && row(S1).acts.length && !v.some(r => r.id.startsWith(OB + '-')), v.map(r => no(r.id) + ':' + r.acts.join('+')).join(' '));
  rec('② 휴대폰 가로 넘침 없음', !(await wide(P)), vp);
  // ③ 담당 없는 방 = [이 방 내가 할게요] 먼저(181) → 누르면 내 방
  const all = P.locator('#fsView [data-fsall="2"]'); const alln = await all.count(); if (alln) { await all.first().click(); await P.waitForTimeout(500); }
  v = await rows(P);
  rec('③ 내 방이 있어도 [전체 방 보기] → 담당 없는 방 = [이 방 내가 할게요]만 · 다른 동 방은 안 보임', alln === 1 && row(O3).acts.join() === 'takeover' && !v.some(r => r.id.startsWith(OB + '-')), `${no(O3)}:${row(O3).acts} · 줄 ${v.length}`);
  await P.locator(`[data-fsrow="${O3}"] [data-svc="takeover"]`).click(); await P.waitForTimeout(800); await noDlg(P);
  const d3 = await svcDoc(P, O3);
  rec('③ [이 방 내가 할게요] 1번 → 담당 = 나(계정)', d3 && d3.asg && d3.asg.to === 'u-m', JSON.stringify(d3 && d3.asg && { to: d3.asg.to }));
  // ④ 다른 동 방은 억지로 눌러도 저장 안 됨(결정 200)
  const x0 = await svcDoc(P, X1);
  await P.evaluate(id => { const x = document.createElement('button'); x.dataset.svc = 'start'; x.dataset.id = id; x.id = 'fakeX'; document.body.appendChild(x); x.click(); }, X1); await P.waitForTimeout(600);
  const x1 = await svcDoc(P, X1);
  rec('④ 다른 동 방 [시작]을 억지로 눌러도 저장 안 됨', !(x1 && x1.start) && JSON.stringify(x0 && x0.asg) === JSON.stringify(x1 && x1.asg), '');
  await P.evaluate(() => { const x = document.getElementById('fakeX'); if (x) x.remove(); });
  const back = P.locator('#fsView [data-fsall="0"]'); const inAll = await back.count();
  rec('③ 맡은 뒤에는 저절로 내 방 목록(전체 보기 안내 줄 없음)', !inAll, inAll ? '아직 전체 보기' : '');
  if (inAll) { await back.first().click(); await P.waitForTimeout(400); }
  await noDlg(P);

  // ⑤ 퇴실 방 O1: 시작 → 청소 기록 창
  const go = async id => { const s = P.locator(`[data-fsrow="${id}"] [data-svc="start"], [data-fsrow="${id}"] [data-work]`); await s.first().click(); await P.waitForTimeout(600); };
  await go(O1);
  let g = await dlg(P);
  rec('⑤ 퇴실 방 [▶ 시작] → 「청소 기록」 창 · ② 수건 · 린넨 8품목 · [✔ 청소 완료] 꺼짐(이유에 품목 이름)', g.open && /청소 기록/.test(g.h) && g.dis === true && /걷은 수를 누르세요: .*바스 타월/.test(g.why), `${g.end} · ${g.why}`);
  const lnRows = await P.evaluate(() => document.querySelectorAll('#dlg .wkln .lncr:not(.na)').length);
  rec('⑤ 퇴실 = 수건 + 침구 8품목 모두 셈(걷은 것)', lnRows >= 8, `${lnRows}줄`);
  for (const k of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = P.locator(`#dlg [data-lnc="rc.${k}.${k === 'large' || k === 'small' ? 2 : 1}"]`); if (await l.count()) await l.first().click(); }
  await P.locator('#dlg [data-lncsame="1"]').first().click(); await P.waitForTimeout(200);
  const dirtyBtn = P.locator('#dlg [data-hkdirty]');
  const hasDirty = await dirtyBtn.count(); if (hasDirty) { await dirtyBtn.first().click(); await P.waitForTimeout(200); }
  g = await dlg(P);
  rec('⑥ 린넨 8품목 걷음 + [회수와 같음] + [더티룸] → [✔ 청소 완료] 켜짐', hasDirty === 1 && g.dis === false, `${g.end} · ${g.why}`);
  await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1000);
  let d1 = await svcDoc(P, O1); g = await dlg(P);
  rec('⑦ [✔ 청소 완료] = 청소 끝 + 린넨 8품목 + 더티룸 · 같은 창이 인스펙 단계(33항목)', d1 && d1.cleaned && d1.cleaned.dirty && d1.cleaned.lnc && g.open && /33/.test(g.cnt), `dirty=${!!(d1 && d1.cleaned && d1.cleaned.dirty)} · 키 ${d1 && d1.cleaned ? Object.keys(d1.cleaned).join(',') : ''} · ${g.cnt}`);
  // 문제 [X]: 시설(항목 5 = idx4) · 분실물(idx1) · 글(idx30)
  const tasks0 = await P.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).length);
  const openZ = async id => { for (let i = 0; i < 12 && !(await P.locator(`#dlg [data-inspa="ok.${id}"]`).count()); i++) { await P.evaluate(i => { const h = document.querySelectorAll('#dlg .ipzh')[i]; if (h && h.getAttribute('aria-expanded') !== 'true') h.click(); }, i); await P.waitForTimeout(150); } };
  for (const [i, k] of [[4, 'bad'], [1, 'bad'], [30, 'bad']]) { await openZ(iid(i)); await P.locator(`#dlg [data-inspa="${k}.${iid(i)}"]`).click(); await P.waitForTimeout(i === 4 ? 1200 : 300); }
  for (let i = 0; i < 12 && !(await P.locator(`#dlg [data-insplost="${iid(1)}"]`).count()); i++) { await P.evaluate(i => { const h = document.querySelectorAll('#dlg .ipzh')[i]; if (h && h.getAttribute('aria-expanded') !== 'true') h.click(); }, i); await P.waitForTimeout(150); }
  await P.locator(`#dlg [data-insplost="${iid(1)}"]`).click(); await P.waitForTimeout(800);
  await openZ(iid(30)); await P.fill(`#dlg [data-inspnote="${iid(30)}"]`, '가짜 특이 사항'); await P.waitForTimeout(200);
  for (let i = 0; i < 80; i++) { const n = await P.evaluate(() => { const b = [...document.querySelectorAll('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])')].find(x => !x.closest('.ipr').classList.contains('bad')); if (b) { b.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 2; } return 0; }); if (!n) break; await P.waitForTimeout(40); }
  const tasks1 = await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).filter(t => t.toDept === 'FM').length);
  const lost = await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:lostFound') || '{}')).length);
  g = await dlg(P);
  rec('⑧ 문제 [X] → 시설 업무 1건 · 분실물 [등록] 1건 · 글 적기 → [✔ 체크 끝 · 인스펙 대기] 켜짐', tasks1 >= 1 && lost >= 1 && g.dis === false && /인스펙 대기/.test(g.end), `시설 ${tasks1} · 분실물 ${lost} · ${g.end} · ${g.why}`);
  await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1000);
  d1 = await svcDoc(P, O1);
  rec('⑨ [✔ 체크 끝 · 인스펙 대기] → 룸메이드 체크(inspM · 33항목 · 문제 3)만 · 줄 = "인스펙 대기"', d1 && d1.inspM && d1.inspM.n === 33 && d1.inspM.bad.length === 3 && !d1.insp && !d1.done, JSON.stringify(d1 && d1.inspM && { n: d1.inspM.n, bad: d1.inspM.bad.length }));
  await noDlg(P);
  // ⑩ 두 번째 퇴실 방 O2: 문제 없이 체크 끝(부서장 [인스펙 완료 · 입실 가능] 시험용)
  await go(O2);
  for (const k of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = P.locator(`#dlg [data-lnc="rc.${k}.1"]`); if (await l.count()) await l.first().click(); }
  await P.locator('#dlg [data-lncsame="1"]').first().click(); await P.waitForTimeout(150);
  await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1000);
  for (let i = 0; i < 80; i++) { const n = await P.evaluate(() => { const b = document.querySelector('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])'); if (b) { b.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 2; } return 0; }); if (!n) break; await P.waitForTimeout(40); }
  await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1000); await noDlg(P);
  const d2 = await svcDoc(P, O2);
  rec('⑩ 두 번째 퇴실 방: 문제 없이 체크 끝(inspM · 문제 0)', d2 && d2.cleaned && d2.inspM && d2.inspM.bad.length === 0, '');
  // ⑪ 재실 방 S1: 인스펙 없음(2026-12-19 대표 지시 "재실 정비나 전체정비에는 인스펙이 따로 안들어가도돼") · 수건만 → 청소 완료 1번
  await go(S1);
  g = await dlg(P);
  const naRows = await P.evaluate(() => document.querySelectorAll('#dlg .wkln .lncr.na').length);
  const ipN = await P.evaluate(() => document.querySelectorAll('#dlg .wksec.wkin, #dlg [data-inspa]').length);
  rec('⑪ 재실 방 [▶ 시작] → 인스펙 칸 없음(퇴실 정비만) · 침구는 "해당 없음" 한 줄로 접힘', ipN === 0 && naRows === 1, `인스펙 칸 ${ipN} · 접힌 줄 ${naRows}`);
  for (let i = 0; i < 80; i++) { const n = await P.evaluate(() => { const b = document.querySelector('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])'); if (b) { b.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 2; } return 0; }); if (!n) break; await P.waitForTimeout(40); }
  g = await dlg(P);
  rec('⑪ 수건을 안 세면 꺼짐 · 이유 = 빠진 품목 이름', g.dis === true && /바스 타월/.test(g.why), g.why);
  await P.locator('#dlg [data-lnc="rc.large.2"]').click(); await P.locator('#dlg [data-lnc="rc.small.2"]').click(); await P.locator('#dlg [data-lncsame="1"]').first().click(); await P.waitForTimeout(200);
  await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1000); await noDlg(P);
  const ds1 = await svcDoc(P, S1);
  rec('⑫ 재실 [✔ 청소 완료] 1번 = 완료 + 린넨(수건) · 인스펙 기록 없음', ds1 && ds1.done && !ds1.insp && ds1.done.lnc, JSON.stringify(ds1 && { done: !!ds1.done, insp: ds1.insp && ds1.insp.n }));
  // ⑫-2 (2026-12-17 Ops 9기 #466) 「청소 X · 끝난 방」 접기: 열면 새 자료로 화면이 다시 그려져도 열린 채
  const fold = P.locator('#fsView details.fsfold summary');
  if (await fold.count()) {
    await fold.first().click(); await P.waitForTimeout(250); await paint(P);
    rec('⑫-2 「청소 X · 끝난 방」을 열면 화면이 다시 그려져도 열린 채', await P.evaluate(() => !!(document.querySelector('#fsView details.fsfold') || {}).open), '');
    await P.locator('#fsView details.fsfold summary').first().click(); await P.waitForTimeout(200);
  } else rec('⑫-2 「청소 X · 끝난 방」 접기 있음', false, '없음');
  rec('⑫ 메이드 화면 오류 없음 · 가로 넘침 없음', errs(log).length === 0 && !(await wide(P)), errs(log).slice(0, 2).join(' | '));

  // ⑬ 하우스맨 · 키핑 부서장: 「인스펙 대기」 → O1(시설 업무 남음) = [✔ 인스펙 완료]만 / O2 = [✔ 인스펙 완료 · 입실 가능]
  for (const [who, auth] of [['하우스맨', { uid: 'u-hm', name: '라하우스', title: '하우스맨', homeB: B }], ['키핑 부서장', { uid: 'u-h', name: '다팀장', title: (B === 'main' ? '본관' : '신관') + ' 하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: B }]]) {
    await P.evaluate(() => localStorage.removeItem('opsFrameUi:fieldSimpleTest'));
    await P.reload(); await P.waitForTimeout(900);
    const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); }
    await login(P, auth); await noDlg(P);
    await P.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await P.waitForTimeout(600); await noDlg(P);
    const wc = T(await P.evaluate(() => (document.getElementById('inspWait') || {}).innerText || ''));
    const target = who === '하우스맨' ? O2 : O1;
    const has = await P.locator(`[data-inspfin="${target}"]`).count();
    if (!has) { rec(`⑬ ${who}: 「인스펙 대기」에 ${no(target)}`, false, wc.slice(0, 120)); continue; }
    await P.locator(`[data-inspfin="${target}"]`).click(); await P.waitForTimeout(400);
    g = await dlg(P);
    await P.locator('[data-inspfinok]').click(); await P.waitForTimeout(1200); await noDlg(P);
    const dd = await svcDoc(P, target);
    if (who === '하우스맨') rec(`⑬ 하우스맨: 문제 없는 방 [${g.end}] 1번 → 인스펙 + 입실 가능(결정 223)`, /인스펙 완료 · 입실 가능/.test(g.end) && dd && dd.insp && dd.done, `${g.end} · done=${!!(dd && dd.done)}`);
    else rec(`⑬ 키핑 부서장: 시설 업무 남은 방 [${g.end}] → 인스펙만 · 입실 가능 안 됨`, g.end === '✔ 인스펙 완료' && dd && dd.insp && !dd.done, `${g.end} · done=${!!(dd && dd.done)}`);
  }
  // ⑬-2 (2026-12-17 Ops 9기 #466) 키핑 부서장 「청소 · 재실」 요약 숫자 [퇴실] → 위 표가 그 방들로 걸러짐(아래 옛 목록으로 멀리 내려가지 않음)
  { const el = P.locator('[data-svgo="out"]').first();
    if (await el.count()) { const r0 = await P.evaluate(() => document.querySelectorAll('#ctCard tbody tr, #ctCard .ctr').length); await P.evaluate(() => window.scrollTo(0, 0)); await el.click(); await P.waitForTimeout(1600);
      const r1 = await P.evaluate(() => document.querySelectorAll('#ctCard tbody tr, #ctCard .ctr').length), top = await P.evaluate(() => { const c = document.getElementById('ctCard'); return c ? Math.round(c.getBoundingClientRect().top) : 9999; });
      rec('⑬-2 키핑 부서장 요약 [퇴실 n] → 위 표가 퇴실 방만 · 표가 화면 위에 보임', r1 > 0 && r1 < r0 && top > -40 && top < 200, `줄 ${r0}→${r1} · 표 위치 ${top}`); }
    else rec('⑬-2 키핑 부서장 요약 [퇴실 n] 있음', false, '없음'); }
  rec('⑬ 부서장 · 하우스맨 화면 오류 없음 · 가로 넘침 없음', errs(log).length === 0 && !(await wide(P)), errs(log).slice(0, 2).join(' | '));

  // ⑭ 룸메이드 [근무 끝] = 1번에 끝(단순 화면 설계 승인안: 일반 직원에게는 인수인계 창 없음 — 부서장 · 책임 매니저 몫, 부서장 인수인계는 ui-handover)
  await P.evaluate(() => localStorage.setItem('opsFrameUi:fieldSimpleTest', '1')); await P.reload(); await P.waitForTimeout(900);
  { const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } }
  await login(P, { uid: 'u-m', name: '가메이드', title: '룸메이드', homeB: B }); await noDlg(P);
  const de = P.locator('#fsView [data-duty="end"]');
  if (await de.count()) {
    await de.first().click(); await P.waitForTimeout(800);
    const du = await P.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:duty') || '{}')).filter(e => e.name === '가메이드').map(e => e.type).join(','));
    const tt = T(await P.locator('#opsToast').textContent().catch(() => ''));
    rec('⑭ 룸메이드 [근무 끝] 1번 → 근무 끝 기록 · "근무 끝" 한 줄(창 없음)', /end$/.test(du) && /근무 끝/.test(tt) && !(await dlg(P)).open, `${du} · ${tt}`);
  } else rec('⑭ 룸메이드 [근무 끝] 단추 보임', false, '단추 없음');

  rec('⑮ 전체 화면 오류 0 · 서버 규칙 흉내 거절 0', errs(log).length === 0 && !(await P.evaluate(() => (window.__guardRejects || []).length)), errs(log).slice(0, 3).join(' | '));
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `결과: 실패 ${f} / ${R.length}` : `결과: 통과 ${R.length}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.message || e)); process.exit(1); });
