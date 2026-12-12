// 2026-12-09 대표 결정 146 · 148 = 가: 룸메이드는 담당이 정해진 남의 방은 보기만 + [이 방 내가 할게요](설계 docs/남의방-청소단추-146-설계.md)
//   ① 단순 화면 [전체 방 보기]: 남의 방(다른 키핑 계정 담당) = 단계 단추 없음 · [이 방 내가 할게요] · "○○ 담당"
//   ② 담당 확인 안 됨(어느 키핑 계정과도 이름이 안 맞음) = 꼬리표 + [이 방 내가 할게요] 먼저(2026-12-12 결정 200 = 가 ④가 148 "막지 않음"을 바꿈)
//      담당 없는 방 = 2026-12-11 대표 결정 181 = 가: 남의 방처럼 [이 방 내가 할게요] 먼저("담당 없는 방") · 억지로 눌러도 저장 안 됨
//   ③ [이 방 내가 할게요] 1번 → 담당이 나(계정 id) → 내 방 목록에 들어오고 단계 단추가 나옴 · 확인 문구
//   ④ 화면 밖에서 남의 방 단계 단추를 눌러도(직접 만든 단추) 저장되지 않고 안내
//   ⑤ 객실 카드(방 창)도 남의 방은 [이 방 내가 할게요]만 · ⑥ 부서장 「오늘 배정」에 "청소표 이름 중 계정 없는 이름 n개" + [맞추기](이름마다 계정 1번 고르기 = 청소표 이름 저장)
//   ⑦ 부서장 · ⑧ 하우스맨 · 공용 PIN 계정은 판정 대상 아님(지금대로). 가짜 이름 · 가짜 계정만 쓴다
//   ⑨ (2026-12-12 결정 200 = 가) 근무 동(본관)이 정해진 키핑은 다른 동(신관) 방 = 보기만: 객실 카드 단추 0개 + 억지로 눌러도 저장 안 됨
//      · [전체 방 보기]의 줄은 [이 방 내가 할게요] 말고 단추 없음
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK'], ['u-d', '최두리', 'HK'], ['u-f', '이프론', 'FO']];
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(500); };
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const rows = page => page.evaluate(() => [...document.querySelectorAll('#fsView .fsrow')].map(r => ({ id: r.dataset.fsrow, cls: r.className, t: r.innerText.replace(/\s+/g, ' ').trim(),
  acts: [...r.querySelectorAll('[data-svc]')].map(b => b.dataset.svc) })));
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  const room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, room(id));
    else if (fn === 'asg') await S.setAsg(D, id, cur, w, a[0], a[1]);
    else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
