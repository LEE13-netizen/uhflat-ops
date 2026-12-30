// 2026-12-21 결정 420 · 424 2단계 ② 중요 동작 상태 경고(docs/중요동작-상태경고-420.md 8장) — 화면 시험(가짜 서버, 시험 · 운영 DB에 연결하지 않음)
//   ① 판정 표(OPS.Warn.room): K2 판매 중지 방 청소 완료 · K4 하자 남은 퇴실 방 입실 가능 · K5 인스펙 대기 방 VIP 인스펙 · K8 입실한 방 완료 취소 · A3 손님 있는 방 운영 제외 · 정상 방 = 없음
//   ② K2 판매 중지 방 [청소 완료] = 경고 창 · [취소] = 저장 0 · 감사 기록 0
//   ③ K4 하자 남은 퇴실 방 [입실 가능] = 경고 창 안 사유 칸(브라우저 prompt 없음) · 빈 사유 = 막고 안내 · 사유 적고 [그래도 입실 가능] = 저장 + 객실 기록에 사유 + warn_skip 1번
//   ④ M3 받은 쪽이 시작했다가 보류한 업무를 요청 부서가 [취소] = 경고 창(닫기 / 그래도 취소) · [닫기] = 그대로 · [그래도 취소] = 취소됨
//   ⑤ C7 같은 방 같은 종류 열린 업무가 있는데 새로 등록 = 브라우저 확인 창 대신 경고 창 · [취소] = 등록 0
//   ⑥ 「감사 로그」 문장: 새 동작 이름(입실 가능 · 업무 취소)
// 시험 이름은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const OUTS = ids.filter(k => rooms[k].stay === '퇴실·입실' || rooms[k].stay === '퇴실'), IN = ids.find(k => rooms[k].stay === '입실'), ST = ids.find(k => rooms[k].stay === '연박');
const [A1, A2, A3, A4] = OUTS;
const FAKE = () => {
  const G = window.__g = { notes: [], dialogs: [] };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  if (!window.OPS.Audit) window.OPS.Audit = { note: async (act, info) => { G.notes.push({ p_act: act, p: info }); return 1; } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => { if (fn === 'audit_note') G.notes.push(a); return { data: { rows: [] }, error: null }; } };
};
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(600); };
const as = (p, role, fn, id, ...args) => p.evaluate(async ([D, id, fn, args, role]) => { const g = window.__guardRole; window.__guardRole = role; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc[fn](D, id, cur, { role, name: role === 'HK' ? '김키핑' : '이프론', uid: 'u-' + role }, ...args); window.__guardRole = g; }, [D, id, fn, args, role]);
const task = (p, room, title, pri) => p.evaluate(async ([id, title, pri]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const r = await window.OPS.Core.createTask({ kind: 'repair', title, room: id.split('-')[1], building: 'main', roomId: id, toDept: 'FM', priority: pri || '일반' }, { role: 'FO', name: '이프론', uid: 'u-f' }); window.__guardRole = g; return r && r.id ? r.id : r; }, [room, title, pri]);
const warnInfo = p => p.evaluate(() => { const d = document.getElementById('warnDlg'); if (!d || !d.open) return null;
  return { t: d.innerText.replace(/\s+/g, ' '), go: (d.querySelector('[data-warn="1"]') || {}).textContent, no: (d.querySelector('[data-warn="0"]') || {}).textContent, why: !!d.querySelector('#warnWhy'), err: !!(d.querySelector('#warnWhyErr') && !d.querySelector('#warnWhyErr').hidden) }; });
