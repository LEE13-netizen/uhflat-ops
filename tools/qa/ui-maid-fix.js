// 2026-12-23 전체 재검수(대표 결정 467 = 가) B6 · B7 · B11 · B12 — 룸메이드 단순 화면(휴대폰 폭 360)
//   ① B6 영어 화면: 「청소 기록」 창 제목(동) · 린넨 기본 수량 · 품목 이름 · 기록할 값에 한글이 남지 않음
//   ② B7 영어 폭 360: [All good …] · [Put in a different number] 글자가 단추 안에 다 들어감 · 창 가로 넘침 0
//   ③ B11 [청소 완료] 저장 실패: 고른 린넨 · 더티룸 그대로 · 같은 창에 "저장 안 됨 · 다시 보내기" · 줄은 기록된 것처럼 보이지 않음 → 다시 누르면 1번만 저장
//   ④ B12 기록 창을 연 채 자정: 어제 날짜로 저장 · 닫아 둔 방은 오늘 화면 「어제 시작한 방」 → [이어서 끝내기] → 끝나면 저절로 오늘로 · 오늘 기록에 섞이지 않음
//   이름 · 수량은 지어낸 값. 로컬 저장 — 운영 DB는 보지 않는다
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02', D2 = '2026-12-03', ME = 'Fake Maid';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const doc = (P, d, id) => P.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || {}, d + '__' + id);
const noDlg = async P => { await P.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await P.waitForTimeout(250); };
const paint = async P => { await P.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.backend.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await P.waitForTimeout(500); };
const login = async P => { await P.evaluate(ME => {
  const R0 = [{ user_id: 'u-m', name: ME, active: true, departments: { code: 'HK' } }];
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: R0 }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: ME, title: '룸메이드', lock() {} };
  const n = document.getElementById('myName'); if (n) n.value = ME; }, ME); await paint(P); };
const setup = async (b, { lang = 'ko', time }) => {
  const { page: P, log, ctx } = await open(b, { role: 'hk', mobile: true, time });
  P.setDefaultTimeout(6000); await P.setViewportSize({ width: 360, height: 740 });
  const info = await P.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay || '') && k.startsWith('main-')).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort() }; }, D);
  await P.evaluate(async lang => { window.__guardRole = 'MG';
    const PM = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main; Object.keys(PM.rooms).forEach(id => { if (!PM.rooms[id].type && !PM.rooms[id].sheetType) PM.rooms[id].sheetType = '가짜 2인'; }); await window.OPS.Store.set('property', 'main', PM);
    const types = {}; Object.values(PM.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
    const tsets = {}; Object.keys(types).forEach(t => { tsets[t] = { large: 2, small: 3, mq: 1, tq: 1, ms: 0, ts: 0, pc: 2, dc: 1 }; });
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 3, bed: 1 } }, types, tsets, short: {} }); window.__guardRole = ''; localStorage.setItem('opsFrameUi:lang', lang); }, lang);
  const O = info.out.slice(0, 3), S1 = info.stay[0];
  await P.evaluate(async ([D, O, S1, ME]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, FO = { role: 'FO', name: '마프론', uid: 'u-f' }, HK = { role: 'HK', name: '다팀장', uid: 'u-h' }; const g = async id => (await St.get('roomSvc', D + '__' + id)) || null;
    for (const id of O) { window.__guardRole = 'FO'; await Sv.checkout(D, id, await g(id), FO, { no: id.split('-')[1], b: 'main' }); }
    window.__guardRole = 'FO'; await Sv.request(D, S1, await g(S1), FO, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' });
    for (const id of [...O, S1]) { window.__guardRole = 'HK'; await Sv.setAsg(D, id, await g(id), HK, ME, 'u-m'); } window.__guardRole = ''; }, [D, O, S1, ME]);
  await P.reload(); await P.waitForTimeout(900);
  const k = P.locator('#lock button:visible', { hasText: /키핑|Housekeeping/ }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); }
  await login(P); await noDlg(P);
  for (const s of ['[data-duty="start"]', '[data-fsack]']) { await P.evaluate(s => { const e = document.querySelector('#fsView ' + s); if (e) e.click(); }, s); await P.waitForTimeout(600); await noDlg(P); }
  await P.evaluate(() => { const be = window.OPS.Store.backend; ['add', 'set', 'update', 'merge', 'mergeIf', 'addOnce'].forEach(k => { const f = be[k].bind(be); be[k] = async (...a) => { if (window.__fail && a[0] === 'roomSvc') { window.__failN = (window.__failN || 0) + 1; throw new Error('TypeError: Failed to fetch'); } return f(...a); }; }); });
  return { P, log, ctx, O, S1 };
};
const start = async (P, id) => { await P.locator(`[data-fsrow="${id}"] [data-svc="start"]`).click(); await P.waitForTimeout(700); };
const win = P => P.evaluate(() => { const d = document.getElementById('dlg'), b = document.getElementById('dlgBody'); if (!d.open) return { open: false }; const e = b.querySelector('.wkend'), t = document.getElementById('opsToast');
  return { open: true, end: e ? e.textContent.trim() : '', off: e ? e.disabled : null, okTxt: /모두 기록했습니다/.test(b.textContent), fail: (b.querySelector('.wkfail') || {}).textContent || '', on: (b.querySelector('.lnpick .on') || {}).dataset ? b.querySelector('.lnpick .on').dataset.lnpick : '', sum: (b.querySelector('.lnsum') || {}).textContent || '', dirty: [...b.querySelectorAll('.wkdirty button')].map(x => x.getAttribute('aria-pressed') || x.className).join(), toast: t && /\bon\b/.test(t.className) ? t.textContent : '', over: b.scrollWidth - b.clientWidth }; });
