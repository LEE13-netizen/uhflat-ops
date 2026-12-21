// 2026-12-21 결정 420 = 가 · 424 = 가 중요 동작 상태 경고(docs/중요동작-상태경고-420.md) — 화면 시험(가짜 서버, 시험 · 운영 DB에 연결하지 않음)
//   ① 정상 방(입실만 · 하자 없음) [입실] = 경고 창 없음 · 바로 저장(누름 수 그대로)
//   ② 정비 전 방(퇴실→입실, 퇴실 처리 뒤 청소 전) [입실] = 경고 창("정비 전") · [취소] = 저장 0 · 감사 기록 0
//   ③ 같은 방 [그래도 입실] = 저장 1 · audit_note warn_skip(kind notready · target ci · room) 1번
//   ④ 긴급 시설 업무가 열린 방 [입실] = 경고("긴급 시설 업무") · Esc = 저장 0
//   ⑤ 판정 표(OPS.Warn.room): 연장 표시 방 퇴실 · 청소 시작한 방 퇴실 취소 · 퇴실 처리 전 청소 시작 · 손님 있는 방 판매 중지 · 룸체인지 새 방(손님 · 정비 전)
//   ⑥ 영어 화면 문구 · 휴대폰 390px: 창이 화면 안 · 단추 44px 이상 · 처음 초점 = [취소]
//   ⑦ 「감사 로그」 문장: warn_skip → "… 정비 전인데 입실 — 경고 무시"
// 시험 이름은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, ids = Object.keys(rooms).filter(k => /^main-/.test(k)).sort();
const IN = ids.find(k => rooms[k].stay === '입실'), OI = ids.find(k => rooms[k].stay === '퇴실·입실'), ST = ids.find(k => rooms[k].stay === '연박');
const FAKE = () => {
  const G = window.__g = { calls: [], notes: [] };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  if (!window.OPS.Audit) window.OPS.Audit = { note: async (act, info) => { G.notes.push({ p_act: act, p: info }); return 1; } };   /* 시험 페이지(local.html)는 web/audit.js를 싣지 않음 — ui-roomcard와 같은 흉내 */
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => { G.calls.push(fn); if (fn === 'audit_note') { G.notes.push(a); return { data: 1, error: null }; } return { data: { rows: [] }, error: null }; } };
};
const svcDoc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(600); };
const openRoom = async (p, id) => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (e) e.click(); }, id); await p.waitForTimeout(600); };
const warnInfo = p => p.evaluate(() => { const d = document.getElementById('warnDlg'); if (!d || !d.open) return null; const r = d.getBoundingClientRect();
  return { t: d.innerText.replace(/\s+/g, ' '), go: (d.querySelector('[data-warn="1"]') || {}).textContent, focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.warn : null,
    inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, minH: Math.min(...[...d.querySelectorAll('[data-warn]')].map(b => b.getBoundingClientRect().height)) }; });
