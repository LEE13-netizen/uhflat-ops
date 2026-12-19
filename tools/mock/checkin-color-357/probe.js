// qa:skip 임시 조사 스크립트(질문 357) — 돌릴 때는 tools/qa/ 로 복사해 bash tools/qa/run-all.sh ui-zz-probe357
// 임시 조사(커밋 안 함): 질문 357 — 오늘 입실 · 룸체인지 · 예약표 반영 · 연장 · 노쇼 · 퇴실 · 입실 취소 때 판 칸
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const INs = ids.filter(k => rooms[k].stay === '입실'), STs = ids.filter(k => rooms[k].stay === '연박'), OIs = ids.filter(k => rooms[k].stay === '퇴실·입실'), OUTs = ids.filter(k => rooms[k].stay === '퇴실');
const FREEs = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort();
console.log('counts', JSON.stringify({ IN: INs.length, ST: STs.length, OI: OIs.length, OUT: OUTs.length, FREE: FREEs.length }));
const IN = INs[0], IN2 = INs[1], IN3 = INs[2], ST = STs[0], ST2 = STs[1], OI = OIs[0], FREE = FREEs[0], FREE2 = FREEs[1];
const FAKE = rows => { window.__rows = rows; window.__g = { calls: [] }; const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => { if (fn === 'guest_board') return { data: { rows: window.__rows, stale: false }, error: null }; if (fn === 'guest_get') return { data: { row: null }, error: null }; return { data: { rows: [] }, error: null }; } }; };
const ACT = { role: 'FO', name: '이프론', uid: 'u-f' };
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const svc = (p, fn, id, ...rest) => p.evaluate(async ([D, id, fn, A, rest]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc[fn](D, id, cur, A, ...rest); window.__guardRole = g; }, [D, id, fn, ACT, rest]);
const look = async (p, id) => { await kick(p);
  const g = await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const q = s => (e.querySelector(s) || {}).textContent || ''; return `${q('.bsw')}${q('.bst') ? '·' + q('.bst') : ''}${q('.bsg') ? ' [' + q('.bsg') + ']' : ''}${e.querySelector('.bsd.ok') ? ' ●초록점' : e.querySelector('.bsd.no') ? ' ●회색점' : ''}`; }, id);
  await p.evaluate(() => { const b = document.querySelector('[data-bmode="fp"]'); if (b) b.click(); }); await p.waitForTimeout(500);
  const f = await p.evaluate(id => { const e = document.querySelector(`.fpc[data-room="${id}"]`); if (!e) return null; const m = e.className.match(/\bs-(\w+)/); return `${m ? m[1] : '?'} "${(e.querySelector('.fpw2') || e.querySelector('.fpt') || {}).textContent || ''}" ${(e.querySelector('.fpnm') || {}).textContent ? '[' + e.querySelector('.fpnm').textContent + ']' : ''}`; }, id);
  await p.evaluate(() => { const b = document.querySelector('[data-bmode="grid"]'); if (b) b.click(); }); await p.waitForTimeout(400);
  return `블록: ${g} | 배치도: ${f}`; };
const out = (k, id, v) => console.log(`${k} ${id}: ${v}`);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  const ROWS = [{ room: IN, name: '가짜오늘', k: 'in' }, { room: IN2, name: '가짜둘째', k: 'in' }, { room: IN3, name: '가짜셋째', k: 'in' }, { room: ST, name: '가짜연박', k: 'in' }, { room: ST2, name: '가짜연박둘', k: 'in' }, { room: OI, name: '가짜나감', k: 'out' }];
  await p.evaluate(FAKE, ROWS);
  await p.evaluate(() => { window.OPS.Auth = { kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-f', name: '이프론', dept: 'FO', lock() {} }; });
  await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
  console.log('## ① 오늘 입실');
  out('①-a [입실] 전', IN, await look(p, IN));
  await svc(p, 'checkin', IN); out('①-b [입실] 후', IN, await look(p, IN));
  console.log('## ② 연박'); out('②', ST, await look(p, ST));
  console.log('## ⑤ 노쇼 · 입실 취소 · 퇴실 · 연장');
  await svc(p, 'noshow', IN2); out('⑤-노쇼', IN2, await look(p, IN2));
  await svc(p, 'checkin', IN3); await svc(p, 'uncheckin', IN3); out('⑤-입실 취소', IN3, await look(p, IN3));
  out('⑤-퇴실·입실 퇴실 처리 전', OI, await look(p, OI));
  await svc(p, 'checkout', OI); out('⑤-퇴실 처리 후(정비 전)', OI, await look(p, OI));
  if (OUTs[0]) { await svc(p, 'ext', OUTs[0], true); out('⑤-연장(퇴실 방)', OUTs[0], await look(p, OUTs[0])); }
  console.log('## ③ 룸체인지 등록 직후(예약표 반영 전)');
  const rc = async (from, to) => { await p.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await p.waitForTimeout(600);
    await p.evaluate(([a, c]) => { const f = document.querySelector('details[data-fold="tools"]'); if (f) f.open = true; const set = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } }; set('rcFromB', 'main'); set('rcFromNo', a); set('rcToB', 'main'); set('rcToNo', c); }, [from.split('-')[1], to.split('-')[1]]);
    await p.evaluate(() => { const x = document.querySelector('[data-rc="save"]'); if (x) x.click(); });
    await p.waitForFunction(() => ((document.getElementById('rcMsg') || {}).textContent || '').length > 5, null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(600);
    const m = await p.evaluate(() => (document.getElementById('rcMsg') || {}).textContent); await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(600); return m; };
  console.log('rc-A 결과줄:', await rc(IN, FREE));   // 오늘 입실 · [입실] 끝난 손님
  out('③A 옛 방(오늘 입실 · [입실] 함)', IN, await look(p, IN)); out('③A 새 방(빈방)', FREE, await look(p, FREE));
  console.log('rc-B 결과줄:', await rc(ST2, FREE2));   // 연박 손님
  out('③B 옛 방(연박)', ST2, await look(p, ST2)); out('③B 새 방(빈방)', FREE2, await look(p, FREE2));
  console.log('## ④ 예약표 반영 뒤(옛 방 줄 → 새 방, guest_board도 새 방)');
  await p.evaluate(async ([D, moves]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const d = await window.OPS.Store.get('roomDays', D); const r = Object.assign({}, d.rooms); moves.forEach(([a, c]) => { r[c] = r[a]; delete r[a]; }); await window.OPS.Store.set('roomDays', D, Object.assign({}, d, { rooms: r })); window.__guardRole = g;
    window.__rows = window.__rows.map(x => { const m = moves.find(([a]) => a === x.room); return m ? Object.assign({}, x, { room: m[1] }) : x; }); }, [D, [[IN, FREE], [ST2, FREE2]]]);
  await p.evaluate(() => window.OPS.Guest && window.OPS.Guest.refresh && window.OPS.Guest.refresh()); await p.waitForTimeout(500);
  out('④A 옛 방', IN, await look(p, IN)); out('④A 새 방', FREE, await look(p, FREE));
  out('④B 옛 방', ST2, await look(p, ST2)); out('④B 새 방', FREE2, await look(p, FREE2));
  console.log('errors', errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
