// 2026-12-12 현황판 객실 판 카드 넘침 시험(대표 지시 12/12 01:2x UTC "카드사이즈 조금 줄여서 카드내용 이탈하는거 잡아줘 1702호 처럼")
//   긴 한국 이름 · 긴 영문 이름 · 꼬리표 · 업무 배지가 있는 칸에서 칸 안 글이 칸 밖으로 넘치지 않는지(PC · 360px)
// (아래는 ui-board-ci.js와 같은 준비 — 원래 설명:) 2026-12-11 현황판 객실 판 ② 화면 시험 — [입실](결정 157) · 판 성함(DB 규칙 0054 guest_board) · 0054 없는 서버에서 성함만 숨김
//   서버 함수(guest_*)는 화면 안에 가짜로 둔다(시험 DB · 운영 DB에 연결하지 않음). 서버 쪽 권한 시험은 tools/qa/sql/0054-board-guest-test.sql
//   ① 오늘 입실 방: 칸 "공실 · 오늘 입실" → 객실 창 [입실] 1번 → 칸 "투숙 중" · 그날 roomSvc ci(누가 · 언제) · [입실 취소]로 되돌림
//   ② 퇴실→입실 방: 퇴실 처리 전에는 [입실] 단추 없음(안내 한 줄)
//   ③ 프론트 개인 계정: guest_board 성함이 투숙 중 · 퇴실 칸에만 · 공실 칸에는 없음 · 긴 영문 이름은 성만
//   ④ 서버에 guest_board가 없으면(0054 운영 적용 전): 성함 자리만 없음 · 객실 창 손님 정보(guest_get)는 그대로 · 화면 오류 없음
//   ⑤ 키핑 화면: [입실] 단추 없음 · guest_board를 부르지 않음
//   ⑥ 룸체인지 등록(처리 대기 · 프론트 도구): 손님 정보 guest_move(그날 입실일 · 새 방) 1번 + [입실] 기록도 새 방으로 · 결과 한 줄 / 객실 창에 "예약표와 다름"
// 시험 이름은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const IN = ids.find(k => rooms[k].stay === '입실'), OI = ids.find(k => rooms[k].stay === '퇴실·입실'), ST = ids.find(k => rooms[k].stay === '연박');
const OUT = OI;
const FREE = Object.keys(seed.property.main.rooms).filter(k => /^main-/.test(k) && !rooms[k]).sort()[0];   // 그날 투숙 없는 방(옮길 빈방)   // 시험 자료 본관에는 퇴실만 있는 방이 없어, 퇴실 처리 전 퇴실→입실 방(칸 = "퇴실" · 나가는 손님)을 쓴다
const FAKE = ([mode, rows]) => {
  const G = window.__g = { calls: [], mode };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push(fn);
    if (fn === 'guest_board' && G.mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.guest_board' } };
    if (fn === 'guest_board') return { data: { rows, stale: false }, error: null };
    if (fn === 'guest_move') { G.move = a; return { data: { row: { room: a.p_new_room, ci: a.p_ci, out: '2026-12-04', name: '가짜손님', movedFrom: a.p_room, version: 2, state: 'stay' } }, error: null }; }
    if (fn === 'guest_get') return { data: { row: { room: a.p_room, ci: '2026-11-30', out: '2026-12-04', name: '가짜손님', resNo: 'ZZ0001', version: 1, state: 'stay', movedFrom: G.move && G.move.p_new_room === a.p_room ? G.move.p_room : null }, stale: false, coFail: 0 }, error: null };
    return { data: { rows: [] }, error: null };
  } };
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const tile = (p, id) => p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (!e) return null; const w = e.querySelector('.bsw'), t = e.querySelector('.bst'), g = e.querySelector('.bsg'); return { w: w ? w.textContent : '', tag: t ? t.textContent : '', g: g ? g.textContent : '', cls: e.className }; }, id);
const openRoom = async (p, id) => { await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (e) e.click(); }, id); await p.waitForTimeout(600); };
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const KO = '가나다라마바사아자차카타파', LAT = 'FAKELONGFAMILYNAMEVERYLONG, ALEXANDRA MARIA JOSEPHINE';
  const allIds = Object.keys(rooms).sort();   // 본관 · 신관 모두(대표가 본 1702호는 신관)
  const rows = allIds.filter(k => rooms[k].stay).map((k, i) => ({ room: k, name: i % 2 ? LAT : KO, k: rooms[k].stay === '퇴실·입실' ? 'out' : 'in' }));
  // 칸을 꽉 채우는 경우: 긴급 업무 + 세 부서 업무 배지 + 불출 · 비고(앞 12칸), 판매 중지 꼬리표(다음 4칸)
  const busy = rows.slice(0, 12).map(r => r.room), ooo = rows.slice(12, 16).map(r => r.room);
  // 칸 안 글이 칸 밖으로 넘친 칸 수(자식 상자 오른쪽 · 아래가 칸 안쪽을 1px 넘게 넘으면 넘침)
  const over = p => p.evaluate(() => { const bad = [];
    document.querySelectorAll('.rt[data-room]').forEach(t => { if (!t.offsetParent) return; const R = t.getBoundingClientRect();
      const kids = [...t.querySelectorAll('*')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      const out = kids.some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > R.right + 1 || r.left < R.left - 1 || r.bottom > R.bottom + 1); });
      if (out || t.scrollWidth > t.clientWidth + 1) bad.push(t.dataset.room); });
    const one = document.querySelector('.rt[data-room]'); const r = one ? one.getBoundingClientRect() : { width: 0, height: 0 };
    return { bad, n: document.querySelectorAll('.rt[data-room]').length, w: Math.round(r.width), h: Math.round(r.height) }; });
  for (const [name, vw] of [['PC', 1280], ['휴대폰 360', 360]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE, ['ok', rows]); await login(p, { uid: 'u-f', name: '이프론', dept: 'FO' }); await kick(p);
    // [입실] 기록(성함은 [입실]된 손님만 — 결정 157): 투숙 방 모두
    await p.evaluate(async ([D, list]) => { const g = window.__guardRole; window.__guardRole = 'FO'; for (const id of list) { const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc.checkin(D, id, cur, { role: 'FO', name: '이프론', uid: 'u-f' }); } window.__guardRole = g; }, [D, rows.map(r => r.room)]);
    await p.evaluate(async ([busy, ooo]) => { const g = window.__guardRole; window.__guardRole = 'MG'; const C = window.OPS.Core, ac = { role: 'MG', name: '시험', uid: 'u-m' };
      for (const id of busy) { const no = id.split('-').pop(), b = id.split('-')[0];
        for (const [dept, pri] of [['HK', '긴급'], ['FM', '주의'], ['FO', '보통']]) await C.createTask({ kind: dept === 'FM' ? 'repair' : 'other', title: '시험 업무 아주 긴 제목 ' + no, room: no, building: b, roomId: id, toDept: dept, priority: pri }, ac); }
      for (const id of ooo) await window.OPS.Store.set('ooo', id, { on: true, roomId: id, why: '시험 판매 중지 아주 긴 이유', at: Date.now() });
      window.__guardRole = g; }, [busy, ooo]).catch(e => errs.push('준비: ' + e.message));
    await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(900);
    const o = await over(p), names = await p.evaluate(() => document.querySelectorAll('.rt .bsg').length);
    rec(`${name}: 칸 안 글 넘침 0(긴 한국 · 영문 이름 · 꼬리표 · 배지)`, o.n > 0 && names > 0 && o.bad.length === 0, `칸 ${o.n} · 성함 ${names} · 넘친 칸 ${o.bad.length} ${o.bad.slice(0, 8).join(',')} · 칸 ${o.w}×${o.h}px`);
    if (process.env.SHOT) { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const t = [...document.querySelectorAll('.rt[data-room]')].find(e => e.querySelector('.bsg')); if (t) t.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); }); await p.waitForTimeout(300);
      await p.screenshot({ path: `${process.env.SHOT}/fit-${vw}.png`, fullPage: false });
      for (const [tag, id] of [['busy', busy[0]], ['ooo', ooo[0]]]) { const el = await p.$(`.rt[data-room="${id}"]`); if (el) { await el.scrollIntoViewIfNeeded(); const box = await el.boundingBox(); await p.screenshot({ path: `${process.env.SHOT}/fit-${vw}-${tag}.png`, clip: { x: Math.max(0, box.x - 10), y: box.y - 10, width: Math.min(vw, box.width * 2 + 30), height: box.height + 20 } }); } } }
    await ctx.close();
  }
  rec('화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
  await b.close();
  process.exit(R.every(Boolean) ? 0 : 1);
})();
