// 내일 청소표 만들기 OPS 화면 조립(web/ct-make.js, 결정 437 = 가) 시험 — 가짜 자료만
//   ① js/clean-make-core.js = supabase/functions/_shared/clean-make-core.js(같은 글자, 원칙 4)
//   ② 화면 조립 build()가 서버 함수 makeStep의 조립 코드(gsheet-sync/index.ts에서 그대로 떼어 돌림)와 같은 결과(Ops 판단 E)
//   ③ inputFrom = DB 규칙 0064 gsheet_make_input 모양(최근 14일 · 완료 종류만 · 정한 칸만)
//   ④ 복사 글 = 서버 writePlan 값 = 야간 검수 CT.tsv(본관 B~I · 신관 B~D / F~H, 비번 칸 없음)
// 실행: node tools/qa/ct-make-test.js <저장소 뿌리>
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
global.window = global;
require(ROOT + '/js/seocho-ct.js');
require(ROOT + '/js/clean-make-core.js');
require(ROOT + '/web/ct-make.js');
const MK = global.OPS.CleanMakeCore, CM = global.OPS.CtMake, CT = global.OPS.SeochoCT;
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };

// ①
ok(fs.readFileSync(ROOT + '/js/clean-make-core.js', 'utf8') === fs.readFileSync(ROOT + '/supabase/functions/_shared/clean-make-core.js', 'utf8'), '① js/clean-make-core.js = 서버 _shared 사본과 같은 글자');

// 가짜 자료: 내일 T = 12/23, 본관 B1 · 신관 B2
const T = '2026-12-23';
const prop = { buildings: [{ id: 'B1', name: '본관', x: 1 }, { id: 'B2', name: '신관' }], rooms: {
  'B1-1201': { b: 'B1', no: '1201', dong: 'A', type: '1C type. FLAT STUDIO+ (2인실)', extra: 'x' },
  'B1-1105': { b: 'B1', no: '1105', dong: 'A', type: '1C type. FLAT STUDIO+ (2인실)' },
  'B1-1302': { b: 'B1', no: '1302', dong: 'B', type: '1C type. FLAT STUDIO+ (2인실)' },
  'B1-903': { b: 'B1', no: '903', dong: 'B', type: '1C type. FLAT STUDIO+ (2인실)', hid: true },
  'B1-1500': { b: 'B1', no: '1500', dong: 'A', type: '1C type. FLAT STUDIO+ (2인실)' },
  'B2-201': { b: 'B2', no: '201', type: '[New Wings] Studio Double\n2인' },
  'B2-305': { b: 'B2', no: '305', type: '[New Wings] Studio Double\n2인' },
  'B2-102': { b: 'B2', no: '102', type: '[New Wings] Studio Double\n2인' } } };
const days = {
  [T]: { rooms: { 'B1-1201': { stay: '퇴실', clean: '객실청소', flags: ['a'] }, 'B1-1105': { stay: '연박', clean: '재실청소', day: 2 }, 'B1-1302': { stay: '연박', clean: '재실청소', day: 5 },
    'B1-903': { stay: '연박', clean: '전체재실', day: 3 }, 'B2-201': { stay: '연박', clean: '재실청소', day: 1 }, 'B2-305': { stay: '입실', clean: '' }, 'B2-102': { stay: '연박', clean: '전체재실', day: 4 }, 'B1-1500': { stay: '연박', clean: '재실청소', day: 3 } } },
  '2026-12-22': { cleanSheet: { 'B1-1105': '재실청소', 'B1-1302': '전체재실', 'B1-903': '재실청소', 'B2-201': '전체재실', 'B2-305': '객실청소', 'B2-102': '재실청소', 'B1-1500': '전체재실' }, cleanType: { 'B1-1105': 'C(2인실)' }, memoFlag: { 'B1-1105': 1 } },
  '2026-12-21': { cleanSheet: { 'B1-1302': '재실청소' }, cleanType: { 'B2-201': 'SD 2인' } } };
const svc = [ { id: '2026-12-22__B2-305', done: { kind: '객실청소' } }, { id: '2026-12-20__B1-903', done: { kind: '전체재실' } },
  { id: '2026-12-08__B1-1105', done: { kind: '전체재실' } },   // 15일 전 → 빠짐
  { id: '2026-12-22__B1-1302', done: {} }, { id: '2026-12-23__B1-1201', done: { kind: '객실청소' } } ];   // 종류 없음 · 그날 당일 → 빠짐
const refs = [ { room_id: 'B1-1201', c: 3, u: 12, fixed_memo: null, full_ok: null }, { room_id: 'B1-1105', c: 1, u: 11, fixed_memo: '★ 고정: 수건 2', full_ok: null },
  { room_id: 'B1-1302', c: 2, u: 13, full_ok: '2026-12-19' }, { room_id: 'B2-201', u: 2, full_ok: '2026-12-22' }, { room_id: 'B2-102', u: 1 } ];

// ③
const inp = CM.inputFrom(T, days, svc, prop);
ok(Object.keys(inp.svc).sort().join() === '2026-12-20__B1-903,2026-12-22__B2-305', '③ 완료 기록 = 최근 14일 · 완료 종류 있는 것만 · 그날 제외: ' + Object.keys(inp.svc).join());
ok(!('flags' in inp.rooms['B1-1201']) && inp.rooms['B1-1105'].day === 2 && inp.rooms['B2-305'].clean === '', '③ 방 칸 = stay · clean · day만');
ok(!('memoFlag' in inp.y) && inp.y.cleanType['B1-1105'] === 'C(2인실)' && inp.y2.cleanSheet['B1-1302'] === '재실청소', '③ 전날 · 그제 = cleanSheet · cleanType만');
ok(inp.prop.buildings.length === 2 && !('x' in inp.prop.buildings[0]) && !('extra' in inp.prop.rooms['B1-1201']) && inp.prop.rooms['B1-903'].hid === true, '③ 객실 정보 = b · no · dong · type · hid만');

// ② 서버 makeStep 조립 코드를 그대로 떼어 돌린다(TS 타입 표기만 지움)
const src = fs.readFileSync(ROOT + '/supabase/functions/gsheet-sync/index.ts', 'utf8');
const a = src.indexOf('const P = JSON.parse(JSON.stringify(inp.prop'), z = src.indexOf('const rows = MK.rowsOf(');
ok(a > 0 && z > a, '② makeStep 조립 부분을 찾음');
let body = src.slice(a, src.indexOf('\n', z)).replace(/:\s*Record<string,\s*(?:string|number)>/g, '').replace(/\((\w+):\s*any\)/g, '($1)').replace(/\(\[(\w+),\s*(\w+)\]:\s*any\)/g, '([$1, $2])').replace(/\((\w+):\s*string,\s*(\w+):\s*string\)/g, '($1, $2)');
const srv = new Function('inp', 'refs', 'MK', 'mk', 'const rooms = inp.rooms || {}, real = false, b = {}, from = "", yFromIs = () => false;\n' + body + '\nreturn { rows, cf, af, rr };');
const S = srv(inp, refs, MK, { date: T }), C = CM.build(inp, refs);
ok(JSON.stringify(S.rows) === JSON.stringify(C.rows), '② 화면 build() 줄 = 서버 makeStep 줄(본관 ' + C.rows.main.map(x => x.room + x.kind[0]).join(' ') + ' / 신관 ' + C.rows.annex.map(x => x.room + x.kind[0]).join(' ') + ')');
ok(S.cf.carried.join() === C.carried.join() && S.af.anchored.join() === C.anchored.join() && S.af.changed.join() === C.cycled.join() && S.rr.ready.join() === C.ready.join(),
  `② 넘김 ${C.carried.length} · 기준 다시 ${C.anchored.length} · 주기 바뀜 ${C.cycled.length} · 준비완료 ${C.ready.length} 같음`);
