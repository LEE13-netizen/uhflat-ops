// 2026-12-12 대표 지시(Ops 5기 채팅 02:4x UTC "모든 페이지에 뒤로가기 반영되어야해 지금 키핑에서 내 배정 객실을 볼려하니 뒤로 못돌아가서 못보고있어") — 룸메이드 단순 화면 뒤로가기 시험
//   ① 배정 대기 → [전체 방 보기] ② 띠 "보기만" + [← 뒤로] ③ 휴대폰 뒤로가기 = 배정 대기로(앱 안 나감) ④ 앞으로 ⑤ 화면 [← 뒤로] ⑥ 객실 창 뒤로가기 = 창만 닫힘. 가짜 이름 · 가짜 계정만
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
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && k.startsWith('main-')).sort() }; }, D);
  const [A] = info.out;
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page);
  await prep(page, [['FO', 'checkout', A]]); await paint(page); await noDlg(page);
  const view = () => page.evaluate(() => ({ wait: !!document.querySelector('#fsView .fswait'), allBtn: !!document.querySelector('#fsView [data-fsall="1"]'), allBar: (document.querySelector('#fsView .fsallbar') || {}).innerText || '', rows: document.querySelectorAll('#fsView .fsrow').length, dlg: !!(document.getElementById('dlg') && document.getElementById('dlg').open) }));
  let v = await view();
  rec('① 배정 대기 화면 · [전체 방 보기] 단추', v.wait && v.allBtn && !v.rows, JSON.stringify(v));
  await page.locator('#fsView [data-fsall="1"]').click(); await page.waitForTimeout(600); v = await view();
  rec('② [전체 방 보기] → 줄이 보임 · 위 띠 "보기만" + [← 뒤로]', v.rows > 0 && /보기만/.test(v.allBar) && /← 뒤로/.test(v.allBar), v.allBar.replace(/\s+/g, ' '));
  await page.goBack(); await page.waitForTimeout(700); v = await view();
  rec('③ 휴대폰 뒤로가기 → 배정 대기 화면으로(전체 방 보기 닫힘, 앱을 나가지 않음)', v.wait && !v.rows && !v.allBar && page.url().includes('local.html'), JSON.stringify(v));
  await page.goForward(); await page.waitForTimeout(700); v = await view();
  rec('④ 앞으로 → 다시 전체 방 보기', v.rows > 0 && !!v.allBar, JSON.stringify(v));
  await page.locator('#fsView .fsallbar [data-fsall="0"]').click(); await page.waitForTimeout(600); v = await view();
  rec('⑤ 화면 [← 뒤로] 단추 → 배정 대기 화면', v.wait && !v.rows, JSON.stringify(v));
  // ⑥ 내 방이 생긴 뒤: 객실 창(방 카드)을 열고 뒤로가기 → 창만 닫히고 내 방 목록 그대로
  await prep(page, [['HK', 'asg', A, '박하나', 'u-c']]); await paint(page); await noDlg(page);
  v = await view();
  rec('⑥-1 내 방이 생기면 내 방 목록(배정 대기 아님)', v.rows === 1 && !v.wait, JSON.stringify(v));
  await page.locator(`#fsView [data-fsrow="${A}"] .fsn`).first().click().catch(() => {});
  await page.waitForTimeout(700); const opened = (await view()).dlg;
  if (opened) { await page.goBack(); await page.waitForTimeout(700); }
  v = await view();
  rec('⑥-2 호수를 눌러 연 창 → 뒤로가기 = 창만 닫힘 · 내 방 목록 그대로', opened && !v.dlg && v.rows === 1, 'opened=' + opened + ' ' + JSON.stringify(v));
  const bad = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
