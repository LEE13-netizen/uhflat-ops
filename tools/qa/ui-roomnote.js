// 2026-12-20 객실 특이사항 화면(DB 규칙 0091, 대표 결정 380 = 나 · 381 = 가) — 서버 함수는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음)
//   ① 프론트: [메모 수정] 안 「객실 특이사항」 칸(안내 "손님 이름 · 연락처는 적지 마세요") → guest_note_set(판 = 방금 저장한 줄의 판)
//   ② 프론트: 저장 뒤 예약자 이름 옆에 작게(서버가 가린 글 그대로) · 이 기기 저장 · 업무에 옮겨 적지 않음
//   ③ 키핑: 손님 정보 함수(guest_get)는 부르지 않고 guest_note_board 글만 객실 창 「예약자 정보」 칸에 한 줄
//   ④ 안전장치: 0091이 없는 서버(함수 없음 · 줄에 note 칸 없음) — 특이사항 칸만 숨고 예약자 정보 · [메모 수정] 저장 · 키핑 객실 창은 그대로, 화면 오류 0
// 손님 이름 · 번호 · 예약번호는 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', X = 'main-1002';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };

const FAKE = (o) => {
  const G = window.__g = { calls: [], has91: o.has91 !== false, db: { [o.X]: { room: o.X, ci: '2026-11-30', out: '2026-12-04', name: 'FAKENOTE GUEST', resNo: 'ZZ91002', version: 1, note: o.note || null } }, board: o.board || [] };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const miss = fn => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } });
  const row = r => { const o = { room: r.room, ci: r.ci, out: r.out, name: r.name, resNo: r.resNo, phone1: null, phone2: null, checkedOut: false, version: r.version }; if (G.has91) o.note = r.note || null; return o; };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push({ fn, a: JSON.parse(JSON.stringify(a || {})) });
    if (fn === 'guest_get') { const r = G.db[a.p_room]; return { data: { row: r ? row(r) : null, stale: false, coFail: 0 } }; }
    if (fn === 'guest_put') { const p = a.p, cur = G.db[p.room]; G.db[p.room] = Object.assign({}, cur, { name: p.name, resNo: p.resNo, version: cur.version + 1 }); return { data: row(G.db[p.room]) }; }
    if (fn === 'guest_note_set') { if (!G.has91) return miss(fn); const r = G.db[a.p_room]; if (a.p_version !== r.version) return { data: null, error: { code: '40001', message: 'x' } };
      r.note = (a.p_note || '').replace(/(\+[0-9]|0)([ -]?[0-9]){8,15}/g, '[번호 가림]').trim() || null; r.version++; return { data: row(r) }; }
    if (fn === 'guest_note_board') { if (!G.has91) return miss(fn); return { data: { rows: G.board } }; }
    if (fn === 'guest_list') return { data: { rows: [] } };
    return miss(fn);
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} }, o.auth || {});
};

