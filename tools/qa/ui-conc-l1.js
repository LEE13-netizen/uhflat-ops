// 2026-12-18 50명 동시 사용 점검 L1(가짜 서버) — docs/동시사용-50명-점검.md 2장 H1 · H2 · H3, 3장 C2 · C7 · C10, L2 객실 메모
//   실제 앱 화면 두 개(브라우저 창 둘)가 저장 창구 web/store-supabase.js를 그대로 쓰고, Supabase 대신 이 파일의 가짜 서버(한 곳)에 붙는다.
//   가짜 서버는 ops_docs 표 하나 + 서버 함수 ops_merge · ops_merge_if · ops_patch(supabase/migrations 0008 · 0012와 같은 합치기 규칙) + 실시간 알림(지연을 고를 수 있음).
//   권한(RLS) · 담당 검사(0053 · 0059)는 흉내 내지 않는다 — 여기서는 "두 사람 다 저장할 권한이 있을 때 값이 사라지는가"만 본다.
//   시험 DB · 운영 DB에 붙지 않는다. 자료는 run-all 시험 자료(가짜 값).
//   판정: [PASS] = 기록이 사라지지 않음. [FAIL] = 사라짐. 2026-12-18 #534(H1) · #535(H3) · #536(H2)로 고친 뒤 회귀 시험으로 run-all에 넣음(고치기 전 main = H1 · H2 · H3 FAIL 재현 확인).
const { chromium, S } = require('./ui-common.js');
const fs = require('fs');
const URL = 'http://127.0.0.1:' + (process.env.QA_PORT || '8765') + '/local.html';
const D = '2026-12-02';
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- 가짜 서버(한 곳) ----
const db = new Map();   // "col|id" → data
for (const c of Object.keys(seed)) for (const id of Object.keys(seed[c] || {})) db.set(c + '|' + id, JSON.parse(JSON.stringify(seed[c][id])));
const pages = [];       // { page, delay }
const stats = { writes: 0, rt: 0 };
function broadcast(eventType, col, id, data) {
  stats.rt++;
  for (const p of pages) {
    const send = () => p.page.evaluate(x => window.__rt && window.__rt(x), { eventType, new: data ? { col, id, data } : null, old: { col, id }, col }).catch(() => {});
    if (p.delay < 0) continue;   // 실시간 끊김
    setTimeout(send, p.delay);
  }
}
const eqv = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
function mergeInto(cur, patch, logMax) {   // 0008 ops_merge: data || rest, log = 새 것 앞에 덧붙이고 최근 logMax개
  const rest = Object.assign({}, patch); const nl = rest.log; delete rest.log;
  const out = Object.assign({}, cur || {}, rest);
  if (Array.isArray(nl)) out.log = nl.concat((cur && cur.log) || []).slice(0, Math.max(1, Math.min(logMax || 20, 50)));
  return out;
}
async function srv(q) {
  const k = (c, id) => c + '|' + id;
  const F = q.f || {};
  if (q.op === 'select') {
    let rows = [...db.entries()].filter(([key]) => key.startsWith(q.c + '|')).map(([key, data]) => ({ id: key.slice(q.c.length + 1), data }));
    for (const [f, v] of Object.entries(F)) {
      if (f === 'id') rows = rows.filter(r => r.id === v);
      else if (f.startsWith('data->>')) { const n = f.slice(7); rows = rows.filter(r => r.data && String(r.data[n]) === v); }
    }
    if (q.single) return { data: rows[0] || null, error: null };
    return { data: rows.slice(q.from || 0, (q.to == null ? 1e9 : q.to) + 1), error: null };
  }
  stats.writes++;
  if (q.op === 'insert') {
    const r = q.row; if (db.has(k(r.col, r.id))) return { data: null, error: { code: '23505', message: 'duplicate key value' } };
    db.set(k(r.col, r.id), r.data); broadcast('INSERT', r.col, r.id, r.data); return { data: null, error: null };
  }
  if (q.op === 'upsert') { const r = q.row; db.set(k(r.col, r.id), r.data); broadcast('UPDATE', r.col, r.id, r.data); return { data: null, error: null }; }
  if (q.op === 'delete') { db.delete(k(q.c, F.id)); broadcast('DELETE', q.c, F.id, null); return { data: null, error: null }; }
  if (q.op === 'rpc') {
    const a = q.a, key = k(a.p_col, a.p_id), cur = db.get(key);
    if (q.fn === 'ops_patch') { if (!cur) return { data: null, error: { message: 'not found' } }; const n = Object.assign({}, cur, a.p_patch); db.set(key, n); broadcast('UPDATE', a.p_col, a.p_id, n); return { data: null, error: null }; }
    if (q.fn === 'ops_merge') { const n = mergeInto(cur, a.p_patch, a.p_log_max); db.set(key, n); broadcast(cur ? 'UPDATE' : 'INSERT', a.p_col, a.p_id, n); return { data: null, error: null }; }
    if (q.fn === 'ops_merge_if') {
      if (Object.keys(a.p_expect || {}).some(f => !eqv((cur || {})[f], a.p_expect[f]))) return { data: false, error: null };
      const n = mergeInto(cur, a.p_patch, a.p_log_max); db.set(key, n); broadcast(cur ? 'UPDATE' : 'INSERT', a.p_col, a.p_id, n); return { data: true, error: null };
    }
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function ' + q.fn } };
  }
  return { data: null, error: { message: 'unknown op' } };
}

