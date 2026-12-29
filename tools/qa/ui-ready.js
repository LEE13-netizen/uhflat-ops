// 613: 손님이 쓴 방은 그 뒤 퇴실 청소를 끝낸 기록이 있어야 「입실 가능」 (가짜 자료, 12/2)
//   ① 판: 그제 멈춘 청소 · 룸체인지로 비운 방 · 재실 완료 뒤 퇴실 = 정비 필요, 어제 완료 기록 없음 = 「정비 확인」(「어제 미완료」와 겹치지 않음), 끝낸 방 = 입실 가능
//   ② [입실] 때 한 번 묻고 막지 않음  ③ 청소표 줄(정비 전만)  ④ 띠 「정비 확인 n」을 누르면 그 방들  ⑤ 「퇴실 처리」 · 운영 요약 「퇴실 n실」에 섞이지 않음
//   ⑥ 정비 확인이 한 동에 10실 넘으면 칸마다 쓰지 않고 띠 한 줄 — 초록 점은 켜지 않고 [입실]은 묻는다  ⑦ 룸체인지 방 찾기가 이 방들을 "바로 들어갈 수 있는 방"으로 권하지 않음  ⑧ 지난 기록을 읽는 중에도 [입실]은 묻는다
const { open, chromium, go } = require('./ui-common.js'); const D = '2026-12-02', R = [];
const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : typeof n === 'string' ? n : JSON.stringify(n)).replace(/\s+/g, ' ').slice(0, 320)}`); };
const seed = (P, many) => P.evaluate(([D, many]) => {
  const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), p = (c, v) => localStorage.setItem(K + c, JSON.stringify(v)), RD = g('roomDays'), add = n => new Date(Date.parse(D) + n * 864e5).toISOString().slice(0, 10), T = RD[D], PM = g('property').main, sv = {};
  const all = Object.keys(T.rooms).filter(x => /^main-/.test(x) && PM.rooms[x] && !/창고|판매|기숙/.test(PM.rooms[x].type || '')).sort(), ids = all.filter(x => /^main-10\d\d$/.test(x)), more = all.filter(x => /^main-1[12]\d\d$/.test(x)).slice(0, 12);
  for (let i = 1; i <= 7; i++) { const d = add(-i); RD[d] = { date: d, rooms: {}, propertyId: T.propertyId }; Object.keys(T.rooms).forEach(id => { RD[d].rooms[id] = { stay: '공실', clean: '', flags: [] }; }); }
  const at = (d, h) => Date.parse(d + 'T' + h + ':00+09:00'), by = (r, t, x) => Object.assign({ uid: 'u-' + r, by: '가직원', role: r, at: t }, x || {}), put = (d, id, o) => { sv[d + '__' + id] = Object.assign({ date: d, roomId: id, propertyId: T.propertyId, updatedAt: 1, log: [] }, o); };
  const set = (d, id, stay) => { RD[d].rooms[id] = { stay, clean: '', flags: [] }; if (RD[d].cleanSheet) delete RD[d].cleanSheet[id]; }, ct = PM.rooms;
  ids.concat(more).forEach(id => { set(D, id, '공실'); ct[id].type = ct[ids[0]].type; });
  const [a, b, c, d, e] = ids; set(D, ids[6], '연박');
  set(add(-2), a, '퇴실'); set(D, a, '입실'); put(add(-2), a, { co: by('FO', at(add(-2), '11:00')), start: by('HK', at(add(-2), '16:00')) });
  put(D, b, { ci: by('FO', at(D, '09:10')), rmChg: by('FO', at(D, '09:40'), { to: 'main-301', why: 'mind', live: true }) });
  set(add(-1), c, '퇴실'); set(D, c, '입실'); put(add(-1), c, { co: by('FO', at(add(-1), '11:00')) });
  set(D, d, '퇴실'); put(D, d, { start: by('HK', at(D, '09:00')), done: by('HK', at(D, '09:30'), { kind: '재실청소' }), co: by('FO', at(D, '10:30')) });
  set(add(-1), e, '퇴실'); set(D, e, '입실'); put(add(-1), e, { co: by('FO', at(add(-1), '11:00')), done: by('HK', at(add(-1), '13:00'), { kind: '객실청소' }) });
  // 노쇼 처리한 방 · 앞 손님(어제)의 정비 완료 기록 없음  /  [연장]했다가 퇴실 → 새 손님 입실 → 그 예약이 빠져 "퇴실"만 남은 방
  const n = ids[7], x = ids[8]; set(add(-1), n, '퇴실'); set(D, n, '입실'); put(add(-1), n, { co: by('FO', at(add(-1), '11:00')) }); put(D, n, { ns: by('FO', at(D, '12:00')) });
  set(D, x, '퇴실'); put(D, x, { ext: by('FO', at(D, '08:00')), co: by('FO', at(D, '09:00')), ci: by('FO', at(D, '10:00')) });
  if (many) more.forEach(id => { set(add(-1), id, '퇴실'); set(D, id, '공실'); put(add(-1), id, { co: by('FO', at(add(-1), '11:00')) }); });
  p('roomDays', RD); p('roomSvc', sv); const pr = g('property'); pr.main = PM; p('property', pr); localStorage.setItem('opsFrameUi:theme', 'day'); return { a, b, c, d, e, n, x, from: ids[6], more };
}, [D, !!many]);
const boot = async (P, r) => { await P.reload(); await P.waitForTimeout(800); const k = P.locator('#lock button:visible', { hasText: r || '프론트' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } await shut(P); await P.waitForTimeout(700); };
const shut = P => P.evaluate(() => { const w = document.getElementById('warnDlg'); if (w && w.open) w.querySelector('[data-warn="0"]').click(); const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const say = (P, id) => P.evaluate(i => { const e = document.querySelector(`.rt[data-room="${i}"]`); return e ? e.getAttribute('aria-label') + ' | ' + e.innerText.replace(/\s+/g, ' ') : '-'; }, id);
const ask = async (P, id) => { await P.evaluate(id => document.querySelector(`[data-room="${id}"]`).click(), id); await P.waitForTimeout(450); await P.evaluate(() => { const x = [...document.querySelectorAll('#dlg button')].find(x => x.innerText.trim() === '입실'); if (x) x.click(); }); await P.waitForTimeout(500);
  const w = await P.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : ''; }); return w; };
const strip = P => P.evaluate(() => (document.getElementById('openbar') || {}).textContent.replace(/\s+/g, ' '));
(async () => { const b = await chromium.launch(); const { page: P, log } = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00' });
  let X = await seed(P); await boot(P); await go(P, 'board'); await P.waitForTimeout(500);
  const A = {}; for (const k of 'abcde') A[k] = await say(P, X[k]);
  rec('① 그제 청소하다 멈춘 방 · 룸체인지로 비운 방 · 재실 완료 뒤 퇴실한 방 = 정비 필요', ['a', 'b', 'd'].every(k => /정비 필요/.test(A[k]) && !/ 입실 가능/.test(A[k])), A.a + ' // ' + A.b + ' // ' + A.d);
  rec('① 어제 끝낸 기록이 없는 방 = 「정비 확인」 하나만(「어제 미완료」와 겹치지 않음)', /정비 확인/.test(A.c) && !/어제 미완료/.test(A.c) && !/ 입실 가능/.test(A.c), A.c);
  rec('① 어제 끝낸 방 = 입실 가능 그대로', /입실 가능/.test(A.e), A.e);
  const An = await say(P, X.n); rec('① 노쇼 방도 앞 손님 정비를 못 찾으면 입실 가능이 아님', /노쇼/.test(An) && /정비 확인/.test(An) && !/ 입실 가능/.test(An), An);
  const wa = await ask(P, X.a); await shut(P); const wc = await ask(P, X.c);
  rec('② [입실]: 정비 전 · 정비 확인 방은 한 번 묻는다', /청소 중/.test(wa) && /끝낸 기록이 없습니다/.test(wc), wa + ' // ' + wc);
  await P.evaluate(() => document.querySelector('#warnDlg [data-warn="1"]').click()); await P.waitForTimeout(500); const ci = await P.evaluate(k => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[k]) || {}).ci, D + '__' + X.c);
  rec('② [그래도 입실] → 막지 않고 입실됨', !!ci, ci); await shut(P); const we = await ask(P, X.e); rec('② 끝낸 방은 묻지 않음(누름 그대로)', !we, we); await shut(P);
  await seed(P); await boot(P); const s1 = await strip(P); rec('④ 띠에 「정비 확인 2」 · 퇴실 처리 막대에 지난 방이 섞이지 않음', /정비 확인 ?2/.test(s1), s1);
  const pg = await P.evaluate(D => { const T = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, n = Object.values(T).filter(x => /^퇴실/.test(x.stay)).length, m = /퇴실 처리\s*\d+\/(\d+)/.exec(document.body.innerText.replace(/\s+/g, ' ')) || /퇴실\s*\d+\/(\d+)/.exec(document.body.innerText.replace(/\s+/g, ' ')); return { n, m: m && +m[1] }; }, D);
  rec('⑤ 「퇴실 처리 n/전체」의 전체 = 오늘 퇴실 방 수', pg.m === pg.n, pg);
  await P.evaluate(() => { const e = [...document.querySelectorAll('#openbar .ob')].find(x => /정비 확인/.test(x.textContent)); if (e) e.click(); }); await P.waitForTimeout(600);
  const f = await P.evaluate(() => [...document.querySelectorAll('.rt[data-room]')].filter(e => e.getClientRects().length).map(e => e.dataset.room)); rec('④ 누르면 그 방만', f.length === 2 && f.includes(X.c) && f.includes(X.n), f.slice(0, 6));
  await P.setViewportSize({ width: 1440, height: 1200 }); await go(P, 'svc'); await P.waitForTimeout(500); const row = id => P.evaluate(i => { const e = document.querySelector(`#ctCard tr[data-ctrow="${i}"]`); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }, id), t = {}; for (const k of 'abcd') t[k] = await row(X[k]);
  rec('③ [연장]했다가 다시 비워진 방도 청소표 줄이 있고 막대에서 세어짐(위 ⑤)', /퇴실 전/.test(await row(X.x)), await row(X.x));
  rec('③ 청소표: 정비 전 방은 줄이 있고 언제 손님인지 보임, 「정비 확인」은 줄 없음', /11\/30 퇴실/.test(t.a) && /룸체인지/.test(t.b) && /퇴실 완료/.test(t.d) && !t.c, t);
  // ⑦ 룸체인지 방 찾기 단계(실제 화면이 쓰는 경고와 같은 함수)
  await go(P, 'board'); await P.waitForTimeout(400); await P.evaluate(id => document.querySelector(`[data-room="${id}"]`).click(), X.from); await P.waitForTimeout(500); await P.evaluate(() => { const x = [...document.querySelectorAll('#dlg button')].find(x => x.innerText.trim() === '룸체인지'); if (x) x.click(); }); await P.waitForTimeout(700);
  const rm = await P.evaluate(() => { const e = document.getElementById('dlg'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }), no = k => X[k].split('-')[1], fit = (/바로 들어갈 수 있는[\s\S]*?(?=먼저 청소|$)/.exec(rm) || [''])[0];
  rec('⑦ 룸체인지: 이 방들을 바로 들어갈 수 있는 방으로 권하지 않음', /룸체인지/.test(rm) && !['a', 'b', 'c', 'd'].some(k => new RegExp('(^|\\D)' + no(k) + '(\\D|$)').test(fit)), fit || rm.slice(0, 300)); await shut(P);
  // ⑥ 많은 날
  X = await seed(P, true); await boot(P); const s2 = await strip(P); await go(P, 'board'); await P.waitForTimeout(400); const m = await say(P, X.more[0]), mc = await say(P, X.c);
  rec('⑥ 한 동 10실이 넘으면 칸마다 쓰지 않고 띠 한 줄 · 초록 점은 켜지 않음', /정비 확인 ?14/.test(s2) && !/정비 확인/.test(m + mc) && !/ 입실 가능/.test(m + mc), s2.slice(0, 160) + ' // ' + m);
  rec('⑥ 그날도 [입실]은 묻는다', /끝낸 기록이 없습니다/.test(await ask(P, X.c))); await shut(P);
  // ⑧ 지난 기록을 못 읽는 동안
  await seed(P); await P.addInitScript(() => { const t = setInterval(() => { const B = window.OPS && OPS.Store && OPS.Store.backend; if (B && !B.__q) { B.__q = 1; const g = B.getMany; B.getMany = () => new Promise(() => {}); if (!g) B.__no = 1; } }, 5); }); await boot(P); await go(P, 'board'); await P.waitForTimeout(400); const pa = await say(P, X.a), pw = await ask(P, X.a);
  rec('⑧ 지난 기록을 읽는 중: 초록 점 없음 · [입실]은 묻는다', !/ 입실 가능/.test(pa) && /(읽는 중|끝낸 기록|청소 중)/.test(pw), pa + ' // ' + pw); await shut(P);
  const er = log.filter(x => /pageerror|^error/.test(x)); rec('Z 화면 오류 없음', !er.length, er.join(' | ')); await b.close();
  const { page: Q, log: l2 } = await open(b2 = await chromium.launch(), { role: 'mg', time: D + 'T13:30:00+09:00' }); X = await seed(Q); await boot(Q, '관리자'); await Q.evaluate(() => { const e = document.querySelector('[data-tab="ctl"]'); if (e) e.click(); }); await Q.waitForTimeout(700); const tx = await Q.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')), n = await Q.evaluate(D => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms).filter(x => /^퇴실/.test(x.stay)).length, D), h = (/퇴실 객실 정비 \d+실[^퇴]{0,30}/.exec(tx) || [''])[0];
  rec('⑤ 운영 요약: 퇴실 n실 = 오늘 퇴실만, 「지난 손님 정비 2실」은 따로', new RegExp(`퇴실 객실 정비 ${n}실 · 지난 손님 정비 2실`).test(h), h + ' / 오늘 퇴실 ' + n + (h ? '' : ' / ' + tx.slice(0, 200))); rec('Z2 화면 오류 없음', !l2.filter(x => /pageerror|^error/.test(x)).length, l2.slice(0, 2)); await b2.close();
  // ⑨ 룸메이드 휴대폰: 네 갈래(어제/그제 미완료 · 룸체인지 옛 방 · 재실 뒤 퇴실 · 연장 뒤 퇴실)가 내 방에 있고, 단추를 실제로 눌러 이어 치울 수 있음
  b2 = await chromium.launch(); const m1 = await open(b2, { role: 'hk', mobile: true, time: D + 'T13:30:00+09:00' }), Z = m1.page; await Z.setViewportSize({ width: 390, height: 900 });
  await Z.addInitScript(() => { window.claude = { use: async k => (k === 'user' ? { id: async () => 'u-m', me: async () => ({ name: '가메이드' }), isOwner: async () => false } : null) }; });
  X = await seed(Z); await Z.evaluate(([D, L]) => { const K = 'opsFrame:v1:roomDays', g = JSON.parse(localStorage.getItem(K)); g[D].assign = Object.assign({}, g[D].assign, Object.fromEntries(L.map(i => [i, '가메이드']))); localStorage.setItem(K, JSON.stringify(g)); }, [D, [X.a, X.b, X.c, X.d, X.x]]); await boot(Z, '키핑');
  await Z.evaluate(() => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-m', name: '가메이드', active: true, role: 'staff', departments: { code: 'HK' } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } }; OPS.SB = { from: () => q };
    OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: '가메이드', title: '룸메이드', lock() {} }; const n = document.getElementById('myName'); if (n) n.value = '가메이드'; });
  const paint = async () => { await Z.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await Z.waitForTimeout(500); }; await paint(); await Z.evaluate(() => { const n = document.querySelector('[data-fsasgok]'); if (n) n.click(); }); await Z.waitForTimeout(500);
  const cd = id => Z.evaluate(i => { const e = document.querySelector(`#fsView [data-fsrow="${i}"]`); return e ? e.innerText.replace(/\s+/g, ' ') + ' 〔' + [...e.querySelectorAll('button')].map(b => (b.dataset.svc || '') + ':' + b.innerText.replace(/\s+/g, ' ').trim()).join(' / ') + '〕' : ''; }, id), C = {}; for (const k of ['a', 'b', 'c', 'd', 'x']) C[k] = await cd(X[k]);
  rec('⑨ 메이드 내 방: 네 갈래 모두 카드가 있고 끝난 방으로 보이지 않음 · 「정비 확인」 방은 카드 없음', ['a', 'b', 'd', 'x'].every(k => C[k] && !/입실 가능|끝났/.test(C[k])) && !C.c, C);
  if (process.env.OUT) await Z.screenshot({ path: process.env.OUT + '/ready-maid.png', fullPage: true });
  const doc = id => Z.evaluate(k => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[k] || {}, D + '__' + id), press = async id => { await Z.evaluate(i => { const e = document.querySelector(`#fsView [data-fsrow="${i}"]`), b = e && [...e.querySelectorAll('button[data-svc]')].find(b => /start/i.test(b.dataset.svc)); if (b) b.click(); }, id); await Z.waitForTimeout(500); await Z.evaluate(() => { const w = document.getElementById('warnDlg'); if (w && w.open) w.querySelector('[data-warn="1"]').click(); }); await Z.waitForTimeout(700); await Z.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await Z.waitForTimeout(300); };
  await press(X.b); const q1 = await doc(X.b); await press(X.d); const q2 = await doc(X.d); await press(X.x); const q3 = await doc(X.x);
  rec('⑨ 룸체인지 옛 방 [시작]', q1.start && q1.start.uid === 'u-m', q1.start); rec('⑨ 재실 뒤 퇴실한 방 [시작] → 앞 재실 기록은 was에 남음', q2.start && q2.start.uid === 'u-m' && !q2.done && q2.was && q2.was.done, { s: q2.start, w: q2.was });
  rec('⑨ 연장했다가 비워진 방 [손님 나감 ▶ 시작] → 퇴실 완료와 시작이 새로 남음', q3.start && q3.co && q3.co.at > q3.ci.at && q3.start.at > q3.ci.at, { co: q3.co, s: q3.start, ci: q3.ci });
  rec('Z3 화면 오류 없음', !m1.log.filter(x => /pageerror|^error/.test(x)).length, m1.log.filter(x => /pageerror|^error/.test(x))); await b2.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1); })().catch(e => { console.log('[FAIL] 중단 — ' + e.stack); process.exit(1); }); let b2;
