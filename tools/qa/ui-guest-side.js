// 2026-12-23 재검수 A6 · A8(결정 467): 퇴실→입실이 겹친 방의 「예약자 정보」 = 누구인지 분명히 · 쓰던 칸 지키기
//   ① 퇴실 처리 전 = 「나가는 손님」 + 날짜(들어올 손님 이름 · 번호는 안 보임) ② 단추 하나로 「오늘 들어올 손님」 ③ [인보이스] · [메모 수정] · [안내 보내기] = 보이는 그 손님
//   ④ 퇴실 처리 뒤 = 처음부터 「오늘 들어올 손님」 ⑤ 연박 방 = 「투숙 중 손님」 · 바꾸는 단추 없음 ⑥ 들어올 손님 줄이 아직 없으면 나가는 손님을 들어올 손님으로 보이지 않음
//   ⑦ [메모 수정]을 적는 중에 화면이 다시 그려져도 글 그대로 ⑧ 업무 등록 상세를 적고 커서가 밖에 있어도 그대로 ⑨ 휴대폰 390 넘침 0 · 단추 44
// 서버 함수는 화면 안 가짜(guest_get은 0068 규칙: ci <= 날짜 <= 퇴실, 입실일이 늦은 줄 먼저). 손님 값은 모두 지어낸 것
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const rooms = seed.roomDays[D].rooms, idx = seed.stayIndex.main.rooms;
const X = Object.keys(rooms).find(k => /^main-/.test(k) && rooms[k].stay === '퇴실·입실' && (idx[k] || []).some(s => s[1] === D) && idx[k].some(s => s[0] === D));
const Y = Object.keys(rooms).find(k => /^main-/.test(k) && rooms[k].stay === '연박' && (idx[k] || []).some(s => s[0] < D && s[1] > D));
const o = idx[X].find(s => s[1] === D), i = idx[X].find(s => s[0] === D), y = idx[Y].find(s => s[0] < D && s[1] > D);
const DB = [{ room: X, ci: o[0], out: D, name: 'OUT GUEST', resNo: 'ZZOUT1', phone1: '01000001111', phone1Src: 'resv', version: 1, note: null }, { room: X, ci: D, out: i[1], name: 'IN GUEST', resNo: 'ZZIN22', phone1: '01000002222', phone1Src: 'resv', version: 1, note: null },
  { room: Y, ci: y[0], out: y[1], name: 'STAY GUEST', resNo: 'ZZST33', phone1: null, version: 1, note: null }];
