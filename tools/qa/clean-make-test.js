// 내일 청소표 자동 생성(0056) 서버 판단 부분 시험 — supabase/functions/_shared/clean-make-core.js
//   ① 대상 날짜(한국 − 7시간 + 1일) ② 줄 순서 · 쓸 칸이 야간 검수 「청소표 만들기」(seocho-ct generate · tsv)와 같은가(가짜 예약표)
//   ③ 만들기 전 확인(30분 · 실패 · 보류 · 이미 있음 · 방 없음) ④ 만들 차례(버튼 · 01시 자동 · 보류 뒤 멈춤)
// 가짜 자료만. 실행: node tools/qa/clean-make-test.js <저장소 뿌리>
const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
global.window = global;
require(ROOT + '/supabase/functions/_shared/seocho-ct.js');
const M = require(ROOT + '/supabase/functions/_shared/clean-make-core.js');
const CT = global.OPS.SeochoCT;
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };
const K = s => Date.parse(s + '+09:00');

// ① 대상 날짜
ok(M.targetDate(K('2026-12-09T22:00:00')) === '2026-12-10' && M.targetDate(K('2026-12-10T00:30:00')) === '2026-12-10' && M.targetDate(K('2026-12-10T03:00:00')) === '2026-12-10' && M.targetDate(K('2026-12-10T08:00:00')) === '2026-12-11' && M.targetDate(K('2026-12-10T06:59:00')) === '2026-12-10',
  '대상 날짜: 12/9 22시 · 12/10 0시 반 · 3시 · 6시 59분 → 12/10, 12/10 8시 → 12/11');
ok(M.fileNameOf('2026-12-10') === '1210 청소표', '파일 이름 "MMDD 청소표"(청소표 연동과 같은 규칙)');

// ② 가짜 예약표: T = 12/10. 본관 5실 · 신관 3실(퇴실 · 연박 1~4일째)
const T = '2026-12-10', cell = (s, e, extra) => Object.assign({ s, e }, extra || {});
const room = (dong, label, cells) => ({ dong, label, cells: cells.reduce((o, c, i) => (o['c' + i] = c, o), {}) });
const stays = {
  main: { rooms: {
    '1201': room('A', 'x', [cell('2026-12-08', '2026-12-09')]),                 // 어제 퇴실 → 객실청소
    '1105': room('A', 'x', [cell('2026-12-09', '2026-12-12')]),                 // 1일째 → 재실청소
    '1302': room('B', 'x', [cell('2026-12-08', '2026-12-12')]),                 // 2일째 → 전체재실(3일 주기)
    '903': room('B', 'x', [cell('2026-12-09', '2026-12-11')]),                  // 재실청소
    '1404': room('A', 'x', [cell('2026-12-07', '2026-12-09'), cell('2026-12-10', '2026-12-11', { ch: 'b' })]),   // 퇴실 · 입실
    '1500': room('A', 'x', [cell('2026-12-11', '2026-12-12')]),                 // 내일 입실 · 오늘 공실 → 줄 없음
  } },
  annex: { rooms: {
    '201': room('', 'y', [cell('2026-12-09', '2026-12-12')]),
    '305': room('', 'y', [cell('2026-12-05', '2026-12-09')]),
    '102': room('', 'y', [cell('2026-12-08', '2026-12-13')]),
  } },
};
const master = { main: { '1201': { dong: 'A', label: '디럭스', c: 3, u: 12 }, '1105': { dong: 'A', label: '스탠다드', c: 1, u: 11 }, '1302': { dong: 'B', label: '디럭스', c: 2, u: 13 }, '903': { dong: 'B', label: '스위트', c: 4, u: 9 }, '1404': { dong: 'A', label: '디럭스', c: 5, u: 14 } },
  annex: { '201': { label: '원룸', u: 2 }, '305': { label: '투룸', u: 3 }, '102': { label: '원룸', u: 1 } } };
