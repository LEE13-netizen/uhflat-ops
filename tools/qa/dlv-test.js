// 결정 622 = 가 [배달만 함]: 청소로 세지 않는다 — 완료 도장 · 린넨 · 전체재실 3일 주기 · 청소 정산 · 객실 이력. 가짜 자료, 화면 없음
//   되돌아옴 막기: "배달만 한 전체재실 방을 [청소 완료]로 누르면 다음 전체재실이 3일 밀린다"(2026-12-30 현장) — 같은 방을 두 길로 넣어 내일 청소표가 갈리는지 본다
// 사용: node tools/qa/dlv-test.js <저장소 경로>
const fs = require('fs'), vm = require('vm'), path = require('path'), root = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
let now = Date.parse('2026-12-10T11:00:00+09:00'); class Dt extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return (now += 1000); } }
const ctx = { console, Date: Dt, Math, JSON, setTimeout, clearTimeout, Intl }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/store.js', 'js/core.js', 'js/svc.js', 'js/seocho-ct.js', 'js/rooms.js', 'js/clean-make-core.js', 'web/ct-make.js', 'web/hk-linen.js', 'web/room-stay.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const O = ctx.OPS, V = O.Svc, St = O.Store, mem = {}; St.useBackend(St.makeLocalBackend({ getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } }));
let fails = 0; const rec = (id, ok, n) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id}${ok || n == null ? '' : ' — ' + JSON.stringify(n)}`); };
const T = '2026-12-10', N = '2026-12-11', HK = { role: 'HK', name: '가메이드', uid: 'hk' }, FO = { role: 'FO', name: '가프론트', uid: 'fo' }, get = async r => { const d = await St.get('roomSvc', V.sid(T, r)); return d && JSON.parse(JSON.stringify(d)); };
const req = { type: 'time', from: '11:00', to: '13:00', window: '11:00~13:00', kinds: ['정비'], items: '', at: 1 }, row = (s, o) => Object.assign({ type: 'stay', kind: '전체재실', s: s || {} }, o);
(async () => {
  const S0 = { reply: req };
  rec('누를 수 있는 방: 재실청소 · 전체재실(시작 전 · 할 일)만', V.canDlv(row(S0)) && V.canDlv(row(S0, { kind: '재실청소' })) && !V.canDlv(row({ co: { at: 2 } }, { type: 'out', kind: '객실청소' })) && !V.canDlv(row(S0, { kind: '객실청소', mis: 1 })) && !V.canDlv(row(Object.assign({ start: { at: 2 } }, S0))) && !V.canDlv(row(Object.assign({ done: { at: 2 } }, S0))) && !V.canDlv(row({})));
  rec('방해 금지로 못 들어간 방도 문 앞에 드릴 수 있다', V.canDlv(row(Object.assign({ stillIn: { at: 2, why: 'dnd' } }, S0))));
  await V.dlv(T, 'main-301', null, HK); let d = await get('main-301'), x = row(Object.assign({}, d, S0));
  rec('저장: 못 들어감과 같은 칸 · 완료 · 린넨 도장 없음', d.stillIn.why === 'deliv' && !d.done && !d.start && !d.lnAdd && d.log[0].act === '배달만 함', d);
  rec('오늘 할 일에서 빠지고 "못 들어감" · "손님 아직 있음"으로 읽히지 않음', !V.hkTodo(x) && !!V.dlvOnly(x) && !V.noEnt(x) && !V.askFo(d) && V.status(x) === '배달만 함', V.status(x));
  rec('그 뒤 새 요청(OPS · 청소표 시간)이 오면 다시 할 일', V.hkTodo(row(Object.assign({}, d, { reply: Object.assign({}, req, { at: d.stillIn.at + 1 }) }))) && V.hkTodo(row(Object.assign({}, d, { reply: Object.assign({}, req, { at: 0, qAt: d.stillIn.at + 1 }) }))));
  const sm = o => O.HkLinen.snapFields(o, null).hk; rec('린넨: 기본 수량이 저절로 들어가지 않고 "안 적은 방"도 아님', sm([d]).ln.rooms === 0 && sm([d]).none === 0 && sm([d]).ln.large === 0, sm([d]));
  await V.lnAdd(T, 'main-301', d, HK, { large: 2, small: 2 }); d = await get('main-301'); { const m = sm([d]); rec('드린 린넨은 [＋ 린넨]으로만 · 청소한 방 수는 그대로 0', m.ln.large === 2 && m.rc.large === 2 && m.ln.rooms === 0, m); }
  await V.undoDlv(T, 'main-301', d, HK); d = await get('main-301'); rec('[취소] → 다시 할 일 · 이력 이름은 채팅 자동 글에 걸리지 않음', !d.stillIn && V.hkTodo(row(Object.assign({}, d, S0))) && d.log[0].act === '배달만 함 되돌림', d.log[0]);
  // 채팅 자동 글 규칙(DB 0075 · 0079)의 청소 기록 줄을 파일에서 읽어 비교
  { const re = ['0075_work_chat_auto.sql', '0079_work_chat_arrivals.sql'].flatMap(f => [...fs.readFileSync(path.join(root, 'supabase/migrations', f), 'utf8').matchAll(/\(\d+, 'roomSvc', null, '([^']+)'/g)].map(m => new RegExp(m[1]))); const hit = re.filter(r => ['배달만 함', '배달만 함 되돌림'].some(a => r.test(a))); rec(`채팅 자동 글 규칙 ${re.length}줄 어디에도 걸리지 않음(청소 완료 글이 올라가지 않음)`, re.length > 10 && !hit.length, hit.map(String)); }
  { await V.start(T, 'main-302', null, HK); let e = null; try { await V.dlv(T, 'main-302', null, HK); } catch (z) { e = z; } d = await get('main-302'); rec('그사이 다른 사람이 시작했으면 저장하지 않고 알림', !!(e && e.conflict) && !d.stillIn, String(e)); }
  // ---- 내일 청소표: 어제(=T) 전체재실이던 방 셋 — 배달만 · 청소 완료 · 아무것도 안 누름
  const snap = { kind: '전체재실', rtype: '가형', ln: null }; for (const r of ['main-401', 'main-411']) await V.dlv(T, r, null, HK); for (const r of ['main-402', 'main-412']) await V.done(T, r, null, HK, 0, 0, snap);
  const svc = [], ids = ['main-401', 'main-402', 'main-403', 'main-411', 'main-412']; for (const r of ids) { const z = await get(r); if (z) svc.push(Object.assign({ id: V.sid(T, r) }, z)); }
  const kinds = k => Object.fromEntries(ids.map(i => [i, k])), days = { [N]: { rooms: Object.fromEntries(ids.map(i => [i, { stay: '연박', clean: '재실청소', day: 4 }])) }, [T]: { cleanSheet: kinds('전체재실') }, '2026-12-09': { cleanSheet: kinds('재실청소') } };
  const prop = { buildings: [{ id: 'main', name: '본관' }], rooms: Object.fromEntries(ids.map(i => [i, { b: 'main', no: i.slice(5), type: '가형' }])) }, refs = ['main-411', 'main-412'].map(i => ({ room_id: i, full_ok: '2026-12-07' }));
  const out = O.CtMake.build(O.CtMake.inputFrom(N, days, svc, prop), refs), k = Object.fromEntries(out.rows.main.map(z => ['main-' + z.room, z.kind]));
  rec('배달만 한 전체재실 → 다음 날 다시 전체재실(마지막 전체재실을 모르는 방 · 아는 방 둘 다)', k['main-401'] === '전체재실' && k['main-411'] === '전체재실', k);
  rec('비교: [청소 완료]로 누르면 다음 날은 재실청소(3일 주기가 밀림) · 안 누른 방은 전체재실', k['main-402'] === '재실청소' && k['main-412'] === '재실청소' && k['main-403'] === '전체재실', k);
  // ---- 객실 이력 · 객실 기록
  { const z = svc[0], C = O.RoomStay.cells({ cells: [{ rid: 'main-401', date: T, doc: z, sheet: '전체재실', sd: { kinds: ['전체재실'], st: 1 }, deliv: [], others: [] }] }); rec('객실 기록: 청소 0 · 배달만 1 · "기록 없는 방" 아님 · 청소표 완료보다 OPS 기록이 먼저', C.sum.clean === 0 && C.sum.sheet === 0 && C.sum.dlv === 1 && !C.sum.none.length && C.L[0].rows.filter(r => r.k === 'dlv').length === 1 && !C.L[0].rows.some(r => r.k === 'still'), C.sum); }
  // ---- 최근 완료를 읽는 서버 묶음(0064)과 장부 채움(506)은 done만 본다
  rec('서버가 읽는 완료 목록에 없음(내일 청소표 · 밤 장부 채움)', !Object.keys(O.CtMake.inputFrom(N, days, svc, prop).svc).some(i => /401|411/.test(i)) && /jsonb_typeof\(d\.data -> 'done'\) = 'object'/.test(fs.readFileSync(path.join(root, 'supabase/migrations/0064_gsheet_make_input.sql'), 'utf8')));
  console.log(fails ? `결과: 실패 ${fails}` : '결과: 통과'); process.exit(fails ? 1 : 0); })().catch(e => { console.log('[FAIL] 중단', e); process.exit(1); });