// 청소표 담당(roomDays.assign) — 계정과 안 맞는 이름을 넣는다
const sheetAssign = (page, map) => page.evaluate(async ([D, map]) => {
  window.__guardRole = 'FO';
  const d = (await window.OPS.Store.get('roomDays', D)) || {}; d.assign = Object.assign({}, d.assign || {}, map);
  await window.OPS.Store.set('roomDays', D, d); window.__guardRole = '';
}, [D, map]);
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), outA: Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && k.startsWith('annex-')).sort() }; }, D);
  const mo = info.out.filter(x => x.startsWith('main-')), [A, B, C, E] = mo, no = id => id.split('-')[1];
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page);
  // A = 최두리(계정 담당) · E = 최두리(이름만, 청소표) · B = 계정 없는 이름(청소표) · C = 담당 없음. 모두 퇴실 완료
  await prep(page, [['FO', 'checkout', A], ['FO', 'checkout', B], ['FO', 'checkout', C], ['FO', 'checkout', E], ['HK', 'asg', A, '최두리', 'u-d']]);
  await sheetAssign(page, { [B]: '김없음', [E]: '최두리' });
  await paint(page); await noDlg(page);
  await page.locator('#fsView .fswait [data-fsall="1"]').click(); await page.waitForTimeout(500);
  let v = await rows(page); const row = id => v.find(r => r.id === id) || { cls: '', t: '', acts: [] };
  rec('① 남의 방(계정 담당): 단계 단추 없음 · [이 방 내가 할게요] · "최두리 담당"', row(A).acts.join() === 'takeover' && /이 방 내가 할게요/.test(row(A).t) && /최두리 담당/.test(row(A).t) && /\bother\b/.test(row(A).cls), `${row(A).acts} | ${row(A).t}`);
  rec('① 남의 방(청소표 이름이 다른 키핑 계정과 맞음): 같은 모양', row(E).acts.join() === 'takeover' && /최두리 담당/.test(row(E).t), `${row(E).acts} | ${row(E).t}`);
  rec('② 담당 확인 안 됨(계정 없는 이름): 꼬리표 + [할게요]만(단계 단추 없음, 결정 200 = 가)', /담당 확인 안 됨 · 김없음/.test(row(B).t) && !row(B).acts.includes('start') && row(B).acts.includes('takeover'), `${row(B).acts} | ${row(B).t}`);
  rec('② 담당 없는 방(181 = 가): 단계 단추 없음 · [이 방 내가 할게요] · "담당 없는 방" · 꼬리표 없음', row(C).acts.join() === 'takeover' && /담당 없는 방/.test(row(C).t) && !/담당 확인 안 됨/.test(row(C).t), `${row(C).acts} | ${row(C).t}`);
  rec('⑨-3 [전체 방 보기]: 어느 줄에도 [이 방 내가 할게요] 말고 단추 없음(결정 200 = 가)', v.length > 0 && v.every(r => r.acts.every(x => x === 'takeover')), v.map(r => no(r.id) + ':' + r.acts.join('+')).slice(0, 8).join(' '));
  // ④ 화면 밖에서 남의 방 단계 단추(직접 만든 단추)
  const t0 = await svcDoc(page, A);
  await page.evaluate(id => { const x = document.createElement('button'); x.dataset.svc = 'start'; x.dataset.id = id; x.id = 'fakeStart'; document.body.appendChild(x); }, A);
  await page.evaluate(() => document.getElementById('fakeStart').click()); await page.waitForTimeout(600);
  const t1 = await svcDoc(page, A), fl = await page.evaluate(() => [...document.querySelectorAll('#flash, .flash, #opsToast')].map(e => e.textContent).join(' '));
  rec('④ 남의 방 [시작]을 억지로 눌러도 저장 안 됨 + "최두리님 담당입니다" 안내', !(t1 && t1.start) && JSON.stringify(t0 && t0.asg) === JSON.stringify(t1 && t1.asg) && /최두리님 담당입니다/.test(fl), fl.replace(/\s+/g, ' ').slice(0, 80));
  // ④-2 담당 없는 방 [시작]을 억지로 눌러도 저장 안 됨(181 = 가)
  const c0 = await svcDoc(page, C);
  await page.evaluate(id => { const x = document.createElement('button'); x.dataset.svc = 'start'; x.dataset.id = id; x.id = 'fakeStartC'; document.body.appendChild(x); }, C);
  await page.evaluate(() => document.getElementById('fakeStartC').click()); await page.waitForTimeout(600);
  const c1 = await svcDoc(page, C), flc = await page.evaluate(() => [...document.querySelectorAll('#flash, .flash, #opsToast')].map(e => e.textContent).join(' '));
  rec('④-2 담당 없는 방 [시작]을 억지로 눌러도 저장 안 됨 + "배정 안 된 방입니다" 안내', !(c1 && c1.start) && JSON.stringify(c0 && c0.asg) === JSON.stringify(c1 && c1.asg) && /배정 안 된 방입니다/.test(flc), flc.replace(/\s+/g, ' ').slice(0, 80));
  // ③ [이 방 내가 할게요]
  await page.locator(`[data-fsrow="${A}"] [data-svc="takeover"]`).click(); await page.waitForTimeout(800); await noDlg(page);
  const dA = await svcDoc(page, A), toast = await page.evaluate(() => { const a = document.getElementById('opsToast'); return a ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
  v = await rows(page);
  rec('③ [이 방 내가 할게요] 1번 → 담당 = 나(계정 id) · 내 방 목록에 들어오고 [▶ 시작]', dA && dA.asg && dA.asg.to === 'u-c' && dA.asg.name === '박하나' && row(A).acts.includes('start') && !row(A).acts.includes('takeover'), `asg=${JSON.stringify(dA && dA.asg && { n: dA.asg.name, to: dA.asg.to })} acts=${row(A).acts}`);
  rec('③ 누른 뒤 한 줄: "내 담당이 됐습니다 → 이제 청소 단추" + 청소표 바뀌면 돌아감 안내', /내 담당이 됐습니다/.test(toast) && /청소표/.test(toast), toast.slice(0, 90));
  rec('③ 내 방이 생기면 남의 방(E)은 목록에서 빠짐(내 방만)', !v.some(r => r.id === E) && v.some(r => r.id === A), v.map(r => no(r.id)).join(','));
  // ⑤ 객실 카드(방 창): 남의 방 E
  const opened = await page.evaluate(id => { const x = document.createElement('button'); x.dataset.room = id; x.id = 'fakeRoom'; document.body.appendChild(x); x.click(); return true; }, E);
  await page.waitForTimeout(700);
  const card = await page.evaluate(() => { const w = document.querySelector('.stepw'); return w ? { t: w.innerText.replace(/\s+/g, ' ').trim(), acts: [...w.querySelectorAll('[data-svc]')].map(b => b.dataset.svc) } : null; });
  rec('⑤ 객실 카드: 남의 방은 [이 방 내가 할게요]만(시작 · 손님 나감 단추 없음) + 안내 문구', !!opened && card && card.acts.includes('takeover') && !card.acts.some(a => ['start', 'hkcostart', 'cleaned', 'done', 'stillin'].includes(a)) && /최두리님 담당 방입니다/.test(card.t), card ? card.acts.join() + ' | ' + card.t.slice(0, 80) : '창 없음');
  // ⑨ 다른 동(신관) 방: 근무 동 = 본관
  const AX = (info.outA || [])[0];
  if (AX) {
    await prep(page, [['FO', 'checkout', AX]]); await paint(page); await noDlg(page);
    await page.evaluate(id => { document.getElementById('fakeRoom')?.remove(); const x = document.createElement('button'); x.dataset.room = id; x.id = 'fakeRoom'; document.body.appendChild(x); x.click(); }, AX); await page.waitForTimeout(700);
    const ac = await page.evaluate(() => { const w = document.querySelector('.stepw'); return w ? { t: w.innerText.replace(/\s+/g, ' ').trim(), acts: [...w.querySelectorAll('[data-svc]')].map(b => b.dataset.svc) } : null; });
    rec('⑨-1 다른 동(신관) 객실 카드: 청소 단추 · [할게요] 0개 + "다른 동 방입니다 — 보기만"', !!ac && !ac.acts.some(a => ['takeover', 'start', 'hkcostart', 'cleaned', 'done', 'stillin'].includes(a)) && /다른 동 방입니다/.test(ac.t), ac ? ac.acts.join() + ' | ' + ac.t.slice(0, 90) : '창 없음');
    await noDlg(page);
    const x0 = await svcDoc(page, AX);
    for (const act of ['start', 'takeover']) {
      await page.evaluate(([id, act]) => { document.getElementById('fakeAway')?.remove(); const x = document.createElement('button'); x.dataset.svc = act; x.dataset.id = id; x.id = 'fakeAway'; document.body.appendChild(x); x.click(); }, [AX, act]); await page.waitForTimeout(600);
    }
    const x1 = await svcDoc(page, AX), fla = await page.evaluate(() => [...document.querySelectorAll('#flash, .flash, #opsToast')].map(e => e.textContent).join(' '));
    rec('⑨-2 다른 동 방 [시작] · [할게요]를 억지로 눌러도 저장 안 됨 + "다른 동 방입니다" 안내', !(x1 && x1.start) && JSON.stringify(x0 && x0.asg) === JSON.stringify(x1 && x1.asg) && /다른 동 방입니다/.test(fla), fla.replace(/\s+/g, ' ').slice(0, 90));
  } else rec('⑨ 다른 동 퇴실 방 없음(시험 자료)', false, '');
  // ⑥ 부서장: 판정 대상 아님 + 「오늘 배정」 줄
  const { page: p2 } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
  await p2.evaluate(D => { localStorage.setItem('opsFrame:v1:roomSvc', localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); }, D);
  await login(p2, { uid: 'u-t1', name: '오본관', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin' }); await noDlg(p2);
  // 서버 함수 staff-admin 대신(시험 화면에는 로그인 모듈이 없음)
  await p2.evaluate(() => { window.__fn = []; window.OPS.callFn = async (n, b) => { window.__fn.push([n, b]); const r = window.__roster.find(x => x.user_id === b.user_id); if (r) r.clean_name = b.clean_name; return { status: 200, data: { ok: true } }; }; });
  await p2.evaluate(() => { const x = document.querySelector('[data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await p2.waitForTimeout(800); await noDlg(p2);   // 키핑은 부서장도 근무 동을 먼저 고른다
  await sheetAssign(p2, { [B]: '김없음', [E]: '최두리', [C]: '이름틀림' }); await paint(p2); await noDlg(p2);
  await p2.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p2.waitForTimeout(700); await paint(p2);
  const gap = await p2.evaluate(() => { const e = document.querySelector('.asgap'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑥ 부서장 「오늘 배정」: "청소표 이름 중 계정 없는 이름 2개"(김없음 · 이름틀림)', /청소표 이름 중 계정 없는 이름 2개/.test(gap) && /김없음/.test(gap) && /이름틀림/.test(gap), gap.slice(0, 100) || '줄 없음');
  // ⑥-2 · ⑥-3 [맞추기](2026-12-11 대표 지시 "청소표 반영 시 그대로 아이디에 맞게 모두 배정 자동"): 이름마다 계정 고르기 → staff-admin(clean_name) 1번
  const mt = await p2.evaluate(() => [...document.querySelectorAll('select[data-asgmatch]')].map(x => ({ n: x.dataset.asgmatch, o: [...x.options].map(o => o.textContent).slice(1) })));
  rec('⑥-2 부서장 [맞추기]: 계정 없는 이름마다 고르기 칸 · 고를 계정 = 오늘 청소표에 없는 키핑 계정(오본관 · 박하나)', mt.length === 2 && mt.every(x => x.o.join() === '오본관,박하나'), JSON.stringify(mt));
  await p2.selectOption('select[data-asgmatch="김없음"]', 'u-c'); await p2.waitForTimeout(900);
  const fn = await p2.evaluate(() => window.__fn), gap2 = await p2.evaluate(() => { const e = document.querySelector('.asgap'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  rec('⑥-3 "김없음" → 박하나 고르기 1번 = staff-admin update(clean_name) 1번 · 계정 없는 이름 1개로 줄어듦', fn.length === 1 && fn[0][0] === 'staff-admin' && fn[0][1].action === 'update' && fn[0][1].user_id === 'u-c' && fn[0][1].clean_name === '김없음' && /계정 없는 이름 1개/.test(gap2) && !/김없음/.test(gap2), JSON.stringify(fn) + ' | ' + gap2.slice(0, 60));
  rec('⑦ 부서장은 판정 대상 아님(단순 화면 아님)', !(await p2.evaluate(() => document.body.classList.contains('fsimple'))), '');
  // ⑧ 하우스맨 · 공용 PIN 계정: 판정 대상 아님(146 = 가 "지금대로") — 같은 남의 방 E의 객실 카드에 청소 단추가 그대로
  const cardOf = async (pg, id) => { await noDlg(pg); await pg.evaluate(id => { document.getElementById('fakeRoom')?.remove(); const x = document.createElement('button'); x.dataset.room = id; x.id = 'fakeRoom'; document.body.appendChild(x); x.click(); }, id); await pg.waitForTimeout(700);
    return pg.evaluate(() => { const w = document.querySelector('.stepw'); return w ? [...w.querySelectorAll('[data-svc]')].map(b => b.dataset.svc) : []; }); };
  for (const [lab, o] of [['하우스맨', { uid: 'u-h', name: '정하우', title: '하우스맨' }], ['공용 PIN 계정', { kind: 'dept', uid: '', name: '키핑' }]]) {
    await login(page, o); await noDlg(page);
    const acts = await cardOf(page, E);
    rec(`⑧ ${lab}: 남의 방(E) 객실 카드에 청소 단추 그대로 · [할게요] 없음`, !acts.includes('takeover') && acts.some(a => ['start', 'hkcostart', 'cleaned', 'done'].includes(a)), acts.join() || '단추 없음');
  }
  // 360폭
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  rec('휴대폰 폭: 가로로 밀리지 않음', m.sw <= m.cw, JSON.stringify(m));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
