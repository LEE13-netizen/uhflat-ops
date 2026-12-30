// 룸체인지 방 찾기를 거칠게 쓰기(2026-12-29 대표 "비정상적인 환경에서도 신뢰할 수 있는 시스템", web/room-move.js) — 가짜 호수 · 날짜만
//   ① 느린 망에서 연타 · 저장 중에 다른 직원 때문에 창이 다시 그려져도 등록 1번 · 키핑 업무 1건  ② 순서 시작도 같음
//   ③ 저장이 끊기면 "못 했습니다" · 적은 것 그대로 · 다시 누르면 1건만  ④ 보는 사이 다른 직원이 그 방으로 먼저 옮김 → 모르고 같은 방에 등록되지 않음
//   ⑤ 이상한 호수 · 같은 방 · 스크립트 글자  ⑥ 이 기기에 남은 순서 자료가 깨져도 창이 열림  ⑦ 순서 저장이 안 되는 기기  ⑧ 다른 날 · 새로고침 반복
const { chromium } = require('playwright'); const fs = require('fs'); const { open, S } = require('./ui-common.js');
const seed0 = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8')), D = '2026-12-02', d = k => new Date(Date.parse(D) + k * 864e5).toISOString().slice(0, 10);
let bad = 0, n = 0; const rec = (ok, t, x) => { n++; if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${t}${ok ? '' : ' — ' + String(JSON.stringify(x)).slice(0, 400)}`); };
const A = 'main-1002', NO = r => r.split('-')[1];
(async () => {
  const b = await chromium.launch(), free = Object.keys(seed0.property.main.rooms).filter(k => /^main-\d+$/.test(k) && k !== A).sort().slice(0, 4), [B, C, E, X] = free;
  // stays = {방: [[시작, 끝]…]}, state = {방: 오늘 상태}. 같은 타입 = A · B · C · E, X = 다른 타입(늘 비어 있음)
  const go = async (stays, state, vp, more) => {
    const s = JSON.parse(JSON.stringify(seed0)); Object.keys(s.property.main.rooms).forEach(k => { const r = s.property.main.rooms[k]; r.sheetType = [A, B, C, E].includes(k) ? '시험형 2인실' : '큰시험형 4인실'; delete r.hid; });
    [A, B, C, E, X].forEach(k => { s.stayIndex.main.rooms[k] = (stays[k] || []).map(x => [d(x[0]), d(x[1])]); Object.keys(s.roomDays).forEach(day => { delete (s.roomDays[day].rooms || {})[k]; }); if ((state || {})[k]) s.roomDays[D].rooms[k] = { stay: state[k] }; });
    if (more) more(s);
    const ctx = await b.newContext({ deviceScaleFactor: process.env.SHOT ? 2 : 1, viewport: vp || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', isMobile: !!vp && vp.width < 800, hasTouch: !!vp && vp.width < 800 });
    await ctx.addInitScript(([s]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [s]);
    const { page: p } = await open(b, { role: 'fo', keep: ctx, time: D + 'T10:50:00+09:00' });
    await p.evaluate(() => { window.__n = []; const A = window.OPS.Audit = window.OPS.Audit || {}; A.note = async (a, i) => { window.__n.push([a, i]); return 1; };
      const S = window.OPS.Store; window.__t = { ms: 0, fail: 0, seen: 0 }; for (const k of ['add', 'set', 'update', 'merge', 'mergeIf', 'addOnce']) { const f = S[k]; const g = async function (c, ...x) { const t = window.__t; t.seen++; if (t.ms) await new Promise(r => setTimeout(r, t.ms)); if (t.fail === true || (t.fail && t.fail === c)) throw new Error('Failed to fetch'); return f.call(S, c, ...x); }; Object.defineProperty(S, k, { configurable: true, get: () => g }); } });
    const o = { p, ctx,
      room: async () => { await p.evaluate(id => { const g = document.getElementById('dlg'); if (g.open) g.close(); const x = document.createElement('i'); x.dataset.room = id; document.getElementById('view').append(x); x.click(); }, A); await p.waitForTimeout(500); },
      rc: async () => { await o.room(); await p.locator('#dlgBody [data-rcroom="open"]').click(); await p.waitForTimeout(400); },
      txt: () => p.evaluate(() => (document.querySelector('#dlgBody .rmv') || {}).innerText || ''), why: v => p.selectOption('#rcRmWhy', v), hit: async q => { await p.locator('#dlgBody .rmv ' + q).first().click(); await p.waitForTimeout(500); },
      notes: a => p.evaluate(a => window.__n.filter(x => x[0] === a).map(x => x[1]), a), tasks: () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'))),
      warn: () => p.evaluate(() => { const w = document.getElementById('warnDlg'); return w && w.open ? w.innerText.replace(/\s+/g, ' ') : ''; }),
      stay: async (k, L) => { await p.evaluate(async ([k, L]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const x = await window.OPS.Store.get('stayIndex', 'main'); x.rooms[k] = L; x.at = Date.now(); delete x.id; await window.OPS.Store.set('stayIndex', 'main', x); window.__guardRole = g; }, [k, L.map(x => [d(x[0]), d(x[1])])]); await p.waitForTimeout(600); } };
    return o; };
  const ST = { [A]: '연박' }, me = [[-1, 5]];
  const FREE = { [A]: me, [B]: [], [C]: [], [E]: [] }, HKT = async o => (await o.tasks()).filter(t => /^룸체인지 /.test(t.title)), flash = o => o.p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
  const poke = (o, k) => o.p.evaluate(async ([D, k]) => { const t = window.__t.ms; window.__t.ms = 0; const g = window.__guardRole; window.__guardRole = 'HK'; await window.OPS.Store.set('roomSvc', D + '__' + k, { date: D, roomId: k, start: { at: Date.now(), by: 'x' }, log: [{ at: Date.now(), by: 'x', act: '청소 시작' }] }); window.__guardRole = g; window.__t.ms = t; }, [D, k]);
  const mash = (o, q, n) => o.p.evaluate(async ([q, n]) => { for (let i = 0; i < n; i++) { const b = document.querySelector('#dlgBody .rmv ' + q); if (b) b.click(); await new Promise(r => setTimeout(r, 40)); } }, [q, n]);
  { // ①
    const o = await go(FREE, ST); await o.rc(); await o.why('retouch'); await o.p.evaluate(() => { window.__t.ms = 700; }); const m = mash(o, '[data-rcroom="save"]', 30); await o.p.waitForTimeout(250); await poke(o, X); await m; await o.p.waitForTimeout(4000);
    const nt = await o.notes('room_change'), t = await HKT(o); rec(nt.length === 1 && t.length === 1, '① 느린 망 연타 30번 + 저장 중 다시 그려짐 = 등록 1번 · 키핑 업무 1건', { 기록: nt.length, 업무: t.length }); await o.ctx.close(); }
  { // ②
    const o = await go({ [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)); await o.rc(); await o.why('retouch'); await o.p.evaluate(() => { window.__t.ms = 700; }); const m = mash(o, '[data-rmv="start"]', 30); await o.p.waitForTimeout(250); await poke(o, X); await m; await o.p.waitForTimeout(4000);
    const nt = await o.notes('room_change'), t = await HKT(o), s = await o.txt(); rec(nt.length === 1 && t.length === 1 && /0\/2 끝남/.test(s), '② 순서 시작 연타 = 등록 1번 · 순서 목록 1개', { 기록: nt.length, 업무: t.length, s: s.slice(0, 80) }); await o.ctx.close(); }
  for (const [nm, c] of [['처음부터 끊김', true], ['업무는 저장되고 객실 기록에서 끊김', 'roomSvc']]) { // ③
    const o = await go(FREE, ST); await o.rc(); await o.why('retouch'); await o.p.locator('#rcRmMemo').fill('물 샘'); await o.p.evaluate(c => { window.__t.fail = c; }, c); await o.hit('[data-rcroom="save"]'); await o.p.waitForTimeout(900);
    const f = await flash(o), n1 = (await HKT(o)).length, open1 = !!(await o.txt()), memo = open1 ? await o.p.inputValue('#rcRmMemo') : '', dis = open1 && await o.p.locator('.rmv [data-rcroom="save"]').isDisabled(); await o.p.evaluate(() => { window.__t.fail = 0; });
    if (open1) { await o.hit('[data-rcroom="save"]'); await o.p.waitForTimeout(900); } const n2 = (await HKT(o)).length;
    rec(n2 === 1 && !dis && (c === true ? /등록하지 못했습니다/.test(f) && open1 && memo === '물 샘' && n1 === 0 : /판에 남기지 못했습니다/.test(await o.p.evaluate(() => (document.querySelector('.rcresv') || {}).innerText || ''))), '③ ' + nm + ' → 알려 줌 · 다시 눌러도 업무 1건', { n1, n2, open1, memo, dis, r: await o.p.evaluate(() => (document.querySelector('.rcresv') || {}).innerText || '') }); await o.ctx.close(); }
  { // ④ 내가 보는 사이 옆 사람이 같은 방으로 먼저 등록
    const o = await go(FREE, ST); await o.rc(); await o.why('guest'); const p0 = await o.p.evaluate(() => window.OPS.RoomMove.pick());
    await o.p.evaluate(async ([D, to]) => { const g = window.__guardRole; window.__guardRole = 'FO'; await window.OPS.Store.set('roomSvc', D + '__main-1101', { date: D, roomId: 'main-1101', rmChg: { to, at: Date.now(), by: 'x', live: false, why: 'guest' }, log: [{ at: Date.now(), by: 'x', act: '룸체인지 등록(→ ○○호)' }] }); window.__guardRole = g; }, [D, p0]); await o.p.waitForTimeout(700);
    const p1 = await o.p.evaluate(() => window.OPS.RoomMove.pick()), t = await o.txt(); rec(p1 !== p0 && !(await o.p.locator(`.rmv [name="rmPick"][value="${p0}"]`).count()) && /그 사이 쓸 수 없게/.test(t), '④ 고른 방을 옆 사람이 먼저 가져가면 빠지고, 바뀌었다고 말함', { p0, p1, t: t.slice(0, 200) });
    await o.p.locator('.rmv [name="rmPick"][value=""]').check(); await o.p.waitForTimeout(200); await o.p.locator('#rcRmToNo').fill(NO(p0)); await o.hit('[data-rcroom="save"]'); const w = await o.warn(); rec(/1101호 손님이 룸체인지로 옮긴 방/.test(w) && !(await o.notes('room_change')).length, '④ 그 방을 직접 적어도 등록 전에 물음', w);
    await o.ctx.close(); }
  { // ⑤
    const o = await go(FREE, ST); await o.rc(); await o.why('guest'); await o.hit('.rmno input[type=radio]'); const R = [];
    for (const v of ['', 'abc', '99999', '-1', '１００３', ' ', NO(A), '<img src=x onerror=window.__x=1>']) { await o.p.locator('#rcRmToNo').fill(v); await o.hit('[data-rcroom="save"]'); const w = await o.warn(); if (w) await o.p.locator('#warnDlg [data-warn="0"]').click(); await o.p.waitForTimeout(150); R.push([v, (await o.notes('room_change')).length, !!w]); }
    rec(R.every(x => x[1] === 0), '⑤ 이상한 호수 · 빈칸 · 같은 방 = 등록 0', R); await o.p.locator('#rcRmToNo').fill(NO(C)); await o.p.locator('#rcRmMemo').fill('<img src=x onerror=window.__x=1>"\'&'); await o.hit('[data-rcroom="save"]'); await o.p.waitForTimeout(900); await o.room();
    rec(!(await o.p.evaluate(() => window.__x)) && (await o.notes('room_change')).length === 1, '⑤ 메모의 스크립트 글자는 글자로만'); await o.ctx.close(); }
  { // ⑥ ⑦ ⑧
    const o = await go(FREE, ST), K = 'opsFrameUi:rcPlan', out = [];
    for (const v of ['{', 'null', '5', '"x"', '[null]', '[{}]', JSON.stringify([{ room: A, at: Date.parse(D + 'T10:00:00+09:00') }]), JSON.stringify([{ room: A, at: Date.parse(D + 'T10:00:00+09:00'), steps: [{}] }]), JSON.stringify([{ room: A, at: Date.parse(D + 'T10:00:00+09:00'), steps: [] }]), JSON.stringify([{ room: A, at: Date.parse(D + 'T10:00:00+09:00'), steps: [{ from: 'main-9999', to: 'x', s: D, e: d(2), lead: 1, see: 't' }] }])]) {
      const r = await o.p.evaluate(([K, v]) => { const k = Object.keys(localStorage).find(x => x.endsWith('rcPlan')) || K; localStorage.setItem(k, v); try { window.OPS.RoomMove.reset(); return (window.OPS.RoomMove.box('main-1002') || '').length > 50 ? 'ok' : 'empty'; } catch (e) { return 'ERR ' + e.message; } }, [K, v]); out.push([v.slice(0, 40), r]); }
    rec(out.every(x => x[1] === 'ok'), '⑥ 이 기기에 남은 순서 자료가 깨져도 창이 열림', out.filter(x => x[1] !== 'ok')); await o.ctx.close();
    const q = await go({ [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)); await q.rc(); await q.why('guest'); await q.p.evaluate(() => { const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/rcPlan/.test(k)) throw new DOMException('QuotaExceededError'); return s.call(this, k, v); }; }); await q.hit('[data-rmv="start"]'); await q.p.waitForTimeout(900); const t = await q.txt();
    rec((await q.notes('room_change')).length === 1 && /끝남/.test(t) && /저장하지 못했습니다/.test(t), '⑦ 순서를 저장 못 하는 기기: 등록은 1번 · 순서가 보이거나 못 남겼다고 말함', t.slice(0, 120)); await q.ctx.close();
    const z = await go({ [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)); await z.rc(); await z.why('guest'); await z.hit('[data-rmv="start"]'); await z.p.waitForTimeout(900); let ok = 0; for (let i = 0; i < 5; i++) { await z.p.reload(); await z.p.waitForTimeout(700); await z.room(); if (/0\/2 끝남/.test(await z.txt())) ok++; }
    rec(ok === 5, '⑧ 다섯 번 새로고침해도 순서가 그대로', ok); await z.ctx.close(); }
  await b.close(); console.log(`ui-roommove-hard ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('[ERROR] ' + e.message); process.exit(1); });
