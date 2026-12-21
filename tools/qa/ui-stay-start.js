// 2026-12-21 대표 결정 415 = 가: 재실 · 전체재실 청소도 [▶ 시작] → [✔ 청소 완료](퇴실과 같은 시간 기록)
//   ① 룸메이드 단순 화면(개인 계정): 내 재실 방 = [▶ 시작] 큰 단추 하나 → 시작 뒤 [✔ 청소 완료] · 줄이 "청소 중"(시작 없이 완료는 객실 창 · 표 단계 메뉴 — 막지 않음)
//   ② 저장: 시작 = roomSvc start, 완료 = done(청소 정산 · 린넨이 읽는 완료 도장은 그대로)
//   ③ 「청소 · 재실」 표(프론트): 재실 「진행」 = "청소 중" + "시작 10:12" → 완료 뒤 "시작 10:12 · 완료 10:41(29분)" · 퇴실도 같은 모양(시작 · 끝) · 시작 없이 완료 = "시간 없음"
//   ④ 표 다음 단추: 재실 시작 전 = [청소 시작], 시작 뒤 = [청소 완료]
//   ⑤ 객실 창: 재실 단계 = 요청 입력 → 재실청소 → 청소 중 → 청소 완료(키핑 · 관리 창은 [청소 시작] + [시작 없이 바로 청소 완료], 프론트 창은 단계 단추 없음 — 지금대로)
//   ⑥ 운영 요약 「운영 분석」에 "재실 1실(시작→완료)" 칸 · 화면 오류 0 · 휴대폰 넘침 0
// 이름 · 값은 모두 지어낸 것이다.
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK'], ['u-f', '이프론', 'FO']];
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() {} }, o);
}, [o, ROSTER]);
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(600); };
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  for (const [dept, fn, id, ...a] of steps) { window.__guardRole = dept; const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); else await S[fn](D, id, cur, w, ...a); }
  window.__guardRole = ''; }, [D, steps]);
const rooms = page => page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
  const ks = Object.keys(r).filter(k => k.startsWith('main-')).sort();
  return { out: ks.filter(k => /퇴실/.test(r[k].stay || '')), stay: ks.filter(k => r[k].stay && !/퇴실|입실/.test(r[k].stay)) }; }, D);
