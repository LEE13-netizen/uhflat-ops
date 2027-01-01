// 2026-12-17 Ops 9기 「전체 점검」 2) 하루 업무 흐름 — 부서 사이 넘어가는 곳을 한 줄로 이어서(가짜 자료, 로컬 1인 모드, 같은 기기 저장소를 부서들이 번갈아 씀)
//   예약표 반영(판) → 프론트 [입실] → 프론트 [손님 퇴실] → (키핑 부서장 담당) → 룸메이드 [▶ 시작] · 린넨 · [✔ 청소 완료] · 인스펙(시설 문제 1)
//   → 하우스맨 [✔ 인스펙 완료 · 입실 가능] → 프론트 판에 입실 가능 · 시설 화면에 새 업무 → 시설 [▶ 시작] → [✔ 완료 보고] → 키핑 처리 대기에 확인 기다림
//   → 프론트 [근무 끝] 인수인계 → 다음 프론트 [근무 시작] [확인했습니다] → 일일 정산 · 청소 정산이 오늘 완료를 셈
//   보는 것: 넘어가는 곳마다 다음 부서 화면에 나타나는가(끊김 · 누락), 서버 규칙 흉내(guard-shim) 거절 0(권한 어긋남), 화면 오류 0.
//   시험 자료 · 이름 · 항목은 모두 지어낸 값. 실제 서버 · 계정 · 운영 DB는 보지 않는다.
const { open, chromium } = require('./ui-common.js');
const D = '2026-12-02', BASE = 'http://127.0.0.1:8765/';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const noise = x => /favicon|net::|ERR_TUNNEL|Failed to load resource/.test(x);
const errs = log => log.filter(x => /pageerror|^error/.test(x) && !noise(x));
const ROSTER = [['u-m', '가메이드', 'HK'], ['u-h', '다팀장', 'HK'], ['u-hm', '라하우스', 'HK'], ['u-f', '마프론', 'FO'], ['u-f2', '바프론', 'FO'], ['u-fm', '사시설', 'FM']];
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([id, v]) => Object.assign({ id }, v)), c);
const pickLock = async (p, name) => { const k = p.locator('#lock button:visible', { hasText: name }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(500); } };
const noDlg = async page => { await page.waitForTimeout(400); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(500); };
const login = async (page, o) => { await page.evaluate(([o, ROSTER]) => {
  window.__roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: window.__roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, hbKnown: true, homeB: '', lock() { window.__locked = true; } }, o, { allowed: o.allowed || [o.dept] });
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]); await paint(page); };
const toast = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const body = page => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));