const g = CT.generate(stays, T, {}, master, {});
// OPS 쪽 자료로 다시 만든다: roomDays[T].rooms(청소 종류) + 객실 정보 문서(동 · 객실구분 · 청소기준 · UH기준)
const prop = { buildings: [{ id: 'B1', name: '본관' }, { id: 'B2', name: '신관' }], rooms: {} }, rooms = {}, bid = { main: 'B1', annex: 'B2' };
['main', 'annex'].forEach(b => {
  Object.keys(stays[b].rooms).forEach(no => { const ms = master[b][no] || {}; prop.rooms[bid[b] + '-' + no] = { b: bid[b], no, dong: ms.dong || '', type: ms.label || '', c: ms.c, u: ms.u }; rooms[bid[b] + '-' + no] = { stay: '공실', clean: '' }; });
  g[b].forEach(r => { rooms[bid[b] + '-' + r.room] = { stay: r.state, clean: r.kind }; });
});
const memos = { main: { '1105': '고정: 수건 2' }, annex: {} };
// 결정 188 = 가: 본관은 객실청소(당일) → 재실 → 전체 — generate 본관 줄을 그 종류 순서로만 다시 세운 것과 같아야 함(종류 안 순서는 generate 그대로)
const K188 = { '객실청소': 0, '재실청소': 1, '전체재실': 2 }, gMain = g.main.map((x, i) => [x, i]).sort((a, b) => K188[a[0].kind] - K188[b[0].kind] || a[1] - b[1]).map(a => a[0]);
const rows = M.rowsOf(rooms, prop, { memos: { 'B1-1105': '고정: 수건 2' } });
ok(g.main.length === 5 && g.annex.length === 3, '가짜 예약표: generate 줄 수 본관 5 · 신관 3(내일 입실 공실은 줄 없음)');
ok(rows.main.map(x => x.room).join() === gMain.map(x => x.room).join() && rows.annex.map(x => x.room).join() === g.annex.map(x => x.room).join(),
  '줄 순서 = 본관 객실청소 → 재실 → 전체(188) · 신관 generate( 객실청소 → 재실 → 전체, 그 안 UH기준 · 호수): ' + rows.main.map(x => x.room + x.kind[0]).join(' ') + ' / ' + rows.annex.map(x => x.room + x.kind[0]).join(' '));
