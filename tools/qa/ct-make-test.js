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
const srv = new Function('inp', 'refs', 'MK', 'mk', 'const rooms = inp.rooms || {};\n' + body + '\nreturn { rows, cf, af, rr };');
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

console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