(async () => {
  const b = await chromium.launch();
  { // ① ② 영어
    const { P, log, ctx, O, S1 } = await setup(b, { lang: 'en', time: D + 'T10:00:00+09:00' });
    const look = async id => { await start(P, id); await P.locator('#dlg [data-lnpick="diff"]').click(); await P.waitForTimeout(150); await P.locator('#dlg [data-lnst^="ln."][data-lnst$=".1"]').first().click(); await P.waitForTimeout(200);
      const v = await P.evaluate(() => { const B = document.getElementById('dlgBody'), c = B.cloneNode(true); return { t: c.textContent.replace(/\s+/g, ' '), ko: [...new Set((c.textContent.match(/[가-힣][가-힣 ·]*/g) || []))].slice(0, 6), h3: B.querySelector('h3').textContent.trim(), over: B.scrollWidth - B.clientWidth,
        btn: [...B.querySelectorAll('.lnpick .btn')].map(e => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(); return { t: e.textContent, in: q.left >= r.left - .5 && q.right <= r.right + .5 && q.top >= r.top - .5 && q.bottom <= r.bottom + .5, sr: Math.round(innerWidth - r.right) }; }) }; }); await noDlg(P); return v; };
    for (const [nm, id] of [['퇴실', O[0]], ['재실', S1]]) { const v = await look(id);
      rec(`① ${nm} 방 영어 「청소 기록」 창: 한글 0(제목 · 기본 수량 · 품목 · 기록할 값)`, v.ko.length === 0 && /Main/.test(v.h3) && /Bath/.test(v.t), v.ko.length ? v.ko.join(' | ') : v.h3 + ' / ' + v.t.slice(60, 220));
      rec(`② ${nm} 방 영어 폭 360: 린넨 단추 2개 글자가 단추 안에 · 가로 넘침 0`, v.btn.length === 2 && v.btn.every(x => x.in && x.sr >= 0) && v.over <= 0, JSON.stringify(v.btn) + v.over); }
    await P.locator(`[data-fsrow="${O[0]}"] .fsgo`).click(); await P.waitForTimeout(400); const nb = P.locator('#dlg [data-lnpick="diff"]'); if (await nb.count()) await nb.click(); await P.waitForTimeout(150); const db = P.locator('#dlg [data-lgnew]'); const has = await db.count(); if (has) { await db.first().click(); await P.waitForTimeout(250); }
    const dt = await P.evaluate(() => (document.querySelector('#dlgBody') || {}).textContent.replace(/\s+/g, ' ')); const dk = [...new Set(dt.match(/[가-힣][가-힣 ·]*/g) || [])];
    rec('① 영어 폐기 창(기록 창에서 엶): 방 이름까지 한글 0', has > 0 && /Main/.test(dt) && !dk.length, dk.join(' | ') || dt.slice(0, 160)); await noDlg(P);
    const row = await P.evaluate(() => { const c = document.querySelector('#fsView').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(e => e.remove()); return (c.textContent.match(/[가-힣]+/g) || []).slice(0, 5); });
    rec('① 목록(기록 이어 하기 · 린넨 줄)에도 한글 0', !row.length, row.join());
    rec('① ② 화면 오류 0', !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join()); await ctx.close();
  }
  { // ③ 저장 실패 → 다시 보내기
    const { P, log, ctx, O, S1 } = await setup(b, { time: D + 'T10:00:00+09:00' });
    const run = async (nm, id, act, dirty) => {
      await start(P, id); await P.locator('#dlg [data-lnpick="diff"]').click(); await P.waitForTimeout(120); await P.locator('#dlg [data-lnst="ln.large.1"]').click(); await P.waitForTimeout(150);
      if (dirty) { await P.locator('#dlg .wkdirty button').first().click(); await P.waitForTimeout(150); }
      const v0 = await win(P); await P.evaluate(() => { window.__fail = true; window.__failN = 0; });
      await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1500); const v = await win(P), d1 = await doc(P, D, id);
      rec(`③ ${nm} 저장 실패: 창이 그대로 열려 있고 "저장 안 됨 · 다시 보내기" · 고른 값 그대로${dirty ? ' · 더티룸 표시 그대로' : ''} · 서버 기록 없음`, v.open && v.end === '저장 안 됨 · 다시 보내기' && v.off === false && /고른 것은 그대로/.test(v.fail) && v.on === 'diff' && v.sum === v0.sum && !!v.sum && v.dirty === v0.dirty && !d1[act] && !/Failed to fetch/.test(v.fail) && !v.toast && !v.okTxt, JSON.stringify(v));
      await P.locator('#dlgX').click(); await P.waitForTimeout(400);
      const ln = await P.evaluate(id => { const r = document.querySelector(`[data-fsrow="${id}"]`); return { t: r.textContent.replace(/\s+/g, ' '), ln: [...r.querySelectorAll('.lnl:not(.no)')].map(x => x.textContent).join() }; }, id);
      rec(`③ ${nm} 닫으면 줄 = [기록 이어 하기 ▶] · "린넨 n"으로 기록된 것처럼 보이지 않음`, /기록 이어 하기/.test(ln.t) && !ln.ln, JSON.stringify(ln));
      await P.locator(`[data-fsrow="${id}"] [data-work]`).click(); await P.waitForTimeout(400); await P.evaluate(() => { window.__fail = false; });
      const v2 = await win(P); await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1200); const d2 = await doc(P, D, id);
      rec(`③ ${nm} 이어 열면 고른 값이 있고, 연결된 뒤 다시 누르면 1번 저장(바스 ${d2[act] && d2[act].large}${dirty ? ' · 더티룸' : ''})`, v2.on === 'diff' && v2.sum === v0.sum && d2[act] && d2[act].large === 3 && (!dirty || !!d2[act].dirty) && (d2.log || []).filter(x => /청소 끝|완료/.test(x.act) && !/퇴실/.test(x.act)).length === 1, JSON.stringify(d2[act]) + (d2.log || []).map(x => x.act).join());
      await noDlg(P);
    };
    await run('퇴실 방', O[0], 'cleaned', true); await run('재실 방', S1, 'done', false);
    // 실패한 창에서 바로 [다시 보내기]
    await start(P, O[1]); await P.locator('#dlg [data-lnpick="std"]').click(); await P.evaluate(() => { window.__fail = true; }); await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1500);
    await P.evaluate(() => { window.__fail = false; }); await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1200); const d3 = await doc(P, D, O[1]);
    rec('③ 실패한 창에서 [저장 안 됨 · 다시 보내기] 1번 → 저장됨 · 기본대로', !!(d3.cleaned && d3.cleaned.large === 2), JSON.stringify(d3.cleaned));
    rec('③ 화면 오류 0', !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join()); await ctx.close();
  }
  { // ④ 자정
    const { P, log, ctx, O, S1 } = await setup(b, { time: D + 'T23:50:00+09:00' });
    await start(P, S1); await P.locator('#dlgX').click(); await P.waitForTimeout(300);   // 시작만 하고 닫아 둔 재실 방
    await start(P, O[0]); await P.locator('#dlg [data-lnpick="std"]').click(); await P.waitForTimeout(150);   // 창을 연 채
    await P.clock.fastForward(12 * 60000); await P.waitForTimeout(900);
    const v = await win(P); await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1200);
    let a = await doc(P, D, O[0]), n = await doc(P, D2, O[0]);
    rec('④ 창을 연 채 자정이 지나 [청소 완료] → 어제 기록에 남음 · 오늘 기록 없음', v.open && !!a.cleaned && !n.cleaned && !n.start, JSON.stringify([v.end, !!a.cleaned, Object.keys(n)]));
    await noDlg(P); await P.waitForTimeout(400);
    // 새로 켠 것처럼(다음 날 아침)
    await P.reload(); await P.waitForTimeout(900); const k = P.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await P.waitForTimeout(500); } await login(P); await noDlg(P); await P.waitForTimeout(400);
    const y = () => P.evaluate(() => ({ card: (document.querySelector('#fsView .fsyc') || {}).textContent || '', bar: (document.querySelector('#fsView .fsallbar') || {}).textContent || '', rows: [...document.querySelectorAll('#fsView .fsrow')].map(x => x.dataset.fsrow), over: document.documentElement.scrollWidth - innerWidth }));
    const y1 = await y(); const no = id => id.split('-')[1];
    rec('④ 다음 날 오늘 화면 위 「어제 시작한 방」 = 끝내지 못한 내 방만(시작 안 한 방은 없음)', y1.card.includes(no(S1)) && !y1.card.includes(no(O[1])) && /이어서 끝내기/.test(y1.card) && y1.over <= 0, JSON.stringify(y1));
    await P.locator('#fsView [data-fsy="1"]').click(); await P.waitForTimeout(700); const y2 = await y();
    rec('④ [이어서 끝내기] → 그 방만 · [← 오늘 방] 있음', y2.rows.includes(S1) && !y2.rows.includes(O[1]) && /오늘 방/.test(y2.bar), JSON.stringify(y2));
    const fin = async id => { for (let i = 0; i < 4; i++) { const g = P.locator(`[data-fsrow="${id}"] .fsgo`); if (!(await g.count())) return; await g.click(); await P.waitForTimeout(600); if (await P.locator('#dlg[open] [data-lnpick="std"]').count()) { await P.locator('#dlg [data-lnpick="std"]').click(); await P.waitForTimeout(150); } if (await P.locator('#dlg[open] .wkend').count()) { await P.locator('#dlg .wkend').click(); await P.waitForTimeout(1100); } await noDlg(P); } };
    for (const id of y2.rows) await fin(id); await P.waitForTimeout(700);
    a = await doc(P, D, S1); n = await doc(P, D2, S1); const y3 = await y();
    rec('④ 끝내면 어제 날짜 완료 · 오늘 기록 없음 · 저절로 오늘 화면으로(카드 · 띠 없음)', !!a.done && !n.done && !y3.card && !y3.bar, JSON.stringify([!!a.done, Object.keys(n), y3]));
    rec('④ 화면 오류 0', !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join()); await ctx.close();
  }
  await b.close(); console.log(`합계 ${R.filter(Boolean).length}/${R.length}`); process.exit(R.every(Boolean) ? 0 : 1);
})();