const FAKE = db => { const G = window.__g = { calls: [], db };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => { G.calls.push([fn, a]);
    if (fn === 'guest_get') return { data: { row: G.db.filter(r => r.room === a.p_room && r.ci <= a.p_date && r.out >= a.p_date).sort((x, y) => y.ci.localeCompare(x.ci))[0] || null, stale: false, coFail: 0 } };
    if (fn === 'guest_put') { const r = G.db.find(z => z.room === a.p.room && z.ci === a.p.ci); r.name = a.p.name; r.version++; return { data: r }; }
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } }; } };
  window.OPS.Auth = { kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} }; if (OPS.Guest) OPS.Guest.clear(); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const start = async (w, db) => { const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(500);
    p.setDefaultTimeout(5000); if (!(await p.evaluate(() => !!window.OPS_INV))) await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/invoice.js' });
    await p.evaluate(FAKE, JSON.parse(JSON.stringify(db || DB))); await p.evaluate(() => { const e = document.querySelector('[data-tab="board"]'); if (e) e.click(); }); await p.waitForTimeout(400); return { ctx, p }; };
  const room = async (p, id) => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await p.waitForTimeout(100); await p.evaluate(id => document.querySelector(`.rt[data-room="${id}"]`).click(), id); await p.waitForTimeout(700); };
  const box = p => p.evaluate(() => { const g = document.getElementById('gBox'), w = g && g.querySelector('.gwho'); return g ? { t: g.innerText, who: w ? w.querySelector('.chip').textContent : '', d: w ? w.innerText.replace(/\s+/g, ' ') : '', sw: (g.querySelector('[data-gside]') || {}).textContent || '' } : { t: '', who: '' }; });
  const kick = p => p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; });
  { const { ctx, p } = await start(1366);
    await room(p, X); let g = await box(p);
    rec('① 퇴실 처리 전 = 「나가는 손님」 · 그 손님 이름 · 날짜 · 들어올 손님 값 없음', g.who === '나가는 손님' && /OUT GUEST/.test(g.t) && !/IN GUEST|2222/.test(g.t) && /12\/2/.test(g.d) && g.sw === '오늘 들어올 손님 보기', g.d + ' / ' + g.t);
    await p.click('[data-inv]'); await p.waitForTimeout(200); let v = await p.evaluate(() => { const s = window.OPS_INV.state(); document.getElementById('invDlg').close(); return s && [s.name, s.resNo, s.ci, s.co].join(); });
    rec('③ [인보이스] = 나가는 손님', v === ['OUT GUEST', 'ZZOUT1', o[0], D].join(), v);
    await p.click('[data-gedit]'); await p.waitForTimeout(200); await p.fill('#gName', 'OUT GUEST EDIT'); await kick(p); await p.waitForTimeout(500);
    let nm = await p.evaluate(() => ({ v: (document.getElementById('gName') || {}).value, f: (document.activeElement || {}).id }));
    rec('⑦ [메모 수정] 적는 중 다시 그려져도 글 · 커서 그대로', nm.v === 'OUT GUEST EDIT' && nm.f === 'gName', JSON.stringify(nm));
    await p.click('#gForm [type=submit]'); await p.waitForTimeout(600); const put = await p.evaluate(() => window.__g.calls.filter(c => c[0] === 'guest_put').map(c => c[1].p.ci + c[1].p.name).join());
    rec('③ [메모 수정] 저장 = 나가는 손님 줄(입실일)', put === o[0] + 'OUT GUEST EDIT', put);
    await p.click('[data-gside]'); await p.waitForTimeout(600); g = await box(p);
    rec('② 단추 하나 → 「오늘 들어올 손님」', g.who === '오늘 들어올 손님' && /IN GUEST/.test(g.t) && !/OUT GUEST/.test(g.t) && g.sw === '나가는 손님 보기', g.t);
    await p.click('[data-inv]'); await p.waitForTimeout(200); v = await p.evaluate(() => { const s = window.OPS_INV.state(); document.getElementById('invDlg').close(); return s && [s.name, s.resNo, s.ci].join(); });
    rec('③ 바꾼 뒤 [인보이스] = 들어올 손님', v === ['IN GUEST', 'ZZIN22', D].join(), v);
    // 안내 보내기: 창에서 보던 손님의 날짜로 시작
    const tpl = async sw => { await room(p, X); if (sw) { await p.click('[data-gside]'); await p.waitForTimeout(400); } await p.click('#roomTpl'); await p.waitForTimeout(400);
      await p.evaluate(() => { const t = document.querySelector('[data-tp]'); if (t) t.click(); }); await p.waitForTimeout(600);
      const r = await p.evaluate(() => ({ a: (document.getElementById('tpIn') || {}).value, b: (document.getElementById('tpOut') || {}).value, any: !!document.querySelector('[data-tp]') })); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); const e = document.querySelector('[data-tab="board"]'); if (e) e.click(); }); await p.waitForTimeout(400); return r; };
    await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('tpl', 'zztp', { title: '시험 안내', cat: '문의 답변', body: { all: { ko: '{객실} {체크인} {체크아웃}' } }, pin: 1, reviewed: true, at: 1 }); window.__guardRole = g; });
    let t1 = await tpl(false), t2 = await tpl(true);
    rec('③ [안내 보내기] = 보던 손님 날짜(나가는 → 들어올)', t1.a === o[0] && t1.b === D && t2.a === D && t2.b === i[1], JSON.stringify([t1, t2]));
    // ④ 퇴실 처리 뒤
    await p.evaluate(async ([D, X]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const S = window.OPS.Svc; const cur = await window.OPS.Store.get('roomSvc', D + '__' + X); await S.checkout(D, X, cur || null, { role: 'FO', name: 'qa', uid: 'u-fo' }); window.__guardRole = g; }, [D, X]); await p.waitForTimeout(500);
    await room(p, X); g = await box(p);
    rec('④ 퇴실 처리 뒤 = 처음부터 「오늘 들어올 손님」 · [나간 손님 보기]', g.who === '오늘 들어올 손님' && /IN GUEST/.test(g.t) && g.sw === '나간 손님 보기', g.t);
    await room(p, Y); g = await box(p); rec('⑤ 연박 방 = 「투숙 중 손님」 · 바꾸는 단추 없음', g.who === '투숙 중 손님' && /STAY GUEST/.test(g.t) && !g.sw, g.t);
    // ⑧ 업무 등록 상세
    await p.evaluate(() => { document.getElementById('dlg').close(); document.querySelector('[data-tab="work"]').click(); }); await p.waitForTimeout(500);
    const has = await p.evaluate(() => { const t = document.getElementById('fDetail'); if (!t) return false; t.closest('details').open = true; document.querySelectorAll('details').forEach(d => { if (d.contains(t)) d.open = true; }); return true; });
    if (has) { await p.evaluate(() => { document.getElementById('fTitle').value = '쓰던 제목'; document.getElementById('fDetail').value = '쓰던 상세'; document.activeElement.blur(); }); await kick(p); await p.waitForTimeout(500);
      const w = await p.evaluate(() => [document.getElementById('fTitle').value, document.getElementById('fDetail').value].join('|')); rec('⑧ 업무 보내기 칸: 커서가 밖이어도 쓰던 글 그대로', w === '쓰던 제목|쓰던 상세', w); } else rec('⑧ 업무 보내기 칸 있음', false, 'fDetail 없음');
    await ctx.close(); }
  { const { ctx, p } = await start(390, DB.filter(r => r.name !== 'IN GUEST')); await room(p, X);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/side-390.png' });
    const m = await p.evaluate(() => { const d = document.getElementById('dlgBody'), b = document.querySelector('[data-gside]'); return { o: d.scrollWidth - d.clientWidth, h: b.getBoundingClientRect().height }; });
    rec('⑨ 휴대폰 390: 넘침 0 · 단추 44 이상', m.o <= 0 && m.h >= 44, JSON.stringify(m));
    await p.click('[data-gside]'); await p.waitForTimeout(600); const g = await box(p);
    rec('⑥ 들어올 손님 줄이 없으면 "정보 없음" — 나가는 손님 값을 보이지 않음', g.who === '오늘 들어올 손님' && /정보 없음/.test(g.t) && !/OUT GUEST|1111/.test(g.t), g.t);
    await ctx.close(); }
  rec('화면 오류 0', !errs.length, errs.join(' | '));
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
