// 2026-12-27 대표 결정 530 = 가 화면 시험 — 「금일 입실」에서 바로 입실 · 입실 전 방 바꾸기(DB 규칙 0107)
//   설계: docs/당일입실-530-설계메모.md. 서버 함수 guest_first_*는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음 — 진짜 규칙은 tools/qa/sql/0107-first-checkin-local.sh). 이름 · 번호는 모두 지어낸 값.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
// 빈방 24개를 만든다(연박 방의 그날 줄 · 투숙 기간표에서 뺌) + 타입 이름(지어낸 값)
{ const P = seed.property.main.rooms, R0 = seed.roomDays[D].rooms, TY = ['더블', '트윈', '패밀리']; Object.keys(P).sort().forEach((k, i) => { P[k].type = TY[i % 3]; });
  ['main', 'annex'].forEach(b => Object.keys(R0).filter(k => k.startsWith(b + '-') && R0[k].stay === '연박').sort().slice(5, 17).forEach(k => { Object.values(seed.roomDays).forEach(d => { if (d.rooms) delete d.rooms[k]; if (d.cleanSheet) delete d.cleanSheet[k]; }); Object.values(seed.stayIndex || {}).forEach(x => { if (x && x.rooms) delete x.rooms[k]; }); })); }
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const INS = ids.filter(k => rooms[k].stay === '입실'), IN = INS[0], IN2 = INS[1], OI = ids.find(k => rooms[k].stay === '퇴실·입실'), ST = ids.find(k => rooms[k].stay === '연박');
const FREES = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort(), FREE = FREES[0], FREE2 = FREES[1];
const no = id => id.split('-')[1];
const FAKE = ([mode, L]) => {   // mode: true(개인 계정) · false(공용 PIN) · "none"(0107 없는 서버)
  const G = window.__g = { calls: [], fail: '' };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); }, maybeSingle() { return Promise.resolve({ data: null }); } };
  const S = window.OPS.Store, ok = data => ({ data, error: null }), as = async f => { const g = window.__guardRole; window.__guardRole = 'MG'; try { return await f(); } finally { window.__guardRole = g; } };
  const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), all = () => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:manualStays') || '{}')).map(([id, d]) => Object.assign({ id }, d));
  const doc = (room, ci, out, pre) => as(() => S.set('manualStays', room + '__' + ci, { roomId: room, b: room.split('-')[0], no: room.split('-')[1], start: ci, nights: days(ci, out), memo: '', at: Date.now(), pre }));
  G.pre = (id, x) => as(() => { const m = all().find(d => d.id === id); return S.set('manualStays', id, Object.assign({}, m, { pre: Object.assign({}, m.pre, x) })); });
  G.doc = doc; G.all = all;
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push([fn, a]);
    if (/^guest_first_/.test(fn) && mode === 'none') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
    if (fn === 'guest_first_can') return ok(mode === true);
    if (/^guest_first_(put|move)$/.test(fn) && G.fail) { const m = G.fail; G.fail = ''; return { data: null, error: typeof m === 'string' ? { code: '23P01', message: m } : m }; }
    if (fn === 'guest_first_put') { const p = a.p; await doc(p.room, p.ci, p.out, { k: 'new', at: Date.now(), key: p.key }); L.push({ room: p.room, ci: p.ci, out: p.out, nights: days(p.ci, p.out), state: 'future', name: p.name, platform: p.platform }); return ok({ doc: p.room + '__' + p.ci }); }
    if (fn === 'guest_first_move') { const g = L.find(x => x.room === a.p_room && x.ci === a.p_ci), m = all().find(d => d.roomId === a.p_room && d.start === a.p_ci), from = m ? m.pre.from : a.p_room; if (m) await as(() => S.remove('manualStays', m.id)); g.room = a.p_new; if (from === a.p_new) return ok({ doc: null }); await doc(a.p_new, a.p_ci, g.out, Object.assign({ k: from ? 'move' : 'new', at: Date.now() }, from ? { from } : {})); return ok({ doc: a.p_new + '__' + a.p_ci }); }
    if (fn === 'guest_first_cancel') { await as(() => S.remove('manualStays', a.p_doc)); return ok({ ok: true }); }
    if (fn === 'guest_first_same') return ok({ ok: true });
    if (fn === 'guest_recon') { const rows = L.filter(g => g.ci >= a.p_from && g.ci <= a.p_to).map(g => mode ? g : Object.assign({}, g, { name: undefined })); return ok({ rows, full: !!mode, n: rows.length, lastSync: null }); }
    return ok({ rows: [] });
  } };
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const tile = (p, id) => p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const w = e.querySelector('.bsw'), t = e.querySelector('.bst'); return { w: w ? w.textContent : '', tag: t ? t.textContent : '' }; }, id);
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const dplus = n => new Date(Date.parse(D + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const LIST = [{ room: IN, ci: D, out: dplus(2), nights: 2, platform: '아고다', state: 'future', name: '가짜오늘' }, { room: IN2, ci: D, out: dplus(1), nights: 1, platform: '부킹닷컴', state: 'future', name: 'FAKE, ALEX' }, OI && { room: OI, ci: D, out: dplus(1), nights: 1, platform: '야놀자', state: 'future', name: '가짜퇴입' }].filter(Boolean);
const rowTxt = (p, id) => p.evaluate(id => { const r = [...document.querySelectorAll('.arrcard .arr-r')].find(e => e.querySelector('.arr-no').dataset.room === id); return r ? { t: r.textContent.replace(/\s+/g, ' ').trim(), hot: !!r.querySelector('.arr-tag.hot'), fold: !!r.closest('details'), b: [...r.querySelectorAll('button[data-wk]')].map(b => b.dataset.wk) } : null; }, id);
const dlg = p => p.evaluate(() => { const d = document.getElementById('wkDlg'); if (!d || !d.open) return null; const go = d.querySelector('[data-wk="go"]'); return { h: d.querySelector('h3').textContent, rooms: [...d.querySelectorAll('.wkr button')].map(b => b.dataset.id), on: (d.querySelector('.wkr [aria-pressed="true"]') || { dataset: {} }).dataset.id || '', go: go.textContent, off: go.disabled, err: (d.querySelector('.wke') || {}).textContent || '', name: (d.querySelector('#wkName') || {}).value, out: (d.querySelector('#wkOutT') || {}).textContent, w: d.querySelector('.wkw').textContent, day: (d.querySelector('[data-wk="day"][aria-pressed="true"]') || { dataset: {} }).dataset.v }; });
const click = (p, s) => p.evaluate(s => { const b = document.querySelector(s); if (b) b.click(); return !!b; }, s);
const calls = (p, fn) => p.evaluate(fn => window.__g.calls.filter(c => c[0] === fn).map(c => c[1]), fn);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (role, mode, who, vp, time) => {
    const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(time || `${D}T15:00:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.addScriptTag({ url: 'web/audit.js' }); await p.evaluate(FAKE, [mode, LIST]); if (who) await login(p, who); await kick(p);
    await click(p, '[data-tab="board"]'); await p.waitForTimeout(400); await click(p, 'button[data-bf="c-in"]'); await p.waitForTimeout(800); await kick(p);
    return { ctx, p };
  };
  const FO = { uid: 'u-f', name: '이프론', dept: 'FO' }, NM = '가짜당일';
  { const { ctx, p } = await start('fo', true, FO);
    const has = await p.evaluate(() => ({ n: document.querySelectorAll('.arrcard [data-wk="new"]').length, miss: document.querySelectorAll('[data-arrmiss]').length })), r0 = await rowTxt(p, IN2);
    rec('① 개인 계정: [＋ 당일 손님 입실] 1개 · 줄마다 [방 바꾸기] · 예전 [목록에 없는 손님]은 없음', has.n === 1 && has.miss === 0 && r0 && r0.b.includes('move'), JSON.stringify({ has, r0 }));
    await click(p, '[data-wk="new"]'); await p.waitForTimeout(300); let d = await dlg(p);
    const busyIds = ids.filter(k => rooms[k].stay && rooms[k].stay !== '공실');
    rec('② 창: 묵는 방 · 퇴실 전 · 오늘 들어올 방은 목록에 없음 · 1박 기본 · 윙스 안 올렸으면 그렇게 밝힘 · 단추 잠김', d && d.rooms.includes(FREE) && !d.rooms.some(x => busyIds.includes(x)) && /12\/3/.test(d.out) && /윙스 대조 전/.test(d.w) && d.off && /방을 골라/.test(d.go), JSON.stringify(Object.assign({}, d, { rooms: d && d.rooms.length })));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/wk-pc-form.png' });
    await click(p, `#wkDlg [data-id="${FREE}"]`); await p.fill('#wkName', NM); d = await dlg(p);
    rec('② 방 · 성함을 넣으면 단추 = "○○호 입실"', d.on === FREE && !d.off && d.go === no(FREE) + '호 입실', JSON.stringify({ on: d.on, go: d.go }));
    // ③ 그사이 다른 직원이 준 방
    await p.evaluate(([r, a, o]) => window.__g.doc(r, a, o, { k: 'new', at: Date.now() }), [FREE, D, dplus(1)]); await p.waitForTimeout(700); d = await dlg(p);
    rec('③ 고른 방을 다른 직원이 주면: 선택 풀림 · 목록에서 빠짐 · 까닭 한 줄 · 단추 잠김 · 성함 그대로', d && !d.on && !d.rooms.includes(FREE) && /방금 다른 손님이 배정된 방/.test(d.err) && d.off && d.name === NM, JSON.stringify(Object.assign({}, d, { rooms: 0 })));
    await click(p, `#wkDlg [data-id="${FREE2}"]`); await p.evaluate(m => { window.__g.fail = m; }, no(FREE2) + '호: 방금 다른 손님이 배정된 방입니다 — 다른 방을 골라 주십시오'); await click(p, '#wkDlg [data-wk="go"]'); await p.waitForTimeout(500); d = await dlg(p);
    rec('③ 서버가 거절해도(두 명이 동시에) 같은 안내 · 창 그대로 · 입실 기록 없음', d && /다른 방을 골라/.test(d.err) && !d.on && d.name === NM && !((await svcDoc(p, FREE2)) || {}).ci, JSON.stringify(d && d.err));
    // ③-2 예약표 연동이 잠금을 오래 쥐어 서버가 8초에 끊음(57014) → 까닭 한 줄 · 적은 것 그대로
    { const Z = d.rooms.slice().reverse().find(x => x !== FREE && x !== FREE2 && /^main-/.test(x)); await click(p, `#wkDlg [data-id="${Z}"]`); await p.evaluate(() => { window.__g.fail = { code: '57014', message: 'canceling statement due to statement timeout' }; }); await click(p, '#wkDlg [data-wk="go"]'); await p.waitForTimeout(500); d = await dlg(p);
      rec('③ 연동 중이라 늦으면 "예약표를 반영하는 중" 안내 · 방과 성함 그대로 · 다시 누를 수 있음', d && /예약표를 반영하는 중/.test(d.err) && d.on === Z && d.name === NM && !d.off, JSON.stringify(d && d.err)); }
    // ④ 넣고 입실
    const X = d.rooms.find(x => x !== FREE && x !== FREE2 && /^main-/.test(x)); await click(p, `#wkDlg [data-id="${X}"]`); await click(p, '#wkDlg [data-wk="n"][data-v="2"]'); await p.evaluate(() => { const g = document.querySelector('#wkDlg [data-wk="go"]'); g.click(); g.click(); }); await p.waitForTimeout(1000); await kick(p);
    const puts = (await calls(p, 'guest_first_put')).filter(c => c.p.room === X), s1 = await svcDoc(p, X), t1 = await tile(p, X), r1 = await rowTxt(p, X);
    rec('④ [○○호 입실](두 번 눌러도 한 번) → 넣기 1번 + 기존 [입실] 기록 · 창 닫힘', puts.length === 1 && puts[0].p.out === dplus(2) && puts[0].p.name === NM && puts[0].p.key && s1 && s1.ci && !(await dlg(p)), JSON.stringify(puts));
    rec('④ 판 = "입실 완료 · 예약표 전" · 줄은 접지 않고 노란 "예약표에 적어 주세요 · 날짜"', t1 && t1.w === '입실 완료' && t1.tag === '예약표 전' && r1 && !r1.fold && !r1.hot && /예약표에 적어 주세요/.test(r1.t) && /12\/2~12\/4/.test(r1.t) && !r1.b.includes('cancel'), JSON.stringify({ t1, r1 }));
    const leak = await p.evaluate(nm => Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k => ((localStorage.getItem(k) || '') + (sessionStorage.getItem(k) || '')).includes(nm)), NM);
    rec('④ 성함은 이 기기 저장 · 업무 기록 어디에도 남지 않음', leak.length === 0, JSON.stringify(leak));
    // ⑤ 방 바꾸고 입실
    await click(p, `[data-wk="move"][data-id="${IN2}"]`); await p.waitForTimeout(300); d = await dlg(p); const Y = d.rooms.find(x => x !== FREE && x !== X && /^main-/.test(x));
    rec('⑤ [방 바꾸기] 창: 지금 방 · 성함 · 단추 둘', new RegExp(no(IN2)).test(d.h) && !d.rooms.includes(IN2) && !d.rooms.includes(X), JSON.stringify({ h: d.h, n: d.rooms.length }));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/wk-pc-move.png' });
    await click(p, `#wkDlg [data-id="${Y}"]`); await click(p, '#wkDlg [data-wk="go"]'); await p.waitForTimeout(1000); await kick(p);
    const mv = await calls(p, 'guest_first_move'), tO = await tile(p, IN2), tN = await tile(p, Y), rN = await rowTxt(p, Y), rO = await rowTxt(p, IN2), sN = await svcDoc(p, Y), sO = await svcDoc(p, IN2);
    rec('⑤ 바꾸고 입실 → 새 방 입실 기록 · 옛 방은 바로 공실(입실 줄 없음) · "예약표도 고쳐 주세요 · 옛 → 새"', mv.length === 1 && mv[0].p_new === Y && sN && sN.ci && !(sO && sO.ci) && tN.w === '입실 완료' && (!tO || !tO.tag) && !rO && rN && /예약표도 고쳐 주세요/.test(rN.t) && rN.t.includes(no(IN2) + '호 → ' + no(Y) + '호'), JSON.stringify({ tO, tN, rO, rN }));
    await click(p, '[data-wk="new"]'); await p.waitForTimeout(300); d = await dlg(p); rec('⑤ 비운 옛 방은 다른 당일 손님에게 줄 수 있음', d.rooms.includes(IN2) && !d.rooms.includes(Y), ''); await click(p, '#wkDlg [data-wk="close"]');
    // 창을 닫자마자 다시 열어도(늦게 오는 close 신호) 고른 방이 남음 — 한 번에 이어 누름
    await p.evaluate(r => { const c = s => document.querySelector(s).click(); c('[data-wk="new"]'); c('#wkDlg [data-wk="close"]'); c('[data-wk="new"]'); }, 0); await p.waitForTimeout(400); d = await dlg(p); const Q = d.rooms[0]; await click(p, `#wkDlg [data-id="${Q}"]`); d = await dlg(p);
    rec('⑤ 닫자마자 다시 연 창도 방이 골라짐', d && d.on === Q, JSON.stringify(d && d.on)); await click(p, '#wkDlg [data-wk="close"]'); await p.waitForTimeout(200);
    // ⑥ 방만 바꾸기 → 되돌리기
    await click(p, `[data-wk="move"][data-id="${IN}"]`); await p.waitForTimeout(300); await click(p, `#wkDlg [data-id="${IN2}"]`); await click(p, '#wkDlg [data-wk="only"]'); await p.waitForTimeout(900); await kick(p);
    let r6 = await rowTxt(p, IN2); const s6 = await svcDoc(p, IN2);
    rec('⑥ [방만 바꾸기] → 입실 기록 없이 새 방 입실 대기 · [원래 방으로]', r6 && r6.b.includes('back') && /입실/.test(r6.t) && !(s6 && s6.ci) && !(await rowTxt(p, IN)), JSON.stringify(r6));
    await click(p, '[data-wk="back"]'); await p.waitForTimeout(900); await kick(p); r6 = await rowTxt(p, IN);
    rec('⑥ [원래 방으로] → 표시 없이 처음 그대로', r6 && !/예약표/.test(r6.t) && !(await rowTxt(p, IN2)), JSON.stringify(r6));
    // ⑦ 예약표와 다를 때 · 30분
    await p.clock.runFor(31 * 60e3); await kick(p); const r7 = await rowTxt(p, Y); rec('⑦ 30분이 지나면 빨강 "예약표에 아직 ○○호 · n분 지남"', r7 && r7.hot && /예약표에 아직 \d+호 · 3\d분 지남/.test(r7.t), r7 && r7.t);
    await p.evaluate(([a, f]) => window.__g.pre(a, { other: f }), [X + '__' + D, IN2]); await p.evaluate(a => window.__g.pre(a, { conf: 1 }), Y + '__' + D); await p.waitForTimeout(500); await kick(p);
    const rX = await rowTxt(p, X), rY = await rowTxt(p, Y);
    rec('⑦ 예약표가 다른 방 → [예약표대로 ○○호] · 성함이 다름 → [같은 손님입니다]', rX && rX.hot && /예약표는/.test(rX.t) && rX.b.includes('other') && rY && /예약표 성함이 다릅니다/.test(rY.t) && rY.b.includes('same'), JSON.stringify({ rX, rY }));
    if (process.env.SHOT) for (const w of [1440, 390]) {   // 그림(커맨드 센터 「금일 입실」 탭과 같은 모양): 카드를 .ccarr 안에 넣어 찍는다
      await p.setViewportSize({ width: w, height: w > 600 ? 900 : 844 }); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); const o = OPS.Chat; window.__cs = o; OPS.Chat = Object.assign({}, o, { state: () => ({ on: true }) });
        const x = document.createElement('div'); x.id = 'shot530'; x.style.cssText = 'position:fixed;inset:0;z-index:99999;overflow:auto;background:var(--bg);padding:10px'; x.innerHTML = `<div style="max-width:${innerWidth > 600 ? 620 : 390}px">${(OPS.CCTabs.arr() || {}).html || '없음'}</div>`; x.querySelectorAll('.arryd,.arrun').forEach(e => e.remove()); [...x.querySelectorAll('.arrlist:not(.arrpre) .arr-r')].slice(4).forEach(e => e.remove()); document.body.appendChild(x); });
      await p.screenshot({ path: process.env.SHOT + `/wk-cc-${w}.png` }); await p.evaluate(() => { document.getElementById('shot530').remove(); OPS.Chat = window.__cs; }); }
    await click(p, '[data-wk="same"]'); await p.waitForTimeout(500); rec('⑦ [같은 손님입니다] → 서버에 그 줄만', JSON.stringify(await calls(p, 'guest_first_same')) === JSON.stringify([{ p_doc: Y + '__' + D }]), '');
    await click(p, '[data-wk="other"]'); await p.waitForTimeout(1200); await kick(p); const sx = await svcDoc(p, X), sz = await svcDoc(p, IN2);
    rec('⑦ [예약표대로] → 옛 방 입실 취소 · 손님 줄 뺌 · 예약표 방에 입실', !(sx && sx.ci) && (await calls(p, 'guest_first_cancel')).some(c => c.p_doc === X + '__' + D) && sz && sz.ci, JSON.stringify({ sx: sx && sx.ci, sz: sz && !!sz.ci }));
    // ⑫ 다른 화면: 내일 청소표 만들기 앞 · 일일 정산 위
    await click(p, '[data-tab="svc"]'); await p.waitForTimeout(500); await click(p, '[data-ctm="open"]'); await p.waitForTimeout(900);
    const ct = await p.evaluate(() => (document.querySelector('#ctmCard') || {}).textContent || ''), nY = await p.evaluate(D => window.__g.all().filter(m => m.pre && !m.pre.seen && m.start < D).length, dplus(1));
    rec('⑫ 내일 청소표 만들기: "예약표에 없는 방 n실: 호수" 먼저', nY > 0 && new RegExp('예약표에 없는 방 ' + nY + '실').test(ct) && ct.includes(no(Y)), ct.slice(0, 160));
    await p.evaluate(([r, D, o]) => window.__g.doc(r, D, o, { k: 'new', at: Date.now() }), [X, D, dplus(1)]);
    const q = await ctx.newPage(); q.on('pageerror', e => errs.push('settle: ' + e.message)); await q.clock.install({ time: new Date(D + 'T16:00:00+09:00') }); await q.goto('http://127.0.0.1:8765/settle/index.html?grade=detail&d=' + D); await q.waitForTimeout(1200);
    const fl = await q.evaluate(() => { const e = document.getElementById('firstLine'); return e && !e.hidden ? e.textContent : ''; });
    rec('⑫ 일일 정산: "예약표에 없는 입실 2건(호수 · 날짜)" — 방만 바꾼 손님은 세지 않음', /예약표에 없는 입실 2건/.test(fl) && fl.includes(no(X) + '호') && !fl.includes(no(Y) + '호'), fl);
    await ctx.close(); }
  { const { ctx, p } = await start('fo', false, { uid: 'u-pin', name: '프론트 공용', dept: 'FO', kind: 'dept' });
    const z = await p.evaluate(() => ({ wk: document.querySelectorAll('[data-wk]').length, t: (document.querySelector('.arrlogin') || {}).textContent || '' }));
    rec('⑧ 공용 PIN: 단추 없음 · "개인 계정으로 로그인"', z.wk === 0 && /개인 계정으로 로그인/.test(z.t), JSON.stringify(z)); await ctx.close(); }
  { const { ctx, p } = await start('fo', 'none', FO);
    const z = await p.evaluate(() => ({ wk: document.querySelectorAll('[data-wk]').length, miss: document.querySelectorAll('[data-arrmiss]').length, login: !!document.querySelector('.arrlogin'), nm: [...document.querySelectorAll('.arrcard .arr-nm')].map(e => e.textContent).join(' ') }));
    rec('⑨ 0107이 없는 서버: 지금 화면 그대로([목록에 없는 손님]) · 다른 손님 정보도 그대로', z.wk === 0 && z.miss === 1 && !z.login && /가짜|FAKE/.test(z.nm), JSON.stringify(z)); await ctx.close(); }
  { const { ctx, p } = await start('fo', true, FO, { width: 390, height: 844 });
    const m = await p.evaluate(() => { const c = document.querySelector('.arrcard'), rs = [...c.querySelectorAll('.arr-r')]; return { over: rs.filter(r => r.scrollWidth > r.clientWidth + 1).length, min: Math.min(...[...c.querySelectorAll('.arr-act .btn,.arrnew')].map(b => b.getBoundingClientRect().height)) }; });
    if (process.env.SHOT) await (await p.$('.arrcard')).screenshot({ path: process.env.SHOT + '/wk-ph-list.png' });
    await click(p, '[data-wk="new"]'); await p.waitForTimeout(400); await click(p, `#wkDlg [data-id="${FREE}"]`); await p.fill('#wkName', NM);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/wk-ph-form.png' });
    const w = await p.evaluate(() => { const d = document.getElementById('wkDlg'), g = d.querySelector('[data-wk="go"]').getBoundingClientRect(); return { over: d.scrollWidth > d.clientWidth + 1, min: Math.min(...[...d.querySelectorAll('button,input:not([type=date]),select,summary')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect().height)), go: g.bottom <= innerHeight + 1 && g.top > 0 }; });
    rec('⑩ 휴대폰 390px: 줄 · 창 넘침 0 · 단추 44px 이상 · [입실] 단추가 늘 보임', m.over === 0 && m.min >= 44 && !w.over && w.min >= 44 && w.go, JSON.stringify({ m, w })); await ctx.close(); }
  { const { ctx, p } = await start('fo', true, FO, null, `${dplus(1)}T01:00:00+09:00`);
    await p.evaluate(() => { const c = document.querySelector('button[data-bf="c-in"]'); if (c && c.getAttribute('aria-pressed') !== 'true') c.click(); }); await p.waitForTimeout(600);
    await click(p, '[data-wk="new"]'); await p.waitForTimeout(300); const d = await dlg(p); await click(p, `#wkDlg [data-id="${FREE}"]`); await p.fill('#wkName', NM); await click(p, '#wkDlg [data-wk="go"]'); await p.waitForTimeout(900);
    const c = await calls(p, 'guest_first_put'), s = await svcDoc(p, FREE);
    rec('⑪ 01:00: 처음 값 = 어젯밤 손님(어제 날짜 1박) → 어제 날짜로 넣고 입실', d && d.day === D && c.length === 1 && c[0].p.ci === D && c[0].p.out === dplus(1) && s && s.ci, JSON.stringify({ day: d && d.day, c })); await ctx.close(); }
  { // ⑬ 결정 531 = 가: 윙스에만 있는 오늘 예약 → [이 손님 입실] → 채워진 창 → 사람이 [입실]
    const { ctx, p } = await start('fo', true, FO, { width: 1280, height: 900 });
    for (const u of ['js/settle/sdb.js', 'settle/db-recon.js']) await p.addScriptTag({ url: u });
    const up = async () => { const b64 = await p.evaluate(async ([rows]) => { await window.OPS.Rooms.need('xlsx'); const X = window.XLSX, head = ['예약번호', 'OTA번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '거래처', '상태', '예약자전화'];
      const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['입실 - 금일입실'], ['UH 서초(가짜)'], head].concat(rows)), 'S'); const u8 = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })); let s = ''; u8.forEach(c => { s += String.fromCharCode(c); }); return btoa(s); },
      [[['WW0001', 'OT5550001', no(FREE), '가짜윙스일', D, dplus(3), 3, '아고다', 'RR', '01099998888'], ['WW0002', '', '', '가짜윙스이', D, dplus(1), 1, '부킹닷컴', 'RR', ''], ['WW0003', 'OT5550003', no(ids.find(k => rooms[k].stay === '연박')), '가짜윙스삼', D, dplus(1), 1, '아고다', 'RR', ''], ['WW0004', 'OT5550004', '', '가짜취소', D, dplus(1), 1, '아고다', 'CX', '']]]);
      await p.setInputFiles('#arrWf', { name: 'w.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(b64, 'base64') }); await p.waitForTimeout(1500); };
    const wl = () => p.evaluate(() => [...document.querySelectorAll('.wkwl > div')].map(e => e.textContent.replace(/\s+/g, ' ')));
    await up(); let L = await wl(); const at = L.findIndex(x => /가짜윙스일/.test(x));
    rec('⑬ 윙스에만 있는 오늘 예약마다 성함 · 박수 · 플랫폼 · 윙스 방 + [이 손님 입실](취소 줄에는 없음)', at >= 0 && /3박 · 아고다 · 윙스 .*\d호.*이 손님 입실/.test(L[at]) && L.some(x => /가짜윙스이.*방 배정 전/.test(x)) && !L.some(x => /가짜취소/.test(x)) && !(await p.evaluate(() => document.querySelector('.arrun').textContent)).includes('0004'), JSON.stringify(L));
    const mem = await p.evaluate(() => Object.values(localStorage).concat(Object.values(sessionStorage)).join('') + JSON.stringify(window.__g.calls)); rec('⑬ 성함 · 전체 번호가 이 기기 저장 · 서버 호출(감사 기록 포함)에 없음', !/가짜윙스|OT5550001|0109999/.test(mem), '');
    if (process.env.SHOT) { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); const e = document.querySelector('.arrcard .arrun'); e.scrollIntoView({ block: 'center' }); }); await (await p.$('.arrcard .arrun')).screenshot({ path: process.env.SHOT + '/wk-wings-list.png' }); }
    await click(p, `[data-wk="wings"][data-v="${at}"]`); await p.waitForTimeout(400); let d = await dlg(p); const f = await p.evaluate(() => [document.getElementById('wkRes').value, document.getElementById('wkPlat').value]);
    rec('⑬ 창: 성함 · 퇴실일 · 플랫폼 번호 · 플랫폼이 채워지고 윙스 방이 골라짐 · 아직 아무것도 저장 안 함', d && d.name === '가짜윙스일' && /12\/5/.test(d.out) && f[0] === 'OT5550001' && /아고다/.test(f[1]) && d.on === FREE && !d.off && !(await calls(p, 'guest_first_put')).length, JSON.stringify({ d: Object.assign({}, d, { rooms: 0 }), f }));
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/wk-wings-form.png' });
    await click(p, '#wkDlg [data-wk="go"]'); await p.waitForTimeout(1000); const c = await calls(p, 'guest_first_put'), s = await svcDoc(p, FREE), L2 = await wl();
    rec('⑬ 사람이 [입실]을 누르면 넣고 입실 · 그 줄이 목록에서 빠짐 · 연락처는 보내지 않음', c.length === 1 && c[0].p.resNo === 'OT5550001' && c[0].p.out === dplus(3) && s && s.ci && L2.length === L.length - 1 && !/0109999/.test(JSON.stringify(c)), JSON.stringify({ c, L2 }));
    await click(p, `[data-wk="wings"][data-v="${L2.findIndex(x => /가짜윙스이/.test(x))}"]`); await p.waitForTimeout(300); d = await dlg(p); rec('⑬ 윙스 방 배정 전 · 플랫폼 번호 없음 → 방을 골라야 하고 번호는 비움(윙스 자체 번호를 넣지 않음)', d && !d.on && d.off && (await p.evaluate(() => document.getElementById('wkRes').value)) === '', JSON.stringify(d && d.go)); await click(p, '#wkDlg [data-wk="close"]');
    const i3 = L2.findIndex(x => /가짜윙스삼/.test(x)); if (i3 >= 0) { await click(p, `[data-wk="wings"][data-v="${i3}"]`); await p.waitForTimeout(300); d = await dlg(p); rec('⑬ 윙스 방에 들어갈 수 없으면 까닭 한 줄 · 고르지 않음', d && !d.on && /윙스에는/.test(await p.evaluate(() => document.getElementById('wkRooms').textContent)), ''); await click(p, '#wkDlg [data-wk="close"]'); } else rec('⑬ 윙스 방에 들어갈 수 없으면 까닭 한 줄', false, JSON.stringify(L2));
    await p.reload(); await p.waitForTimeout(900); rec('⑬ 새로고침하면 성함 줄이 사라짐', !/가짜윙스/.test(await p.evaluate(() => document.body.innerHTML)), ''); await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