(async () => {
  const b = await chromium.launch();
  const vio = [];   // 서버 규칙 흉내에 걸린 저장(권한 어긋남)
  // ── 프론트(PC) ──
  const fo = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
  const ctx = fo.ctx, F = fo.page;
  const watch = (p, who) => p.on('console', m => { if (/서버 규칙/.test(m.text())) vio.push(who + ': ' + m.text().slice(0, 160)); });
  watch(F, '프론트');
  const info = await F.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const k = Object.keys(r).filter(x => x.startsWith('main-')).sort();
    return { out: k.filter(x => /퇴실/.test(r[x].stay || '')), inn: k.filter(x => r[x].stay === '입실'), all: Object.keys(r).length }; }, D);
  const [O1, O2] = info.out, [I1] = info.inn, no = id => id.split('-')[1];
  // ⓪ 시험 자료: 가짜 인스펙 6항목(시설 1) + 린넨 기준표(8품목) — 운영 기준표와 같은 모양, 항목 글은 지어낸 값
  await F.evaluate(ids => { window.__chainRooms = ids; }, [O1, O2]);
  const cfg = await F.evaluate(async D => {
    const H = window.OPS.HkInsp, lines = Array.from({ length: 6 }, (_, i) => `가짜 항목 ${i + 1}`);
    let c = H.addItems({}, H.parsePaste(lines.join('\n'))).cfg;
    [[0, '가짜 현관'], [3, '가짜 욕실']].forEach(([i, z]) => { c = H.zoneFrom(c, c.items[i].id, z); });
    c.items.forEach((x, i) => { x.to = i === 2 ? 'fm' : 'hk'; x.when = 'all'; });
    const doc = H.forSave(c, null, { on: true }, D);
    window.__guardRole = 'MG';
    await window.OPS.Store.set('linenCfg', H.DOC, doc);
    const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')).main; window.__chainRooms.forEach(id => { P.rooms[id] = Object.assign({}, P.rooms[id], { type: 'A' }); }); await window.OPS.Store.set('property', 'main', P);
    const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
    await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 } }, types, short: {} });
    window.__guardRole = '';
    return { ok: H.check(doc).ok, n: doc.items.length, fm: doc.items.filter(x => x.to === 'fm').map(x => x.id) };
  }, D);
  rec('⓪ 시험 자료: 본관 퇴실 2 · 입실 1 · 인스펙 6항목(시설 1)', O1 && O2 && I1 && cfg.ok && cfg.n === 6 && cfg.fm.length === 1, `${O1} ${O2} ${I1} · ${cfg.n} · ok=${cfg.ok}`);

  // ① 예약표 반영 → 프론트 판: 오늘 퇴실 · 입실 방이 판 칸에 보임
  await login(F, { uid: 'u-f', name: '마프론', dept: 'FO', title: '매니저' }); await noDlg(F);
  await F.evaluate(() => document.querySelector('[data-tab="board"]').click()); await F.waitForTimeout(700);
  const cell = id => F.evaluate(id => { const e = document.querySelector(`.rt[data-room="${CSS.escape(id)}"]`); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, id);
  const c1 = await cell(O1), c2 = await cell(I1);
  rec('① 예약표 반영된 판: 퇴실 방 · 입실 방 칸이 보임', c1 !== null && c2 !== null, `${no(O1)}="${c1}" · ${no(I1)}="${c2}"`);
  const room = async id => { await F.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector('[data-tab="board"]').click(); }); await F.waitForTimeout(500); await F.evaluate(id => document.querySelector(`[data-room="${CSS.escape(id)}"]`).click(), id); await F.waitForTimeout(600); };
  const press = async (p, re) => { const t = await p.evaluate(r => { const e = [...document.querySelectorAll('#dlg[open] button')].find(x => x.getClientRects().length && new RegExp(r).test(x.textContent.trim())); if (!e) return ''; e.click(); return e.textContent.trim(); }, re); await p.waitForTimeout(900); return t; };
  // ② 입실
  await room(I1); const p1 = await press(F, '^입실$'); const s1 = await body(F);
  rec('② 프론트 [입실] 1번 → 판에 투숙 중', !!p1 && /입실/.test(s1) && /투숙 중/.test(s1), p1 || '단추 없음');
  // ③ 퇴실(두 방)
  await room(O1); const p3 = await press(F, '손님 퇴실'); const t3 = await toast(F);
  await room(O2); await press(F, '손님 퇴실'); await noDlg(F);
  const so1 = await svcDoc(F, O1), so2 = await svcDoc(F, O2);
  rec('③ 프론트 [손님 퇴실] → 퇴실 확정 저장(키핑에 청소할 객실로)', !!p3 && so1 && so1.co && so2 && so2.co, `${p3} · ${t3}`);

  // ④ 키핑 부서장: 퇴실 방이 키핑 화면에 보이고 담당을 줌(배정 화면 대신 Svc — 배정 화면은 ui-asg 시험)
  const K = await ctx.newPage(); watch(K, '키핑'); const klog = []; K.on('pageerror', e => klog.push('pageerror: ' + e.message));
  await K.clock.install({ time: new Date(D + 'T10:20:00+09:00') });
  await K.setViewportSize({ width: 390, height: 844 });
  await K.goto(BASE + 'local.html#hk'); await K.waitForTimeout(700); await pickLock(K, '키핑');
  await login(K, { uid: 'u-h', name: '다팀장', dept: 'HK', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: 'main' }); await noDlg(K);
  await K.evaluate(() => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); }); await K.waitForTimeout(800);
  const kb = await body(K);
  rec('④ 키핑 부서장 「청소 · 재실」에 프론트가 퇴실 확정한 방이 보임', kb.includes(no(O1)) && kb.includes(no(O2)), '');
  await K.evaluate(async ([D, O]) => { const Sv = window.OPS.Svc, St = window.OPS.Store, HK = { role: 'HK', name: '다팀장', uid: 'u-h' };
    for (const id of O) { const cur = (await St.get('roomSvc', D + '__' + id)) || null; window.__guardRole = 'HK'; await Sv.setAsg(D, id, cur, HK, '가메이드', 'u-m'); } window.__guardRole = ''; }, [D, [O1, O2]]);

  // ⑤ 룸메이드: 근무 시작 → 내 방 → 시작 · 린넨 · 청소 완료 · 인스펙(O1 = 시설 문제 1 / O2 = 문제 없음)
  await login(K, { uid: 'u-m', name: '가메이드', dept: 'HK', title: '룸메이드', homeB: 'main' }); await noDlg(K);
  const ds = K.locator('#fsView .fsduty [data-duty="start"]'); if (await ds.count()) { await ds.first().click(); await K.waitForTimeout(800); await noDlg(K); }
  const rowsK = await K.evaluate(() => [...document.querySelectorAll('#fsView .fsrow')].map(r => r.dataset.fsrow));
  rec('⑤ 룸메이드 [근무 시작] → 내 방 목록에 부서장이 준 퇴실 방 2개', rowsK.includes(O1) && rowsK.includes(O2), rowsK.slice(0, 8).join(' '));
  const dlgEnd = () => K.evaluate(() => { const d = document.getElementById('dlg'), b = d.querySelector('.wkend'); return { open: d.open, end: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', dis: b ? b.disabled : null, why: ((d.querySelector('.wkwhy') || {}).textContent || '').replace(/\s+/g, ' ').trim() }; });
  const cleanRoom = async (id, bad) => {
    await K.locator(`[data-fsrow="${id}"] [data-svc="start"], [data-fsrow="${id}"] [data-work]`).first().click(); await K.waitForTimeout(700);
    for (const k of ['large', 'small', 'mq', 'tq', 'ms', 'ts', 'pc', 'dc']) { const l = K.locator(`#dlg [data-lnc="ln.${k}.1"]`); if (await l.count()) await l.first().click(); }
    const std = K.locator('#dlg [data-lnpick="std"]'); if (await std.count()) { await std.click(); await K.waitForTimeout(200); }
    const g0 = await dlgEnd();
    await K.locator('#dlg .wkend').click(); await K.waitForTimeout(1000);
    if (process.env.CHAIN_DEBUG) console.log('DBG', JSON.stringify(g0), await K.evaluate(() => { const d = document.getElementById('dlg'); return d.open + ' ' + d.innerText.replace(/\s+/g, ' ').slice(0, 400) + ' | ' + [...d.querySelectorAll('[data-inspa]')].slice(0, 4).map(x => x.dataset.inspa).join(','); }));
    for (const iid of bad) { for (let i = 0; i < 8 && !(await K.locator(`#dlg [data-inspa="bad.${iid}"]`).count()); i++) { await K.evaluate(i => { const h = document.querySelectorAll('#dlg .ipzh')[i]; if (h && h.getAttribute('aria-expanded') !== 'true') h.click(); }, i); await K.waitForTimeout(150); }
      await K.locator(`#dlg [data-inspa="bad.${iid}"]`).click(); await K.waitForTimeout(1200); }
    for (let i = 0; i < 40; i++) { const n = await K.evaluate(() => { const b = [...document.querySelectorAll('#dlg [data-inspa^="ok."][aria-pressed="false"]:not([disabled])')].find(x => !x.closest('.ipr').classList.contains('bad')); if (b) { b.click(); return 1; } const z = [...document.querySelectorAll('#dlg .ipzh')].find(h => !/✔/.test(h.textContent) && h.getAttribute('aria-expanded') !== 'true'); if (z) { z.click(); return 1; } return 0; }); if (!n) break; await K.waitForTimeout(80); }
    const g1 = await dlgEnd();
    await K.locator('#dlg .wkend').click(); await K.waitForTimeout(1000); await noDlg(K);
    return { g0, g1 };
  };
  const r1 = await cleanRoom(O1, cfg.fm), r2 = await cleanRoom(O2, []);
  const d1 = await svcDoc(K, O1), d2 = await svcDoc(K, O2);
  const fmT = (await col(K, 'tasks')).filter(t => t.toDept === 'FM' && String(t.room) === no(O1));
  rec('⑤ [▶ 시작] → 린넨 [이상 없음] + 기본값 없는 품목 → [✔ 청소 완료] 켜짐', r1.g0.dis === false && r2.g0.dis === false, `${r1.g0.end} · ${r1.g0.why}`);
  rec('⑥ 청소 완료 · 인스펙 체크(inspM) 저장 · 시설 문제 [X] 1번 = 시설 업무 1건(그 방)', d1 && d1.cleaned && d1.inspM && d1.inspM.bad.length === 1 && d2 && d2.cleaned && d2.inspM && fmT.length === 1, `시설 업무 ${fmT.length} · ${r1.g1.end}`);

  // ⑦ 하우스맨: 「인스펙 대기」 → O2 [✔ 인스펙 완료 · 입실 가능] / O1(시설 업무 남음) = [✔ 인스펙 완료]만
  await login(K, { uid: 'u-hm', name: '라하우스', dept: 'HK', title: '하우스맨', homeB: 'main' }); await noDlg(K);
  const fin = async id => { const n = await K.locator(`[data-inspfin="${id}"]`).count(); if (!n) return ''; await K.locator(`[data-inspfin="${id}"]`).click(); await K.waitForTimeout(400); const e = T(await K.evaluate(() => (document.querySelector('[data-inspfinok]') || {}).textContent)); await K.locator('[data-inspfinok]').click(); await K.waitForTimeout(1200); await noDlg(K); return e; };
  await K.clock.fastForward(4 * 60e3);   // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
  const e2 = await fin(O2), e1 = await fin(O1);
  const f2 = await svcDoc(K, O2), f1 = await svcDoc(K, O1);
  rec('⑦ 하우스맨: 문제 없는 방 [인스펙 완료 · 입실 가능] → 입실 가능', /입실 가능/.test(e2) && f2 && f2.insp && f2.done, e2 || '단추 없음');
  rec('⑦ 하우스맨: 시설 업무 남은 방은 [인스펙 완료]만 — 입실 가능 안 됨', e1 && !/입실 가능/.test(e1) && f1 && f1.insp && !f1.done, e1 || '단추 없음');

  // ⑧ 프론트 판: O2 = 입실 가능(정비 끝), O1 = 아직 정비 중
  // 로컬 시험판은 탭 사이 실시간 반영이 없다(운영은 서버 실시간) → 프론트 화면을 새로 열어 확인
  await F.reload(); await F.waitForTimeout(800); await pickLock(F, '프론트'); await login(F, { uid: 'u-f', name: '마프론', dept: 'FO', title: '매니저' }); await noDlg(F);
  await F.evaluate(() => document.querySelector('[data-tab="board"]').click()); await F.waitForTimeout(700);
  const cO2 = await cell(O2), cO1 = await cell(O1);
  const cls = id => F.evaluate(id => { const e = document.querySelector(`.rt[data-room="${CSS.escape(id)}"]`); return e ? e.className : ''; }, id);
  const k2 = await cls(O2), k1 = await cls(O1);
  rec('⑧ 프론트 판(새로 열어서): 입실 가능이 된 방 = 준비 끝 표시 · 시설 문제가 남은 방 = 아직(bs-fix)', !/bs-fix/.test(k2) && /bs-fix/.test(k1), `${no(O2)}="${cO2}"(${T(k2)}) · ${no(O1)}="${cO1}"(${T(k1)})`);

  // ⑨ 시설: 새 업무가 시설 화면에 → ▶ 시작 → ✔ 완료 보고(조치 그림) → 완료 대기
  const M = await ctx.newPage(); watch(M, '시설');
  await M.clock.install({ time: new Date(D + 'T11:30:00+09:00') });
  await M.setViewportSize({ width: 390, height: 844 });
  await M.goto(BASE + 'local.html#fm'); await M.waitForTimeout(700); await pickLock(M, '시설');
  await login(M, { uid: 'u-fm', name: '사시설', dept: 'FM', title: '시설' }); await noDlg(M);
  const md = M.locator('.fsduty [data-duty="start"]'); if (await md.count()) { await md.first().click(); await M.waitForTimeout(700); await noDlg(M); }
  const ft = fmT[0] || {}; const fmRow = M.locator('.fsrow', { hasText: ft.title || '#없음#' });
  rec('⑨ 시설 화면에 키핑 인스펙에서 생긴 업무가 보임(방 번호 함께)', (await fmRow.count()) > 0 && T(await fmRow.first().innerText()).includes(no(O1)), ft.title || '업무 없음');
  if (await fmRow.count()) {
    await fmRow.first().locator('[data-fmact="start"]').click(); await M.waitForTimeout(700);
    await M.locator('.fsrow', { hasText: ft.title }).first().locator('[data-fmopen="done"]').click(); await M.waitForTimeout(600);
    await M.locator('[data-fmpick="done"][data-code="fix"]').click(); await M.waitForTimeout(900);
  }
  const ftt = (await col(M, 'tasks')).find(t => t.id === ft.id) || {};
  rec('⑨ 시설 [▶ 시작] → [✔ 완료 보고] → 완료 대기(요청한 키핑이 확인)', ftt.status === '완료 대기', ftt.status);
  // ⑩ 키핑 부서장 처리 대기에 확인할 것으로 보임
  await login(K, { uid: 'u-h', name: '다팀장', dept: 'HK', title: '본관 하우스키핑 팀장', head: true, role: 'dept_admin', admin: true, homeB: 'main' }); await noDlg(K);
  await K.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await K.waitForTimeout(800);
  const kw = await body(K);
  rec('⑩ 키핑 부서장 처리 대기에 시설이 완료 보고한 업무가 보임', kw.includes(ft.title || '#없음#'), '');

  // ⑪ 프론트 [근무 끝] 인수인계 → 다음 프론트 [근무 시작] [확인했습니다]
  await F.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const startF = async () => { const x = F.locator('[data-duty="start"]').filter({ visible: true }).first(); if (await x.count()) { await x.click(); await F.waitForTimeout(800); } };
  const endF = async () => { const e = F.locator('.dutycell [data-duty="end"]'); if (!(await e.count())) return false; await e.click(); await F.waitForTimeout(600); return true; };
  await startF(); await noDlg(F);
  const ended = await endF();
  const hd = await F.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ').slice(0, 300) : ''; });
  const memo = F.locator('#dlg textarea').first(); if (await memo.count()) await memo.fill('가짜 인수인계 메모');
  const why = F.locator('#dlg [data-hvwhy]').first(); if (await why.count()) await why.click();   // 628: 이유 칸은 새로 넘길 내용 아래
  const send = F.locator('#dlg button').filter({ hasText: /근무 끝/ }).last(); if (await send.count()) { await send.click(); await F.waitForTimeout(900); }
  await noDlg(F);
  const hos = await col(F, 'handovers');
  rec('⑪ 프론트 [근무 끝] → 인수인계 창 → 보냄(인수인계 기록 1건)', ended && /인수인계/.test(hd) && hos.length >= 1, hd.slice(0, 120));
  await login(F, { uid: 'u-f2', name: '바프론', dept: 'FO', title: '매니저' }); await noDlg(F);
  await F.clock.setFixedTime(new Date(D + 'T15:00:00+09:00')).catch(() => {});
  await startF();
  const rd = await F.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ').slice(0, 300) : ''; });
  const ok = F.locator('#dlg [data-handoff]'); if (await ok.count()) { await ok.first().click(); await F.waitForTimeout(900); }
  const hvIds = (await col(F, 'handoffs')).flatMap(x => x.hv || []);
  rec('⑪ 다음 프론트 [근무 시작] → 인수인계 받기 창 → [확인했습니다] → 받은 기록', /인수인계/.test(rd) && hvIds.includes((hos[0] || {}).id), `받은 기록 ${hvIds.length} · ` + rd.slice(0, 100));
  await noDlg(F);

  // ⑫ 정산: 일일 정산(프론트 전원) 열림 · 청소 정산이 오늘 OPS 청소 완료를 셈
  const C = await ctx.newPage(); const clog = []; C.on('pageerror', e => clog.push(e.message));
  await C.clock.install({ time: new Date(D + 'T16:00:00+09:00') });
  await C.goto(BASE + 'settle/clean.html?grade=detail'); await C.waitForTimeout(1500);
  const cb = await body(C);
  const m = cb.match(/OPS 기록 (\d+)실 · 완료 (\d+)/);
  if (process.env.CHAIN_DEBUG) console.log('DBG2', JSON.stringify((await svcDoc(F, O2) || {}).done), JSON.stringify((await svcDoc(F, O1) || {}).cleaned), (cb.match(/.{0,80}(객실구분|종류가 없음|맞추지 못함).{0,80}/g) || []).slice(0, 3).join(' || '));
  rec('⑫ 청소 정산(OPS 기록): 오늘 청소 완료 2건 이상을 셈', !!m && +m[2] >= 2, m ? m[0] : cb.slice(0, 160));
  await F.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const dl = F.locator('#settleLink'); const hasDaily = await dl.count();
  rec('⑫ 프론트 화면에 일일 정산 들어가는 곳이 있음', hasDaily > 0, '');
  rec('⑫ 정산 화면 오류 0', !clog.length, clog.slice(0, 2).join(' | '));

  // 끝: 권한 어긋남 · 오류
  rec('전 과정 서버 규칙 흉내 거절 0(부서 사이 권한 어긋남 없음)', !vio.length, vio.slice(0, 3).join(' | '));
  rec('전 과정 화면 오류 0', !errs(fo.log).length && !klog.length, errs(fo.log).concat(klog).slice(0, 3).join(' | '));
  await b.close();
  const pass = R.filter(Boolean).length;
  console.log(`\n하루 업무 흐름: ${pass}/${R.length} 통과`);
  process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