const plan = M.writePlan(rows);
const tab = v => v.map(r => r.map(c => (/[\t\n"]/.test(String(c)) ? '"' + String(c).replace(/"/g, '""') + '"' : String(c))).join('\t')).join('\n');
ok(plan.length === 3 && plan[0].range === "'청소표(본관)'!B13:I17" && plan[1].range === "'청소표(신관)'!B13:D15" && plan[2].range === "'청소표(신관)'!F13:H15", '쓸 칸: 본관 B13:I · 신관 B13:D + F13:H(E 비번 칸 건드리지 않음)');
ok(tab(plan[0].values) === CT.tsv(gMain, 'main', 0, memos.main), '본관 값 = 야간 검수 붙여 넣기 글(tsv)과 글자까지 같음(고정 메모 포함)');
ok(tab(plan[1].values) === CT.tsv(g.annex, 'annex', 1, {}) && tab(plan[2].values) === CT.tsv(g.annex, 'annex', 2, {}), '신관 두 덩어리 = tsv 1 · 2부와 같음');
ok(!JSON.stringify(plan).match(/비번|연락처|010-/), '쓰는 값에 비번 · 연락처 없음');
const r2 = M.rowsOf(Object.assign({}, rooms, { 'B1-1201': { clean: '객실청소' } }), { buildings: prop.buildings, rooms: Object.assign({}, prop.rooms, { 'B1-1201': Object.assign({}, prop.rooms['B1-1201'], { hid: true }) }) });
ok(r2.main.some(x => x.room === '1201' && x.kind === '객실청소'), '예약표 숨긴 행이라도 청소할 방이면 넣음(직원 거주 방 — 매출 제외 · 청소 포함, 대표 답 176)');
ok(M.rowsOf({ 'B1-1105': { clean: '재실청소' } }, prop, { req: { 'B1-1105': '11:00~13:00' } }).main[0].memo === '11:00~13:00', '재실 요청 시간은 메모 칸에');
ok(M.serialOf('2026-12-10') === 46366, '날짜 칸 값 = 시트 날짜 일련번호');

// ②-2 대표 결정 177 = 가: 전날 전체재실 + 완료 확인 없음 → 오늘도 전체재실(넘김)
{
  const R0 = { 'B1-1': { stay: '연박', clean: '재실청소' }, 'B1-2': { stay: '연박', clean: '재실청소' }, 'B1-3': { stay: '퇴실', clean: '객실청소' }, 'B1-4': { stay: '연박', clean: '전체재실' }, 'B1-5': { stay: '연박', clean: '재실청소' } };
  const yK = { 'B1-1': '전체재실', 'B1-2': '재실청소', 'B1-3': '전체재실', 'B1-4': '전체재실', 'B1-5': '전체재실' };
  let c = M.carryFull(R0, yK, {}, { 'B1-5': 1 });
  ok(c.src === 'sheet' && c.carried.join() === 'B1-1' && c.rooms['B1-5'].clean === '재실청소' && c.rooms['B1-1'].clean === '전체재실' && c.rooms['B1-1'].carry === 1 && c.rooms['B1-2'].clean === '재실청소' && c.rooms['B1-3'].clean === '객실청소' && R0['B1-1'].clean === '재실청소',
    '177 = 다: OPS 완료 기록이 없으면(운영 전) 전날 청소표 전체재실 + 완료 칸 빔 → 넘김, 완료 칸 찍힘(B1-5) → 안 넘김(퇴실 방 · 원본은 그대로)');
  c = M.carryFull(R0, yK, { 'B1-1': '전체재실', 'B1-9': '재실청소' }, { 'B1-5': 1 });
  ok(c.src === 'ops' && c.carried.join() === '' && c.rooms['B1-1'].clean === '재실청소' && c.rooms['B1-5'].clean === '재실청소', '177 · A12: 방마다 — OPS 완료 기록이 있는 방은 그것, 없는 방은 청소표 완료 칸(다른 방 기록 1건 때문에 넘기지 않음)');
  c = M.carryFull(R0, yK, { 'B1-5': '재실청소' }, { 'B1-5': 1 });
  ok(c.carried.join() === 'B1-1,B1-5', '177: 전날 완료 종류가 재실청소(전체재실을 안 함)면 청소표 완료 칸이 있어도 넘김');
}

// ②-3 대표 결정 199 = 나: 마지막 실제 전체재실 + 3일
{
  const T = '2026-12-12';
  const R1 = {
    'B1-1': { stay: '연박', clean: '전체재실', day: 5 },   // 마지막 12/10(2일 전) → 재실
    'B1-2': { stay: '연박', clean: '재실청소', day: 5 },   // 마지막 12/09(3일 전) → 전체
    'B1-3': { stay: '연박', clean: '재실청소', day: 6 },   // 마지막 12/07(5일 전, 못 함) → 전체
    'B1-4': { stay: '연박', clean: '재실청소', day: 2 },   // 마지막 12/05 = 입실(12/10) 전 손님 → 지금 계산 그대로
    'B1-5': { stay: '연박', clean: '재실청소', day: 4 },   // 기록 없음 → 그대로
    'B1-6': { stay: '연박', clean: '전체재실', day: 9 },   // 매일 전체(어제 · 그제 전체) · 마지막 12/11 → 그대로 전체
    'B1-7': { stay: '퇴실', clean: '객실청소' },
    'B1-8': { stay: '연박', clean: '전체재실', day: 5 },   // 밀려서 이틀 이어 전체 · 어제(12/11) 마침 → 재실
    'B1-9': { stay: '연박', clean: '전체재실', day: 5 }    // 이틀 이어 전체 · 어제 못 마침(마지막 12/10) → 전체 그대로
  };
  const LF = { 'B1-8': '2026-12-11', 'B1-9': '2026-12-10', 'B1-1': '2026-12-10', 'B1-2': '2026-12-09', 'B1-3': '2026-12-07', 'B1-4': '2026-12-05', 'B1-6': '2026-12-11', 'B1-7': '2026-12-11' };
  const a = M.anchorFull(R1, T, LF, { 'B1-6': '전체재실', 'B1-1': '재실청소', 'B1-8': '전체재실', 'B1-9': '전체재실' }, { 'B1-6': '전체재실', 'B1-8': '전체재실', 'B1-9': '전체재실' }, M.dailyOf({ 'B1-6': { hid: true }, 'B1-8': {} }));
  ok(a.rooms['B1-1'].clean === '재실청소' && a.rooms['B1-2'].clean === '전체재실' && a.rooms['B1-3'].clean === '전체재실', '199: 마지막 전체재실 2일 전 → 재실, 3일 전 → 전체, 5일 전(못 함) → 전체');
  ok(a.rooms['B1-4'] === R1['B1-4'] && a.rooms['B1-5'] === R1['B1-5'] && a.rooms['B1-7'] === R1['B1-7'], '199: 이번 투숙 전 날짜 · 기록 없음 · 퇴실 방은 지금 계산 그대로');
  ok(a.rooms['B1-6'].clean === '전체재실' && a.anchored.indexOf('B1-6') < 0, '199: 매일 전체재실인 방(예약표 숨긴 행)은 어제 마쳤어도 내리지 않음');
  ok(a.rooms['B1-8'].clean === '재실청소' && a.rooms['B1-9'].clean === '전체재실', '199(12/24 고침): 밀렸다가 어제 마친 방은 재실 · 어제도 못 마친 방은 전체 그대로');
  ok(a.changed.join() === 'B1-1,B1-2,B1-3,B1-8' && R1['B1-1'].clean === '전체재실', '199: 바뀐 방만 changed · 원본은 그대로');
  const c = M.carryFull(a.rooms, { 'B1-1': '전체재실', 'B1-5': '전체재실' }, {}, {});
  ok(c.rooms['B1-1'].clean === '재실청소' && c.rooms['B1-5'].clean === '전체재실', '199 뒤 177: 마지막 날짜를 아는 방은 넘기지 않음(그쪽이 맞음), 모르는 방만 넘김');
}

// ②-4 대표 결정 198 = 가: 오늘 입실만 · 어제 객실청소 마친 방 = 준비완료
{
  const R2 = { 'B1-1': { stay: '입실', clean: '' }, 'B1-2': { stay: '입실', clean: '' }, 'B1-3': { stay: '입실', clean: '' }, 'B1-4': { stay: '퇴실·입실', clean: '객실청소' }, 'B1-5': { stay: '공실', clean: '' } };
  const yK = { 'B1-1': '객실청소', 'B1-2': '객실청소', 'B1-4': '객실청소', 'B1-5': '객실청소' };
  let r = M.readyRooms(R2, yK, {});
  ok(r.rooms['B1-1'].clean === '준비완료' && r.rooms['B1-2'].clean === '준비완료' && r.rooms['B1-3'] === R2['B1-3'] && r.rooms['B1-4'].clean === '객실청소' && r.rooms['B1-5'] === R2['B1-5'], '198: 운영 전(어제 OPS 완료 기록 없음) — 입실만 · 어제 청소표 객실청소 → 준비완료, 퇴실 · 입실 방은 객실청소 그대로, 공실 · 어제 다른 방은 넣지 않음');
  // 2026-12-23 어제도 준비완료였던 방: 어젯밤 빈방 + 오늘 입실이면 오늘도 준비완료(예전에는 표에서 빠졌음)
  {
    const R4 = { 'B1-1': { stay: '입실', clean: '' }, 'B1-2': { stay: '퇴실·입실', clean: '객실청소' }, 'B1-3': { stay: '연박', clean: '재실청소' }, 'B1-4': { stay: '공실', clean: '' }, 'B1-5': { stay: '퇴실', clean: '객실청소' }, 'B1-6': { stay: '입실', clean: '' }, 'B1-7': { stay: '입실', clean: '' } };
    const y4 = { 'B1-1': '준비완료', 'B1-2': '준비완료', 'B1-3': '준비완료', 'B1-4': '준비완료', 'B1-5': '준비완료', 'B1-6': '재실청소' };
    [{}, { 'B1-8': '객실청소' }].forEach((D, i) => {
      const q = M.readyRooms(R4, y4, D, i ? { B1: {} } : undefined);
      ok(q.ready.join() === 'B1-1' && q.rooms['B1-1'].clean === '준비완료' && ['B1-2', 'B1-3', 'B1-4', 'B1-5', 'B1-6', 'B1-7'].every(k => q.rooms[k] === R4[k]) && !q.redo.length && !q.unsure.length && R4['B1-1'].clean === '',
        '198 이어짐: 어제 준비완료 + 어젯밤 빈방 + 오늘 입실 → 오늘도 준비완료, 어젯밤 묵은 방(퇴실 · 입실 / 연박 / 퇴실) · 오늘 공실 · 어제 표에 없던 방은 그대로' + (i ? '(OPS 기록 · 붙인 표가 있어도)' : ''));
    });
    const rw = M.rowsOf(M.readyRooms({ 'B1-1101': { stay: '입실', clean: '' } }, { 'B1-1101': '준비완료' }, {}).rooms, prop);
    ok(rw.main.length === 1 && rw.main[0].kind === '준비완료' && rw.main[0].today === '', '198 이어짐: 표에서 빠지지 않고 준비완료 줄로 나옴');
  }
  // 2026-12-23 재검수 A12: 동마다 · 방마다. 본관 B1 10실 · 신관 B2 10실, 모두 어제 객실청소 · 오늘 입실만
  const R3 = {}, y3 = {}; ['B1', 'B2'].forEach(b => { for (let i = 0; i < 10; i++) { R3[b + '-' + i] = { stay: '입실', clean: '' }; y3[b + '-' + i] = '객실청소'; } });
  const dn = (b, n) => { const o = {}; for (let i = 0; i < n; i++) o[b + '-' + i] = '객실청소'; return o; }, cnt = (x, b) => x.filter(id => id.startsWith(b)).length;
  // 642: 어제 완료 칸의 「노쇼」 = 그 전날 묵은 손님이 없던 방만(그 전날 재실 · 전체재실이면 나간 손님이 있어 청소가 필요)
  { const n = M.sheetNs({ 'B1-1': 1, 'B1-2': 1, 'B1-3': 1, 'B1-4': 1 }, { 'B1-1': '객실청소', 'B1-2': '재실청소', 'B1-3': '전체재실' });
    ok(Object.keys(n).join() === 'B1-1,B1-4' && !Object.keys(M.sheetNs(null, null)).length, '642 sheetNs: 그 전날 재실 · 전체재실이던 방은 노쇼로 치지 않음 ' + JSON.stringify(n)); }
  r = M.readyRooms(R3, y3, dn('B1', 9));
  ok(cnt(r.ready, 'B1') === 9 && r.redo.join() === 'B1-9' && cnt(r.ready, 'B2') === 10 && !r.unsure.length && r.norec.join() === 'B1-9', 'A12 ① 본관만 OPS(9/10) · 신관 0건 → 본관은 못 마친 1실만 객실청소, 신관 10실은 준비완료(본관 기록에 끌려가지 않음)');
  r = M.readyRooms(R3, y3, Object.assign(dn('B1', 9), dn('B2', 8)));
  ok(cnt(r.redo, 'B1') === 1 && cnt(r.redo, 'B2') === 2 && !r.unsure.length, 'A12 ② 두 동 다 OPS → 기록 없는 방만 객실청소');
  r = M.readyRooms(R3, y3, {});
  ok(r.ready.length === 20 && !r.redo.length && !r.unsure.length, 'A12 ③ 두 동 다 기록 없음 → 예전 그대로 모두 준비완료');
  r = M.readyRooms(R3, y3, Object.assign(dn('B1', 9), dn('B2', 1)));
  ok(cnt(r.ready, 'B2') === 10 && !cnt(r.redo, 'B2') && r.unsure.length === 9 && !r.unsure.includes('B2-0'), 'A12 ④ 신관 1건만 → 나머지 9실이 객실청소로 바뀌지 않고 준비완료 + 확인 목록(unsure)');
  r = M.readyRooms(R3, y3, { 'B2-0': '재실청소' }, { B2: { 'B2-0': 1, 'B2-1': 1, 'B2-2': 1 } });
  ok(r.rooms['B2-0'].clean === '객실청소' && r.rooms['B2-1'].clean === '준비완료' && r.rooms['B2-3'].clean === '객실청소' && !cnt(r.unsure, 'B2') && !r.norec.length && cnt(r.ready, 'B1') === 10, 'A12 붙인 청소표 완료 칸이 있으면 방마다 그것(OPS 기록이 있는 방은 OPS가 먼저) · 안 붙인 동은 그대로');
  const cR = {}, cK = {}; ['B1', 'B2'].forEach(b => { for (let i = 0; i < 4; i++) { cR[b + '-' + i] = { stay: '연박', clean: '재실청소' }; cK[b + '-' + i] = '전체재실'; } });
  const c4 = M.carryFull(cR, cK, { 'B1-0': '전체재실' }, { 'B2-0': 1, 'B2-1': 1, 'B2-2': 1 });
  ok(c4.carried.join() === 'B1-1,B1-2,B1-3,B2-3', 'A12 전체재실 넘김: 본관 OPS 1건이 있어도 신관은 청소표 완료 칸대로(완료 3실은 안 넘김)');
  const rows = M.rowsOf({ 'B1-1101': { stay: '입실', clean: '준비완료' }, 'B1-1102': { clean: '재실청소' }, 'B1-1103': { clean: '객실청소' } }, prop);
  ok(rows.main.map(x => x.kind).join() === '객실청소,준비완료,재실청소' && rows.main[1].today === '', '198: 준비완료 줄은 객실청소 다음 · 재실 앞, 당일 칸 비움');
}

// ③ 만들기 전 확인
const now = K('2026-12-10T00:20:00'), fresh = { last_ok_at: new Date(now - 10 * 60e3).toISOString(), fail_streak: 0 };
ok(M.check({ nowMs: now, resv: fresh, rooms }).ok, '확인 통과: 예약표 10분 전 성공 · 방 있음 · 파일 없음');
ok(M.check({ nowMs: now, resv: { last_ok_at: new Date(now - 40 * 60e3).toISOString() }, rooms }).code === 'stale', '예약표 마지막 성공 40분 전 → stale(다음 실행에 다시)');
ok(M.check({ nowMs: now, resv: Object.assign({}, fresh, { fail_streak: 1 }), rooms }).code === 'stale', '예약표 마지막이 실패 → stale');
{ // 637: 「오래 그대로」 알림은 만들기를 막지 않는다(막는 기준은 그대로)
  const t = m => new Date(now - m * 60e3).toISOString(), q = { last_ok_at: t(420), last_try_at: t(4), fail_streak: 9, last_code: 'oldyear', last_msg: '쓰던 예약표가 7시간째 바뀌지 않았습니다 — …' };
  ok(M.check({ nowMs: now, resv: q, rooms }).ok === true && M.quietH(q) === 7 && M.quietH(M.resvOf(q)) === 7, '예약표가 7시간째 그대로라는 알림 중 · 4분 전 확인 → 만든다 · 시간은 화면이 묻는 데 씀');
  ok(M.check({ nowMs: now, resv: Object.assign({}, q, { last_try_at: t(40) }), rooms }).code === 'stale', '그 알림 뒤 확인이 40분 끊김 → 막음');
  ok(M.check({ nowMs: now, resv: Object.assign({}, q, { last_code: 'gapi' }), rooms }).code === 'stale' && M.quietH(Object.assign({}, q, { last_code: 'gone' })) === 0, '다른 실패(구글 오류 · 예약표가 안 보임)는 지금처럼 막음');
  ok(M.check({ nowMs: now, resv: Object.assign({}, q, { hold_at: t(5) }), rooms }).code === 'hold', '큰 변화 확인 대기는 알림과 상관없이 막음'); }
ok(M.check({ nowMs: now, resv: Object.assign({}, fresh, { hold_at: new Date(now).toISOString() }), rooms }).code === 'hold', '큰 변화 확인 대기(결정 92) → hold');
ok(M.check({ nowMs: now, resv: fresh, rooms, exists: true }).code === 'exists', '그날 파일 있음 → exists(덮어쓰지 않음)');
ok(M.check({ nowMs: now, resv: fresh, rooms: { 'B1-1': { clean: '' } } }).code === 'norooms', '청소할 방 0 → norooms');

// ④ 만들 차례
ok(JSON.stringify(M.due(K('2026-12-09T23:00:00'), { id: 7, status: 'wait' }, false)) === '{"date":"2026-12-10","why":"req","id":7}', '23시 버튼 요청 대기 → 12/10 만들기');
ok(M.due(K('2026-12-09T23:00:00'), null, false) === null, '요청 없으면 23시엔 만들지 않음');
ok(M.due(K('2026-12-10T00:59:00'), null, false) === null && JSON.stringify(M.due(K('2026-12-10T01:01:00'), null, false)) === '{"date":"2026-12-10","why":"auto"}', '186: 01시 전엔 자동 안 함 · 01시 뒤 오늘 파일 없으면 자동');
ok(M.due(K('2026-12-10T01:01:00'), null, true) === null, '187: 파일이 이미 있으면 자동 안 함(야간 프론트가 손으로 만든 것 포함)');
ok(M.due(K('2026-12-10T01:06:00'), { id: 8, status: 'held', auto: true }, false) === null, '보류(held) 뒤에는 다시 자동으로 만들지 않음(사람이 다시 누름)');
ok(M.due(K('2026-12-10T01:06:00'), { id: 8, status: 'retry', auto: true }, false).why === 'auto', '예약표 확인 안 됨(retry) → 다음 실행에 다시');
ok(M.due(K('2026-12-10T07:10:00'), null, false) === null, '07시 뒤에는 자동 안 함(다음 날 파일 대상)');

// ⑤ 결정 180 = 가(2026-12-11): 전날 전체재실 · 완료라도 메모가 '청소 안 함' 꼴이면 넘김 — 판정은 청소 정산(serviceJudge)과 같은 한 곳
require(ROOT + '/js/settle/clean.js');
const SJ = global.OPS.Settle.clean.serviceJudge, cnt = m => SJ('전체', m).status === 'count';
ok(!cnt('청소 X 수건 2장 문 앞') && !cnt('청소x/~11시까지, 큰수건 문고리') && !cnt('수건, 생수 교체만') && !cnt('고객이 요청할때만 청소') && !cnt('문고리에 수건 넉넉히') && cnt('11~18, 큰수건 2') && cnt('10:00~15:00') && cnt('12:30~17:00 휴지 요청'),
  '180: 가짜 메모 — 청소 X · 문고리 · 교체만 · 요청할 때만 · 시간 없음 = 전체재실 인정 안 함, 시간 적힌 메모 = 인정(정산과 같은 판정)');
const LD = { kinds: { main: { 1: '전체재실', 2: '전체재실', 3: '전체재실', 4: '재실청소' } }, done: { main: { judged: 1, ok: { 1: 1, 2: 1, 4: 1 }, rooms: { 1: 1, 3: 1 } } } };
ok(M.fullOk(LD, 'main', '1') && !M.fullOk(LD, 'main', '2') && !M.fullOk(LD, 'main', '3') && !M.fullOk(LD, 'main', '4'),
  '180: 끝낸 것으로 보는 방 = 전체재실 + 완료 칸 + 정산 인정 — 완료인데 메모가 청소 안 함(2) · 완료 칸 빔(3) · 재실청소(4)는 아님');
const LD0 = { kinds: LD.kinds, done: { main: { ok: { 1: 1, 2: 1 }, rooms: {} } } };
ok(M.fullOk(LD0, 'main', '1') && M.fullOk(LD0, 'main', '2'), '180: 판정 모듈이 없을 때(judged 없음)는 177 = 다 그대로(완료 칸만) — 모두 넘기는 사고 막음');

// ⑥ 객실구분 = 청소표 글자(결정 115): 전날 청소표 글자 우선, 없으면 예약표 긴 이름을 청소표 꼴로 줄임
ok(M.sheetLabel('1C type. FLAT STUDIO+ (2인실)\n[Main Building] Standard Double', 'main') === 'C(2인실)' && M.sheetLabel('1B-1 type. FLAT TRIPLE+ (4인실)\n[Main Building] Family Twin', 'main') === 'B-1(4인실)' && M.sheetLabel('1D type. FLAT STUDIO(Barrier Free)\n[Main Building] Barrier Free Double', 'main') === 'D(2인실)' && M.sheetLabel('[New Wings] Studio Double\n2인', 'annex') === 'SD 2인' && M.sheetLabel('[New Wings] Family Twin\n4인', 'annex') === 'FT 4인' && M.sheetLabel('창고', 'main') === '창고',
  '객실구분 줄임: 본관 "1C type…(2인실)" → C(2인실) · 인실 없는 장애인실 → D(2인실) · 신관 "[New Wings] Studio Double⏎2인" → SD 2인 · 모르면 그대로');
{ const P = { rooms: { 'B1-9': { b: 'B1', no: '9', type: '1B type. FLAT STUDIO (2인실)' } }, buildings: [{ id: 'B1', name: '본관' }] };
  const r = M.rowsOf({ 'B1-9': { clean: '재실청소' } }, P, { labels: { 'B1-9': 'B-1(4인실)' } }).main[0], r0 = M.rowsOf({ 'B1-9': { clean: '재실청소' } }, P, {}).main[0];
  ok(r.label === 'B-1(4인실)' && r0.label === 'B(2인실)', '객실구분: 전날 청소표 글자가 있으면 그것(객실 정보와 달라도 청소표가 맞음) · 없으면 줄인 이름'); }
console.log(fail ? '내일 청소표 판단 시험: 실패 ' + fail : '내일 청소표 판단 시험: 통과');
process.exit(fail ? 1 : 0);
