// 요청 한 건이 끝날 때(2026-12-28 대표 지시 "완료를 프론트쪽에서 누르게 되어있는게 있고 … 완료 누를 시 자동 반영 잘 되는지 알람 잘가는지")
//   프론트 · 키핑 · 시설 화면을 한 서버(이 파일의 가짜 서버 — 저장 0008 · 0012, 채팅 0074 · 0076 · 0088의 상태 계산을 흉내)에 동시에 붙여, 새로고침 없이 바뀌는지 · 소리가 나는지 본다.
//   시험 DB · 운영 DB에 붙지 않는다. 휴대폰 푸시는 여기서 못 본다.
//   MEASURE=파일.js 를 주면 판정 대신 그 파일의 순서대로 바뀐 때(초)를 잰다(docs/완료흐름-572.md 1장).
const { chromium, devices, S } = Object.assign({}, require('playwright'), require('./ui-common.js'));
const fs = require('fs');
const ORG = process.env.ORG || 'http://127.0.0.1:8765', URL0 = ORG + '/local.html', RT = +(process.env.RT || 300);   // RT = 실시간 알림이 닿는 시간(ms, 흉내)
const D = '2026-12-02', seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : typeof note === 'string' ? note : JSON.stringify(note)).replace(/\s+/g, ' ').slice(0, 420)}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- 가짜 서버(한 곳) ----
const db = new Map(), chat = [], links = []; for (const c of Object.keys(seed)) for (const id of Object.keys(seed[c] || {})) db.set(c + '|' + id, JSON.parse(JSON.stringify(seed[c][id])));
const pages = [], at = new Map(), T0 = Date.parse(D + 'T04:00:00Z'); let calls = {};
const cast = x => pages.forEach(p => setTimeout(() => p.evaluate(x => window.__rt && window.__rt(x), x).catch(() => {}), RT));
const docCast = (ev, col, id, data) => (at.set(col + '|' + id, Date.now()), cast)({ t: 'ops_docs', eventType: ev, new: data ? { col, id, data } : null, old: { col, id }, col });
const eqv = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
const merge = (cur, p, n) => { const r = Object.assign({}, p), nl = r.log; delete r.log; const o = Object.assign({}, cur || {}, r); if (Array.isArray(nl)) o.log = nl.concat((cur && cur.log) || []).slice(0, n || 20); return o; };
const refSt = (c, d) => { const o = v => !!v && typeof v === 'object'; return c === 'deliveries' ? (o(d.cancel) ? 'cancel' : o(d.fail) ? 'fail' : o(d.done) ? 'done' : o(d.go) ? 'doing' : 'open') : c === 'tasks' ? (/^완료/.test(d.status) ? 'done' : d.status === '취소' ? 'cancel' : /진행 중|보류/.test(d.status) ? 'doing' : 'open') : o(d.seen) ? 'done' : 'open'; };   // 0088 chat_ref_st
async function srv(q) {
  const F = q.f || {}, k = (c, id) => c + '|' + id;
  if (q.op === 'select') {
    let L = [...db.entries()].map(([x, data]) => ({ col: x.split('|')[0], id: x.slice(x.indexOf('|') + 1), data, updated_at: new Date(at.get(x) || T0).toISOString() })).filter(r => (q.cols ? q.cols.includes(r.col) : q.c ? r.col === q.c : true) && (!q.since || r.updated_at >= q.since));
    if (q.cols) { L.sort((x, y) => (x.col + '|' + x.id < y.col + '|' + y.id ? -1 : 1)); return { data: q.after ? [] : L, error: null }; }   // 모음 여러 개를 한 번에(시험 자료는 1,000줄 안쪽만 · 넘으면 아래 확인에서 멈춤)
    for (const [f, v] of Object.entries(F)) L = f === 'id' ? L.filter(r => r.id === v) : f.startsWith('data->>') ? L.filter(r => String((r.data || {})[f.slice(7)]) === v) : L;
    if (q.in) L = L.filter(r => q.in.includes(r.id));
    if (q.order) L.sort((x, y) => (String(x[q.order]) < String(y[q.order]) ? -1 : 1));
    return { data: q.single ? L[0] || null : L.slice(q.from || 0, (q.to == null ? 1e9 : q.to) + 1), error: null };
  }
  if (q.op === 'insert') { const r = q.row; if (db.has(k(r.col, r.id))) return { data: null, error: { code: '23505', message: 'dup' } }; db.set(k(r.col, r.id), r.data); docCast('INSERT', r.col, r.id, r.data); return { data: null, error: null }; }
  if (q.op === 'upsert') { const r = q.row; db.set(k(r.col, r.id), r.data); docCast('UPDATE', r.col, r.id, r.data); return { data: null, error: null }; }
  if (q.op === 'delete') { db.delete(k(q.c, F.id)); docCast('DELETE', q.c, F.id, null); return { data: null, error: null }; }
  const a = q.a || {}, fn = q.fn; calls[fn] = (calls[fn] || 0) + 1;
  if (/^ops_(patch|merge|merge_if)$/.test(fn)) {
    const key = k(a.p_col, a.p_id), cur = db.get(key);
    if (fn === 'ops_merge_if' && Object.keys(a.p_expect || {}).some(f => !eqv((cur || {})[f], a.p_expect[f]))) return { data: false, error: null };
    const n = merge(cur, a.p_patch, a.p_log_max); db.set(key, n); docCast(cur ? 'UPDATE' : 'INSERT', a.p_col, a.p_id, n); return { data: fn === 'ops_merge_if' ? true : null, error: null };
  }
  const row = chat.find(x => x.id === a.p_id);
  if (fn === 'chat_send') { const id = chat.length + 101, r = { id, at: q.now, uid: q.me.uid, name: q.me.name, dept: q.me.dept, kind: 'user', body: a.p_body.trim(), rooms: a.p_parse && a.p_parse.rid ? [a.p_parse.rid] : [], bld: 'main', mention_uids: [], mention_depts: [], client_id: a.p_client_id, lang: null, tr: null, parse: a.p_parse || null, parse_src: null, photos: [], deleted_at: null, ref_col: null, ref_id: null }; chat.push(r); cast({ t: 'chat_msgs', eventType: 'INSERT', new: r }); return { data: { id, dup: false }, error: null }; }
  if (fn === 'chat_link') { row.ref_col = a.p_col; row.ref_id = a.p_ref; cast({ t: 'chat_msgs', eventType: 'UPDATE', new: row }); return { data: { id: row.id }, error: null }; }
  if (fn === 'chat_ref_status') return { data: chat.filter(r => a.p_ids.includes(r.id) && r.ref_id).map(r => ({ id: r.id, col: r.ref_col, ref: r.ref_id, state: refSt(r.ref_col, db.get(k(r.ref_col, r.ref_id)) || {}), gone: !db.has(k(r.ref_col, r.ref_id)) })), error: null };
  if (fn === 'chat_read') return { data: a.p_last, error: null };
  if (fn === 'chat_need') return { data: [], error: null };
  if (fn === '__chat') { let L = chat.filter(r => (q.id == null || r.id === q.id) && (q.gt == null || r.id > q.gt) && (q.lt == null || r.id < q.lt)); if (!q.asc) L = L.slice().reverse(); return { data: L, error: null }; }
  return { data: null, error: { code: 'PGRST202', message: 'Could not find the function ' + fn } };
}
// ---- 화면 쪽: 가짜 Supabase 클라이언트(저장 창구 · 채팅이 같이 씀) ----
const SHIM = me => `<script src="web/store-supabase.js"></script><script>(function(){
  const chans = new Set(), me = ${JSON.stringify(me)};
  window.__rt = p => chans.forEach(ch => ch.hs.forEach(h => { const f = h.f || {}; if (f.table && f.table !== p.t) return; if (f.event && f.event !== '*' && f.event !== p.eventType) return; if (f.filter && p.col && f.filter !== 'col=eq.' + p.col) return; h.fn(p); }));
  const docs = () => { const q = { f: {} }; let col = null; const run = () => window.__srv(JSON.parse(JSON.stringify(Object.assign({ c: col }, q))));
    const b = { select() { q.op = q.op || 'select'; return b; }, insert(r) { q.op = 'insert'; q.row = r; return b; }, upsert(r) { q.op = 'upsert'; q.row = r; return b; }, delete() { q.op = 'delete'; return b; },
      eq(f, v) { if (f === 'col') col = v; else q.f[f] = v; return b; }, in(f, v) { if (f === 'col') q.cols = v; else q.in = v; return b; }, or() { q.after = 1; return b; }, gt() { return b; }, gte(f, v) { q.since = v; return b; }, order(f) { q.order = f; return b; }, limit() { return b; }, range(a, z) { q.from = a; q.to = z; return run(); }, maybeSingle() { q.single = true; return run(); }, then(a, z) { return run().then(a, z); } }; return b; };
  const other = t => { const q = { op: 'rpc', fn: '__chat', a: {} }; let one = false; const P = [{ user_id: 'u-fo', name: '시험프론트', active: true }, { user_id: 'u-hk', name: '시험키핑장', title: '부서장', active: true }];
    const run = async () => { if (t !== 'chat_msgs') { const L = t === 'profiles' ? P : []; return { data: one ? L[0] || null : L, error: null }; } const r = await window.__srv(q); return { data: one ? r.data[0] || null : r.data, error: null }; };
    const b = { select() { return b; }, eq(f, v) { if (f === 'id') q.id = v; return b; }, gt(f, v) { if (f === 'id') q.gt = v; return b; }, lt(f, v) { if (f === 'id') q.lt = v; return b; }, gte() { return b; }, is() { return b; }, in() { return b; }, contains() { return b; }, limit() { return b; }, order(f, o) { q.asc = !!(o && o.ascending); return b; }, maybeSingle() { one = true; return run(); }, then(a, z) { return run().then(a, z); } }; return b; };
  const sb = { from: t => (t === 'ops_docs' ? docs() : other(t)), rpc: (fn, a) => window.__srv({ op: 'rpc', fn, a, me, now: new Date().toISOString() }),
    channel() { const ch = { hs: [], on(t, f, fn) { if (t === 'postgres_changes') ch.hs.push({ f, fn }); return ch; }, subscribe(cb) { chans.add(ch); setTimeout(() => cb && cb('SUBSCRIBED'), 0); return ch; } }; return ch; }, removeChannel(ch) { chans.delete(ch); }, storage: { from: () => ({ async download() { return { data: null, error: {} }; } }) } };
  OPS.SB = sb; OPS.Auth = Object.assign({ kind: 'personal', owner: false, head: false, lead: false, role: 'staff', homeB: '' }, me, { allowed: [me.dept] }); window.__guardRole = me.dept;
  const S0 = OPS.Store; S0.init = async function () { this.backend = S0.makeSupabaseBackend(sb); return this.backend.kind; };
})();</script>`;
async function client(b, me, mobile) {
  const ctx = await b.newContext(Object.assign(mobile ? Object.assign({}, devices['iPhone 13']) : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: +(process.env.DSF || 1) }, { locale: 'ko-KR', timezoneId: 'Asia/Seoul' }));
  // 채팅의 30초 읽기는 끈다: 실시간 기록만으로 바뀌는지 보고, 바쁜 컴퓨터에서 그 읽기가 측정 사이에 끼지 않게
  await ctx.addInitScript(() => { const si = window.setInterval; window.setInterval = (f, ms, ...a) => si(ms === 30000 && /refreshRefs/.test(String(f)) ? () => {} : f, ms, ...a); });
  await ctx.addInitScript(({ light }) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); } catch (e) {} }, {});
  await ctx.exposeFunction('__srv', srv);
  await ctx.route(u => !String(u).startsWith(ORG), r => r.abort());
  await ctx.route(u => String(u).split('#')[0].split('?')[0] === URL0, async rt => { const r = await rt.fetch(); const a = '<script src="guard-shim.js"></script>'; return rt.fulfill({ response: r, body: (await r.text()).replace(a, a + SHIM(me)) }); });
  const page = await ctx.newPage(); page.log = []; page.dlg = []; page.yes = true;
  await page.clock.install({ time: new Date(D + 'T13:20:00+09:00') });
  page.on('pageerror', e => page.log.push(e.message.slice(0, 200))); page.on('dialog', d => { page.dlg.push(d.message()); return page.yes ? d.accept() : d.dismiss(); });
  await page.goto(URL0 + '#' + me.dept.toLowerCase()); await page.waitForTimeout(700);
  for (const f of ['web/chat.css', 'web/ops-board.css']) await page.addStyleTag({ url: ORG + '/' + f });
  for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: ORG + '/' + f });
  await page.evaluate(async () => { await window.OPS_CHAT.mount(); OPS.Chat.all(true); });   /* 588: 모든 글을 「자세히」로 — 평소 모양은 ui-chat-quiet */ pages.push(page); await page.waitForTimeout(500); await shut(page);
  return page;
}
const shut = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const tab = async (p, t) => { await p.evaluate(t => { const e = document.querySelector(`[data-tab="${t}"]`); if (e) e.click(); }, t); await p.waitForTimeout(450); await shut(p); };
// 화면에 보이는 것 한 묶음: 채팅 결과 줄 · 배치도 칸 · 맨 위 띠 · 메뉴 숫자 · 본문의 그 불출 줄 · 객실 창 · 풍선 · 소리
const LOOK = (id, no, rid) => { const T = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), q = s => document.querySelector(s), d = document.getElementById('dlg');
  const msg = [...document.querySelectorAll('#chatFeed .chmsg')].filter(e => T(e).includes(no)).pop(), cell = [...document.querySelectorAll(`#view [data-room="${rid}"], #view [data-fps="${rid}"]`)].pop();
  return { chat: T(msg && msg.querySelector('.chres')), cell: cell ? cell.className.replace(/\s+/g, ' ') + ' ' + T(cell) : '', bar: T(q('#openbar')), menu: T(q('#tabs [data-tab="work"]')), row: [...document.querySelectorAll(`#view [data-id="${id}"]`)].map(T).join(',') + '|' + [...document.querySelectorAll('#view .srow, #view .task')].filter(e => T(e).includes(no)).map(T).join(' / '),
    dlg: d && d.open ? T(d) : '', avail: T(q('.avl1')), toast: T(q('#opsToast.on')), snd: window.OPS.Snd.last ? window.OPS.Snd.last.kind + '@' + window.OPS.Snd.last.at : '' }; };