ok(C.carried.join() === 'B1-1500' && C.rows.main.find(x => x.room === '1500').kind === '전체재실', '② 어제 전체재실 · 완료 기록 없음 → 넘김(결정 177)');
ok(C.rows.main.some(x => x.room === '903'), '② 예약표 숨긴 행도 청소할 방이면 줄(결정 176)');
ok(C.rows.annex.some(x => x.room === '305' && x.kind === '준비완료'), '② 입실만 · 어제 객실청소 마친 방 = 준비완료(결정 198)');
ok(C.rows.main.find(x => x.room === '1105').memo === '★ 고정: 수건 2', '② 고정 메모(clean_room_ref)는 메모 칸에');

// ④
const plan = MK.writePlan(C.rows), tab = v => v.map(r => r.map(c => (/[\t\n"]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : String(c))).join('\t')).join('\n');
ok(CM.copyText(C.rows, 'main') === tab(plan[0].values), '④ 본관 복사 글 = 서버 writePlan B~I 값(글자까지)');
ok(CM.copyText(C.rows, 'annex', 1) === tab(plan[1].values) && CM.copyText(C.rows, 'annex', 2) === tab(plan[2].values), '④ 신관 B~D · F~H = writePlan 두 덩어리');
ok(CM.copyText(C.rows, 'main').split('\n')[0].split('\t').length === 8 && CM.copyText(C.rows, 'annex', 1).split('\n')[0].split('\t').length === 3 && CM.copyText(C.rows, 'annex', 2).split('\n')[0].split('\t').length === 3, '④ 칸 수 본관 8 · 신관 3 + 3(E 비번 칸 없음)');
ok(!/010|비번/.test(CM.copyText(C.rows, 'main') + CM.copyText(C.rows, 'annex', 2)), '④ 복사 글에 연락처 · 비번 없음');
// 2026-12-22 결정 448(Ops 조건): 신관 B~E = B~D 글자 그대로 + E(그 호수 OPS 비번, 없으면 빈칸) — 줄 순서가 바뀌어도 비번이 같은 호수 줄에
{ const A = C.rows.annex || [], pw = {}; if (A[0]) pw[A[0].id] = '0000#';
  const e = CM.copyTextPw(C.rows, pw).split('\n'), d = CM.copyText(C.rows, 'annex', 1).split('\n');
  ok(A.length > 0 && e.length === d.length && e.every((l, i) => l === d[i] + '\t' + (i === 0 ? '0000#' : '')), '④ 신관 B~E = B~D + 같은 호수 비번(없으면 빈칸) · 4칸'); }

// ⑨ 노쇼(대표 지시 642): 줄은 그대로 두고 완료 칸에 「노쇼」 — 화면 = 서버, 앞 손님 정비 기록이 없으면 적지 않고 ※확인
{ const Y = '2026-12-22', Z = '2026-12-21', rm = (stay, clean) => ({ stay, clean: clean || '' }), N = { at: 1, by: '시험' };
  const d9 = { [T]: { rooms: { 'B1-1201': rm('퇴실', '객실청소'), 'B1-1105': rm('퇴실·입실', '객실청소'), 'B1-1302': rm('연박', '재실청소'), 'B2-201': rm('퇴실', '객실청소'), 'B2-102': rm('퇴실', '객실청소'), 'B2-305': rm('입실'), 'B1-1500': rm('퇴실', '객실청소') } },
    [Y]: { rooms: { 'B1-1201': rm('입실'), 'B1-1105': rm('퇴실·입실', '객실청소'), 'B1-1302': rm('연박', '재실청소'), 'B2-201': rm('입실'), 'B2-102': rm('퇴실·입실', '객실청소'), 'B2-305': rm('퇴실', '객실청소'), 'B1-1500': rm('입실') }, cleanSheet: { 'B2-305': '객실청소' }, noshow: { 'B2-305': 1 } },
    [Z]: { rooms: { 'B1-1302': rm('입실'), 'B2-305': rm('입실') } } };
  const s9 = [{ id: Y + '__B1-1201', ns: N }, { id: Y + '__B1-1105', ns: N, done: { kind: '객실청소' } }, { id: Z + '__B1-1302', ns: N }, { id: Y + '__B2-201', ns: N, ci: N }, { id: Y + '__B2-102', ns: N }, { id: Z + '__B2-305', ns: N }];
  const i9 = CM.inputFrom(T, d9, s9, prop), r9 = CM.build(i9, []), v9 = srv(i9, [], MK, { date: T }), mark = b => r9.rows[b].filter(x => x.ns).map(x => x.room).sort().join();
  ok(mark('main') === '1105,1201,1302' && mark('annex') === '', '⑨ 1박 · 당일 입실 · 2박째 노쇼 = 「노쇼」, 늦게 온 손님(201) · 보통 퇴실(1500)은 아님: ' + mark('main') + ' / ' + mark('annex'));
  ok(r9.nsAsk.join() === 'B2-102' && r9.rows.annex.some(x => x.room === '102'), '⑨ 앞 손님 정비 기록이 없는 102는 적지 않고 물음(줄은 그대로)');
  ok(JSON.stringify(v9.rows) === JSON.stringify(r9.rows) && JSON.stringify(MK.nsMarks(r9.rows)) === '{"main":' + JSON.stringify(r9.rows.main.filter(x => x.ns).map(x => x.room)) + ',"annex":[]}', '⑨ 화면 줄 = 서버 줄(노쇼 표시까지)');
  ok(r9.rows.annex.find(x => x.room === '305').kind === '준비완료', '⑨ 어제 노쇼로 청소하지 않은 방에 오늘 입실 = 준비완료(그대로 깨끗함)');
  const L9 = CM.copyText(r9.rows, 'main').split('\n').map(l => l.split('\t')); ok(L9.every(l => l.length === 9) && L9.filter(l => l[8] === '노쇼').map(l => l[4]).sort().join() === '1105,1201,1302' && CM.lastCol(r9.rows, 'main') === 'J' && CM.lastCol(r9.rows, 'annex') === 'H' && CM.copyText(r9.rows, 'annex', 2).split('\n')[0].split('\t').length === 3, '⑨ 본관 복사 글은 완료 칸(J)까지, 노쇼가 없는 신관은 예전 칸 수 그대로');
  const k9 = CM.checks(r9, i9, { nowMs: Date.parse(Y + 'T23:30:00+09:00'), resv: { last_ok_at: Y + 'T14:28:00Z' }, ySheetN: 6 }).checks.find(x => x.k === 'ns'); ok(k9 && k9.rooms.join() === '102', '⑨ ※확인에 102호');
  const on = CM.build(i9, [], undefined); ok(JSON.stringify(on.rows) === JSON.stringify(r9.rows), '⑨ 두 번 계산해도 같음'); }

// ⑥ ※확인(결정 439 = 가 — OPS 자료로 만들 수 있는 것만)
{
  const now = Date.parse('2026-12-22T23:30:00+09:00');
  const memoRefs = refs.concat([{ room_id: 'B1-1201', fixed_memo: '★ 고정: 물 2' }, { room_id: 'B2-305', fixed_memo: '★ 매일 오후' }, { room_id: 'B2-999', fixed_memo: '★ 없는 방' }]);
  prop.rooms['B2-999'] = { b: 'B2', no: '999' };
  const inp6 = CM.inputFrom(T, days, svc, prop), R6 = CM.build(inp6, memoRefs.filter(r => r.room_id !== 'B1-1201' || r.fixed_memo));
  let K = CM.checks(R6, inp6, { nowMs: now, resv: { last_ok_at: new Date(now - 5 * 60e3).toISOString(), fail_streak: 0 }, ySheetN: 6 });
  const k = K.checks.map(x => x.k).join();
  ok(!/resv|ysheet/.test(k), '⑥ 예약표 5분 전 성공 · 어제 청소표 있음 → 그 ※확인 없음: ' + k);
  ok(K.checks.some(x => x.k === 'memo-out' && x.rooms.includes('1201') && x.rooms.includes('305')), '⑥ 고정 메모 방이 내일 객실청소 · 준비완료(손님 바뀜) → ※확인');
  ok(K.checks.some(x => x.k === 'memo-lost' && x.rooms.join() === '999'), '⑥ 고정 메모가 있는데 내일 줄이 없는 방 → 직접 옮기기 ※확인');
  ok(K.info.some(x => x.k === 'carry' && x.rooms.includes('1500')), '⑥ 넘긴 전체재실은 참고(※확인 아님)');
  { // 이틀 넘게 비어 있다가 입실인 방(475 · Ops 11기): 표에 넣지 않고 ※확인에 호수만. 어제 표에 있던 방 · 숨긴 방 · 어제 표가 없을 때는 안 나옴
    const pI = { buildings: [{ id: 'B1', name: '본관' }], rooms: { 'B1-901': { b: 'B1', no: '901' }, 'B1-902': { b: 'B1', no: '902' }, 'B1-903': { b: 'B1', no: '903', hid: true } } };
    const iI = { date: '2026-12-24', rooms: { 'B1-901': { stay: '입실', clean: '' }, 'B1-902': { stay: '입실', clean: '' }, 'B1-903': { stay: '입실', clean: '' } }, y: { cleanSheet: { 'B1-902': '객실청소' } }, y2: {}, svc: {}, prop: pI };
    const rI = CM.build(iI, []), cI = n => CM.checks(rI, iI, { nowMs: now, resv: { last_ok_at: new Date(now).toISOString() }, ySheetN: n }).checks.find(x => x.k === 'idle');
    ok(rI.rows.main.map(x => x.room + x.kind).join() === '902준비완료' && cI(1) && cI(1).rooms.join() === '901' && !cI(0), '⑥ 이틀 넘게 빈 방이 입실 → 표에 없음 · ※확인에 901호만(902 = 준비완료, 903 = 숨긴 방 제외)');
  }
  K = CM.checks(R6, inp6, { nowMs: now, resv: { last_ok_at: new Date(now - 40 * 60e3).toISOString() }, ySheetN: 0 });
  ok(K.checks.some(x => x.k === 'resv') && K.checks.some(x => x.k === 'ysheet'), '⑥ 예약표 40분 전 · 어제 청소표 없음 → ※확인 2건');
  ok(CM.checks(R6, inp6, { nowMs: now, resv: { last_ok_at: new Date(now).toISOString(), hold_at: 'x' }, ySheetN: 1 }).checks.some(x => x.k === 'resv' && /멈춘/.test(x.t)), '⑥ 예약표 보류(92) → ※확인');
  delete prop.rooms['B2-999'];
}

// ⑤ 야간 검수(na/index.html 안 CT — 직원이 지금 쓰는 계산)와 줄 단위 대조. 결정 438 = 가: 다른 것은 본관 줄 순서(188)뿐이어야 함
{
  const html = fs.readFileSync(ROOT + '/na/index.html', 'utf8'), i0 = html.indexOf('\nconst CT = function() {'), i1 = html.indexOf('\n}();', i0);
  ok(i0 > 0 && i1 > i0, '⑤ na/ 안 CT 엔진을 찾음');
  const NA = new Function(html.slice(i0, i1 + 5) + '\nreturn CT;')();
  const T5 = '2026-12-10', cell = (s, e, x) => Object.assign({ s, e }, x || {}), room = (dong, cells) => ({ dong, label: 'x', cells: cells.reduce((o, c, i) => (o['c' + i] = c, o), {}) });
  const stays = {
    main: { rooms: { '1201': room('A', [cell('2026-12-08', '2026-12-09')]), '1105': room('A', [cell('2026-12-09', '2026-12-12')]), '1302': room('B', [cell('2026-12-08', '2026-12-12')]),
      '903': room('B', [cell('2026-12-09', '2026-12-11')]), '1404': room('A', [cell('2026-12-07', '2026-12-09'), cell('2026-12-10', '2026-12-11', { ch: 'b' })]),
      '1500': room('A', [cell('2026-12-11', '2026-12-12')]), '1601': room('B', [cell('2026-12-05', '2026-12-14')]), '701': room('A', [cell('2026-12-06', '2026-12-10')]) } },
    annex: { rooms: { '201': room('', [cell('2026-12-09', '2026-12-12')]), '305': room('', [cell('2026-12-05', '2026-12-09')]), '102': room('', [cell('2026-12-08', '2026-12-13')]), '410': room('', [cell('2026-12-04', '2026-12-15')]) } } };
  const master = { main: {}, annex: {} }, lab = { main: '디럭스', annex: '원룸' };
  ['main', 'annex'].forEach(b => Object.keys(stays[b].rooms).forEach((no, k) => { master[b][no] = { dong: stays[b].rooms[no].dong, label: lab[b], c: b === 'main' ? k + 1 : undefined, u: 20 - k }; }));
  const g = NA.generate(stays, T5, {}, master, {});
  const bid = { main: 'B1', annex: 'B2' }, prop5 = { buildings: [{ id: 'B1', name: '본관' }, { id: 'B2', name: '신관' }], rooms: {} }, rooms5 = {}, refs5 = [];
  ['main', 'annex'].forEach(b => { Object.keys(stays[b].rooms).forEach(no => { const id = bid[b] + '-' + no, m = master[b][no]; prop5.rooms[id] = { b: bid[b], no, dong: m.dong, type: m.label }; refs5.push({ room_id: id, c: m.c == null ? null : m.c, u: m.u }); });
    g[b].forEach(r => { rooms5[bid[b] + '-' + r.room] = { stay: r.state, clean: r.kind }; }); });
  const R5 = CM.build({ date: T5, rooms: rooms5, y: {}, y2: {}, svc: {}, prop: prop5 }, refs5);
  const K188 = { '객실청소': 0, '재실청소': 1, '전체재실': 2 }, gMain = g.main.map((x, i) => [x, i]).sort((a, b) => K188[a[0].kind] - K188[b[0].kind] || a[1] - b[1]).map(a => a[0]);
  ok(g.main.length + g.annex.length >= 9, `⑤ 가짜 예약표: na/ 줄 본관 ${g.main.length} · 신관 ${g.annex.length}`);
  ok(CM.copyText(R5.rows, 'annex', 1) === NA.tsv(g.annex, 'annex', 1, {}) && CM.copyText(R5.rows, 'annex', 2) === NA.tsv(g.annex, 'annex', 2, {}), '⑤ 신관 B~D · F~H 복사 글 = na/ 복사 글(줄 · 글자까지)');
  ok(CM.copyText(R5.rows, 'main') === NA.tsv(gMain, 'main', 0, {}), '⑤ 본관 B~I 복사 글 = na/ 복사 글을 결정 188 순서(객실 → 재실 → 전체)로만 다시 세운 것');
  const kOf = L => L.map(x => x.room + ':' + x.kind).sort().join();
  ok(kOf(R5.rows.main) === kOf(g.main) && kOf(R5.rows.annex) === kOf(g.annex), '⑤ 방마다 청소 종류 = na/와 같음(빠진 방 · 더한 방 0)');
}

// ⑧ (2026-12-23 Ops 긴급 ②) 어제 청소표 붙여 넣기 — 가짜 값만
{
  const T8 = CM.parseTsv('a\t"줄1\n줄2 ""따옴"""\tc\n\t\t\n"x\ty"\tz');
  ok(T8.length === 3 && T8[0][1] === '줄1\n줄2 "따옴"' && T8[0].length === 3 && T8[1].length === 3 && T8[2][0] === 'x\ty', '⑧ 시트 복사 글 읽기: 큰따옴표로 묶인 여러 줄 · "" · 칸 안 탭');
  ok(['★고정메모★ a', '★고정 메모★ a', '★고정★ a', '*청소고정 a'].every(m => CM.fixedOf('그날 요청\n' + m + '\n둘째 줄') === m + '\n둘째 줄') && CM.fixedOf('그날 요청만') === '', '⑧ 고정 메모 표기 4가지(★고정메모★ · ★고정 메모★ · ★고정★ · *청소고정) = 표시 줄부터 아래 · 그날 요청 줄 빠짐');
  // 신관 137줄: 어제 줄 순서를 섞어도 비번이 같은 호수에
  const rooms = {}, prop = { rooms: {} }, pw = {}, nos = [];
  for (let f = 2; f <= 18 && nos.length < 137; f++) for (let r = 1; r <= 24 && nos.length < 137; r++) { const no = String(f * 100 + r), id = 'annex-' + no; nos.push(no); prop.rooms[id] = { b: 'annex', no }; pw[no] = String(1000 + nos.length) + (nos.length % 3 ? '' : '#'); rooms[id] = { stay: '연박', clean: '재실청소', day: 2 }; }
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const yOrder = nos.slice().sort(() => rnd() - .5);
  const sheet = yOrder.map(no => ['', '', no + (rnd() < .2 ? '호' : ''), pw[no], '전체', '재실청소', rnd() < .1 ? '"★고정메모★ 가짜\n수건 2"' : '요청 ' + no].join('\t')).join('\n');
  const rd = CM.readSheet(sheet, 'annex', prop);
  ok(rd.n === 137 && Object.keys(rd.pw).length === 137 && !rd.unknown.length && !rd.dup.length, `⑧ 신관 137줄 읽음 · 비번 ${Object.keys(rd.pw).length}/137 · 못 맞춘 호수 ${rd.unknown.length}`);
  const prop8 = { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: {} };
  Object.entries(prop.rooms).forEach(([id, r]) => { prop8.rooms[id] = { b: 'annex', no: r.no, dong: '', type: '' }; });
  const R8 = CM.build({ date: '2026-12-03', rooms, y: { cleanSheet: {}, cleanType: {} }, y2: { cleanSheet: {}, cleanType: {} }, svc: {}, prop: prop8 }, [], rd.memos);
  const same = R8.rows.annex.map(x => x.room).join() === yOrder.join();
  const L8 = CM.copyTextPw(R8.rows, rd.pw).split('\n');
  ok(!same && L8.length === 137 && L8.every(l => { const c = l.split('\t'); return c.length === 4 && pw[c[2]] === c[3]; }), '⑧ 줄 순서가 어제와 다른 137줄 — E 비번이 모든 줄에서 같은 호수(D) 값');
  const fxN = Object.keys(rd.memos).length, fxIn = R8.rows.annex.filter(x => /★고정메모★ 가짜/.test(x.memo)).length;
  ok(fxN > 0 && fxIn === fxN && R8.rows.annex.every(x => !/요청 \d/.test(x.memo)), `⑧ ★고정 메모 ${fxN}실 = 같은 호수 메모 칸 · 그날 요청 글은 안 들어감`);
  const rdM = CM.readSheet('\t\t\t\t9999\t\t\t\n\t\t\t\t0\t\t\t', 'main', { rooms: { 'main-1001': { b: 'main', no: '1001' } } });
  ok(rdM.n === 0 && rdM.unknown.join() === '9999', '⑧ OPS에 없는 호수 = 못 맞춘 호수로 알림(화면이 그 동 복사를 막음)');
  const rdA = CM.readSheet(sheet, 'main', prop);
  ok(rdA.n === 0, '⑧ 신관 표를 본관으로 읽음 = 0줄(화면은 안 붙인 것과 같게 막음)');
  const ys = {}; R8.rows.annex.forEach((x, i) => { ys[x.id] = i < 120 ? '재실청소' : '전체재실'; });
  const m8 = CM.sheetMatch(rd, ys);
  ok(m8 && m8.n === 137 && m8.same === 120 && Math.abs(m8.rate - 120 / 137) < 1e-9 && CM.sheetMatch(rd, {}) === null, '⑧ 어제 청소표 대조 = 청소 칸 같은 비율(자료 없으면 null → 경고만)');
  const rd0 = CM.readSheet('\t\t1001\t0123\t\t재실청소\t', 'annex', { rooms: { 'annex-1001': { b: 'annex', no: '1001' } } });
  ok(rd0.pw0.join() === '1001' && rd0.pw['annex-1001'] === '0123', '⑧ 0으로 시작하는 비번 = 호수만 따로(값은 그대로 같은 호수)');
}

// ⑨ (2026-12-23 Ops 긴급 2) 끝에서 끝으로: 어제 시트(실제 1222 · 1223 칸, 가짜 값) → 화면 안내대로 새 시트 → 연동 읽기 함수(SeochoCT learnFromCleanSheet)로 다시 읽기
//   담당 0 · 완료 0 · 날짜 칸 = 내일 · 연락처가 맞는 호수 · 신관 E 비번이 같은 호수 · ★고정 메모 그대로 · 어제가 오늘보다 줄이 많아도 남는 줄 없음
{
  { const X = require(ROOT + '/web/vendor/xlsx-0.20.3.full.min.js'); if (X && X.utils && !(global.XLSX && global.XLSX.utils)) global.XLSX = X; }
  const SC = typeof CT === 'function' ? CT() : CT, T9 = '2026-12-24', Y9 = '2026-12-23', ser = iso => (Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;
  const HDR = { main: ['당일', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '메모', '완료', '담당', '확인', '연락처', '연락수단', '발송확인'],
    annex: ['당일', 'UH기준', '호수', '비번', '객실구분', '청소', '메모', '완료', '담당', '확인', '연락처', '연락수단', '발송확인'] };
  const prop9 = { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: {} }, rooms9 = {}, gc9 = [], pw9 = {}, fx9 = {};
  // 실제 12행 글자(당일 · 메모 · 완료 · 담당 · 확인은 빈칸)
  const REAL = { main: ['', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'], annex: ['', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'] };
  const nosM = [], nosA = [];
  for (let i = 0; i < 40; i++) { const no = String(300 + i * 37 % 1400 + 100 * (i % 5)); if (nosM.includes(no)) continue; nosM.push(no); }
  for (let f = 2; f <= 7; f++) for (let r = 1; r <= 6; r++) nosA.push(String(f * 100 + r));
  [['main', nosM], ['annex', nosA]].forEach(([b, L]) => L.forEach((no, i) => {
    const id = b + '-' + no; prop9.rooms[id] = { b, no, dong: b === 'main' ? (i % 2 ? 'A' : 'B') : '', type: '' };
    if (i === 3 || i === 7) { if (b === 'annex') pw9[id] = '9' + i + '00'; return; }   // 어제만 있던 방(오늘 줄 없음) = 오늘이 더 짧음
    const k = i % 4 === 0 ? '객실청소' : i % 4 === 1 ? '전체재실' : '재실청소';
    rooms9[id] = k === '객실청소' ? { stay: '퇴실', clean: '객실청소' } : { stay: '연박', clean: k, day: 1 + i % 3 };
    if (k !== '객실청소' && i % 3) gc9.push({ room: id, ci: MK.addDays(T9, -(1 + i % 3)), phone1: '0100000' + String(1000 + i).slice(-4) + (b === 'main' ? '' : ''), msgId: '', msgKind: '' });
    if (b === 'annex') pw9[id] = (i % 7 === 0 ? '0' : '') + String(4000 + i * 13);
    if (i % 9 === 2) fx9[id] = '★고정메모★ 가짜 ' + no + '\n수건 ' + (i % 3 + 1);
  }));
  // 어제 시트: 2행 C2 = 어제 날짜, 12행 머리글, 13행부터 어제 줄(줄 순서 다름 · 완료 · 담당 · 연락처 값 있음), 신관 · 본관 끝에 호수 칸이 " "인 빈 줄 6개
  const ySheet = b => { const g = []; for (let r = 0; r < 12; r++) g.push([]); g[1][2] = ser(Y9); g[10] = ['', '가짜 안내 글']; g[11] = [''].concat(REAL[b]);
    const L = (b === 'main' ? nosM : nosA).slice().reverse();
    L.forEach((no, i) => { const id = b + '-' + no, row = [''].concat(HDR[b].map(() => '')), H = h => HDR[b].indexOf(h) + 1;
      row[H('호수')] = no; row[H('청소')] = i % 2 ? '재실청소' : '객실청소'; row[H('메모')] = (fx9[id] ? '그날 요청 ' + no + '\n' + fx9[id] : '요청 ' + no);
      row[H('완료')] = '완료'; row[H('담당')] = '가짜직원' + (i % 4); row[H('확인')] = 'v'; row[H('연락처')] = '010-9999-' + String(1000 + i); row[H('연락수단')] = '카톡'; row[H('발송확인')] = '발송완료';
      if (b === 'annex') row[H('비번')] = pw9[id]; g.push(row); });
    for (let i = 0; i < 6; i++) g.push([''].concat(HDR[b].map(h => h === '호수' ? ' ' : h === '담당' ? '가짜남음' : '')));   // 끝에 호수 칸이 " "인 줄
    return g; };
  const tsvOf = g => g.map(r => r.map(v => { const t = v == null ? '' : String(v); return /[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join('\t')).join('\n');
  const Y = { main: ySheet('main'), annex: ySheet('annex') };
  const pasted = b => tsvOf(Y[b].slice(11).map(r => r.slice(1, HDR[b].length + 1)));   // 화면 안내: 12행(머리글)부터 B~O · B~N
  const PS = { main: CM.readSheet(pasted('main'), 'main', prop9), annex: CM.readSheet(pasted('annex'), 'annex', prop9) };
  const CC = { main: CM.sheetCols('main'), annex: CM.sheetCols('annex') };
  ok(PS.main.hdr && PS.annex.hdr && !PS.main.colErr && !PS.annex.colErr && [CC.main.contact, CC.main.end, CC.main.done, CC.main.who, CC.annex.contact, CC.annex.end, CC.annex.done, CC.annex.who].join('') === 'MOJKLNIJ', `⑨ 실제 12행 글자(메모 · 완료 · 담당 · 확인 빈칸)로 통과 — 본관 연락처 M · 지우기 B~O / 신관 L · B~N ${PS.main.colErr}${PS.annex.colErr}`);
  { const n = b => Object.keys(PS[b].done).length, ro = CM.readSheet(pasted('main').split('\n').slice(1).join('\n'), 'main', prop9);   // 이 가짜 표는 모든 줄이 완료
    ok(n('main') > 0 && n('main') === PS.main.n && n('annex') === PS.annex.n && ro.n > 0 && !Object.keys(ro.done).length, `⑨ A12 붙인 표의 완료 칸을 방마다 읽음(본관 ${n('main')} · 신관 ${n('annex')}) · 머리글 없이 붙이면 안 읽음`); }
  ok(PS.main.last === 12 + nosM.length + 6 && PS.annex.last === 12 + nosA.length + 6, `⑨ 어제 끝 줄 = 본관 ${PS.main.last}행 · 신관 ${PS.annex.last}행(빈 호수 줄 포함)`);
  ok(PS.main.n === nosM.length && PS.annex.n === nosA.length && Object.keys(PS.annex.pw).length === nosA.length, `⑨ 머리글 줄은 방으로 안 셈 — 본관 ${PS.main.n} · 신관 ${PS.annex.n}줄`);
  const inp9 = { date: T9, rooms: rooms9, y: { cleanSheet: {}, cleanType: {} }, y2: { cleanSheet: {}, cleanType: {} }, svc: {}, prop: prop9 };
  const R9 = CM.build(inp9, [], Object.assign({}, PS.main.memos, PS.annex.memos));
  // 안내대로: 새 파일(어제 복사) → C2 = 내일 → 13행부터 어제 끝 줄까지 B~끝 한 번에 지움 → B13 · 연락처 칸 · (신관) B13 B~E · F13 F~H
  const col = L => L.charCodeAt(0) - 65, put = (g, r0, c0, text) => CM.parseTsv(text).forEach((r, i) => r.forEach((v, j) => { (g[r0 + i] = g[r0 + i] || [])[c0 + j] = v; }));
  const make = (b, cCol) => { const g = Y[b].map(r => r.slice()), co = CC[b]; g[1][2] = ser(T9);
    for (let r = 12; r < PS[b].last; r++) for (let c = 1; c <= col(co.end); c++) if (g[r]) g[r][c] = '';
    if (b === 'main') put(g, 12, 1, CM.copyText(R9.rows, 'main', 0)); else { put(g, 12, 1, CM.copyTextPw(R9.rows, pw9)); put(g, 12, 5, CM.copyText(R9.rows, 'annex', 2)); }
    put(g, 12, col(cCol || co.contact), CM.contactCopy(CM.contactRows(R9.rows[b], b, inp9, gc9, {}), b).text); return g; };
  const wbOf = (gm, ga) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(gm), '청소표(본관)'); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ga), '청소표(신관)'); return wb; };
  const G9 = { main: make('main'), annex: make('annex') }, lr = SC.learnFromCleanSheet(wbOf(G9.main, G9.annex));
  ok(lr.date.main === T9 && lr.date.annex === T9, `⑨ 다시 읽은 날짜 칸 = 내일(본관 ${lr.date.main} · 신관 ${lr.date.annex})`);
  ok(!Object.keys(lr.assign.main).length && !Object.keys(lr.assign.annex).length, `⑨ 담당 0(어제 담당이 남지 않음) — 본관 ${Object.keys(lr.assign.main).length} · 신관 ${Object.keys(lr.assign.annex).length}`);
  ok(!Object.keys(lr.done.main.ok).length && !Object.keys(lr.done.annex.ok).length && !Object.keys(lr.done.main.full).length, '⑨ 완료 0(어제 "완료"가 남지 않음 — 전체재실 주기 안 틀림)');
  ['main', 'annex'].forEach(b => {
    const cr = CM.contactRows(R9.rows[b], b, inp9, gc9, {}), want = {}; R9.rows[b].forEach((x, i) => { if (cr[i].id) want[x.room] = cr[i].id; });
    const got = lr.contact[b], bad = R9.rows[b].filter(x => ((got[x.room] || {}).id || '') !== (want[x.room] || ''));
    ok(Object.keys(want).length > 3 && !bad.length && Object.values(got).every(c => !/9999/.test(c.id)), `⑨ ${b === 'main' ? '본관' : '신관'} 연락처 = 그 호수 손님 것(${Object.keys(want).length}실) · 어제 손님 연락처 0 · 어긋남 ${bad.length}`);
    ok(lr.order[b].join() === R9.rows[b].map(x => x.room).join() && R9.rows[b].every(x => lr.kinds[b][x.room] === x.kind), `⑨ ${b === 'main' ? '본관' : '신관'} 줄 = 오늘 계산 그대로(${lr.order[b].length}줄, 어제 줄 안 남음)`);
    ok(Object.keys(fx9).filter(id => id.startsWith(b + '-')).every(id => lr.memos[b][prop9.rooms[id].no] === fx9[id]), `⑨ ${b === 'main' ? '본관' : '신관'} ★고정 메모 그대로(같은 호수)`);
    ok(R9.rows[b].length < PS[b].n && G9[b].slice(12 + R9.rows[b].length).every(r => r.every(v => !String(v == null ? '' : v).trim())), `⑨ ${b === 'main' ? '본관' : '신관'} 오늘(${R9.rows[b].length}줄)이 어제(${PS[b].n}줄)보다 짧아도 아래 남는 값 0`);
  });
  const pwBad = G9.annex.slice(12).filter(r => r && /^\d{3,4}$/.test(String(r[3] || ''))).filter(r => pw9['annex-' + r[3]] !== r[4]);
  ok(!pwBad.length && G9.annex.slice(12).some(r => r && /^0/.test(r[4] || '')), `⑨ 신관 E 비번 = 같은 호수(D) 값 · 0으로 시작하는 비번 그대로 — 어긋남 ${pwBad.length}`);
  // 예전 안내(연락처 P · O, 담당 · 완료 안 지움)였다면 이 시험이 잡는지
  const old = b => { const g = Y[b].map(r => r.slice()); g[1][2] = ser(T9); const e = b === 'main' ? 8 : 7; for (let r = 12; r < g.length; r++) for (let c = 1; c <= e; c++) if (g[r]) g[r][c] = '';
    if (b === 'main') put(g, 12, 1, CM.copyText(R9.rows, 'main', 0)); else { put(g, 12, 1, CM.copyTextPw(R9.rows, pw9)); put(g, 12, 5, CM.copyText(R9.rows, 'annex', 2)); }
    put(g, 12, col(b === 'main' ? 'P' : 'O'), CM.contactCopy(CM.contactRows(R9.rows[b], b, inp9, gc9, {}), b).text); return g; };
  const lo = SC.learnFromCleanSheet(wbOf(old('main'), old('annex')));
  ok(Object.keys(lo.assign.main).length > 0 && Object.values(lo.contact.main).some(c => /9999/.test(c.id)), '⑨ (시험이 잡는지) 예전 안내대로면 어제 담당 · 어제 손님 연락처가 남음 = 이 시험이 실패로 잡음');
  // 머리글 확인: B가 아니라 A부터 복사 · 연락처 칸 없음 · 머리글 없이 13행부터
  const shift = CM.readSheet(tsvOf(Y.main.slice(11).map(r => r.slice(0, 15))), 'main', prop9);
  const noCt = CM.readSheet(tsvOf(Y.main.slice(11).map(r => r.slice(1, 9))), 'main', prop9);
  const noH = CM.readSheet(tsvOf(Y.main.slice(12).map(r => r.slice(1, 9))), 'main', prop9);
  ok(shift.colErr && shift.n === 0 && /B열부터/.test(shift.colErr) && noCt.colErr && /연락처/.test(noCt.colErr) && noCt.n === 0, '⑨ 머리글이 다르면 막음(A열부터 복사 · 연락처 칸 없이 B~I만)');
  ok(!noH.hdr && !noH.colErr && noH.n === nosM.length, '⑨ 머리글 없이 13행부터 = 읽되 hdr 없음(화면 경고)');
  // 간격 · 글자 자리: 메모와 연락처 사이에 칸이 하나 더 / 빈칸이어야 할 머리글이 다른 자리에 / 제자리에 있으면 통과
  const hd = (b, f) => { const h = REAL[b].slice(); f(h); return CM.readSheet(h.join('\t') + '\n' + pasted(b).split('\n').slice(1).join('\n'), b, prop9); };
  const g1 = hd('main', h => h.splice(8, 0, '')), g2 = hd('annex', h => { h[7] = '담당'; }), g3 = hd('annex', h => { h[6] = '메모'; h[8] = '담당'; }), g4 = hd('annex', h => { h[3] = ''; });
  ok(/네 칸/.test(g1.colErr) && g1.n === 0 && /담당 I열 → J열/.test(g2.colErr) && !g3.colErr && g3.n === nosA.length && /비번 없음/.test(g4.colErr), `⑨ 청소~연락처 간격이 다르면 막음 · 글자가 다른 자리면 막음 · 제자리면 통과 · 비번 글자 없으면 막음`);
}

// ⑦ 연락처 · 연락수단 · 발송확인 · 색(결정 445 · 446 · 447 = 가) — na/index.html 안 contactFor · copyContactHtml · copyKindHtml을 그대로 떼어 돌려 비교(가짜 연락처만)
(async () => {
  const html = fs.readFileSync(ROOT + '/na/index.html', 'utf8'), L = html.split('\n');
  const at = re => L.findIndex(l => re.test(l));
  const a1 = at(/^const MSG_STD_CT = \{/), a2 = at(/^function contactPlan\(/), b1 = at(/^const KIND_BG = \{/), b2 = at(/^function kindRows\(/), c1 = at(/^function copyKindHtml\(/);
  const c2 = L.findIndex((l, i) => i > c1 && /^function /.test(l));
  ok(a1 > 0 && a2 > a1 && b1 > a2 && b2 > b1 && c1 > b2 && c2 > c1, '⑦ na/ 연락처 · 색 함수를 찾음');
  const src = [L.slice(a1, a2), L.slice(b1, b2), L.slice(c1, c2)].map(x => x.join('\n')).join('\n');
  const T7 = '2026-12-23', Y7 = '2026-12-22', cap = [];
  class ClipboardItem { constructor(o) { this.o = o; } }
  const nav = { clipboard: { write: items => { cap.push(items[0].o['text/html']); return Promise.resolve(); } } };
  // 가짜 손님: 본관 3실 · 신관 3실(전화 · 해외 전화 · 메신저 · 연락처 없음), 퇴실 1실
  const G = { 'main-101': { phone: '010-1234-5678', p1: '01012345678' }, 'main-102': { phone: '+8613912345678', p1: '+8613912345678' }, 'main-103': { msg: '왓츠앱 fakeid_01', mid: 'fakeid_01', mk: '왓츠앱' },
    'main-105': { msg: '위챗 fakewx_05', p1: '+8613900000000', mid: 'fakewx_05', mk: '위챗' },   // 해외 번호 + 메신저 → na/ 해석은 메신저(sdb.js extractGuest는 해외 번호를 phone으로 내지 않음)
    'annex-201': { msg: '카톡 kakao_fake', mid: 'kakao_fake', mk: '카톡' }, 'annex-202': { phone: '010-9999-0000', p1: '01099990000' }, 'annex-203': {} };
  const rows7 = { main: [{ id: 'main-101', room: '101', kind: '재실청소' }, { id: 'main-102', room: '102', kind: '전체재실' }, { id: 'main-103', room: '103', kind: '재실청소' }, { id: 'main-104', room: '104', kind: '객실청소' }, { id: 'main-105', room: '105', kind: '재실청소' }],
    annex: [{ id: 'annex-201', room: '201', kind: '재실청소' }, { id: 'annex-202', room: '202', kind: '전체재실' }, { id: 'annex-203', room: '203', kind: '재실청소' }] };
  const yAnnex = {}; for (let i = 0; i < 12; i++) yAnnex['9' + i] = { id: 'x', type: '카톡2' };   // 어제 신관 연락수단 대부분 끝 숫자 2 → na/ typeSuffix = "2"
  const resMats = {}; ['main', 'annex'].forEach(b => { resMats[b] = { commentAt: (room) => { const g = G[b + '-' + room]; return g ? { comment: JSON.stringify(g) } : null; } }; });
  const SDB = { extractGuest: cm => { const g = JSON.parse(cm); return { phone: g.phone || '', messenger: g.msg || '' }; } };
  const NAF = new Function('esc', 'contacts', 'st', 'resMats', 'SDB', 'CT', 'T', 'navigator', 'ClipboardItem', 'document', 'contactPlan', 'tsvFor', 'kindRows', 'setTimeout',
    src + '\nreturn { contactFor, typeSuffix, contactBg, KIND_BG, CONTACT_BG, copyContactHtml, copyKindHtml };');
  let plan = null, kr = null;
  const na = NAF(v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    { [Y7]: { main: {}, annex: yAnnex } }, { hist: { [Y7]: { main: {}, annex: {} } } }, resMats, SDB, { addDays: MK.addDays }, T7, nav, ClipboardItem, {},
    () => plan, () => '', () => kr, () => {});
  // OPS 쪽: 같은 손님을 guest_contacts 줄로(입실일 = 내일 − day)
  const inp7 = { date: T7, rooms: {} }, gc = [];
  Object.keys(G).forEach((id, i) => { inp7.rooms[id] = { day: 2 + i }; const g = G[id]; if (g.p1 || g.mid) gc.push({ room: id, ci: MK.addDays(T7, -(2 + i)), phone1: g.p1 || null, msgId: g.mid || null, msgKind: g.mk || null }); });
  inp7.rooms['main-104'] = {};
  gc.push({ room: 'main-101', ci: MK.addDays(T7, -30), phone1: '01000000000' });   // 같은 방 예전 손님 — 고르면 안 됨
  const svcY = { 'main-101': { sent: { at: 1 } }, 'annex-202': { sent: { at: 1 } }, 'main-104': { sent: { at: 1 } } };
  for (const b of ['main', 'annex']) {
    const suf = na.typeSuffix(b, Y7), mine = CM.contactRows(rows7[b], b, inp7, gc, svcY);
    const naR = rows7[b].map(x => na.contactFor(b, x, Y7, suf));
    ok(mine.every((c, i) => c.id === naR[i].id && c.type === naR[i].type), `⑦ ${b === 'main' ? '본관' : '신관'} 연락처 · 연락수단 = na/ contactFor(줄마다): ` + mine.map(c => (c.type || '-')).join(' '));
    plan = { rows: mine, cols: { id: 'P', type: 'Q', sent: 'R' } }; cap.length = 0; na.copyContactHtml(b, { textContent: '' }); await new Promise(r => setTimeout(r, 0));
    const naHtml = cap[0] ? await cap[0].text() : '';
    ok(naHtml && naHtml === CM.contactCopy(mine, b).html, `⑦ ${b === 'main' ? '본관' : '신관'} 연락처 복사 html(글꼴 · 테두리 · 연락수단 색 · 발송완료 색) = na/ copyContactHtml`);
    kr = rows7[b]; cap.length = 0; na.copyKindHtml(b, { textContent: '' }); await new Promise(r => setTimeout(r, 0));
    const naK = cap[0] ? await cap[0].text() : '';
    ok(naK && naK === CM.kindCopy(rows7[b]).html, `⑦ ${b === 'main' ? '본관' : '신관'} 청소 칸 색 html = na/ copyKindHtml`);
  }
  const m7 = CM.contactRows(rows7.main, 'main', inp7, gc, svcY), a7 = CM.contactRows(rows7.annex, 'annex', inp7, gc, svcY);
  ok(m7[0].id === '010-1234-5678' && m7[0].type === '문자' && m7[1].type === '문자' && m7[2].type === '왓츠앱' && m7[3].id === '' && a7[0].type === '카톡2' && a7[1].type === '문자2' && a7[2].src === 'none',
    '⑦ 규칙(446): 전화(해외도) → 문자 · 없으면 메신저 종류 · 신관 끝 2 · 퇴실 빈칸 · 연락처 없음 = 빈칸(예전 손님 번호 안 씀)');
  ok(m7[0].sent === '발송완료' && a7[1].sent === '발송완료' && m7[3].sent === '' && m7[2].sent === '', '⑦ 발송확인(447): 어제 OPS [보냄] 기록 = "발송완료" · 퇴실 줄 · 기록 없는 줄 = 빈칸');
  ok(JSON.stringify(na.KIND_BG) === JSON.stringify(CM.KIND_BG) && JSON.stringify(na.CONTACT_BG) === JSON.stringify(CM.CONTACT_BG), '⑦ 색표(청소 3색 · 연락수단 11색) = na/');
  const cc = CM.contactCopy(m7, 'main').text.split('\n');
  ok(cc.length === 5 && m7[4].type === '위챗' && m7[4].id === 'fakewx_05' && cc.every(l => l.split('\t').length === 3), '⑦ 연락처 복사 글 = 줄 수 그대로 · 3칸(연락처 · 연락수단 · 발송확인)');
  // ⑧ 붙인 어제 표에서 계속 묵는 방의 연락처(2026-12-26): 같은 숙박이 확실한 방만 · 애매하면 비움 · 머리글 없이 붙이면 안 읽음
  { const T8 = '2026-12-27', Y8 = '2026-12-26', hd = ['당일', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'].join('\t');
    // 호수 · 어제 청소 · 어제 표 연락처 · 내일 roomDays · 오늘 roomDays · 옮겨야 하나 · 까닭
    const C8 = [[201, '재실청소', '010-9999-0201', { day: 5 }, { day: 4 }, 1, '같은 입실일'], [202, '객실청소', '010-9999-0202', { day: 1 }, { day: 6 }, 0, '오늘 나가고 새 손님'], [203, '재실청소', '010-9999-0203', { day: 1 }, { day: 6 }, 0, '손님이 바뀜(표는 재실)'], [204, '재실청소', '010-9999-0204', { day: 5, ask: 1 }, { day: 4 }, 0, '성함 다름 표시'],
      [205, '전체재실', '010-9999-0205', { day: 9 }, { day: 3 }, 0, 'OPS가 본 입실일이 오늘과 내일 다름'], [206, '재실청소', '010-9999-0206', { day: 2 }, { day: 1 }, 1, '그저께 밤부터 묵는 손님(내일 2일째)'], [207, '재실청소', '연락처 없음', { day: 5 }, { day: 4 }, 0, '「연락처 없음」은 옮기지 않음'], [208, '재실청소', '010-9999-0208', { day: 5 }, null, 0, '오늘 OPS 기록 없음'], [209, '재실청소', '010-9999-0209', { day: 5 }, { day: 4 }, 0, '어제 표에 같은 호수가 두 번']];
    const ln = (n, k, c) => ['', 'B', 1, 'A', n, 'B(2인실)', k, '', '완료', '가짜직원', '', c, '카톡', '발송완료'].join('\t'), body = C8.map(x => ln(x[0], x[1], x[2])).concat(ln(209, '재실청소', '010-0000-0000')).join('\n');
    const P8 = { rooms: Object.fromEntries(C8.map(x => ['main-' + x[0], { b: 'main', no: String(x[0]) }])) }, ps = CM.readSheet(hd + '\n' + body, 'main', P8), day = i => Object.fromEntries(C8.filter(x => x[i]).map(x => ['main-' + x[0], x[i]]));
    const rows8 = C8.map(x => ({ id: 'main-' + x[0], room: String(x[0]), kind: '재실청소' })), inp8 = { date: T8, rooms: day(3) }, k8 = { ps, dT: day(3), dY: day(4) }, got = CM.contactRows(rows8, 'main', inp8, [], {}, k8);
    C8.forEach((x, i) => ok(got[i].id === (x[5] ? x[2] : '') && got[i].type === (x[5] ? '카톡' : '') && got[i].src === (x[5] ? 'sheet' : 'none'), `⑧ ${x[0]} ${x[5] ? '어제 표에서 옮김' : '비움'} — ${x[6]}`, JSON.stringify(got[i])));
    const gc8 = [{ room: 'main-201', ci: '2026-12-22', phone1: '01000000201' }, { room: 'main-203', ci: '2026-12-26', phone1: '01000000203' }], g2 = CM.contactRows(rows8, 'main', inp8, gc8, {}, k8);
    ok(g2[0].id === '010-9999-0201' && g2[2].id === '010-0000-0203', '⑧ 둘 다 있으면 어제 표가 먼저(na/ 규칙), 손님이 바뀐 방은 OPS 손님 목록의 새 손님');
    ok(CM.contactRows(rows8.map(r => Object.assign({}, r, { kind: '객실청소' })), 'main', inp8, [], {}, k8).every(c => !c.id), '⑧ 내일 나가는 방에는 옮기지 않음');
    ok(['2027-01-01', '2027-01-02'].every(d => CM.contactRows(rows8, 'main', { date: d, rooms: day(3) }, [], {}, k8).every(c => !c.id)), '⑧ 달이 바뀌는 날(어제나 내일이 1일)은 옮기지 않음');
    ok(!Object.keys(CM.readSheet(body, 'main', P8).ct).length, '⑧ 머리글 없이 붙이면(칸 자리 확인 못 함) 연락처를 읽지 않음');
    ok(CM.contactRows(rows8, 'main', inp8, [], {}).every(c => !c.id), '⑧ 붙인 표가 없으면 예전과 같음'); }
  console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