// ---- 화면 쪽: 가짜 Supabase 클라이언트 + 저장 창구 갈아 끼우기(앱 시작 전에) ----
const SHIM = `<script src="web/store-supabase.js"></script><script>(function(){
  const chans = new Set();
  window.__rt = p => { chans.forEach(ch => ch.hs.forEach(h => {
    const f = h.f || {};
    if (f.event === 'DELETE') { if (p.eventType === 'DELETE') h.fn(p); return; }
    if (f.filter && f.filter !== 'col=eq.' + p.col) return;
    h.fn(p);
  })); };
  function qb(c) {
    const q = { c, f: {} }; let started = null;
    const run = () => started || (started = window.__srv(JSON.parse(JSON.stringify(q))));
    const b = {
      select() { q.op = q.op || 'select'; return b; },
      insert(row) { q.op = 'insert'; q.row = row; return b; },
      upsert(row) { q.op = 'upsert'; q.row = row; return b; },
      delete() { q.op = 'delete'; return b; },
      eq(f, v) { if (f !== 'col') q.f[f] = v; return b; },
      range(a, z) { q.from = a; q.to = z; return run(); },
      maybeSingle() { q.single = true; return run(); },
      then(res, rej) { return run().then(res, rej); }
    };
    return b;
  }
  const sb = {
    from: () => ({ select: () => qb2('select'), insert: r => qb2().insert(r), upsert: r => qb2().upsert(r), delete: () => qb2().delete() }),
    rpc: (fn, a) => window.__srv({ op: 'rpc', fn, a }),
    channel() { const ch = { hs: [], on(t, f, fn) { ch.hs.push({ f, fn }); return ch; }, subscribe(cb) { chans.add(ch); setTimeout(() => cb && cb('SUBSCRIBED'), 0); return ch; } }; return ch; },
    removeChannel(ch) { chans.delete(ch); }
  };
  // from(T)… 다음 .eq('col', c)로 모음이 정해지므로, 모음 이름을 eq에서 받는다
  function qb2(op) { let inner = null; const pend = []; const b = {
      select() { pend.push(['select']); return b; }, insert(r) { inner = qb(r.col).insert(r); return inner; }, upsert(r) { inner = qb(r.col).upsert(r); return inner; },
      delete() { pend.push(['delete']); return b; },
      eq(f, v) { if (f === 'col') { inner = qb(v); pend.forEach(([m]) => inner[m]()); return inner; } pend.push(['eq', f, v]); return b; } };
    if (op === 'select') pend.push(['select']); return b; }
  const S0 = OPS.Store; S0.init = async function () { this.backend = S0.makeSupabaseBackend(sb); return this.backend.kind; };
})();</script>`;

