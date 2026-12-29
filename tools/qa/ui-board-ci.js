// 2026-12-11 현황판 객실 판 ② 화면 시험 — [입실](결정 157) · 판 성함(DB 규칙 0054 guest_board) · 0054 없는 서버에서 성함만 숨김
//   서버 함수(guest_*)는 화면 안에 가짜로 둔다(시험 DB · 운영 DB에 연결하지 않음). 서버 쪽 권한 시험은 tools/qa/sql/0054-board-guest-test.sql
//   ① 오늘 입실 방: 칸 "공실 · 오늘 입실" → 객실 창 [입실] 1번 → 칸 "투숙 중" · 그날 roomSvc ci(누가 · 언제) · [입실 취소]로 되돌림
//   ② 퇴실→입실 방: 퇴실 처리 전에는 [입실] 단추 없음(안내 한 줄)
//   ③ 프론트 개인 계정: guest_board 성함이 투숙 중 · 퇴실 칸에만 · 공실 칸에는 없음 · 긴 영문 이름은 성만
//   ④ 서버에 guest_board가 없으면(0054 운영 적용 전): 성함 자리만 없음 · 객실 창 손님 정보(guest_get)는 그대로 · 화면 오류 없음
//   ⑤ 키핑 화면: [입실] 단추 없음 · guest_board를 부르지 않음
//   ⑥ 룸체인지 등록(처리 대기 · 프론트 도구): 2026-12-14 대표 결정 239 — 손님 정보는 옮기지 않음(guest_move 0번, "객실 변경은 예약표에서" 한 줄) · [입실] 기록은 새 방으로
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
    if (fn === 'guest_list') return { data: { rows: rows.filter(x => x.k === 'in').map(x => ({ room: x.room, name: x.name, phone1: '01000000000', phone1Src: 'resv' })) }, error: null };   // 재실 안내 목록(가짜 번호)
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
  const start = async (role, mode, rows, who) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE, [mode, rows]); if (who) await login(p, who); await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
    return { ctx, p };
  };
  const FO = { uid: 'u-f', name: '이프론', dept: 'FO' };
  const ROWS = [{ room: ST, name: '가짜투숙', k: 'in' }, { room: OUT, name: 'FAKELONGFAMILYNAME, ALEXANDRA MARIA', k: 'out' }, { room: IN, name: '가짜오늘', k: 'in' }];
  // ①~③ 프론트
  { const { ctx, p } = await start('fo', 'ok', ROWS, FO);
    await kick(p);
    let a = await tile(p, IN), s0 = await tile(p, ST), o0 = await tile(p, OUT);
    rec('③ 판 성함: 투숙 중 칸 = 들어온 손님 이름 · 퇴실 칸 = 나가는 손님(긴 영문은 성만) · [입실] 전 오늘 입실 방은 성함 없음', s0 && s0.w === '투숙 중' && s0.g === '가짜투숙' && o0 && o0.w === '퇴실' && o0.g === 'FAKELONGFAMILYNAME' && a && a.w === '공실' && a.tag === '입실 대기' && !a.g, JSON.stringify({ s0, o0, a }));
    { const col = await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`), w = e && e.querySelector('.bsw'), h = document.createElement('i'); h.style.color = 'var(--hot)'; document.body.appendChild(h); const hot = getComputedStyle(h).color; h.remove();
        return e ? { fix: e.classList.contains('bs-fix'), word: getComputedStyle(w).color, hot, dot: !!e.querySelector('.bsd'), shadow: getComputedStyle(e).boxShadow !== 'none' } : null; }, OUT);
      rec('2026-12-13 가: 퇴실 처리 전 · 정비 전 퇴실 칸도 빨강(정비 필요) · 동그라미 없음(대표 "퇴실 o 은 진짜 아닌거같아") · 글자 "퇴실" 그대로 · 카드 그림자(입체)', o0 && o0.w === '퇴실' && col && col.fix && col.word === col.hot && !col.dot && col.shadow, JSON.stringify(col)); }
    await openRoom(p, IN);
    const box = await p.evaluate(() => { const e = document.querySelector('#dlgBody .cibox'); return e ? { t: e.innerText.replace(/\s+/g, ' '), b: [...e.querySelectorAll('[data-cido]')].map(x => x.dataset.cido + ':' + x.textContent) } : null; });
    rec('① 객실 창: 오늘 입실 방에 [입실] 1개 + "입실 대기 — 손님이 오면 [입실]" 안내', box && box.b.join() === '1:입실' && /손님이 오면 \[입실\]/.test(box.t), JSON.stringify(box));
    await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(800);
    const d1 = await svcDoc(p, IN); await closeDlg(p); await kick(p); a = await tile(p, IN);
    rec('① [입실] 1번 → 그날 roomSvc ci(누가 · 언제) · 판 "입실 완료"(357 = 가) · 성함 보임', d1 && d1.ci && d1.ci.at > 0 && /이프론/.test(JSON.stringify(d1.ci)) && a.w === '입실 완료' && !a.tag && /bs-cin/.test(a.cls) && a.g === '가짜오늘', JSON.stringify({ ci: d1 && d1.ci && Object.keys(d1.ci), a }));
    await openRoom(p, IN);
    const box2 = await p.evaluate(() => { const e = document.querySelector('#dlgBody .cibox'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; });
    await p.locator('#dlgBody [data-cido="0"]').click(); await p.waitForTimeout(800);
    const d2 = await svcDoc(p, IN); await closeDlg(p); await kick(p); a = await tile(p, IN);
    rec('① [입실 취소] → ci 지움 · 판 다시 "공실 · 입실 대기"(2026-12-12 검수 ⑧ 이름)', /✓ 입실/.test(box2) && d2 && !d2.ci && a.w === '공실' && a.tag === '입실 대기', box2.slice(0, 60) + ' | ' + JSON.stringify(a));
    if (OI) { await openRoom(p, OI); const oi = await p.evaluate(() => { const e = document.querySelector('#dlgBody .cibox'); return e ? { t: e.innerText.replace(/\s+/g, ' '), n: e.querySelectorAll('[data-cido]').length } : null; }); await closeDlg(p);
      rec('② 퇴실→입실 방: 퇴실 처리 전에는 [입실] 없음 · 안내 한 줄', oi && oi.n === 0 && /퇴실 처리가 끝나면/.test(oi.t), JSON.stringify(oi)); }
    // ⑥ 룸체인지: 투숙 중(ST, [입실] 기록 있음) → 빈방(FREE)
    await p.evaluate(async ([D, id]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc.checkin(D, id, cur, { role: 'FO', name: '이프론', uid: 'u-f' }); window.__guardRole = g; }, [D, ST]);
    await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await p.waitForTimeout(600);
    await p.evaluate(([a, c]) => { const f = document.querySelector('details[data-fold="tools"]'); if (f) f.open = true;
      const set = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('rcFromB', 'main'); set('rcFromNo', a); set('rcToB', 'main'); set('rcToNo', c); set('rcWhy', 'guest'); /* 399: 사유 필수 — 고객 변심(업무 · 알림 없음)에서도 [입실] 기록은 새 방으로 */ }, [ST.split('-')[1], FREE.split('-')[1]]);
    await p.evaluate(() => { const x = document.querySelector('[data-rc="save"]'); if (x) x.click(); });
    await p.waitForTimeout(500);   // 결정 600: 가짜 두 방은 타입이 없어 경고가 한 번 뜬다 → [그래도 등록]
    const rcw = await p.evaluate(() => { const d = document.getElementById('warnDlg'); if (!d || !d.open) return ''; const t = d.innerText.replace(/\s+/g, ' '); d.querySelector('[data-warn="1"]').click(); return t; });
    rec('⑥ 같은 타입인지 모르면 등록 전에 경고', /같은 타입인지 모릅니다/.test(rcw), rcw.slice(0, 160));
    // 저장 · 손님 옮기기 · [입실] 옮기기가 다 끝나 결과 한 줄이 나올 때까지(시간 대신 조건으로 기다림)
    await p.waitForFunction(() => /\[입실\]/.test((document.getElementById('rcMsg') || {}).textContent || ''), null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(800);   // 결과 뒤 다시 그리기까지 — 다시 그려도 한 줄이 남는지 본다
    const mv = await p.evaluate(() => window.__g.move || null), body = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    const sF = await svcDoc(p, ST), sT = await svcDoc(p, FREE);
    rec('⑥ 룸체인지 등록(결정 239) → guest_move 부르지 않음 · [입실] 기록 새 방으로(옛 방 지움) · 결과 한 줄에 "객실 변경은 예약표에서"', !mv && sT && sT.ci && sF && !sF.ci && /객실 변경은 예약표에서/.test(body) && /\[입실\]도 새 방으로/.test(body), JSON.stringify({ mv, sTci: !!(sT && sT.ci), sFci: !!(sF && sF.ci) }));
    await ctx.close(); }
  // ⑦ 2026-12-14(Ops 6기 대표 지적 "본관 예약자 이름 호수 위치 가 달라"): 한 방 · 같은 날 서로 다른 손님 줄이 둘 이상이면 이름 대신 "예약표 확인"
  { const DUPROWS = ROWS.concat([{ room: ST, name: '가짜옛손님', k: 'in' }, { room: OUT, name: 'FAKELONGFAMILYNAME, ALEXANDRA MARIA', k: 'out' }]);
    const { ctx, p } = await start('fo', 'ok', DUPROWS, FO);
    await kick(p);
    const s0 = await tile(p, ST), o0 = await tile(p, OUT);
    const cls = await p.evaluate(id => { const g = document.querySelector(`.rt[data-room="${id}"] .bsg`); return g ? g.className : ''; }, ST);
    rec('⑦ 겹친 줄: 이름이 서로 다른 방은 이름 대신 "예약표 확인"(흐린 글자) · 같은 이름이 두 줄인 방은 이름 그대로', s0 && s0.g === '예약표 확인' && /\bdup\b/.test(cls) && o0 && o0.g === 'FAKELONGFAMILYNAME', JSON.stringify({ s0, o0, cls }));
    await openRoom(p, ST); await p.waitForTimeout(600);
    const gb = await p.evaluate(() => { const e = document.getElementById('gBox'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }); await closeDlg(p);
    rec('⑦ 겹친 방 객실 창: "예약자 줄이 여러 건 … 예약표에서 확인" 경고 한 줄', /예약자 줄이 여러 건/.test(gb), gb.slice(0, 90));
    rec('⑦-3 (2026-12-16 Ops 9기) 겹친 방 객실 창: 이름 · 예약번호 · 연락처 대신 "예약표 확인"', /예약표 확인/.test(gb) && !/가짜손님|ZZ0001/.test(gb), gb.slice(0, 160));
    await p.evaluate(() => { const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(900);
    const nc = await p.evaluate(id => { const b = document.querySelector(`[data-svc="send"][data-id="${id}"]`), c = b && (b.closest('tr') || b.parentElement);   /* 2026-12-19 결정 335: 안내가 연락처 · 연락수단 · 발송확인 세 칸 — 그 방 줄 전체를 본다 */ return c ? c.innerText.replace(/\s+/g, ' ') : null; }, ST);
    rec('⑦-4 (2026-12-16) 겹친 방 재실 안내 칸: 번호 대신 "예약표 확인" · [보냄]은 그대로', nc != null && /예약표 확인/.test(nc) && !/010/.test(nc) && /보냄/.test(nc), String(nc));
    await ctx.close(); }
  // ⑦-2 0068: 서버가 방마다 한 줄만 주고 dup: true를 붙이면 같은 "예약표 확인"
  { const SROWS = ROWS.map(r => r.room === ST ? Object.assign({}, r, { dup: true }) : r);
    const { ctx, p } = await start('fo', 'ok', SROWS, FO);
    await kick(p);
    const s0 = await tile(p, ST);
    rec('⑦-2 0068 서버 dup(한 방 한 줄): 이름 대신 "예약표 확인"', s0 && s0.g === '예약표 확인', JSON.stringify(s0));
    await ctx.close(); }
  // ④ 0054 없는 서버
  { const { ctx, p } = await start('fo', 'nofn', ROWS, FO);
    await kick(p); await kick(p);
    const s0 = await tile(p, ST);
    await openRoom(p, ST); await p.waitForTimeout(500);
    const g = await p.evaluate(() => { const e = document.getElementById('gBox'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; }); await closeDlg(p);
    const calls = await p.evaluate(() => window.__g.calls.filter(f => f === 'guest_board').length);
    rec('④ guest_board 없는 서버: 판 성함 자리만 없음(한 번 묻고 그만) · 객실 창 손님 정보(guest_get)는 그대로', s0 && s0.w === '투숙 중' && !s0.g && /가짜손님/.test(g) && calls === 1, JSON.stringify({ s0, g: g.slice(0, 40), calls }));
    await ctx.close(); }
  // ⑤ 키핑
  { const { ctx, p } = await start('hk', 'ok', ROWS, null);   // 키핑 화면(근무 동을 고르는 개인 계정 단순 화면이 아닌 현황판)
    await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(600);
    const s0 = await tile(p, ST); await openRoom(p, IN);
    const n = await p.evaluate(() => document.querySelectorAll('#dlgBody [data-cido]').length); await closeDlg(p);
    const calls = await p.evaluate(() => window.__g.calls.filter(f => f === 'guest_board').length);
    rec('⑤ 키핑: [입실] 단추 없음 · 판 성함 없음 · guest_board 부르지 않음', n === 0 && s0 && !s0.g && calls === 0, JSON.stringify({ n, s0, calls }));
    await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
})().catch(e => { console.log('[ERROR] ' + ((e && e.stack) || e)); process.exit(1); });