const asSvc = (p, fn, id, ...args) => p.evaluate(async ([D, id, fn, args]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc[fn](D, id, cur, { role: 'FO', name: '이프론', uid: 'u-f' }, ...args); window.__guardRole = g; }, [D, id, fn, args]);
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (vp, lang) => {
    const ctx = await b.newContext({ viewport: vp, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, lang]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); if (lang) localStorage.setItem('opsFrameUi:lang', lang); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, lang]);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE); await kick(p);
    await p.evaluate(() => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); }); await p.waitForTimeout(700);
    return { ctx, p };
  };
  { const { ctx, p } = await start({ width: 1440, height: 900 });
    // ① 정상 방
    await openRoom(p, IN);
    await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(700);
    const w1 = await warnInfo(p), d1 = await svcDoc(p, IN);
    rec('① 정상 방 [입실] = 경고 창 없음 · 바로 저장', !w1 && d1 && d1.ci, JSON.stringify({ w1, ci: !!(d1 && d1.ci) }));
    await openRoom(p, IN); await p.locator('#dlgBody [data-cido="0"]').click(); await p.waitForTimeout(700);
    // ② · ③ 정비 전 방(퇴실 처리만)
    await asSvc(p, 'checkout', OI, null); await kick(p);
    await openRoom(p, OI);
    await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(500);
    const w2 = await warnInfo(p);
    rec('② 정비 전 방 [입실] = 경고 창(정비 전 · [그래도 입실] · 처음 초점 [취소])', w2 && /정비 전/.test(w2.t) && /그래도 입실/.test(w2.go) && w2.focus === '0', JSON.stringify(w2));
    await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(500);
    const d2 = await svcDoc(p, OI), n2 = await p.evaluate(() => window.__g.notes.length);
    rec('② [취소] = 저장 0 · 감사 기록 0 · 객실 창은 그대로 열림', d2 && !d2.ci && n2 === 0 && await p.evaluate(() => document.getElementById('dlg').open), JSON.stringify({ ci: d2 && d2.ci, n2 }));
    await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(400);
    await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(800);
    const d3 = await svcDoc(p, OI), notes = await p.evaluate(() => window.__g.notes);
    rec('③ [그래도 입실] = 저장 1 · audit_note warn_skip 1번(값 없이 kind · target · room)', d3 && d3.ci && notes.length === 1 && notes[0].p_act === 'warn_skip' && notes[0].p.kind === 'notready' && notes[0].p.target === 'ci' && notes[0].p.room === OI, JSON.stringify(notes));
    // ④ 긴급 시설 업무
    await openRoom(p, OI); await p.locator('#dlgBody [data-cido="0"]').click(); await p.waitForTimeout(500);
    await p.evaluate(async id => { const g = window.__guardRole; window.__guardRole = 'FO'; await window.OPS.Core.createTask({ kind: 'repair', title: '가짜 누수', room: id.split('-')[1], building: 'main', roomId: id, toDept: 'FM', priority: '긴급' }, { role: 'FO', name: '이프론', uid: 'u-f' }); window.__guardRole = g; }, IN);
    await kick(p);
    await openRoom(p, IN); await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(500);
    const w4 = await warnInfo(p); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    const d4 = await svcDoc(p, IN);
    rec('④ 긴급 시설 업무 방 [입실] = 경고("긴급 시설 업무") · Esc = 저장 0', w4 && /긴급 시설 업무/.test(w4.t) && d4 && !d4.ci, JSON.stringify({ w4: w4 && w4.t, ci: d4 && d4.ci }));
    // ⑤ 판정 표
    await asSvc(p, 'ext', ST, true);
    const OI2 = ids.filter(k => rooms[k].stay === '퇴실·입실' || rooms[k].stay === '퇴실')[1] || OI;
    await asSvc(p, 'start', OI, null); await kick(p);
    const J = await p.evaluate(([OI, OI2, ST, IN]) => { const k = (id, a) => window.OPS.Warn.room(id, a).map(w => w.k).join(','); return { co: k(ST, 'co'), unco: k(OI, 'unco'), start: k(OI2, 'start'), oooset: k(ST, 'oooset'), rcto: k(OI, 'rcto'), rctoOK: k(IN, 'oooff'), startOK: k(OI, 'start') }; }, [OI, OI2, ST, IN]);
    rec('⑤ 판정: 연장 표시 퇴실=ext · 청소 시작 뒤 퇴실 취소=cleaning · 퇴실 처리 전 청소 시작=noco · 손님 있는 방 판매 중지=guestin · 룸체인지 새 방(청소 중 · 손님)=cleaning,guestin · 하자 남은 방 판매 중지 해제=fmurgent · 퇴실 처리된 방 청소 시작=없음',
      J.co === 'ext' && J.unco === 'cleaning' && (OI2 === OI || J.start === 'noco') && J.oooset === 'guestin' && /cleaning/.test(J.rcto) && J.rctoOK === 'fmurgent' && J.startOK === '', JSON.stringify(J));
    // ⑦ 감사 로그 문장
    if (!(await p.evaluate(() => !!window.OPS_AUDITLOG))) await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/auditlog.js' });
    const say = await p.evaluate(OI => { const A = window.OPS_AUDITLOG; return A && A.say ? A.say({ op: 'note', col: 'warn_skip', room: OI, after: { kind: 'notready', target: 'ci', room: OI }, paths: ['kind', 'target', 'room'] }).s : null; }, OI);
    rec('⑦ 감사 로그 문장 "정비 전인데 입실 — 경고 무시"', !!say && /정비 전인데 입실 — 경고 무시/.test(say), String(say));
    await ctx.close(); }
  // ⑥ 영어 · 휴대폰
  { const { ctx, p } = await start({ width: 390, height: 844 }, 'en');
    await asSvc(p, 'checkout', OI, null); await kick(p);
    await openRoom(p, OI); await p.locator('#dlgBody [data-cido="1"]').click(); await p.waitForTimeout(500);
    const w6 = await warnInfo(p);
    rec('⑥ 영어 · 390px: 영어 문구 · 창이 화면 안 · 단추 44px 이상 · 초점 [Cancel]', w6 && /not cleaned yet/.test(w6.t) && /Continue: check in/.test(w6.go) && w6.inView && w6.minH >= 44 && w6.focus === '0', JSON.stringify(w6));
    await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n결과: ${R.length - f}/${R.length}`); process.exit(f ? 1 : 0);
})();
