// 2026-12-19 룸메이드 단순 화면 v3 적용(대표 결정 359 = 가 · 360 = 가 — 시안 docs/룸메이드화면-v3-시안.md, Ops 11기 전달). DB 변경 없음
//   휴대폰(아이폰 13 크기) · 주간/다크 각각:
//   ① 머리줄 이름이 잘리지 않음(결함 3) · 근무 동은 아래 작은 줄
//   ② P2 "지금 할 일 ▶" 한 줄은 첫 카드와 같은 방이면 없음(2026-12-23 결정 473)
//   ③ P1 카드마다 있던 린넨 안내 줄(lnl no) = 카드 안 0 · 위에 한 번
//   ④ 아래 줄 [문제 알리기] · [폐기 · 오염 · 분실] · [도움] 글자 한 줄(결함 4) · 44px 이상
//   ⑤ 「청소 기록」 창: 맨 위 단계 표시 2칸 · 묶음 순서 = ① 수건 · 린넨 → ② 인스펙(P4) · 왼쪽 굵은 띠 없음 · [✔ 청소 완료]가 밀지 않아도 보임 · 맨 위부터(P3)
//   ⑥ [✔ 청소 완료] 뒤 같은 창 = ② 인스펙 단계(단계 표시: 린넨 ✓ · 인스펙 지금) · 인스펙 묶음이 창 위쪽에(P3)
//   ⑦ 재실 방: 인스펙 칸 없음(2026-12-19 퇴실 정비만) · 침구 "해당 없음" 줄 글자가 세로로 쪼개지지 않음(결함 2)
//   ⑧ 누름 수(퇴실 방: 시작 1 · [이상 없음] 1 · 기본값 없는 침구 6 · [청소 완료] 1) · 화면 오류 0 · 가로 넘침 0
//   시험 자료 · 이름 · 항목은 지어낸 값. 로컬 저장 + 서버 규칙 흉내 — 운영 DB는 보지 않는다
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const noDlg = async P => { await P.waitForTimeout(300); await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await P.waitForTimeout(150); };
const paint = async P => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await P.waitForTimeout(500); };
const login = async P => { await P.evaluate(() => {
  const R0 = [['u-m', '가메이드메이드', 'HK']].map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: R0 }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: '가메이드메이드', title: '룸메이드', lock() {} };
  const n = document.getElementById('myName'); if (n) n.value = '가메이드메이드'; }); await paint(P); };
