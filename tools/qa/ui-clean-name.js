// 2026-12-10 대표 결정 147 = 가: 계정마다 "청소표 이름" 칸(DB 규칙 0053 profiles.clean_name) — 부서장이 처음 한 번 맞춘다
//   ① 룸메이드: 청소표 담당이 "내 청소표 이름"이면 내 방(단계 단추 그대로)
//   ② 룸메이드: 청소표 담당이 "다른 키핑 계정의 청소표 이름"이면 남의 방([이 방 내가 할게요])
//   ③ 어느 계정 이름 · 청소표 이름과도 안 맞으면 지금처럼 "담당 확인 안 됨"
//   ④ 키핑 부서장 「오늘 배정」의 "계정 없는 이름"에서 청소표 이름으로 맞춘 이름은 빠짐 + 맞추는 방법 한 줄
//   ⑤ 직원 관리: 키핑 직원 [정보 수정]에만 "청소표 이름" 칸, 저장하면 서버 함수에 clean_name을 보냄 · 목록에 "청소표: ○○"
//   ⑥ 프론트 직원 [정보 수정]에는 칸 없음 · clean_name을 보내지 않음
//   가짜 이름 · 가짜 계정만 쓴다. 서버 함수 · 계정 표는 시험 안에서 대역으로
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
// [uid, 계정 이름, 부서, 청소표 이름]
const ROSTER = [['u-t1', '오본관', 'HK', ''], ['u-c', '박하나', 'HK', '하나B'], ['u-d', '최두리', 'HK', 'Duri'], ['u-f', '이프론', 'FO', '']];
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code, clean]) => ({ user_id, name, clean_name: clean || null, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(500); };
const rows = page => page.evaluate(() => [...document.querySelectorAll('#fsView .fsrow')].map(r => ({ id: r.dataset.fsrow, t: r.innerText.replace(/\s+/g, ' ').trim(),
  acts: [...r.querySelectorAll('[data-svc]')].map(b => b.dataset.svc) })));
const prep = (page, ids) => page.evaluate(async ([D, ids]) => {
  window.__guardRole = 'FO';
  for (const id of ids) { const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null; await window.OPS.Svc.checkout(D, id, cur, { role: 'FO', name: '이프론', uid: 'u-f' }, { no: id.split('-')[1], b: id.split('-')[0] }); }
  window.__guardRole = '';
}, [D, ids]);
const sheetAssign = (page, map) => page.evaluate(async ([D, map]) => {
  window.__guardRole = 'FO';
  const d = (await window.OPS.Store.get('roomDays', D)) || {}; d.assign = Object.assign({}, d.assign || {}, map);
  await window.OPS.Store.set('roomDays', D, d); window.__guardRole = '';
}, [D, map]);
// 직원 관리 대역(ui-title.js와 같은 방식): update 요청 본문을 그대로 남긴다
const mount = (page, me, staff) => page.evaluate(([me, staff]) => {
  const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
  staff.forEach(s => { s.created_at = iso; });
  const find = id => staff.find(x => x.user_id === id);
  window.__upd = [];
  window.OPS.callFn = async (fn, b) => {
    if (b.action === 'list') return { status: 200, data: { me, staff: staff.map(x => ({ ...x })), settings: {} } };
    if (b.action === 'update') { window.__upd.push(JSON.parse(JSON.stringify(b))); const s = find(b.user_id); s.name = b.name; s.title = b.title; s.login_id = b.login_id; if (b.clean_name !== undefined) s.clean_name = b.clean_name || null; }
    return { status: 200, data: { ok: true } };
  };
  const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = { kind: 'personal', uid: me.user_id, name: '관리자', dept: 'MG', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] };
  const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc);
}, [me, staff]);
const openPanel = async page => { await page.waitForTimeout(600); await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); }); await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); };
const P = (id, name, dept, o) => Object.assign({ user_id: id, login_id: name, name, title: '', dept_id: 'd-' + dept, role: 'staff', lead: false, active: true, pending: false }, o || {});
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && k.startsWith('main-')).sort(); }, D);
  const [A, B, C] = info;
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page);
  // A = 내 청소표 이름 · B = 다른 키핑 계정의 청소표 이름 · C = 어느 계정과도 안 맞는 이름
  await prep(page, [A, B, C]);
  // 먼저 B · C만(내 방이 없어야 [전체 방 보기]가 나옴)
  await sheetAssign(page, { [B]: 'Duri', [C]: '김없음' });
  await paint(page); await noDlg(page);
  await page.locator('#fsView .fswait [data-fsall="1"]').click(); await page.waitForTimeout(500);
  let v = await rows(page); const row = id => v.find(r => r.id === id) || { t: '', acts: [] };
  rec('② 청소표 담당 = 다른 키핑 계정의 청소표 이름 → 남의 방([이 방 내가 할게요])', row(B).acts.join() === 'takeover', `${row(B).acts} | ${row(B).t}`);
  rec('③ 어느 계정과도 안 맞는 이름 → "담당 확인 안 됨" 꼬리표 + [할게요]만(결정 200 = 가)', /담당 확인 안 됨 · 김없음/.test(row(C).t) && !row(C).acts.includes('start') && row(C).acts.includes('takeover'), `${row(C).acts} | ${row(C).t}`);
  // 그다음 A = 내 청소표 이름
  await sheetAssign(page, { [A]: '하나B' }); await paint(page); await noDlg(page);
  v = await rows(page);
  rec('① 청소표 담당 = 내 청소표 이름 → 내 방(내 방 목록 · 단계 단추)', v.some(r => r.id === A) && row(A).acts.includes('start') && !row(A).acts.includes('takeover'), `${row(A).acts} | ${v.map(r => r.id).join(',')}`);
  // ④ 부서장 「오늘 배정」
  const { page: p2, log: log2 } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
  await login(p2, { uid: 'u-t1', name: '오본관', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin' }); await noDlg(p2);
  await p2.evaluate(() => { const x = document.querySelector('[data-duty="start"][data-dutyb="main"]'); if (x) x.click(); }); await p2.waitForTimeout(800); await noDlg(p2);
  await sheetAssign(p2, { [A]: '하나B', [B]: 'Duri', [C]: '김없음' }); await paint(p2); await noDlg(p2);
  await p2.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p2.waitForTimeout(700); await paint(p2);
  const gap = await p2.evaluate(() => { const e = document.querySelector('.asgap'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; });
  rec('④ 부서장: 청소표 이름으로 맞춘 이름(하나B · Duri)은 "계정 없는 이름"에서 빠짐 → 1개(김없음)', /계정 없는 이름 1개/.test(gap) && /김없음/.test(gap) && !/하나B|Duri/.test(gap), gap.slice(0, 120) || '줄 없음');
  rec('④ 맞추는 방법 한 줄: 「직원 관리」 → [정보 수정] → 청소표 이름', /직원 관리/.test(gap) && /청소표 이름/.test(gap), '');
  // ⑤ ⑥ 직원 관리
  const { page: p3, log: log3 } = await open(b, { role: 'mg', time: '2026-12-10T15:00:00+09:00' });
  await mount(p3, { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, [
    P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }),
    P('u-rm', '한메이드', 'hk', { title: '룸메이드', clean_name: null }),
    P('u-rm2', '두메이드', 'hk', { title: '룸메이드', clean_name: 'Doo' }),
    P('u-fo', '김프론', 'fo', { title: '매니저' })]);
  await openPanel(p3);
  const chip = await p3.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-cn')].map(e => e.textContent.trim()).join('|'));
  rec('⑤ 직원 목록: 청소표 이름이 있는 키핑 직원에 "청소표: Doo"', chip === '청소표: Doo', chip || '없음');
  await p3.locator('#staffPanel [data-sp="edit"][data-u="u-rm"]').click(); await p3.waitForTimeout(300);
  const has = await p3.evaluate(() => { const f = document.getElementById('spEdit'); return f && f.elements.clean_name ? { v: f.elements.clean_name.value, ph: f.elements.clean_name.placeholder } : null; });
  rec('⑤ 키핑 직원 [정보 수정]에 "청소표 이름" 칸(비어 있음 · 자리 글 = 계정 이름)', !!has && has.v === '' && has.ph === '한메이드', JSON.stringify(has));
  await p3.fill('#spEdit input[name="clean_name"]', '메이드H'); await p3.locator('#spEdit button.main').click(); await p3.waitForTimeout(900);
  let up = await p3.evaluate(() => window.__upd.slice(-1)[0] || null);
  rec('⑤ 저장 → 서버 함수 update에 clean_name="메이드H"', up && up.user_id === 'u-rm' && up.clean_name === '메이드H', JSON.stringify(up));
  const chip2 = await p3.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-cn')].map(e => e.textContent.trim()).join('|'));
  rec('⑤ 저장 뒤 목록에 "청소표: 메이드H"', /청소표: 메이드H/.test(chip2), chip2);
  await p3.locator('#staffPanel [data-sp="edit"][data-u="u-rm2"]').click(); await p3.waitForTimeout(300);
  await p3.fill('#spEdit input[name="clean_name"]', ''); await p3.locator('#spEdit button.main').click(); await p3.waitForTimeout(900);
  up = await p3.evaluate(() => window.__upd.slice(-1)[0] || null);
  rec('⑤ 칸을 비우고 저장 → clean_name="" 보냄(서버가 지움 = 계정 이름으로 맞춤)', up && up.user_id === 'u-rm2' && up.clean_name === '', JSON.stringify(up));
  await p3.locator('#staffPanel [data-sp="edit"][data-u="u-fo"]').click(); await p3.waitForTimeout(300);
  const fo = await p3.evaluate(() => { const f = document.getElementById('spEdit'); return f ? !!f.elements.clean_name : null; });
  await p3.locator('#spEdit button.main').click(); await p3.waitForTimeout(900);
  up = await p3.evaluate(() => window.__upd.slice(-1)[0] || null);
  rec('⑥ 프론트 직원 [정보 수정]: 청소표 이름 칸 없음 · clean_name 안 보냄', fo === false && up && up.user_id === 'u-fo' && !('clean_name' in up), `칸=${fo} ${JSON.stringify(up)}`);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  rec('휴대폰 폭: 가로로 밀리지 않음', m.sw <= m.cw, JSON.stringify(m));
  const bad = [...log, ...log2, ...log3].filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