const fsRow = (page, id) => page.evaluate(id => { const r = document.querySelector(`#fsView [data-fsrow="${id}"]`); return r ? { cls: r.className, t: r.innerText.replace(/\s+/g, ' ').trim(), go: [...r.querySelectorAll('.fsgo')].map(b => b.dataset.svc), small: [...r.querySelectorAll('.fs2')].map(b => b.dataset.svc) } : null; }, id);
(async () => {
  const b = await chromium.launch();
  // ---- ①② 룸메이드 단순 화면 ----
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:12:00+09:00' });
  const RM = await rooms(page), [S1, S2] = RM.stay, [O1] = RM.out;
  rec('⓪ 시험 자료: 본관 재실 2 · 퇴실 1', !!(S1 && S2 && O1), JSON.stringify({ S1, S2, O1 }));
  await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await paint(page); await noDlg(page);
  await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page);
  await prep(page, [['FO', 'request', S1, { from: '10:00', to: '12:00', kinds: ['정비'], memo: '' }], ['FO', 'request', S2, { from: '10:00', to: '12:00', kinds: ['정비'], memo: '' }],
    ['HK', 'setAsg', S1, '박하나', 'u-c'], ['HK', 'setAsg', S2, '박하나', 'u-c']]);
  await paint(page); await noDlg(page);
  let r1 = await fsRow(page, S1);
  rec('① 재실 방(시작 전): 큰 단추 [▶ 시작]', r1 && r1.go.join() === 'start' && /▶ 시작/.test(r1.t), r1 && JSON.stringify(r1.go) + ' | ' + r1.t.slice(0, 80));
  const wk = await page.evaluate(() => !!document.querySelector('#fsView [data-work]'));
  rec('① 큰 단추 하나(작은 [시작 없이 완료] 없음 — 줄 높이 규칙)', r1 && !r1.small.includes('done'), r1 && JSON.stringify(r1.small));
  await page.locator(`#fsView [data-fsrow="${S1}"] .fsgo[data-svc="start"]`).click(); await page.waitForTimeout(700); await noDlg(page);
  const d1 = await svcDoc(page, S1); r1 = await fsRow(page, S1);
  rec('② [▶ 시작] 1번 → start 저장 · 줄 "청소 중"(ing)', d1 && d1.start && !d1.done && r1 && /\bing\b/.test(r1.cls), `start=${!!(d1 && d1.start)} · ${r1 && r1.cls}`);
  if (!wk) {
    rec('② 시작 뒤 큰 단추 = [✔ 청소 완료]', r1 && r1.go.join() === 'done', r1 && JSON.stringify(r1.go));
    await page.clock.runFor(29 * 60000);
    await page.locator(`#fsView [data-fsrow="${S1}"] .fsgo[data-svc="done"]`).click(); await page.waitForTimeout(700); await noDlg(page);
    const d1b = await svcDoc(page, S1);
    rec('② [✔ 청소 완료] → done 저장(청소 정산 · 린넨이 읽는 완료 도장) · start 남음', d1b && d1b.done && d1b.start && d1b.done.at > d1b.start.at, d1b ? `${Math.round((d1b.done.at - d1b.start.at) / 60000)}분` : '');
    await prep(page, [['HK', 'done', S2]]);   // 시작 없이 완료(객실 창 · 표 단계 메뉴 길 — 막지 않음)
    const d2 = await svcDoc(page, S2);
    rec('② 시작 없이 완료 → done만(시간 없음)', d2 && d2.done && !d2.start, JSON.stringify(d2 && { start: !!d2.start, done: !!d2.done }));
  }
  const m = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  rec('⑥ 룸메이드 휴대폰 넘침 0 · 오류 0', m <= 0 && !log.some(l => /pageerror/.test(l)), `넘침 ${m} · ${log.filter(l => /pageerror/.test(l)).join(' ')}`);
  const data = await page.evaluate(() => { const o = {}; ['roomSvc', 'roomDays'].forEach(c => { o['opsFrame:v1:' + c] = localStorage.getItem('opsFrame:v1:' + c) || '{}'; }); return o; });
  // ---- ③④⑤⑥ 프론트 표 · 객실 창 · 운영 요약 ----
  const f = await open(b, { role: 'fo', time: D + 'T11:00:00+09:00', bmode: '' }); const P = f.page;
  await P.setViewportSize({ width: 1440, height: 900 });
  await P.evaluate(d => { for (const k in d) localStorage.setItem(k, d[k]); }, data); await P.reload(); await P.waitForTimeout(900); await noDlg(P);
  const S3 = RM.stay[2];
  if (S3) await prep(P, [['FO', 'request', S3, { from: '10:00', to: '12:00', kinds: ['정비'], memo: '' }]]);
  await prep(P, [['FO', 'checkout', O1], ['HK', 'start', O1]]);
  await go(P, 'svc'); await P.waitForTimeout(900); await noDlg(P);
  const cell = id => P.evaluate(id => { const g = document.querySelector(`#ctCard tbody[data-ctroom="${id}"]`); if (!g) return null; return { st: ((g.querySelector('.ctst') || {}).textContent || '').trim(), tm: ((g.querySelector('.cttime') || {}).textContent || '').trim(), go: [...g.querySelectorAll('.ctgo[data-svc]')].map(x => x.dataset.svc) }; }, id);
  const c1 = await cell(S1), c2 = await cell(S2), co = await cell(O1);
  rec('③ 재실(시작 · 완료): 「진행」 "시작 10:12 · 완료 10:41(29분)"', c1 && /시작 10:12 · 완료 10:41\(29분\)/.test(c1.tm), c1 && c1.tm);
  rec('③ 재실(시작 없이 완료): "완료 HH:MM · 시간 없음"', c2 && /^완료 \d\d:\d\d · 시간 없음$/.test(c2.tm), c2 && c2.tm);
  rec('③ 퇴실(청소 중): 같은 모양 "시작 HH:MM"', co && /^시작 \d\d:\d\d$/.test(co.tm) && co.st.includes('청소 중'), co && `${co.st} | ${co.tm}`);
  if (S3) { const c3 = await cell(S3); rec('④ 재실 시작 전: 표 다음 단추 = [청소 시작](start)', c3 && c3.go.join() === 'start', c3 && JSON.stringify(c3.go)); }
  if (S3) {
    await P.evaluate(id => { const x = document.createElement('button'); x.dataset.room = id; x.id = 'qaRoom'; document.body.appendChild(x); x.click(); }, S3); await P.waitForTimeout(800);
    const w = await P.evaluate(() => { const e = document.querySelector('#dlg .stepw'); return e ? { steps: [...e.querySelectorAll('ol.steps li span')].map(s => s.textContent), acts: [...e.querySelectorAll('[data-svc]')].map(x => x.dataset.svc + ':' + x.textContent.trim()) } : null; });
    rec('⑤ 객실 창: 재실 단계 = 요청 입력 → (청소 종류) → 청소 중 → 청소 완료(프론트 창은 단계 단추 없음 — 지금대로, 프론트는 표 [청소 시작])', w && w.steps.length === 4 && w.steps[2] === '청소 중' && w.steps[3] === '청소 완료' && !w.acts.some(a => /^(start|done):/.test(a)), JSON.stringify(w));
    await noDlg(P);
  }
  await go(P, 'board'); await P.waitForTimeout(600);
  await P.evaluate(() => { const x = [...document.querySelectorAll('button, [data-bv]')].find(b => /운영 요약/.test(b.textContent)); x && x.click(); }); await P.waitForTimeout(700);
  const ins = await P.evaluate(() => { const e = document.querySelector('.ctl-ins'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
  rec('⑥ 운영 요약 「운영 분석」에 "재실 1실(시작→완료)" 칸(5건 전 = 데이터 부족)', /재실 1실\(시작→완료\)/.test(ins), ins.slice(0, 160) || '운영 분석 없음');
  rec('⑥ 프론트 화면 오류 0', !f.log.some(l => /pageerror/.test(l)), f.log.filter(l => /pageerror/.test(l)).join(' '));
  await b.close();
  const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})();