(async () => {
  const b = await chromium.launch();
  for (const theme of ['day', 'night']) {
    const { page: P, log, ctx } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    await P.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), theme);
    const info = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort() }; }, D);
    const [O1, O2] = info.out, [S1] = info.stay;
    // 지어낸 인스펙 6항목(퇴실만 1) · 린넨 8품목 기준표
    await P.evaluate(async D => {
      const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(Array.from({ length: 6 }, (_, i) => `가짜 항목 ${i + 1}`).join('\n'))).cfg;
      c = H.zoneFrom(c, c.items[0].id, '가짜 구역 가'); c = H.zoneFrom(c, c.items[3].id, '가짜 구역 나');
      c.items.forEach((x, i) => { x.to = 'hk'; x.when = i === 5 ? 'out' : 'all'; });
      window.__guardRole = 'MG'; await window.OPS.Store.set('linenCfg', H.DOC, H.forSave(c, null, { on: true }, D));
      const PM = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main; Object.keys(PM.rooms).forEach(id => { if (!PM.rooms[id].type && !PM.rooms[id].sheetType) PM.rooms[id].sheetType = '가짜 2인'; }); await window.OPS.Store.set('property', 'main', PM);   // 타입 → 2인실(수건 기본값만 있음)
      const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
      await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 } }, types, short: {} }); window.__guardRole = '';
    }, D);
    await P.evaluate(async ([D, O, S1]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
      const g = async id => (await St.get('roomSvc', D + '__' + id)) || null;
      for (const id of O) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); }
      window.__guardRole = 'FO'; await Sv.request(D, S1, await g(S1), FO, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' });
      for (const id of [...O, S1]) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, '가메이드메이드', 'u-m'); }
      window.__guardRole = ''; }, [D, [O1, O2], S1]);
    await P.reload(); await P.waitForTimeout(900);
    const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); }
    await login(P); await noDlg(P);
    await P.evaluate(() => { const e = document.querySelector('#fsView [data-duty="start"]'); if (e) e.click(); }); await P.waitForTimeout(800); await noDlg(P);
    await P.evaluate(() => { const e = document.querySelector('#fsView [data-fsack]'); if (e) e.click(); }); await P.waitForTimeout(400); await noDlg(P);
    await P.evaluate(() => scrollTo(0, 0));
    rec(`⓪ ${theme}: 화면 모드 · 룸메이드 단순 화면(v3 .fshk)`, (await P.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light')) === (theme === 'night' ? 'dark' : 'light') && await P.locator('#fsView.fshk').count() === 1, theme);
    // ① 머리줄
    const hd = await P.evaluate(() => { const n = document.querySelector('#fsView .fsme'), w = document.querySelector('#fsView .fswb'); return { t: n ? n.textContent : '', cut: n ? n.scrollWidth > n.clientWidth + 1 : true, w: w ? w.textContent : '', below: n && w ? w.getBoundingClientRect().top >= n.getBoundingClientRect().bottom - 2 : false }; });
    rec(`① ${theme}: 머리줄 이름 잘림 없음("가메이드메이드") · 근무 동은 이름 아래`, hd.t === '가메이드메이드' && !hd.cut && /본관/.test(hd.w) && hd.below, JSON.stringify(hd));
    // ② P2 · ③ P1
    const lst = await P.evaluate(() => { const rows = [...document.querySelectorAll('#fsView .fsrow')], first = rows[0], go = first && first.querySelector('.fsgo'), nx = document.querySelector('#fsView .fsnx');
      return { nx: nx ? nx.innerText.replace(/\s+/g, ' ') : '', nxBtn: nx ? nx.querySelectorAll('button').length : -1, no: first ? (first.querySelector('.fsn') || {}).textContent : '', go: go ? go.textContent.trim() : '',
        inCard: document.querySelectorAll('#fsView .fsrow .lnl.no').length, top: document.querySelectorAll('#fsView .fsnx .lnl.no, #fsView .fslnh .lnl.no').length }; });
    rec(`② ${theme}: 첫 카드가 지금 할 방이면 "지금 할 일 ▶" 줄은 없음(결정 473 — 같은 말 두 번) · 첫 카드에 호수 · 큰 단추`, !lst.nx && /\d/.test(lst.no) && /시작/.test(lst.go), `${lst.nx} / 첫 카드 ${lst.no} ${lst.go}`);
    rec(`③ ${theme}: P1 린넨 안내 줄 = 카드 안 0 · 위에 1`, lst.inCard === 0 && lst.top === 1, JSON.stringify({ inCard: lst.inCard, top: lst.top }));
    // ④ 아래 줄
    const bar = await P.evaluate(() => [...document.querySelectorAll('#fsView .fsbar button')].map(e => { const r = e.getBoundingClientRect(); const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(); const rg = document.createRange(); const tn = [...e.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); let lines = 0; if (tn) { rg.selectNodeContents(tn); lines = new Set([...rg.getClientRects()].filter(x => x.width > 1).map(x => Math.round(x.top))).size; } return { t, h: Math.round(r.height), lines }; }));
    rec(`④ ${theme}: 아래 줄 단추 글자 한 줄(「폐기 · 오염 · 분실」만 두 줄까지) · 44px 이상(결함 4)`, bar.length >= 2 && bar.every(x => x.lines >= 1 && x.lines <= (/오염/.test(x.t) ? 2 : 1) && x.h >= 44), JSON.stringify(bar));
    // ⑤ 「청소 기록」 창
    let taps = 0; const tap = async sel => { await P.locator(sel).first().click(); taps++; await P.waitForTimeout(150); };
    await tap(`[data-fsrow="${O1}"] [data-svc="start"]`); await P.waitForTimeout(600);
    const w1 = await P.evaluate(() => { const b = document.getElementById('dlgBody'), secs = [...b.querySelectorAll('.wksec')].map(e => e.classList.contains('wkln') ? 'ln' : 'in'), end = b.querySelector('.wkend').getBoundingClientRect();
      return { open: document.getElementById('dlg').open, steps: [...b.querySelectorAll('.wksteps .wkst')].map(e => (e.classList.contains('on') ? '*' : '') + e.textContent.trim()), secs: secs.join(), h4: [...b.querySelectorAll('.wksec h4')].map(e => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 12)), band: Math.max(...[...b.querySelectorAll('.wksec')].map(e => parseFloat(getComputedStyle(e).borderLeftWidth))), endIn: end.bottom <= innerHeight + 1 && end.top >= 0, top: b.scrollTop }; });
    rec(`⑤ ${theme}: 창 맨 위 단계 표시 2칸(지금 = ① 수건 · 린넨) · 묶음 순서 ① 수건 · 린넨 → ② 인스펙(P4) · 띠 없음`, w1.open && w1.steps.length === 2 && /^\*① 수건/.test(w1.steps[0]) && /② 인스펙/.test(w1.steps[1]) && w1.secs === 'ln,in' && /^① 수건/.test(w1.h4[0]) && /^② 인스펙/.test(w1.h4[1]) && w1.band <= 1, JSON.stringify(w1));
    rec(`⑤ ${theme}: [✔ 청소 완료]가 밀지 않아도 보임 · 창은 맨 위부터(P3)`, w1.endIn && w1.top === 0, JSON.stringify({ endIn: w1.endIn, top: w1.top }));
    if (await P.locator('#dlg [data-lnpick="std"]').count()) await tap('#dlg [data-lnpick="std"]');
    const pre = taps - 1; for (const kk of ['mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = P.locator(`#dlg [data-lnc="ln.${kk}.1"]`); if (await l.count()) await tap(`#dlg [data-lnc="ln.${kk}.1"]`); }
    await tap('#dlg .wkend'); await P.waitForTimeout(900);
    rec(`⑧ ${theme}: 퇴실 방(수건만 기본값 있는 방) 누름 = 시작 1 + [이상 없음] 1 + 기본값 없는 침구 6 + [청소 완료] 1 = 9(바꾸기 전 11)`, pre === 1 && taps === 9, taps);
    // ⑥ 인스펙 단계
    const w2 = await P.evaluate(() => { const d = document.getElementById('dlg'), b = document.getElementById('dlgBody'), sec = b.querySelector('.wksec.wkin'); const st = [...b.querySelectorAll('.wksteps .wkst')];
      return { open: d.open, end: (b.querySelector('.ipallb') || {}).textContent, old: !!b.querySelector('.wkend'), ln: st[0] ? st[0].className : '', inn: st[1] ? st[1].className : '', secTop: sec ? Math.round(sec.getBoundingClientRect().top - b.getBoundingClientRect().top) : 9999, bh: Math.round(b.clientHeight) }; });
    rec(`⑥ ${theme}: [청소 완료] 뒤 같은 창 = ② 인스펙 단계(린넨 ✓ · 인스펙 지금) · 인스펙 묶음이 창 위쪽 절반 안(P3)`, w2.open && /전체 이상 없음/.test(w2.end) && !w2.old && /fin/.test(w2.ln) && /\bon\b/.test(w2.inn) && w2.secTop >= 0 && w2.secTop < w2.bh / 2, JSON.stringify(w2));
    await noDlg(P);
    // ⑦ 재실 방 침구 "해당 없음" 줄
    await P.locator(`[data-fsrow="${S1}"] [data-svc="start"], [data-fsrow="${S1}"] [data-work]`).first().click(); await P.waitForTimeout(700);
    const sw = await P.evaluate(() => ({ in: document.querySelectorAll('#dlgBody .wksec.wkin, #dlgBody [data-inspa]').length, steps: document.querySelectorAll('#dlgBody .wksteps').length, h4: [...document.querySelectorAll('#dlgBody .wksec h4')].map(e => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 8)) }));
    rec(`⑦ ${theme}: 재실 방 「청소 기록」 = 수건 · 린넨만(인스펙 칸 · 단계 표시 없음 — 2026-12-19 인스펙은 퇴실 정비만)`, sw.in === 0 && sw.steps === 0 && sw.h4.length === 1 && /^수건/.test(sw.h4[0]), JSON.stringify(sw));
    const df = P.locator('#dlg [data-lnpick="diff"]'); if (await df.count()) { await df.click(); await P.waitForTimeout(150); }   // 해당 없음 줄은 [다르게 넣었음]일 때만
    const na = await P.evaluate(() => { const e = document.querySelector('#dlgBody .lncr.lncnas .sub'); if (!e) return null; const r = e.getBoundingClientRect(), lh = parseFloat(getComputedStyle(e).lineHeight) || 20; return { w: Math.round(r.width), lines: Math.round(r.height / lh), t: e.textContent.slice(0, 30) }; });
    rec(`⑦ ${theme}: 재실 방 침구 "해당 없음" 품목 이름 줄 = 넓게(세로로 쪼개지지 않음, 결함 2)`, na && na.w >= 200 && na.lines <= 3, JSON.stringify(na));
    await noDlg(P);
    rec(`⑧ ${theme}: 화면 오류 0 · 가로 넘침 0 · 서버 규칙 흉내 거절 0`, errs(log).length === 0 && !(await P.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) && !(await P.evaluate(() => (window.__guardRejects || []).length)), errs(log).slice(0, 2).join(' | '));
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `결과: 실패 ${f} / ${R.length}` : `결과: 통과 ${R.length}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + String(e && e.stack || e).split('\n').slice(0, 14).join(' ⏎ ')); process.exit(1); });