(async () => {
  const b = await chromium.launch(); const errs = [];
  const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); };
  const NMR = { fo: '프론트', hk: '키핑' };
  const open = async (role, fake) => {
    const ctx = await b.newContext({ viewport: role === 'hk' ? { width: 1366, height: 900 } : { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await ctx.addInitScript(init, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: NMR[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(500);
    await p.evaluate(FAKE, Object.assign({ X }, fake));
    if (role === 'hk') { await p.evaluate(() => { const e = [...document.querySelectorAll('#dlg button')].find(x => /본관 근무 시작/.test(x.textContent)); if (e) e.click(); }); await p.waitForTimeout(600); }   // 근무 시작 창
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return { ctx, p };
  };
  const roomWin = async p => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="board"]'); if (e) e.click(); }); await p.waitForTimeout(500);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open && /근무 시작/.test(d.innerText)) { const e = [...d.querySelectorAll('button')].find(x => /본관 근무 시작/.test(x.textContent)); if (e) e.click(); } }); await p.waitForTimeout(800);   // 키핑 근무 시작 창 → 본관
    await p.evaluate(() => { const e = document.querySelector('[data-rb="main"]'); if (e && e.getAttribute('aria-pressed') !== 'true') e.click(); }); await p.waitForTimeout(400);
    await p.evaluate(x => { const e = document.querySelector(`.rt[data-room="${x}"]`) || document.querySelector(`[data-room="${x}"]`); if (e) e.click(); }, X); await p.waitForTimeout(1000);
    return p.evaluate(() => { const g = document.getElementById('gBox') || document.getElementById('gStay'); return g ? { id: g.id, txt: g.innerText, html: g.innerHTML } : { dbg: 'dlg ' + document.getElementById('dlg').open + ' · ' + (document.getElementById('dlgBody').innerText || '').slice(0, 200) + ' · rt ' + document.querySelectorAll('[data-room]').length + ' · tab ' + ((document.querySelector('[aria-selected="true"][data-tab]') || {}).dataset || {}).tab }; }); };
  const edit = async p => { await p.evaluate(() => { const e = document.querySelector('#dlg [data-gedit]'); if (e) e.click(); }); await p.waitForTimeout(400); };
  const save = async p => { await p.evaluate(() => document.querySelector('#gForm button[type=submit]').click()); await p.waitForTimeout(1000); };

  // ① ② 프론트, 0091 있음
  { const { ctx, p } = await open('fo', {});
    let g = await roomWin(p); await edit(p);
    const f = await p.evaluate(() => { const t = document.getElementById('gNote'); const l = t && t.closest('label'); return t ? { tag: t.tagName, max: t.maxLength, lab: l ? l.innerText.replace(/\s+/g, ' ') : '' } : null; });
    rec('① [메모 수정] 안 「객실 특이사항」 칸(200자 · 안내 "손님 이름 · 연락처는 적지 마세요")', !!f && f.tag === 'TEXTAREA' && f.max === 200 && /객실 특이사항/.test(f.lab) && /손님 이름 · 연락처는 적지 마세요/.test(f.lab), JSON.stringify(f));
    await p.fill('#gNote', '유아 동반 · 늦은 도착 23시  010-1234-5678'); await save(p);
    const c = await p.evaluate(() => window.__g.calls.filter(x => /guest_put|guest_note_set/.test(x.fn)).map(x => x.fn + ':' + (x.a.p_version != null ? x.a.p_version : '')));
    rec('① 저장 = guest_put 다음 guest_note_set(판 = 방금 저장한 줄의 판 2)', c.join() === 'guest_put:1,guest_note_set:2', c.join());
    g = await roomWin(p);
    const nm = await p.evaluate(() => { const e = document.querySelector('#gBox .gl .gnote'); return e ? { t: e.textContent, prev: (e.previousElementSibling || {}).textContent || '' } : null; });
    rec('② 예약자 이름 옆에 작게(서버가 가린 글)', !!nm && nm.prev === 'FAKENOTE GUEST' && nm.t === '유아 동반 · 늦은 도착 23시 [번호 가림]', JSON.stringify(nm));
    // 2026-12-24 꼬리표가 왼쪽 이름표 칸(4.6em)으로 떨어져 세로로 찌그러지던 것 · 옛 문구
    const bx = await p.evaluate(() => { const e = document.querySelector('#gBox .gl .gnote'), k = e && e.closest('.gl').querySelector('.gk'); if (!e) return null; const a = e.getBoundingClientRect(), b = k.getBoundingClientRect(); return { left: Math.round(a.left - b.right), lines: Math.round(a.height / 19.5) }; });
    rec('② 특이사항 꼬리표가 값 칸 안(이름표 칸으로 떨어지지 않음 · 두 줄 이하)', !!bx && bx.left >= 0 && bx.lines <= 2, JSON.stringify(bx));
    const dt = await p.evaluate(() => document.getElementById('dlg').innerText);
    rec('프론트 객실 창: "(초록)" · "6초 안에" 문구 없음(결정 490 · 프론트에는 6초 단추가 안 나옴)', !/\(초록\)|6초 안에/.test(dt), dt.replace(/\s+/g, ' ').slice(0, 60));
    const leak = await p.evaluate(() => { let s = ''; for (let i = 0; i < localStorage.length; i++) s += localStorage.getItem(localStorage.key(i)); return s.includes('늦은 도착 23시'); });
    rec('② 이 기기 저장(업무 · 인수인계 · 객실 문서)에 특이사항 글 없음', !leak, leak ? '남음' : '없음');
    await edit(p); await p.fill('#gNote', ''); await save(p);
    const cleared = await p.evaluate(() => window.__g.db['main-1002'].note);
    rec('① 칸을 비우고 저장 → 지움', cleared === null, String(cleared));
    await ctx.close(); }

  // ③ 키핑, 0091 있음
  { const { ctx, p } = await open('hk', { auth: { dept: 'HK', role: 'dept_admin', head: true, allowed: ['HK'] }, board: [{ room: X, k: 'in', note: '침구 추가 요청' }] });
    const g = await roomWin(p);
    const fns = await p.evaluate(() => [...new Set(window.__g.calls.map(c => c.fn))].filter(f => /^guest_/.test(f)).join());   // 손님 정보 함수만 셈(2026-12-22 0095 door_pw_can은 손님 정보가 아님 — 키핑 부서장은 비번을 봄)
    rec('③ 키핑 객실 창: 「객실 특이사항 침구 추가 요청」 한 줄 · 이름 없음', !!g && g.id === 'gStay' && /객실 특이사항\s*침구 추가 요청/.test(g.txt) && !/FAKENOTE/.test(g.txt), g ? (g.txt || g.dbg || '').slice(0, 300) : '없음');
    rec('③ 키핑이 부른 함수 = guest_note_board만(손님 정보 guest_get 0번)', fns === 'guest_note_board', fns);
    await ctx.close(); }

  // ④ 0091 없는 서버(운영 적용 전)
  { const { ctx, p } = await open('fo', { has91: false });
    const g = await roomWin(p); await edit(p);
    const hasNote = await p.evaluate(() => !!document.getElementById('gNote'));
    await p.fill('#gName', 'FAKENOTE GUEST2'); await save(p);
    const st = await p.evaluate(() => ({ name: window.__g.db['main-1002'].name, set: window.__g.calls.filter(c => c.fn === 'guest_note_set').length }));
    rec('④ 0091 없음(프론트): 특이사항 칸 없음 · 예약자 정보 그대로 · [메모 수정] 저장 됨 · guest_note_set 안 부름', !!g && /FAKENOTE GUEST/.test(g.txt) && !hasNote && st.name === 'FAKENOTE GUEST2' && st.set === 0, `칸 ${hasNote} · ${JSON.stringify(st)}`);
    await ctx.close(); }
  { const { ctx, p } = await open('hk', { has91: false, auth: { dept: 'HK', role: 'dept_admin', head: true, allowed: ['HK'] } });
    const g = await roomWin(p);
    const off = await p.evaluate(() => window.OPS.Guest.noteOff());
    const g2 = await roomWin(p);
    const n = await p.evaluate(() => window.__g.calls.filter(c => c.fn === 'guest_note_board').length);
    rec('④ 0091 없음(키핑): 객실 창 「예약자 정보」 칸은 그대로 · 특이사항 줄 없음 · 꺼진 뒤 다시 부르지 않음', !!g && !!g2 && g.id === 'gStay' && !/객실 특이사항/.test(g2.txt) && off && n === 1, `꺼짐 ${off} · 호출 ${n}`);
    await ctx.close(); }

  rec('화면 오류 0', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