async function client(b, role, delay) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(() => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} });
  await ctx.exposeFunction('__srv', q => srv(q));
  await ctx.route(u => String(u).split('#')[0].split('?')[0] === URL, async route => {
    const r = await route.fetch(); let html = await r.text();
    const at = html.indexOf('<script src="guard-shim.js"></script>');
    const anchor = at >= 0 ? '<script src="guard-shim.js"></script>' : '<script src="js/store.js"></script>';
    html = html.replace(anchor, anchor + SHIM);
    return route.fulfill({ response: r, body: html, headers: Object.assign({}, r.headers(), { 'content-type': 'text/html; charset=utf-8' }) });
  });
  await ctx.route(u => !String(u).startsWith('http://127.0.0.1'), r => r.abort());
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date(D + 'T13:00:00+09:00') });
  const log = [];
  page.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('dialog', d => d.accept());
  const me = { page, delay, log, ctx };
  pages.push(me);
  await page.goto(URL + '#' + role);
  await page.waitForTimeout(900);
  const NAME = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role];
  const pick = page.locator('#lock button:visible', { hasText: NAME }).first();
  if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); }
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  return me;
}
const kind = p => p.evaluate(() => window.OPS.Store.backend && window.OPS.Store.backend.kind);

(async () => {
  const b = await chromium.launch();
  const A = await client(b, 'fo', 300), B = await client(b, 'hk', 300);
  rec('⓪ 두 화면 모두 가짜 서버 저장 창구(db)로 시작', (await kind(A.page)) === 'db' && (await kind(B.page)) === 'db', `${await kind(A.page)} · ${await kind(B.page)} · 오류 ${A.log.concat(B.log).join(' | ') || '없음'}`);
  const rooms = Object.keys(((seed.roomDays || {})[D] || {}).rooms || {});
  const out = rooms.filter(id => /퇴실/.test((seed.roomDays[D].rooms[id] || {}).stay || ''));
  const R1 = out[0], R2 = out[1] || out[0]; let R3 = rooms.find(id => !out.includes(id)) || rooms[2];
  rec('⓪ 시험 방', !!(R1 && R3), [R1, R2, R3].join(','));

  // ---- H1 · C7 객실 비고 동시 저장(프론트 · 키핑) — 화면 그대로: 방 창 → [비고 고치기] → 저장 ----
  async function openNote(P, id, dept) {
    await P.page.evaluate(id => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }, id);
    await P.page.evaluate(async () => { const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); await new Promise(r => setTimeout(r, 400)); });
    const ok = await P.page.evaluate(id => { const e = document.querySelector(`[data-room="${CSS.escape(id)}"]`); if (!e) return false; e.click(); return true; }, id);
    await P.page.waitForTimeout(400);
    const ed = P.page.locator(`#dlg[open] [data-note-edit="${dept}"]`).first();
    if (!ok || !(await ed.count())) return false;
    await ed.click(); await P.page.waitForTimeout(250);
    return !!(await P.page.locator('#noteTxt').count());
  }
  const saveNoteUI = (P, text) => P.page.evaluate(t => { document.getElementById('noteTxt').value = t; document.getElementById('noteForm').requestSubmit(); }, text);
  const noteDoc = id => db.get('roomNotes|' + id) || {};
  // 키핑은 자기 동만 본다(결정 200) — 두 화면 현황판에 모두 있는 방을 고른다
  const onBoard = P => P.page.evaluate(async () => { const m = document.getElementById('menuBtn'); const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); await new Promise(r => setTimeout(r, 500)); return [...document.querySelectorAll('[data-room]')].map(e => e.dataset.room); });
  const ba = await onBoard(A), bb = await onBoard(B);
  const both = ba.filter(x => bb.includes(x) && !out.includes(x));
  if (both.length) R3 = both[0];
  const n0 = noteDoc(R3);
  const oa = await openNote(A, R3, 'FO'), ob = await openNote(B, R3, 'HK');
  rec('H1 준비: 두 화면에서 같은 방 비고 고치기 창 열림', oa && ob, `프론트 ${oa} · 키핑 ${ob} · 방 ${R3}`);
  if (oa && ob) {
    // 두 사람이 거의 동시에(0.1초 차이) 저장 — 실시간 알림은 0.3초 뒤 도착(보통 망)
    await saveNoteUI(A, '프론트 메모 가짜1'); await wait(100); await saveNoteUI(B, '키핑 메모 가짜1'); await wait(1200);
    const d1 = noteDoc(R3);
    const keepFO = d1.FO && d1.FO.text === '프론트 메모 가짜1', keepHK = d1.HK && d1.HK.text === '키핑 메모 가짜1';
    rec('H1-a 0.1초 차이 동시 저장 → 두 부서 비고 모두 남음', keepFO && keepHK, `서버 값: 프론트 ${JSON.stringify(d1.FO && d1.FO.text)} · 키핑 ${JSON.stringify(d1.HK && d1.HK.text)} · 이력 ${(d1.hist || []).length}줄(전 ${(n0.hist || []).length})`);
    // 순서 있게(앞 사람 저장 3초 뒤) 저장하지만, 뒤 사람 화면은 실시간 알림을 못 받음(휴대폰 잠금 · 연결 끊김 흉내)
    B.delay = -1;
    const oa2 = await openNote(A, R3, 'FO'), ob2 = await openNote(B, R3, 'HK');
    if (!oa2 || !ob2) rec('H1-b 준비', false, `프론트 ${oa2} · 키핑 ${ob2}`);
    await saveNoteUI(A, '프론트 메모 가짜2'); await wait(3000); await saveNoteUI(B, '키핑 메모 가짜2'); await wait(800);
    const d2 = noteDoc(R3);
    rec('H1-b 실시간이 끊긴 화면이 3초 뒤 저장 → 앞 사람 비고 남음', d2.FO && d2.FO.text === '프론트 메모 가짜2' && d2.HK && d2.HK.text === '키핑 메모 가짜2', `서버 값: 프론트 ${JSON.stringify(d2.FO && d2.FO.text)} · 키핑 ${JSON.stringify(d2.HK && d2.HK.text)}`);
    B.delay = 300;
  }

  // ---- H2 · C2 같은 방 [청소 완료] 동시(린넨 수 다르게) — 앱 저장 함수 OPS.Svc.done을 화면 사본 그대로 ----
  const svcKey = D + '__' + R1;
  await A.page.evaluate(async ([D, id]) => { const S = window.OPS.Svc, w = { role: 'FO', name: '가짜프론트', uid: 'u-fo' }; let cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); }, [D, R1]).catch(e => rec('H2 준비 퇴실', false, e.message));
  await B.page.evaluate(async ([D, id]) => { const S = window.OPS.Svc, w = { role: 'HK', name: '가짜메이드', uid: 'u-m' }; const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await S.start(D, id, cur, w); }, [D, R1]).catch(e => rec('H2 준비 시작', false, e.message));
  await wait(800);
  const pre = JSON.parse(JSON.stringify(db.get('roomSvc|' + svcKey) || {}));
  const L1 = { mode: 'edit', large: 2, small: 2, mq: 1, tq: 0, ms: 0, ts: 0, pc: 2, dc: 1 }, L2 = { mode: 'edit', large: 4, small: 3, mq: 0, tq: 0, ms: 2, ts: 0, pc: 2, dc: 2 };
  const doneBy = (P, who, L) => P.page.evaluate(async ([D, id, who, L, cur]) => {
    try { await window.OPS.Svc.done(D, id, cur, who, L.small, L.large, { kind: '객실청소', ln: L }); return 'ok'; } catch (e) { return 'err: ' + e.message; }
  }, [D, R1, who, L, pre]);
  const [ra, rb] = await Promise.all([doneBy(A, { role: 'HK', name: '가짜하우스맨', uid: 'u-h' }, L1), wait(80).then(() => doneBy(B, { role: 'HK', name: '가짜부서장', uid: 'u-k' }, L2))]);
  await wait(800);
  const post = db.get('roomSvc|' + svcKey) || {};
  const logDone = (post.log || []).filter(x => /청소 완료/.test(x.act || '')).length;
  const lnSaved = post.done ? ['large', 'small', 'mq', 'ms', 'pc', 'dc'].map(k => k + post.done[k]).join(' ') : '없음';
  rec('H2-a 두 사람 동시 [청소 완료] → 한 사람은 "다른 사람이 먼저" 안내로 막힘', [ra, rb].some(x => /다른 사람/.test(x)), `결과: 하우스맨 ${ra} · 부서장 ${rb} · 이력 "청소 완료" ${logDone}줄 · 남은 도장 ${post.done ? post.done.by : '-'}`);
  rec('H2-b 앞 사람 린넨 수가 기록에 남음(완료 도장 · 이력 어디든)', post.done && post.done.by === '가짜하우스맨' || (post.log || []).some(x => /가짜하우스맨/.test(x.by || '') && /바스2/.test(x.act || '') && post.done && post.done.large === 2),
    `완료 도장 린넨(남은 것) = ${lnSaved} · 앞 사람(하우스맨) = large2 small2 mq1 ms0 pc2 dc1 · 이력 글: ${(post.log || []).slice(0, 2).map(x => x.by + ':' + x.act).join(' / ')}`);

  // ---- H3 · C10 기준표 · 설정 통째 저장 — 두 관리자가 다른 칸을 고침(창구 set 그대로) ----
  // 시험 자료에는 설정 문서 칸이 비어 있다 → 두 관리자가 서로 다른 칸(주간 · 야간 시작 시각)을 같은 화면 사본({}) 위에 고쳐 저장(saveSettings와 같은 통째 저장)
  const before = JSON.parse(JSON.stringify(db.get('settings|main') || {}));
  const kA = 'dayStart', kB = 'nightStart';
  // 앱의 실제 설정 저장 함수(window.OPS_SET.save = js/app.js saveSettings)를 두 화면에서 부른다 — 앱을 고치면 이 시험도 따라 바뀐다
  const cfgSave = (P, k, v) => P.page.evaluate(async ([k, v]) => { window.__guardRole = 'MG'; try { await window.OPS_SET.save({ [k]: v }); return 'ok'; } catch (e) { return 'err: ' + e.message; } }, [k, v]);
  await Promise.all([cfgSave(A, kA, '07:30'), wait(60).then(() => cfgSave(B, kB, '22:30'))]);
  await wait(500);
  const s = db.get('settings|main') || {};
  rec('H3 설정 문서를 두 관리자가 다른 칸 동시 저장 → 두 칸 모두 바뀜', s[kA] === '07:30' && s[kB] === '22:30', `칸 ${kA}: ${before[kA]} → ${s[kA]} · 칸 ${kB}: ${before[kB]} → ${s[kB]}(앱 저장 함수 OPS_SET.save → saveSettings · 같은 방식: app.js · 3196 린넨 기준표 · 3651 인스펙 항목 · 9529 객실 기준이 같은 방식)`);

  // ---- L2 객실 메모(청소 요청 메모, roomSvc memo) 동시 저장 — 앱 저장 함수 OPS.Svc.setMemo를 같은 화면 사본(cur)으로 ----
  const MR = R2 !== R1 ? R2 : R3, mKey = D + '__' + MR;
  const mPre = JSON.parse(JSON.stringify(db.get('roomSvc|' + mKey) || null));
  const memoLog = d => ((d && d.log) || []).filter(x => x.act === '추가 내용').length;
  const setMemoBy = (P, who, t, cur) => P.page.evaluate(async ([D, id, who, t, cur]) => { try { await window.OPS.Svc.setMemo(D, id, cur, who, t); return 'ok'; } catch (e) { return (e.conflict ? 'conflict: ' : 'err: ') + e.message; } }, [D, MR, who, t, mPre]);
  const [ma, mb] = await Promise.all([setMemoBy(A, { role: 'FO', name: '가짜프론트', uid: 'u-fo' }, '메모 가짜A'), wait(80).then(() => setMemoBy(B, { role: 'HK', name: '가짜부서장', uid: 'u-k' }, '메모 가짜B'))]);
  await wait(600);
  const m1 = db.get('roomSvc|' + mKey) || {};
  rec('L2-a 같은 방 메모 동시 저장 → 뒤 사람은 "다른 사람이 방금" 안내로 막힘, 앞 사람 글 남음', ma === 'ok' && /^conflict/.test(mb) && m1.memo && m1.memo.text === '메모 가짜A', `결과: 프론트 ${ma} · 부서장 ${mb} · 서버 메모 ${JSON.stringify(m1.memo && m1.memo.text)}`);
  rec('L2-b 메모 저장 기록(이력 "추가 내용")이 한 번만 늘어남(감사 기록 0039 = 서버 쓰기 1번)', memoLog(m1) === memoLog(mPre) + 1, `이력 "추가 내용" ${memoLog(mPre)} → ${memoLog(m1)}`);
  // 화면 그대로: 프론트가 청소표 메모 칸을 열어 쓰는 동안(실시간 끊김) 키핑 부서장이 먼저 저장 → 프론트 [저장]
  A.delay = -1;
  await A.page.evaluate(async () => { const t = document.querySelector('[data-tab="svc"]'); if (t) t.click(); await new Promise(r => setTimeout(r, 600)); });
  const mid = await A.page.evaluate(id => { const e = document.querySelector(`[data-ctmemo="${CSS.escape(id)}"]`) || document.querySelector('[data-ctmemo]'); if (!e) return null; e.click(); return e.dataset.ctmemo; }, MR);
  await A.page.waitForTimeout(400);
  const hasF = mid && await A.page.locator('#ctmi').count();
  rec('L2-c 준비: 프론트 청소표 메모 칸 열림', !!hasF, `방 ${mid}`);
  if (hasF) {
    const uk = D + '__' + mid, uPre = memoLog(db.get('roomSvc|' + uk));
    await B.page.evaluate(async ([D, id]) => { const cur = await window.OPS.Store.get('roomSvc', D + '__' + id); await window.OPS.Svc.setMemo(D, id, cur, { role: 'HK', name: '가짜부서장', uid: 'u-k' }, '키핑 먼저 가짜'); }, [D, mid]);
    await wait(300);
    await A.page.evaluate(() => { document.getElementById('ctmi').value = '프론트 나중 가짜'; document.getElementById('ctmf').requestSubmit(); });
    await A.page.waitForTimeout(4500);   // flash 뒤 다시 그리기(3.5초)까지 지난 뒤
    const u1 = db.get('roomSvc|' + uk) || {};
    const ui = await A.page.evaluate(() => ({ v: (document.getElementById('ctmi') || {}).value, t: (document.getElementById('opsToast') || {}).textContent || '', a: (document.getElementById('alert') || {}).textContent || '' }));
    rec('L2-c 늦은 저장은 막히고 먼저 쓴 글이 남음 · 내 글은 칸에 그대로 · 지금 메모를 알려 줌',
      u1.memo && u1.memo.text === '키핑 먼저 가짜' && ui.v === '프론트 나중 가짜' && /다른 사람이 방금 메모/.test(ui.a + ui.t) && /키핑 먼저 가짜/.test(ui.a + ui.t) && memoLog(u1) === uPre + 1,
      `서버 메모 ${JSON.stringify(u1.memo && u1.memo.text)} · 칸 ${JSON.stringify(ui.v)} · 알림 ${(ui.a || ui.t).slice(0, 160)} · 이력 ${uPre} → ${memoLog(u1)}`);
  }
  A.delay = 300;

  const errs = A.log.concat(B.log).filter(x => /pageerror/.test(x));
  rec('⓪ 화면 오류 없음', !errs.length, errs.join(' | ') || `가짜 서버 쓰기 ${stats.writes} · 실시간 ${stats.rt}`);
  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`\n${R.length - bad}/${R.length} 통과 (docs/동시사용-50명-점검.md 2장)`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
