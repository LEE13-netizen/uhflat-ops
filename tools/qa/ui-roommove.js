// 룸체인지 방 찾기 · 예약 옮기는 순서(대표 결정 595 · 600, web/room-move.js · js/tetris.js) — 가짜 호수 · 날짜만
//   ① 같은 타입만 추천(비어 있는 다른 타입 · 더 큰 방은 안 나옴) · 첫 방이 골라져 있음 · [○○호로 룸체인지] 1번 = 등록
//   ② 다른 타입을 직접 적으면 경고 한 번: [취소] = 등록 0, [그래도 등록] = 등록 + warn_skip(type)
//   ③ 청소만 끝나면 되는 방 → [키핑에 먼저 청소 요청] = 키핑 업무 1건 · 다시 누를 수 없음 · 호수 직접 적기로 갈 수 있음
//   ④ 옮기는 순서: 사유 없이는 시작 안 됨 · [못 옮김]이면 다시 찾음 · 시작 = 등록 + 순서 목록 · 예약표(stayIndex)가 바뀌면 저절로 체크 · 새로고침해도 남음 · 되돌아가면 체크도 풀림
//   ⑤ 모두 찼으면 "같은 타입 방이 모두 찼습니다(날짜)" · 타입을 모르면 그렇게 말하고 직접 적기 · ⑥ 휴대폰 넘침 0 · 누르는 칸 44px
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
    await p.evaluate(() => { window.__n = []; const A = window.OPS.Audit = window.OPS.Audit || {}; A.note = async (a, i) => { window.__n.push([a, i]); return 1; }; });
    const o = { p, ctx,
      room: async () => { await p.evaluate(id => { const g = document.getElementById('dlg'); if (g.open) g.close(); const x = document.createElement('i'); x.dataset.room = id; document.getElementById('view').append(x); x.click(); }, A); await p.waitForTimeout(500); },
      rc: async () => { await o.room(); await p.locator('#dlgBody [data-rcroom="open"]').click(); await p.waitForTimeout(400); },
      txt: () => p.evaluate(() => (document.querySelector('#dlgBody .rmv') || {}).innerText || ''), why: v => p.selectOption('#rcRmWhy', v), hit: async q => { await p.locator('#dlgBody .rmv ' + q).first().click(); await p.waitForTimeout(500); },
      notes: a => p.evaluate(a => window.__n.filter(x => x[0] === a).map(x => x[1]), a), tasks: () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}'))),
      warn: () => p.evaluate(() => { const w = document.getElementById('warnDlg'); return w && w.open ? w.innerText.replace(/\s+/g, ' ') : ''; }),
      stay: async (k, L) => { await p.evaluate(async ([k, L]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const x = await window.OPS.Store.get('stayIndex', 'main'); x.rooms[k] = L; x.at = Date.now(); delete x.id; await window.OPS.Store.set('stayIndex', 'main', x); window.__guardRole = g; }, [k, L.map(x => [d(x[0]), d(x[1])])]); await p.waitForTimeout(600); } };
    return o; };
  const ST = { [A]: '연박' }, me = [[-1, 5]];
  { // ① ②
    const o = await go({ [A]: me, [B]: [[3, 6]], [C]: [[7, 9]], [E]: [] }, ST); await o.rc(); const t = await o.txt();
    rec(t.includes(NO(C) + '호') && t.includes(NO(E) + '호') && !t.includes(NO(B) + '호') && !t.includes(NO(X) + '호') && /남은 5박\(12\/2~12\/7\)/.test(t), '① 같은 타입 · 남은 박수가 통째로 비는 방만', t);
    { const v = await o.p.evaluate(() => { const r = document.querySelector('.rmv').getBoundingClientRect(); return r.top; }); rec(v >= 40 && v < 400, '[룸체인지]를 누르면 고르는 칸이 보이는 곳으로', v); }
    rec(new RegExp(NO(C) + '호로 룸체인지').test(t), '① 딱 맞는 방이 먼저 골라져 있음', t);
    await o.hit('[data-rcroom="save"]'); rec(!(await o.notes('room_change')).length, '사유 없이는 등록 안 됨');
    { const ms = await o.p.evaluate(id => { const t = performance.now(); window.OPS.RoomMove.reset(); window.OPS.RoomMove.box(id); return Math.round(performance.now() - t); }, A); console.log('  찾기 걸린 시간 ' + ms + 'ms(238실)'); rec(ms < 400, '찾기가 느리지 않음', ms); await o.rc(); await o.rc(); }
    await o.p.locator('#rcRmMemo').fill('물 샘'); await o.why('facility'); await o.hit('.rmno input[type=radio]'); rec(await o.p.inputValue('#rcRmMemo') === '물 샘' && await o.p.inputValue('#rcRmWhy') === 'facility', '방을 바꿔 골라도 사유 · 메모가 남음');
    await o.p.locator('#rcRmToNo').fill(NO(X)); await o.hit('[data-rcroom="save"]'); let w = await o.warn(); rec(w.includes(`${NO(X)}호는 타입이 다릅니다: 시험형 2인실 → 큰시험형 4인실`) && /그래도 등록/.test(w), '② 다른 타입을 적으면 경고', w);
    await o.p.locator('#warnDlg [data-warn="0"]').click(); await o.p.waitForTimeout(300); rec(!(await o.notes('room_change')).length && (await o.txt()).length > 0, '② [취소] = 등록 0 · 창 그대로');
    await o.hit('[data-rcroom="save"]'); await o.p.locator('#warnDlg [data-warn="1"]').click(); await o.p.waitForTimeout(900); const rcn = await o.notes('room_change'), sk = await o.notes('warn_skip');
    rec(rcn.length === 1 && rcn[0].target === X && sk.length === 1 && sk[0].kind === 'type' && sk[0].target === 'rcto', '② [그래도 등록] = 등록 1 · 경고 무시 기록(type)', [rcn, sk]);
    await o.ctx.close(); const q = await go({ [A]: me, [E]: [], [B]: [[0, 9]], [C]: [[0, 9]] }, Object.assign({ [B]: '입실', [C]: '입실' }, ST)); await q.rc(); await q.why('guest'); await q.hit('[data-rcroom="save"]'); await q.p.waitForTimeout(600);
    rec(!(await q.warn()) && (await q.notes('room_change'))[0].target === E && /예약표에서도/.test(await q.p.evaluate(() => (document.querySelector('.rcresv') || {}).innerText || '')), '① 같은 타입은 경고 없이 바로 등록'); await q.ctx.close(); }
  { // ③
    const o = await go({ [A]: me, [B]: [[-2, 0]], [C]: [[1, 9]], [E]: [[1, 9]] }, Object.assign({ [B]: '퇴실' }, ST)); await o.rc(); let t = await o.txt();
    rec(t.includes(`${NO(B)}호를 먼저 청소하면 들어갈 수 있습니다`) && /퇴실 전/.test(t), '③ 먼저 청소할 방', t);
    const n0 = (await o.tasks()).length; await o.hit('[data-rmv="clean"]'); await o.p.waitForTimeout(600); const T = (await o.tasks()).slice(n0); t = await o.txt();
    rec(T.length === 1 && T[0].toDept === 'HK' && T[0].roomId === B && /먼저 청소해 주세요 — 룸체인지 대기/.test(T[0].title) && /키핑에 요청했습니다/.test(t) && !/키핑에 먼저 청소 요청/.test(t), '③ 키핑 업무 1건 · 두 번 못 누름', [T, t]);
    await o.hit('[data-rmv="hand"]'); rec(await o.p.locator('#rcRmToNo').isVisible(), '③ 호수 직접 적기로 갈 수 있음'); await o.ctx.close(); }
  { // ④ B의 예약(+2~+4)을 C로 옮기면 B에 들어감. E의 예약(+3~+5)도 C로 옮길 수 있음
    const o = await go({ [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)); await o.rc(); let t = await o.txt();
    rec(/바로 들어갈 방이 없습니다. 예약 1건을 먼저 옮기면/.test(t) && /이 순서로 시작/.test(t), '④ 1건 옮기는 순서', t); const first = t.includes(`${NO(B)} → ${NO(C)}`) ? B : E;
    await o.hit('[data-rmv="start"]'); rec(!(await o.notes('room_change')).length, '④ 사유 없이는 시작 안 됨');
    await o.hit('[data-rmv="fix"]'); t = await o.txt(); const to = first === B ? E : B; rec(t.includes(`${NO(to)} → ${NO(C)}`) && !t.includes(`${NO(first)} → ${NO(C)}`), '④ [못 옮김] → 다른 길', t);
    await o.why('facility'); await o.hit('[data-rmv="start"]'); await o.p.waitForTimeout(900); t = await o.txt(); const rcn = await o.notes('room_change');
    rec(rcn.length === 1 && rcn[0].target === to && /예약표에서 1번을 고쳐 주세요/.test(t) && /0\/2 끝남/.test(t), '④ 시작 = 등록 1 · 순서 목록', [rcn, t]);
    const L = to === B ? [2, 4] : [3, 5]; await o.stay(C, [[5, 9], [0, 1], L]); await o.stay(to, []); t = await o.txt(); rec(/1\/2 끝남/.test(t) && /2번을 고쳐/.test(t), '④ 예약표를 고치면 저절로 체크', t);
    await o.stay(to, [L]); rec(/0\/2 끝남/.test(await o.txt()), '④ 예약표를 되돌리면 체크도 풀림'); await o.stay(to, me); await o.stay(A, []); t = await o.txt(); rec(/2\/2 끝남/.test(t) && /모두 고쳤습니다/.test(t) && !/다 끝냈습니다/.test(t), '④ 모두 고침 · 메모와 윙스가 남음', t);
    await o.p.reload(); await o.p.waitForTimeout(900); await o.room(); rec(/2\/2 끝남/.test(await o.txt()), '④ 새로고침해도 남음', await o.txt());
    await o.hit('[data-rmv="memo"]'); await o.hit('[data-rmv="wings"]'); await o.hit('[data-rmv="done"]'); rec(!(await o.txt()), '④ [다 끝냈습니다] = 목록 닫힘'); await o.ctx.close(); }
  { // ⑦ 연장: 예약표에 새 퇴실일이 없으면 박수를 짐작하지 않는다(오늘 들어올 예약이 겹쳐 있어도) · 적으면 그 박수로 찾음 · 연장한 다른 방은 권하지 않음
    const o = await go({ [A]: [[-3, 0], [0, 4]], [B]: [], [C]: [[-2, 0]], [E]: [] }, { [A]: '퇴실·입실', [C]: '퇴실' }), ext = (k, v) => o.p.evaluate(async ([D, k, v]) => { const g = window.__guardRole; window.__guardRole = 'FO'; await window.OPS.Store.set('roomSvc', D + '__' + k, { date: D, roomId: k, ext: v ? { at: Date.now(), by: 'x' } : null }); window.__guardRole = g; }, [D, k, v]);
    await o.rc(); let t = await o.txt(); rec(/오늘 들어올 손님의 4박/.test(t), '⑦ 퇴실 전 방: 누구의 박수인지 밝힘', t);
    await ext(A, 1); await ext(C, 1); await o.p.waitForTimeout(500); await o.rc(); t = await o.txt(); rec(/연장한 방입니다/.test(t) && !/로 룸체인지/.test(t) && await o.p.locator('#rcRmToNo').isVisible(), '⑦ 연장: 추천하지 않고 직접 적기', t);
    await o.stay(A, [[-3, 2]]); await o.rc(); t = await o.txt(); rec(/남은 2박/.test(t) && t.includes(NO(B) + '호') && !t.includes(NO(C) + '호'), '⑦ 예약표에 새 퇴실일이 오면 찾음 · 연장한 다른 방은 뺌', t);
    // 602: 연장을 눌렀어도 뒤에 퇴실 완료를 누르면 나간 방 — 청소가 끝났으면 권한다
    await o.p.evaluate(async ([D, k]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const w = { at: Date.now(), by: 'x' }; await window.OPS.Store.set('roomSvc', D + '__' + k, { date: D, roomId: k, ext: w, co: w, start: w, cleaned: w, done: w, log: [{ at: Date.now(), by: 'x', act: '퇴실 완료' }] }); window.__guardRole = g; }, [D, C]);
    await o.p.waitForTimeout(500); await o.rc(); t = await o.txt(); rec(t.includes(NO(C) + '호'), '⑦ 연장 뒤 퇴실 완료 · 청소 끝난 방은 권함', t); await o.ctx.close(); }
  { // ⑧ 적는 중에 다른 직원의 저장으로 창이 다시 그려져도 고른 동 · 호수 · 사유 · 메모 · 커서가 그대로(동이 처음 동으로 돌아가면 다른 방으로 등록된다)
    const o = await go({ [A]: [[-1, 3]], [B]: [], [C]: [], [E]: [] }, ST); await o.rc(); await o.why('guest'); await o.p.locator('.rmv [name="rmPick"][value=""]').check(); await o.p.waitForTimeout(300);
    await o.p.selectOption('#rcRmToB', 'annex'); await o.p.locator('#rcRmToNo').pressSequentially('10');
    const redraw = () => o.p.evaluate(async ([D, k]) => { document.querySelector('.rmv').dataset.old = '1'; const g = window.__guardRole; window.__guardRole = 'HK'; await window.OPS.Store.set('roomSvc', D + '__' + k, { date: D, roomId: k, start: { at: Date.now(), by: 'x' }, log: [{ at: Date.now(), by: 'x', act: '청소 시작' }].concat(((await window.OPS.Store.get('roomSvc', D + '__' + k)) || {}).log || []) }); window.__guardRole = g; }, [D, E]).then(() => o.p.waitForTimeout(700));
    const see = () => o.p.evaluate(() => { const v = i => (document.getElementById(i) || {}).value; return { fresh: !document.querySelector('.rmv').dataset.old, b: v('rcRmToB'), no: v('rcRmToNo'), why: v('rcRmWhy'), memo: v('rcRmMemo'), foc: document.activeElement.id }; });
    await redraw(); let k = await see(); await o.p.keyboard.type('02'); const no2 = (await see()).no; rec(k.fresh && k.b === 'annex' && k.no === '10' && k.why === 'guest' && k.foc === 'rcRmToNo' && no2 === '1002', '⑧ 다시 그려져도 동 · 호수 · 사유 · 커서 그대로', { k, no2 });
    await o.p.locator('#rcRmMemo').pressSequentially('abc'); await redraw(); k = await see(); rec(k.fresh && k.memo === 'abc' && k.b === 'annex' && k.foc === 'rcRmMemo', '⑧ 메모를 쓰는 중에도 그대로', k); await o.ctx.close(); }
  { // ⑨ 객실 창 · 처리 대기(예전 도구) 두 길 × 같은 타입(바로) · 다른 타입(경고 → 그래도 등록): 등록 결과가 모두 같다 — [입실] 옮김 · 새 객실 칸 · 요약 글 · 기록 1번
    const out = await Promise.all(['dlg', 'tool'].flatMap(way => [E, X].map(async to => {
      const o = await go({ [A]: [[0, 5]], [B]: [], [C]: [], [E]: [] }, { [A]: '입실' }), p = o.p, doc = k => p.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[k]) || {}, D + '__' + k);
      await p.evaluate(async ([D, A]) => { const cur = await window.OPS.Store.get('roomSvc', D + '__' + A); await window.OPS.Svc.checkin(D, A, cur, { role: 'FO', name: '가짜', uid: 'u-f' }); }, [D, A]); await p.waitForTimeout(500);
      if (way === 'dlg') { await o.rc(); await o.why('retouch'); await p.locator('.rmv [name="rmPick"][value=""]').check(); await p.waitForTimeout(200); await p.locator('#rcRmToNo').fill(NO(to)); await o.hit('[data-rcroom="save"]'); }
      else { await p.evaluate(() => { const g = document.getElementById('dlg'); if (g.open) g.close(); document.querySelector('[data-tab="work"]').click(); }); await p.waitForTimeout(600); await p.evaluate(() => { document.querySelector('details[data-fold="tools"]').open = true; });
        if (await p.locator('#rcFromB').count()) { await p.selectOption('#rcFromB', 'main'); await p.selectOption('#rcToB', 'main'); } await p.fill('#rcFromNo', NO(A)); await p.fill('#rcToNo', NO(to)); await p.selectOption('#rcWhy', 'retouch'); await p.click('[data-rc="save"]'); await p.waitForTimeout(500); }
      const w = await o.warn(), before = (await o.notes('room_change')).length; if (w) await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(1300);
      const a = await doc(A), z = await doc(to), t = (await o.tasks()).filter(x => /^룸체인지 /.test(x.title)), nt = await o.notes('room_change'), say = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); await o.ctx.close();
      return { way, to, w, before, r: { ciOld: !!a.ci, ciNew: !!z.ci, chg: (a.rmChg || {}).to === to, task: t.map(x => x.roomId === A && x.toRoomId === to && x.toRoom === NO(to)), notes: nt.map(x => x.kind + (x.target === to)), sum: new RegExp('\\[룸체인지\\] .{5,30}' + NO(A) + '호 → .{0,6}' + NO(to) + '호 / 사유: 리터치').test(say) } };
    })));
    const want = JSON.stringify({ ciOld: false, ciNew: true, chg: true, task: [true], notes: ['retouchtrue'], sum: true });
    out.forEach(x => { const same = x.to === E, nm = (x.way === 'dlg' ? '객실 창' : '처리 대기') + ' · ' + (same ? '같은 타입 = 경고 없이 바로' : '다른 타입 = 경고 → [그래도 등록]'); rec(same ? !x.w : /타입이 다릅니다/.test(x.w) && x.before === 0, '⑨ ' + nm, x); rec(JSON.stringify(x.r) === want, '⑨ ' + nm + ': [입실] 옮김 · 새 객실 칸 · 요약 글 · 기록 1번', x); }); }
  { // ⑩ 맞바꾼 손님이 더 오래 묵어도 체크가 끝난다 · 날짜가 같은 예약끼리 바꾸면 OPS가 알 수 없어 [고쳤음]을 누른다(2026-12-29 시뮬레이션에서 찾음)
    const st = { [A]: '입실', [B]: '입실', [C]: '연박', [E]: '연박' }, full = { [C]: [[-1, 9]], [E]: [[-1, 9]] };
    const o = await go(Object.assign({ [A]: [[0, 3]], [B]: [[0, 6]] }, full), st); await o.rc(); await o.why('guest'); await o.hit('[data-rmv="start"]'); await o.p.waitForTimeout(900); const w0 = await o.warn(); await o.p.locator('#warnDlg [data-warn="1"]').click(); await o.p.waitForTimeout(900); let t = await o.txt(); const t0 = /오늘 들어올 손님/.test(w0) && /0\/2 끝남/.test(t) && !/고쳤음/.test(t);
    await o.stay(B, [[0, 3]]); await o.stay(A, [[0, 6]]); t = await o.txt(); rec(t0 && /2\/2 끝남/.test(t), '⑩ 맞바꾼 손님이 더 오래 묵어도 모두 체크됨', t); await o.ctx.close();
    const q = await go(Object.assign({ [A]: [[0, 3]], [B]: [[0, 3]] }, full), st, { width: 390, height: 844 }); await q.rc(); await q.why('guest'); await q.hit('[data-rmv="start"]'); await q.p.waitForTimeout(600); await q.p.locator('#warnDlg [data-warn="1"]').click(); await q.p.waitForTimeout(900); t = await q.txt(); const k = await q.p.locator('[data-rmv="did"]').count(), h = k && (await q.p.locator('[data-rmv="did"]').first().boundingBox()).height;
    rec(k === 2 && h >= 44 && /알아볼 수 없습니다/.test(t) && /0\/2 끝남/.test(t), '⑩ 날짜가 같은 맞바꾸기: [고쳤음] 두 개 · 까닭', [k, h, t]); if (process.env.SHOT) await q.p.locator('.rmv').screenshot({ path: `${process.env.SHOT}/app-고쳤음.png` });
    await q.hit('[data-rmv="did"][data-i="0"]'); await q.stay(X, [[4, 5]]); t = await q.txt(); rec(/1\/2 끝남/.test(t), '⑩ 누른 체크는 예약표가 새로 와도 남음', t); await q.hit('[data-rmv="did"][data-i="1"]'); t = await q.txt(); const w = await q.p.evaluate(() => { const g = document.getElementById('dlg'); return g.scrollWidth - g.clientWidth; }); rec(/2\/2 끝남/.test(t) && !/알아볼 수 없습니다/.test(t) && w <= 0, '⑩ 두 개 다 누르면 끝 · 넘침 0', [t, w]); await q.ctx.close(); }
  { // ⑤ ⑥
    const F = { [A]: me, [B]: [[1, 9]], [C]: [[1, 9]], [E]: [[0, 2], [2, 9]] }, o = await go(F, Object.assign({ [E]: '입실' }, ST)); await o.rc(); let t = await o.txt(); rec(/같은 타입 방이 모두 찼습니다\(12\/3 외 3일\)/.test(t) && /1박까지 됨/.test(t) && !t.includes(NO(X) + '호'), '⑤ 모두 찬 날짜 · 모자란 방', t); await o.ctx.close();
    const u = await go(F, ST, null, s => { s.property.main.rooms[A].sheetType = ''; }); await u.rc(); t = await u.txt(); rec(/타입을 모릅니다/.test(t) && await u.p.locator('#rcRmToNo').isVisible(), '⑤ 타입을 모르면 직접 적기', t); await u.ctx.close();
    if (process.env.SHOT) for (const [nm, st, sx] of [['고르기', { [A]: me, [B]: [], [C]: [[6, 9]], [E]: [] }, ST], ['순서', { [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)]]) { const m = await go(st, sx, { width: 1440, height: 900 }); await m.rc(); await m.p.screenshot({ path: `${process.env.SHOT}/pc-${nm}.png` }); await m.ctx.close(); }
    for (const [nm, st, sx] of [['고르기', { [A]: me, [B]: [], [C]: [[6, 9]], [E]: [] }, ST], ['순서', { [A]: me, [B]: [[2, 4]], [C]: [[5, 9], [0, 1]], [E]: [[3, 5]] }, Object.assign({ [C]: '입실' }, ST)], ['찼음', F, ST], ['청소', { [A]: me, [B]: [[-2, 0]], [C]: [[1, 9]], [E]: [[1, 9]] }, Object.assign({ [B]: '퇴실' }, ST)]]) {
      const m = await go(st, sx, { width: 390, height: 844 }); await m.rc(); const z = async () => m.p.evaluate(() => { const g = document.getElementById('dlg'), r = document.querySelector('.rmv'); return { w: g.scrollWidth - g.clientWidth, r: r.scrollWidth - r.clientWidth, h: Math.min(...[...r.querySelectorAll('button,label,select')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().height)) }; });
      let k = await z(); rec(k.w <= 0 && k.r <= 0 && k.h >= 44, `⑥ 휴대폰 ${nm}: 넘침 0 · 44px`, k); if (process.env.SHOT) await m.p.screenshot({ path: `${process.env.SHOT}/rm-${nm}.png` });
      if (nm === '순서') { await m.why('facility'); await m.hit('[data-rmv="start"]'); await m.p.waitForTimeout(700); k = await z(); rec(k.w <= 0 && k.r <= 0 && k.h >= 44, '⑥ 휴대폰 고칠 순서: 넘침 0 · 44px', k); if (process.env.SHOT) { await m.p.evaluate(() => document.querySelector('.rmv').scrollIntoView({ block: 'start' })); await m.p.screenshot({ path: `${process.env.SHOT}/rm-목록.png` }); } }
      await m.ctx.close(); } }
  await b.close(); console.log(`ui-roommove ${n - bad}/${n}`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('[ERROR] ' + e.message); process.exit(1); });
