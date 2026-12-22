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

console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
