// 2026-12-21 대표 답 430(Ops 11기 전달, 원문 "다른동에 배정될일이없어서") — 룸메이드 "내 방" 이름 판정은 정확히 같은 이름만(js/app.js sameName)
//   ① "김민지" · "민지" 두 키핑 계정이 청소표 이름만으로 정한 서로의 방을 내 방으로 보지 않음(예전 = 한쪽이 다른 쪽을 품으면 같은 사람)
//   ② 공백 · 대소문자는 맞춤("김 민지" = "김민지") · 계정 「청소표 이름」(결정 147)이 있으면 그 이름도 내 이름
//   ③ 이름만 같은 다른 동 방은 「다른 동」 띠에 세지 않고, 부서장이 계정으로 정한 다른 동 방만 호수와 함께 알림
//   서버 규칙은 바꾸지 않았다. 계정 표(profiles)는 시험 안에서 대역으로. 이름은 지어낸 것
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const ROSTER = [['u-k', '김민지', 'HK', ''], ['u-j', '민지', 'HK', ''], ['u-e', 'Maria Lee', 'HK', '마리아'], ['u-h', '오본관', 'HK', ''], ['u-f', '이프론', 'FO', '']];
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code, clean_name]) => ({ user_id, name, clean_name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', title: '룸메이드', lock() {} }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const rows = page => page.evaluate(() => ({ ids: [...document.querySelectorAll('#fsView .fsrow[data-fsrow]')].map(r => r.dataset.fsrow), away: ((document.querySelector('#fsView .fsaway') || {}).textContent || '').replace(/\s+/g, ' ').trim() }));
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const o = Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(); return { m: o.filter(x => x.startsWith('main-')), a: o.filter(x => x.startsWith('annex-')) }; }, D);
  const [K1, J1, K2, E1] = info.m, [AX1, AX2] = info.a, no = id => id.split('-')[1];
  // 청소표 담당 칸(계정 id 없이 이름만): K1 = "김민지" · J1 = "민지" · K2 = "김 민지"(공백) · E1 = "마리아"(Maria Lee의 청소표 이름) · AX1 = 신관 "김민지"(이름만) · AX2 = 신관, 부서장이 계정(u-k)으로 정함
  await page.evaluate(async ([D, L]) => { const S = window.OPS.Svc, St = window.OPS.Store, HK = { role: 'HK', name: '오본관', uid: 'u-h' }, FO = { role: 'FO', name: '이프론', uid: 'u-f' };
    for (const [id, name, uid] of L) { const g = async () => (await St.get('roomSvc', D + '__' + id)) || null;
      window.__guardRole = 'FO'; await S.checkout(D, id, await g(), FO, { no: id.split('-')[1], b: id.split('-')[0] });
      window.__guardRole = 'HK'; await S.setAsg(D, id, await g(), HK, name, uid); }
    window.__guardRole = ''; }, [D, [[K1, '김민지'], [J1, '민지'], [K2, '김 민지'], [E1, '마리아'], [AX1, '김민지'], [AX2, '김민지', 'u-k']]]);
  const as = async o => { await login(page, o); await noDlg(page);
    const st = page.locator('#fsView .fsduty [data-duty="start"]').first(); if (await st.count()) { await st.click(); await page.waitForTimeout(700); await noDlg(page); }
    return rows(page); };
  let v = await as({ uid: 'u-k', name: '김민지' });
  rec('"김민지" 계정: 청소표 "김민지" · "김 민지"(공백)는 내 방, "민지" 방은 내 방이 아님', v.ids.includes(K1) && v.ids.includes(K2) && !v.ids.includes(J1) && !v.ids.includes(E1), v.ids.map(no).join(','));
  rec('"김민지" 계정: 다른 동은 계정으로 정한 방(AX2)만 호수와 함께 알림 — 이름만 같은 신관 방(AX1)은 세지 않음', v.away === `⚠ 다른 동에 내 계정으로 배정된 방 ${no(AX2)} · 부서장에게 이 번호를 알려 주세요`, v.away);
  await page.evaluate(() => { localStorage.removeItem('opsFrameUi:asgSeen'); sessionStorage.clear(); });
  v = await as({ uid: 'u-j', name: '민지' });
  rec('"민지" 계정: 청소표 "민지"만 내 방 — "김민지" · "김 민지" 방은 내 방이 아님', v.ids.includes(J1) && !v.ids.includes(K1) && !v.ids.includes(K2) && !v.ids.includes(E1), v.ids.map(no).join(','));
  rec('"민지" 계정: 다른 동 띠 없음(신관 "김민지" 방은 남의 방)', v.away === '', v.away || '(없음)');
  v = await as({ uid: 'u-e', name: 'Maria Lee' });
  rec('"Maria Lee" 계정: 청소표 이름 "마리아"(결정 147)로 정한 방이 내 방', v.ids.includes(E1) && !v.ids.includes(K1) && !v.ids.includes(J1), v.ids.map(no).join(','));
  const errs = log.filter(l => /pageerror/.test(l));
  rec('화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | '));
  await ctx.close(); await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 중단 —', e.message); process.exit(1); });