const look = (p, x) => p.evaluate(`(${LOOK})(${JSON.stringify(x.id)},${JSON.stringify(x.no)},${JSON.stringify(x.rid)})`);
const arm = (p, x) => p.evaluate(`(() => { clearInterval(window.__iv); const f = ${LOOK}, g = () => f(${JSON.stringify(x.id)},${JSON.stringify(x.no)},${JSON.stringify(x.rid)}); let last = g(); const t0 = performance.now(); window.__chg = []; window.__iv = setInterval(() => { const n = g(); for (const k in n) if (n[k] !== last[k]) window.__chg.push([k, Math.round(performance.now() - t0) / 1000, last[k].slice(0, 260), n[k].slice(0, 260)]); last = n; }, 50); })()`);
const chg = p => p.evaluate(() => { clearInterval(window.__iv); return window.__chg; });
const FO = { role: 'FO', name: '시험프론트', uid: 'u-fo' }, HK = { role: 'HK', name: '시험키핑장', uid: 'u-hk' }, FM = { role: 'FM', name: '시험시설', uid: 'u-fm' };
const deliv = (p, r, items, who) => p.evaluate(async ([r, items, w]) => (await OPS.Desk.request({ roomId: r.id, b: r.b, building: r.building, no: r.no, items, method: 'hang' }, w)).id, [r, items, who || FO]);
const task = (p, r, title, who, to) => p.evaluate(async ([r, title, w, to]) => (await OPS.Core.createTask({ title, kind: 'repair', toDept: to || 'FM', room: r.no, building: r.b, roomId: r.id }, w)).id, [r, title, who, to]);
const doc = (c, id) => db.get(c + '|' + id) || {};
const api = { client, tab, shut, look, arm, chg, deliv, task, doc, wait, rec, R, FO, HK, FM, db, chat, calls: () => calls, reset: () => { calls = {}; }, chromium, D };
module.exports = api;
if (require.main === module) (process.env.MEASURE ? require('./' + process.env.MEASURE) : main)(api).catch(e => { console.error(e); process.exit(1); });
async function main() {
  const b = await chromium.launch();
  const [fo, hk, fm] = await Promise.all([client(b, { dept: 'FO', uid: 'u-fo', name: '시험프론트' }), client(b, { dept: 'HK', uid: 'u-hk', name: '시험키핑장', head: true, homeB: 'main' }), client(b, { dept: 'FM', uid: 'u-fm', name: '시험시설', head: true })]);
  const M = db.get('property|main').rooms, cnt = {}; Object.values(M).forEach(r => { cnt[r.no] = (cnt[r.no] || 0) + 1; });
  const rooms = Object.entries(M).filter(([, r]) => r.b === 'main' && cnt[r.no] === 1).map(([id, r]) => Object.assign({ id }, r)); let i = 0; const nx = () => { const r = rooms[i++]; return { r, id: '-', no: r.no, rid: r.id }; };
  const end = (p, id, how, w, t) => p.evaluate(async ([id, how, w, t]) => OPS.Desk[how](Object.assign({ id }, await OPS.Store.get('deliveries', id)), w, t), [id, how, w, t || '']);
  const say = async (x, gap) => { const c0 = calls.chat_ref_status || 0; await fo.fill('#chatIn', '본관 ' + x.no + ' 생수 2병'); await fo.click('#chatSend'); for (let n = 0; n < 40 && !(chat.length && chat[chat.length - 1].body.includes(x.no) && chat[chat.length - 1].ref_id); n++) await wait(100); x.id = chat[chat.length - 1].ref_id; await wait(gap || 2300); if (!gap) { for (let n = 0; n < 60 && (calls.chat_ref_status || 0) < c0 + 4; n++) await wait(100); await wait(200); } };   // 연결 뒤 상태를 한 번씩 읽고 난 다음부터 본다: 보낸 화면 1번 + 세 화면 1번씩(약 2초 뒤, 바쁘면 늦게 와서 횟수로 확인)
  const SEC = 1500;   // 실시간 0.3초 + 다시 그리기. 30초 읽기와 섞이지 않게 짧게
  rec('⓪ 세 화면이 커맨드 센터 · 채팅에 붙음', (await Promise.all([fo, hk, fm].map(p => p.evaluate(() => document.body.classList.contains('cc-on') && OPS.Chat.state().on)))).every(Boolean));
  // ⓪-2 처음 열 때 쌓여 있던 못 함은 울리지 않는다
  { const x = nx(); x.id = await deliv(fo, x.r, { water: 1 }); await wait(600); await end(hk, x.id, 'fail', HK, '먼저 있던 것'); await wait(600);
    const p2 = await client(b, { dept: 'FO', uid: 'u-fo2', name: '시험프론트2' }); await wait(500); const v = await look(p2, x); rec('⓪-2 새로 연 화면: 쌓인 못 함은 소리 · 풍선 없음, 「답할 것」에는 있음', !v.snd && !/못 함/.test(v.toast) && /답할 것 1/.test(v.bar), [v.snd, v.toast, v.bar]); pages.splice(pages.indexOf(p2), 1); await p2.context().close(); }
  // ① 채팅 불출 → 키핑이 채팅에서 [완료]
  { const x = nx(); await say(x); const h0 = await look(hk, x); rec('① 새 불출: 키핑 커맨드 센터의 띠 · 메뉴 숫자가 바로', /불출 대기 1/.test(h0.bar) && /처리 대기\s*1/.test(h0.menu), [h0.bar, h0.menu]);
    const s0 = (await look(fo, x)).snd; api.reset(); await arm(fo, x); await hk.locator('#chatFeed .chmsg').filter({ hasText: x.no }).last().locator('.chdone').click(); await wait(SEC);
    const f = await look(fo, x), h = await look(hk, x), c = (await chg(fo)).find(e => e[0] === 'chat');
    rec('①-2 [완료] → 프론트 채팅 결과 줄 1.5초 안 「✓ 완료」(새로고침 없이)', /✓ 완료/.test(f.chat) && c && c[1] < 1.5, [c && c[1] + '초', f.chat]);
    rec('①-3 보통 [완료]는 프론트에 소리 · 풍선 없음', f.snd === s0 && !/못 함|일부만/.test(f.toast), [f.snd, f.toast]);
    rec('①-4 키핑 띠 · 메뉴에서 빠짐', !/불출 대기/.test(h.bar) && /없음/.test(h.menu), [h.bar, h.menu]); rec('①-5 프론트 화면이 서버에 다시 묻지 않음(누른 키핑만 1번)', (api.calls().chat_ref_status || 0) <= 2, api.calls()); }
  // ② 못 함 · 일부만 → 프론트 풍선 + 소리
  for (const [how, t, w, chip] of [['fail', '재고 없음', /못 함 · 생수 2 — 재고 없음 → 손님께 다시 안내/, /못 함 — 재고 없음/], ['done', '생수 1개만', /일부만 · 생수 2 — 생수 1개만 → 손님께 다시 안내/, /일부 완료 — 생수 1개만/]]) {
    const x = nx(); await say(x, how === 'fail' ? 1500 : 0); const s0 = await look(fo, x), h0 = await look(hk, x), m0 = await look(fm, x); await end(hk, x.id, how, HK, t); await wait(SEC); const f = await look(fo, x), h = await look(hk, x), m = await look(fm, x);
    rec('② ' + t + ': 프론트 풍선 · 소리 · 채팅 줄', w.test(f.toast) && f.snd !== s0.snd && chip.test(f.chat), [f.toast, f.snd, f.chat]); rec('②-2 누른 키핑 · 시설에는 소리 없음', h.snd === h0.snd && m.snd === m0.snd, [h.snd, m.snd]); }
  // ②-3 커맨드 센터는 전체를 다시 그리지 않고 숫자만(휴대폰 버벅임) · 「오늘 업무」 탭 숫자도
  { const x = nx(); await hk.evaluate(() => { const v = document.getElementById('view'); window.__rd = 0; window.__mo = new MutationObserver(L => { if (L.some(m => m.target === v && m.addedNodes.length)) window.__rd++; }); window.__mo.observe(v, { childList: true }); });
    const n0 = await hk.evaluate(() => document.getElementById('chatTabs').textContent); x.id = await deliv(fo, x.r, { water: 1 }); await wait(SEC); const n1 = await hk.evaluate(() => document.getElementById('chatTabs').textContent), a = await look(hk, x); await end(hk, x.id, 'done', HK); await wait(SEC); const c = await look(hk, x), rd = await hk.evaluate(() => { window.__mo.disconnect(); return window.__rd; });
    rec('②-3 커맨드 센터: 화면 전체는 다시 안 그리고 띠 · 메뉴 · 「오늘 업무」 숫자만', rd === 0 && /불출 대기 1/.test(a.bar) && !/불출 대기/.test(c.bar) && n0 !== n1 && /오늘 업무\s*1/.test(n1), [rd, n0, n1, a.bar, c.bar]); }
  // ③ 청소표를 보는 중에도 띠 · 숫자
  { await tab(hk, 'svc'); const x = nx(); x.id = await deliv(fo, x.r, { water: 2 }); await wait(SEC); const a = await look(hk, x); await end(hk, x.id, 'done', HK); await wait(SEC); const c = await look(hk, x);
    rec('③ 청소표에서도 불출 숫자가 바로 오르고 내림', /불출 대기 1/.test(a.bar) && /1/.test(a.menu) && !/불출 대기/.test(c.bar), [a.bar, a.menu, c.bar]); await tab(hk, 'center'); }
  // ④ 프론트의 [키핑 대신 갖다 드림]: 작은 글자 단추 · 한 번 더 묻기 · 「프론트 처리」 기록
  { const x = nx(); x.id = await deliv(fo, x.r, { water: 2 }); await tab(fo, 'work'); const B = fo.locator(`[data-desk="fodone"][data-id="${x.id}"]`);
    const v = await B.evaluate(e => ({ t: e.textContent, cls: e.className, row: e.closest('.srow').textContent.replace(/\s+/g, ' '), mains: e.closest('.srow').querySelectorAll('.btn.main').length }));
    rec('④ 이름 = 하는 일 · 검은 주 단추 아님 · 상태 한 줄', v.t === '키핑 대신 갖다 드림' && !/btn/.test(v.cls) && !v.mains && /키핑이 갖다 드리면 완료로 바뀝니다/.test(v.row), v);
    fo.dlg.length = 0; fo.yes = false; await B.click(); await wait(500); rec('④-2 묻는 창에서 [취소] → 저장 없음', fo.dlg.length === 1 && /직접 갖다 드렸습니까/.test(fo.dlg[0]) && !doc('deliveries', x.id).done, fo.dlg);
    const h0 = await look(hk, x), f0 = await look(fo, x); fo.yes = true; await B.click(); await wait(SEC); const d = doc('deliveries', x.id), h = await look(hk, x), f = await look(fo, x);
    rec('④-3 [확인] → 완료(부서 = 프론트) · 키핑 띠에서 빠짐 · 소리 없음', d.done && d.done.role === 'FO' && /불출 대기 1/.test(h0.bar) && !/불출 대기/.test(h.bar) && h.snd === h0.snd && f.snd === f0.snd, [d.done, h.bar]); }
  // ⑤ 시설 업무 창의 [시설 대신 해결함]
  { const x = nx(); x.id = await task(fo, x.r, '전등 나감', FO); await wait(500); await fo.locator(`.task[data-open="${x.id}"]`).first().click(); await wait(400);
    const v = await fo.evaluate(() => { const d = document.getElementById('dlg'), f = d.querySelector('[data-fodone]'); return { t: f && f.textContent, cls: f && f.className, mains: d.querySelectorAll('.acts .btn.main').length, wait: (d.querySelector('.fowait') || {}).textContent }; });
    rec('⑤ 시설 업무도 같은 방식', v.t === '시설 대신 해결함' && !/btn/.test(v.cls) && !v.mains && /시설이 끝내면 \[완료 확인\]이 여기에 뜹니다/.test(v.wait), v);
    fo.dlg.length = 0; fo.yes = false; await fo.click('#dlg [data-fodone]'); await wait(400); const s1 = doc('tasks', x.id).status; fo.yes = true; await fo.click('#dlg [data-fodone]'); await wait(1000);
    rec('⑤-2 [취소] = 그대로 · [확인] = 완료', s1 === '접수' && doc('tasks', x.id).status === '완료' && /시설 대신 직접 해결했습니까/.test(fo.dlg[0]), [s1, doc('tasks', x.id).status]); await shut(fo); await tab(fo, 'center'); }
  // ⑥ 채팅으로 올린 시설 업무 · 분실물 결과 줄도 바로
  { const x = nx(); await fo.fill('#chatIn', '본관 ' + x.no + ' 에어컨 고장'); await fo.click('#chatSend'); for (let n = 0; n < 40 && !chat[chat.length - 1].ref_id; n++) await wait(100); await wait(1700); x.id = chat[chat.length - 1].ref_id;
    const mv = to => fm.evaluate(async ([id, to, w]) => OPS.Core.move(Object.assign({ id }, await OPS.Store.get('tasks', id)), to, w), [x.id, to, FM]); await mv('진행 중'); await wait(SEC); const a = await look(fo, x); const dn = () => fo.evaluate(() => { const b = document.querySelector('[data-chstf="done"]'); return b ? +(b.textContent.match(/\d+/) || [0])[0] : 0; }), d0 = await dn(); const s0 = a.snd, m0 = (await look(fm, x)).snd; await mv('완료 대기'); await wait(SEC); const c = await look(fo, x), d1 = await dn(), k = await look(hk, x), m = await look(fm, x);
    rec('⑥ 채팅 시설 업무: 시작 · 완료 보고가 프론트 결과 줄에 바로', /진행 중/.test(a.chat) && /완료 보고 — 프론트 확인 남음/.test(c.chat) && !/✓ 완료/.test(c.chat), [a.chat, c.chat]);
    rec('⑥-2 완료 보고: 요청한 프론트에만 풍선 · 소리', /시설 완료 보고: 본관 \d+ 에어컨 고장 → \[완료 확인\]을 눌러 주세요/.test(c.toast) && c.snd !== s0 && !/완료 보고:/.test(k.toast + m.toast) && m.snd === m0, [c.toast, s0, c.snd, k.toast, m.toast]);
    await fo.evaluate(async ([id, w]) => OPS.Core.move(Object.assign({ id }, await OPS.Store.get('tasks', id)), '완료', w), [x.id, FO]); await wait(SEC); const z = await look(fo, x); rec('⑥-3 [완료 확인] → 「✓ 완료」, 소리 더 없음 · 「오늘 완료」는 확인 뒤에만 셈', /✓ 완료/.test(z.chat) && z.snd === c.snd && d1 === d0 && await dn() === d0 + 1, [z.chat, z.snd, d0, d1, await dn()]); }
  // ⑦ 영어
  { const x = nx(); x.id = await deliv(fo, x.r, { water: 2 }); await tab(fo, 'work'); await fo.evaluate(() => OPS.I18n.set('en')); await wait(300); const v = await fo.locator(`.srow:has([data-id="${x.id}"])`).first().textContent(); rec('⑦ 영어: 상태 줄 · 단추', /Turns to Done when Housekeeping delivers/.test(v) && /I delivered it for Housekeeping/.test(v), v); }
  rec('⑧ 화면 오류 없음', ![fo, hk, fm].some(p => p.log.length), [fo.log, hk.log, fm.log]);
  await b.close(); console.log(`결과: ${R.filter(Boolean).length}/${R.length} 통과`); process.exit(R.every(Boolean) ? 0 : 1);
}
