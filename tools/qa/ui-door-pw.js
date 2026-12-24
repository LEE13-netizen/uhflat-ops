// 2026-12-22 객실 도어락 비번 화면 시험(DB 규칙 0095, 결정 448~452) — 가짜 자료 · 가짜 비번(0000 · 0001 …)만. 서버 함수는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음)
//   서버 쪽 권한 · 감사 시험은 tools/qa/sql/0095-door-pw-test.sql
//   ① 볼 수 없는 계정(서버가 view=false — 룸메이드 등): 객실 창에 비번 줄 없음 · [도어락 비번 붙여 넣기] 없음 · 목록을 부르지 않음
//   ② 서버에 함수가 없으면(0095 운영 적용 전): 줄 · 단추 모두 없음 · 화면 오류 0
//   ③ 보기만(관리): 객실 창에 번호는 보이고 [고치기] 없음 · 붙여 넣기 없음
//   ④ 고칠 수 있는 계정(프론트): 객실 창 "도어락 비번 0000#" · [고치기] → 0001 저장 → door_pw_set(방, 0001) · 저장 뒤 줄에 새 번호
//   ⑤ 붙여 넣기: 신관 고르기 → 4줄(새로 1 · 바뀜 1 · 같음 1 · 못 읽음 1) 미리보기 → [저장] = 바뀐 2줄만 door_pw_bulk
//   ⑥ 내일 청소표 만들기: 비번을 읽을 수 있으면 [신관 B~E 복사(비번 포함)] = 4칸, E = 그 호수의 OPS 비번 · 비번 없는 방 안내 · "E 비번 칸도" 안내
//   ⑦ 비번 값이 이 기기 저장(localStorage)에 남지 않음 · 휴대폰 390 넘침 0 · 오류 0
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const P = seed.property.main.rooms, A = Object.keys(P).filter(k => /^annex-/.test(k)).sort(), M0 = Object.keys(P).filter(k => /^main-/.test(k)).sort();
const RM = M0[0], A1 = A[0], A2 = A[1], A3 = A[2], A4 = A[3];
const no = id => P[id].no;
const FAKE = ([mode, can, cur]) => {
  const G = window.__dp = { calls: [], sets: [], bulks: [], mode, pw: Object.assign({}, cur) };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push(fn);
    if (/^door_pw_/.test(fn) && G.mode === 'nofn') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
    if (fn === 'door_pw_can') return { data: can, error: null };
    if (fn === 'door_pw_list') return can.view ? { data: Object.entries(G.pw).map(([room, pw]) => ({ room, pw, at: '2026-12-02T01:00:00Z', by: '시험프론트' })), error: null } : { data: null, error: { code: '42501', message: '도어락 비번을 볼 권한이 없습니다' } };
    if (fn === 'door_pw_set') { G.sets.push(a); const v = String(a.p_pw || '').replace(/\s+/g, ''); const was = G.pw[a.p_room]; if (v) G.pw[a.p_room] = v; else delete G.pw[a.p_room]; return { data: { room: a.p_room, kind: !v ? 'cleared' : !was ? 'new' : was === v ? 'same' : 'changed' }, error: null }; }
    if (fn === 'door_pw_bulk') { G.bulks.push(a.p_rows); let n = 0, c = 0; a.p_rows.forEach(r => { if (G.pw[r.room]) c++; else n++; G.pw[r.room] = r.pw; }); return { data: { new: n, changed: c, same: 0 }, error: null }; }
    return { data: { rows: [] }, error: null };
  } };
  window.OPS.DoorPw.clear();
};
const login = (p, o) => p.evaluate(o => { window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o); }, o);
const kick = async p => { await p.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await p.waitForTimeout(700); };
const openRoom = async (p, id) => { await p.evaluate(id => { const e = document.querySelector(`.rt[data-room="${id}"]`); if (e) e.click(); }, id); await p.waitForTimeout(700); };
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const box = p => p.evaluate(() => { const e = document.getElementById('dpBox') || document.getElementById('dpForm'); return e ? { t: e.innerText.replace(/\s+/g, ' '), edit: !!e.querySelector('[data-dp="edit"]') } : null; });
const tab = async (p, t) => { await p.evaluate(t => { const x = document.querySelector(`[data-tab="${t}"]`); if (x) x.click(); }, t); await p.waitForTimeout(800); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const start = async (role, w, mode, can, who) => {
    const ctx = await b.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8765' }).catch(() => {});
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T23:30:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑', mg: '관리자', fm: '시설' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(FAKE, [mode, can, { [RM]: '0000#', [A2]: '0010', [A3]: '0020' }]); await login(p, who); await kick(p);
    await tab(p, 'board');
    return { ctx, p };
  };
  // ① 볼 수 없는 계정(룸메이드)
  { const { ctx, p } = await start('hk', 1280, 'ok', { view: false, edit: false, b: null }, { uid: 'u-m', name: '가짜메이드', dept: 'HK' });
    await openRoom(p, RM); const x = await box(p);
    await closeDlg(p); await tab(p, 'svc');
    const bar = await p.evaluate(() => !!document.querySelector('[data-dp="open"]')), calls = await p.evaluate(() => window.__dp.calls.join(','));
    rec('① 볼 수 없는 계정: 비번 줄 없음 · 붙여 넣기 없음 · door_pw_list 부르지 않음', !x && !bar && !/door_pw_list/.test(calls), calls);
    await ctx.close(); }
  // ①-2 시설 일반 직원(휴대폰 단순 화면): 방 번호를 누르면 뜨는 이력 창에서 보고 고침(결정 448 — 전에는 볼 곳이 없었음)
  { const { ctx, p } = await start('fm', 390, 'ok', { view: true, edit: true, b: null }, { uid: 'u-fm', name: '가짜시설', dept: 'FM' });
    await p.evaluate(id => { const e = document.createElement('button'); e.dataset.rh = id; e.id = 'qaRh'; document.body.appendChild(e); e.click(); e.remove(); }, RM); await p.waitForTimeout(900);
    const x = await box(p); await p.click('#dlg [data-dp="edit"]'); await p.waitForTimeout(200);
    await p.fill('#dpIn', '0001'); await p.click('#dpForm button[type=submit]'); await p.waitForTimeout(700); const y = await box(p);
    const v = await p.evaluate(() => ({ sets: window.__dp.sets, rh: !!document.querySelector('#dlg[open] #rhBox'), ov: document.documentElement.scrollWidth - innerWidth, guest: /예약자 정보/.test(document.getElementById('dlg').innerText) }));
    rec('①-2 시설 휴대폰: 방 번호 → 비번 줄 0000# → [고치기] 0001 저장 → 같은 창에 새 번호(손님 정보 없음 · 넘침 0)', x && /0000#/.test(x.t) && x.edit && y && /0001/.test(y.t) && v.sets.length === 1 && v.sets[0].p_room === RM && v.rh && !v.guest && v.ov <= 0, JSON.stringify([x, y, v]));
    await ctx.close(); }
  // ② 함수 없는 서버
  { const { ctx, p } = await start('fo', 1280, 'nofn', { view: true, edit: true, b: null }, { uid: 'u-f0', name: '가짜프론트', dept: 'FO' });
    await openRoom(p, RM); const x = await box(p);
    await closeDlg(p); await tab(p, 'svc');
    const bar = await p.evaluate(() => !!document.querySelector('[data-dp="open"]'));
    rec('② 0095 없는 서버: 비번 줄 · 붙여 넣기 모두 없음 · 오류 0', !x && !bar && !errs.length, errs.join(' | '));
    await ctx.close(); }
  // ③ 보기만(관리)
  { const { ctx, p } = await start('mg', 1280, 'ok', { view: true, edit: false, b: null }, { uid: 'u-g', name: '가짜관리', dept: 'MG' });
    await openRoom(p, RM); await p.waitForTimeout(400); const x = await box(p);
    await closeDlg(p); await tab(p, 'svc');
    const bar = await p.evaluate(() => !!document.querySelector('[data-dp="open"]'));
    rec('③ 보기만(관리): 번호 보임 · [고치기] 없음 · 붙여 넣기 없음', x && /도어락 비번\s*0000#/.test(x.t) && !x.edit && !bar, x && x.t);
    await ctx.close(); }
  // ④ ~ ⑦ 프론트
  { const { ctx, p } = await start('fo', 1280, 'ok', { view: true, edit: true, b: null }, { uid: 'u-f', name: '가짜프론트', dept: 'FO' });
    await openRoom(p, RM); await p.waitForTimeout(400);
    let x = await box(p);
    const SHOT = process.env.DP_SHOT; if (SHOT) await p.screenshot({ path: SHOT + '/dp-room.png' });
    rec('④ 객실 창: "도어락 비번 0000#" · [고치기]', x && /도어락 비번\s*0000#/.test(x.t) && x.edit, x && x.t);
    await p.click('[data-dp="edit"]'); await p.waitForTimeout(300);
    await p.fill('#dpIn', ' 0001 '); await p.click('#dpForm button[type="submit"]'); await p.waitForTimeout(800);
    const s1 = await p.evaluate(() => window.__dp.sets);
    x = await box(p);
    rec('④ [고치기] → 0001 저장 = door_pw_set(방, "0001") 1번 · 줄에 새 번호', s1.length === 1 && s1[0].p_room === RM0() && s1[0].p_pw === '0001' && x && /0001/.test(x.t), JSON.stringify(s1) + ' / ' + (x && x.t));
    function RM0() { return RM; }
    await closeDlg(p); await tab(p, 'svc');
    const barPos = await p.evaluate(() => { const x = document.querySelector('[data-dp="open"]'), c = document.getElementById('ctCard'); return !!(x && (!c || x.getBoundingClientRect().top < c.getBoundingClientRect().top)); });
    rec('⑤ 「청소 · 재실」 표 위 [도어락 비번 붙여 넣기 ▶]', barPos, '');
    await p.click('[data-dp="open"]'); await p.waitForTimeout(300);
    // [2026-12-23 재검수 A7] 기본 동 없음 · 동을 고르기 전에는 붙여 넣는 칸도 없음
    const pre = await p.evaluate(() => ({ on: document.querySelectorAll('#dpCard [data-dp-b][aria-pressed="true"]').length, txt: !!document.getElementById('dpTxt'), dis: document.querySelector('[data-dp="save"]').disabled }));
    rec('⑤ A7 처음에는 고른 동 없음 · 붙여 넣는 칸 없음 · [저장] 꺼짐', pre.on === 0 && !pre.txt && pre.dis, JSON.stringify(pre));
    // 신관 전체 표를 본관으로 붙이면 막힘(호수 묶음) → 신관으로 바꾸면 풀림 → 10실 이상은 숫자로 한 번 더(취소하면 저장 안 함)
    await p.click('[data-dp-b="main"]'); await p.waitForTimeout(300);
    await p.fill('#dpTxt', A.map((id, i) => no(id) + '\t' + (id === A2 ? '0010' : id === A3 ? '0020' : '9' + String(i).padStart(3, '0'))).join('\n')); await p.waitForTimeout(400);
    const w1 = await p.evaluate(() => ({ dis: document.querySelector('[data-dp="save"]').disabled, t: document.querySelector('.dp-next').textContent }));
    rec('⑤ A7 신관 표를 본관에 붙임 = 저장 막음 · 이유', w1.dis && /표가 아닌 것 같습니다/.test(w1.t) && /저장 막음/.test(w1.t), w1.t);
    if (SHOT) await (await p.$('#dpCard')).screenshot({ path: SHOT + '/dp-wrong.png' });
    const both = A.filter(id => M0.some(m => no(m) === no(id))), two = [A2, A3].filter(id => both.includes(id));
    if (two.length === 2) { await p.fill('#dpTxt', `${no(A2)}\t0010\n${no(A3)}\t0020`); await p.waitForTimeout(300);
      const w2 = await p.evaluate(() => ({ dis: document.querySelector('[data-dp="save"]').disabled, t: document.querySelector('.dp-next').textContent }));
      rec('⑤ A7 두 동에 다 있는 호수 2줄이라도 비번이 신관 지금 비번과 같으면 막음', w2.dis && /비번 2줄이 신관 비번과 같습니다/.test(w2.t), w2.t); }
    await p.click('[data-dp-b="annex"]'); await p.waitForTimeout(300);
    await p.fill('#dpTxt', A.slice(0, 12).map((id, i) => no(id) + '\t9' + String(i).padStart(3, '0')).join('\n')); await p.waitForTimeout(300);
    await p.evaluate(() => { window.__cf = []; window.__c0 = window.confirm; window.confirm = t => { window.__cf.push(t); return false; }; });
    await p.click('[data-dp="save"]'); await p.waitForTimeout(400);
    const w3 = await p.evaluate(() => { window.confirm = window.__c0; return { cf: window.__cf, bulk: window.__dp.bulks.length }; });
    rec('⑤ A7 12실 = 숫자로 한 번 더 확인 · 취소하면 저장 0', w3.cf.length === 1 && /신관 비번 12실/.test(w3.cf[0]) && w3.bulk === 0, w3.cf[0]);
    await p.fill('#dpTxt', ''); await p.waitForTimeout(200);
    const hasAnnex = await p.evaluate(() => !!document.querySelector('[data-dp-b="annex"]'));
    if (hasAnnex) { await p.click('[data-dp-b="annex"]'); await p.waitForTimeout(300); }
    const txt = `호수\t비번\n${no(A1)}\t0030\n${no(A2)}\t0011\n${no(A3)}호\t0020\n${no(A4)}\t\n9999\t0040`;
    await p.fill('#dpTxt', txt); await p.waitForTimeout(400);
    if (SHOT) { const c = await p.$('#dpCard'); if (c) await c.screenshot({ path: SHOT + '/dp-paste.png' }); }
    const pv = await p.evaluate(() => { const c = document.getElementById('dpCard'); return c ? { n: (c.querySelector('.dp-n') || {}).innerText, next: (c.querySelector('.dp-next') || {}).textContent, dis: c.querySelector('[data-dp="save"]').disabled } : null; });
    rec('⑤ 미리보기: 새로 1 · 바뀜 1 · 같음 1 · 못 읽음 2줄(빈 비번 · 우리 방 아님) · [저장] 켜짐', pv && /새로\s*1/.test(pv.n) && /바뀜\s*1/.test(pv.n) && /같음\s*1/.test(pv.n) && /못 읽음\s*2/.test(pv.n) && !pv.dis && /2실이 바뀝니다/.test(pv.next), pv && (pv.n + ' / ' + pv.next));
    await p.click('[data-dp="save"]'); await p.waitForTimeout(800);
    const bk = await p.evaluate(() => window.__dp.bulks);
    rec('⑤ [저장] = door_pw_bulk 1번 · 바뀐 2줄만(같음 · 못 읽음은 보내지 않음) · 창 닫힘', bk.length === 1 && bk[0].length === 2 && bk[0].some(r => r.room === A1 && r.pw === '0030') && bk[0].some(r => r.room === A2 && r.pw === '0011') && !(await p.$('#dpCard')), JSON.stringify(bk));
    // ⑥ 내일 청소표 만들기 — 신관 B~E
    const sd = await p.evaluate(([D, ids]) => {
      const T = '2026-12-03', days = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'), rooms = {};
      ids.forEach((id, i) => { rooms[id] = { stay: '연박', clean: '재실청소', day: i + 2 }; });
      days[T] = { id: T, rooms }; days[D] = Object.assign({}, days[D] || {}, { cleanSheet: {} });
      localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify(days)); return T;
    }, [D, [A1, A2, A3, A4]]);
    await p.reload(); await p.waitForTimeout(700);
    await p.evaluate(FAKE, ['ok', { view: true, edit: true, b: null }, { [A1]: '0030', [A2]: '0011', [A3]: '0020' }]); await login(p, { uid: 'u-f', name: '가짜프론트', dept: 'FO' }); await kick(p);
    await tab(p, 'svc'); await p.waitForTimeout(600);
    await p.click('[data-ctm="open"]'); await p.waitForTimeout(1400);
    const st6 = await p.evaluate(() => { const c = document.getElementById('ctmCard'); return c ? { t: c.innerText, btn: [...c.querySelectorAll('[data-ctm-copy]')].map(x => x.dataset.ctmCopy).join(',') } : null; });
    rec('⑥ 신관 단계: [신관 B~E 복사(비번 포함)] · "E 비번 칸도" 안내 · 시트를 붙이기 전에는 비번 없는 방을 말하지 않음', st6 && /annex\|1E/.test(st6.btn) && !/annex\|1,/.test(st6.btn + ',') && /E 비번도/.test(st6.t) && !/비번을 모르는/.test(st6.t), st6 && st6.btn);
    await p.evaluate(txt => { const el = document.querySelector('[data-ctm-paste="annex"]'), dt = new DataTransfer(); dt.setData('text/plain', txt); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, [A1, A2, A3, A4].map(x => ['', '', no(x), '', '', '재실청소', ''].join('\t')).join('\n')); await p.waitForTimeout(500);
    const t6 = await p.evaluate(() => (document.querySelector('#ctmCard .ctm-stop') || {}).textContent || '');
    rec('⑥ 신관 표를 붙인 뒤: 비번 없는 방 1실 안내(호수까지)', /비번을 모르는 신관 방 1실\(/.test(t6) && t6.includes(no(A4)), t6);
    // [2026-12-23 Ops 긴급] 비번이 한 방이라도 없으면 신관 복사는 막힘(빈칸 · 다른 호수로 밀림 방지)
    const dis6 = await p.evaluate(() => [...document.querySelectorAll('#ctmCard [data-ctm-copy^="annex"]')].every(x => x.disabled));
    rec('⑥ 비번 없는 방 1실 = 신관 복사 단추 모두 막힘', dis6, String(dis6));
    // 같은 호수 줄에 비번이 가는지 = 화면이 쓰는 copyTextPw로 직접(없는 방은 빈칸)
    const clip = await p.evaluate(([T, pw]) => { const CM = window.OPS.CtMake, days = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), P = JSON.parse(localStorage.getItem('opsFrame:v1:property')), m = P.main || Object.values(P).find(x => x && x.rooms);
      const R = CM.build(CM.inputFrom(T, days, [], m), []); return CM.copyTextPw(R.rows, pw); }, [sd, { [A1]: '0030', [A2]: '0011', [A3]: '0020' }]);
    const L = clip.split('\n').map(l => l.split('\t')), pwOf = { [no(A1)]: '0030', [no(A2)]: '0011', [no(A3)]: '0020', [no(A4)]: '' };
    rec('⑥ 복사 글 = 4줄 · 4칸 · E = 같은 호수(D)의 OPS 비번(없으면 빈칸)', L.length === 4 && L.every(c => c.length === 4 && pwOf[c[2]] === c[3]), JSON.stringify(clip));
    const cpB = await p.evaluate(() => { const C = window.OPS.CtMake; return C && typeof C.copyTextPw === 'function'; });
    rec('⑥ OPS.CtMake.copyTextPw 있음', cpB, '');
    // ⑦ 이 기기 저장에 비번 없음
    const ls = await p.evaluate(() => { let s = ''; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); s += k + '=' + localStorage.getItem(k); } return /00(30|11|20|01)\b|0000#/.test(s.replace(/"ts":\d+|\d{6,}/g, '')); });
    rec('⑦ 비번 값이 이 기기 저장(localStorage)에 없음', !ls, String(ls));
    rec('⑦ PC 화면 오류 0', !errs.length, errs.join(' | '));
    await ctx.close(); }
  // ⑦ 휴대폰
  { const { ctx, p } = await start('fo', 390, 'ok', { view: true, edit: true, b: null }, { uid: 'u-f2', name: '가짜프론트', dept: 'FO' });
    await openRoom(p, RM); await p.waitForTimeout(400);
    const x = await box(p), o1 = await p.evaluate(() => { const d = document.getElementById('dlgBody'); return d ? d.scrollWidth - d.clientWidth : 0; });
    await closeDlg(p); await tab(p, 'svc'); await p.click('[data-dp="open"]').catch(() => {}); await p.waitForTimeout(400);
    const o2 = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    rec('⑦ 휴대폰 390: 비번 줄 보임 · 객실 창 · 붙여 넣기 넘침 0 · 오류 0', x && o1 <= 0 && o2 <= 0 && !errs.length, `${x && x.t} · ${o1} · ${o2} · ${errs.join(' | ')}`);
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