// 화면 단추와 같은 길(문서 누름 처리 → svcAct / doMove)로 누른다
const press = (p, attrs) => p.evaluate(a => { const b = document.createElement('button'); b.type = 'button'; Object.keys(a).forEach(k => b.setAttribute(k, a[k])); b.textContent = 'x'; b.style.cssText = 'position:fixed;left:0;top:0;z-index:1'; document.body.appendChild(b); b.click(); setTimeout(() => b.remove(), 50); }, attrs);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { p.evaluate(m => window.__g && window.__g.dialogs.push(m), d.type() + ':' + d.message()).catch(() => {}); d.accept(); });
  await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(700);
  await p.evaluate(FAKE); await kick(p);
  await p.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await p.waitForTimeout(700);

  // 준비: A1 판매 중지 + 청소 중 · A2 청소 끝(인스펙 대기) + 시설 업무 · A3 입실 가능 + [입실]
  await as(p, 'FO', 'checkout', A1, null); await as(p, 'HK', 'start', A1);
  await p.evaluate(async id => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', id, { on: true, roomId: id, why: '가짜 누수', by: '관리', at: Date.now() }); window.__guardRole = g; }, A1);
  await as(p, 'FO', 'checkout', A2, null); await as(p, 'HK', 'start', A2); await as(p, 'HK', 'cleaned', A2, null);
  await task(p, A2, '가짜 전등 고장');
  await p.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 시설 업무 경고만 보게
  await as(p, 'FO', 'checkout', A3, null); await as(p, 'HK', 'start', A3); await as(p, 'HK', 'cleaned', A3, null); await as(p, 'HK', 'done', A3, '', '', null); await as(p, 'FO', 'checkin', A3);
  await kick(p);

  // ① 판정
  const FREE = await p.evaluate(ids => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).find(k => /^main-/.test(k) && !ids.includes(k)), ids);
  const J = await p.evaluate(([A1, A2, A3, ST, IN, FREE]) => { const k = (id, a) => window.OPS.Warn.room(id, a).map(w => w.k).join(','); return { cleaned: k(A1, 'cleaned'), done: k(A2, 'done'), vipok: k(A2, 'vipok'), undone: k(A3, 'undone'), excl: k(ST, 'excl'), okCleaned: k(A2, 'cleaned'), okUndone: k(A2, 'undone'), okExcl: k(FREE, 'excl') }; }, [A1, A2, A3, ST, IN, FREE]);
  rec('① 판정: 판매 중지 방 청소 완료=ooo · 하자 남은 퇴실 방 입실 가능=fmopen · 인스펙 대기 방 VIP 인스펙=inspwait,fm 없음 · 입실한 방 완료 취소=cidone · 투숙 중 방 운영 제외=guestin · 정상(판매 중지 아님 · 입실 전 · 손님 없음)=없음',
    J.cleaned === 'ooo' && J.done === 'fmopen' && J.vipok === 'inspwait' && J.undone === 'cidone' && J.excl === 'guestin' && J.okCleaned === '' && J.okUndone === '' && J.okExcl === '', JSON.stringify(J));

  // ② K2 판매 중지 방 [청소 완료] → [취소]
  await press(p, { 'data-svc': 'cleaned', 'data-id': A1 }); await p.waitForTimeout(500);
  const w2 = await warnInfo(p);
  if (w2) { await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(500); }
  const d2 = await svcDoc(p, A1), n2 = await p.evaluate(() => window.__g.notes.length);
  rec('② K2 판매 중지 방 [청소 완료] = 경고 창("판매 중지" · [그래도 완료]) · [취소] = 저장 0 · 감사 기록 0', w2 && /판매 중지 중입니다\(사유: 가짜 누수\)/.test(w2.t) && /그래도 완료/.test(w2.go) && d2 && !d2.cleaned && n2 === 0, JSON.stringify({ w2, cleaned: d2 && !!d2.cleaned, n2 }));

  // ③ K4 하자 남은 퇴실 방 [입실 가능] — 사유 칸
  await press(p, { 'data-svc': 'done', 'data-id': A2 }); await p.waitForTimeout(500);
  const w3 = await warnInfo(p), dlg3 = await p.evaluate(() => window.__g.dialogs.filter(x => /^prompt/.test(x)).length);
  let w3e = null, d3 = null, notes3 = [];
  if (w3) {
    await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(300); w3e = await warnInfo(p);
    await p.locator('#warnWhy').fill('가짜 사유 — 수리 완료 구두 확인'); await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(900);
    d3 = await svcDoc(p, A2); notes3 = await p.evaluate(() => window.__g.notes);
  }
  rec('③-1 K4 하자 남은 퇴실 방 [입실 가능] = 경고 창 안 사유 칸 · 브라우저 prompt 0', w3 && w3.why && /시설 업무 1건/.test(w3.t) && /그래도 입실 가능/.test(w3.go) && dlg3 === 0, JSON.stringify({ w3, dlg3 }));
  rec('③-2 사유 없이 [그래도 입실 가능] = 창이 닫히지 않고 "사유를 적어 주십시오"', w3e && w3e.err, JSON.stringify(w3e));
  const logTxt = d3 ? JSON.stringify(d3.log || []) : '';
  rec('③-3 사유를 적고 [그래도 입실 가능] = 입실 가능 저장 · 객실 기록에 사유 · warn_skip 1번(fmopen · done)', d3 && d3.done && /가짜 사유/.test(logTxt) && notes3.length === 1 && notes3[0].p.kind === 'fmopen' && notes3[0].p.target === 'done', JSON.stringify({ done: d3 && !!d3.done, notes3, has: /가짜 사유/.test(logTxt) }));

  // ④ M3 시작했다가 보류한 업무를 요청 부서가 [취소]
  const tid = await task(p, A4, '가짜 문 고장');
  await p.evaluate(async id => { const g = window.__guardRole; window.__guardRole = 'FM'; const t = await window.OPS.Store.get('tasks', id); const a = { role: 'FM', name: '박시설', uid: 'u-m' }; await window.OPS.Core.move(Object.assign({ id }, t), '진행 중', a); const t2 = await window.OPS.Store.get('tasks', id); await window.OPS.Core.move(Object.assign({ id }, t2), '보류', a); window.__guardRole = g; }, tid);
  await kick(p);
  await press(p, { 'data-act': '취소', 'data-id': tid }); await p.waitForTimeout(500);
  const w4 = await warnInfo(p);
  if (w4) { await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(400); }
  const s4a = await p.evaluate(async id => (await window.OPS.Store.get('tasks', id)).status, tid);
  await press(p, { 'data-act': '취소', 'data-id': tid }); await p.waitForTimeout(500);
  if (await warnInfo(p)) { await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(800); }
  const s4b = await p.evaluate(async id => (await window.OPS.Store.get('tasks', id)).status, tid);
  rec('④ M3 시작했다가 보류한 업무 [취소] = 경고 창("이미 시작했습니다 · 지금 보류" · [닫기] · [그래도 취소]) · [닫기] = 보류 그대로 · [그래도 취소] = 취소', w4 && /이미 시작했습니다/.test(w4.t) && /지금 보류/.test(w4.t) && /닫기/.test(w4.no) && /그래도 취소/.test(w4.go) && s4a === '보류' && s4b === '취소', JSON.stringify({ w4, s4a, s4b }));

  // ⑤ C7 같은 종류 열린 업무 — 경고 창(브라우저 confirm 대신)
  await p.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await p.waitForTimeout(700);
  const hasForm = await p.locator('#newForm').count();
  let w5 = null, n5a = 0, n5b = 0, c5 = 0;
  if (hasForm) {
    n5a = await p.evaluate(async () => (await window.OPS.Store.all('tasks')).length);
    await p.evaluate(no => { const f = document.getElementById('newForm'); const s = (id, v) => { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } }; s('fBld', 'main'); s('fRoom', no); s('fKind', 'repair'); s('fTitle', '가짜 전등 또 고장'); const to = document.getElementById('fTo'); if (to) to.value = 'FM'; f.requestSubmit(); }, A2.split('-')[1]);
    await p.waitForTimeout(600); w5 = await warnInfo(p);
    if (w5) { await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(500); }
    n5b = await p.evaluate(async () => (await window.OPS.Store.all('tasks')).length);
    c5 = await p.evaluate(() => window.__g.dialogs.filter(x => /^confirm/.test(x) && /같은 종류/.test(x)).length);
  }
  const m5 = await p.evaluate(() => (document.getElementById('fMsg') || {}).textContent || '');
  rec('⑤ C7 같은 방 같은 종류 열린 업무 = 경고 창("같은 종류의 열린 업무" · [그래도 등록]) · 브라우저 확인 창 0 · [취소] = 등록 0', hasForm && w5 && /같은 종류의 열린 업무가 1건/.test(w5.t) && /그래도 등록/.test(w5.go) && c5 === 0 && n5a === n5b, JSON.stringify({ hasForm, w5, c5, n5a, n5b, m5 }));

  // ⑥ 감사 로그 문장
  if (!(await p.evaluate(() => !!window.OPS_AUDITLOG))) await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });
  const say = await p.evaluate(id => { const A = window.OPS_AUDITLOG, f = a => A.say({ op: 'note', col: 'warn_skip', room: id, after: a, paths: ['kind', 'target', 'room'] }).s; return [f({ kind: 'fmopen', target: 'done', room: id }), f({ kind: 'taskstarted', target: 'taskcx', room: id }), f({ kind: 'started', target: 'asg', room: id })]; }, A2);
  rec('⑥ 감사 로그 문장: "시설 업무 남음인데 입실 가능" · "업무 이미 시작인데 업무 취소" · "이미 청소 시작인데 담당 바꿈"', /시설 업무 남음인데 입실 가능 — 경고 무시/.test(say[0]) && /업무 이미 시작인데 업무 취소/.test(say[1]) && /이미 청소 시작인데 담당 바꿈/.test(say[2]), say.join(' | '));

  rec('화면 오류 없음', !errs.length, errs.join(' | '));
  await ctx.close(); await b.close();
  const f = R.filter(x => !x).length; console.log(`\n결과: ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
})();
