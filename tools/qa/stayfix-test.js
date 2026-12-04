// 성함이 다른 연박 = "확인 필요" 시험(2026-12-04): 예약표 경로(OPS.Rooms.dayFrom) → 청소 목록(OPS.Svc.rows) → 투숙 기간(spansFrom)
// 운영에서 본 상황(한 객실의 앞 예약과 뒤 예약이 "연장"으로 이어져 있는데 예약자 성함·예약번호가 다름)을 가짜 자료로 다시 만든다.
// 이름·예약번호는 화면 코드가 읽은 뒤의 모양(종류 글자 + 임의 값)만 쓴다 — 실제 손님 자료 없음.
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = process.argv[2];
const ctx = { console, Date, Math, JSON }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/model.js', 'js/seocho-ct.js', 'js/rooms.js', 'js/svc.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const OPS = ctx.OPS;
const T = '2026-12-02', T1 = '2026-12-03';
const mk = () => {
  const room = cells => ({ dong: '', label: '', cells });
  const A = (s, e, ids, more) => Object.assign({ s, e, ch: '부킹', ids }, more || {});
  return { main: { rooms: {
    // 1215: 11/28~12/1 손님 가 → 12/2부터 "연장" 칸인데 성함·예약번호가 다름 → 확인 필요
    '1215': room({ '2026-11-28': A('2026-11-28', '2026-12-01', ['nA1', 'bA1']), '2026-12-02': A('2026-12-02', '2026-12-04', ['nB1', 'bB1'], { ext: true }) }),
    // 1216: 같은 모양(두 번째 확인 필요)
    '1216': room({ '2026-11-29': A('2026-11-29', '2026-12-01', ['nA2', 'bA2']), '2026-12-02': A('2026-12-02', '2026-12-03', ['nB2', 'bB2'], { ext: true }) }),
    // 1217: 진짜 연장(성함 같음) → 재실, 묻지 않음
    '1217': room({ '2026-11-29': A('2026-11-29', '2026-12-01', ['nA3', 'bA3']), '2026-12-02': A('2026-12-02', '2026-12-04', ['nA3', 'bB3'], { ext: true }) }),
    // 1218: 성함은 다르지만 예약번호가 같음(같은 예약) → 재실, 묻지 않음
    '1218': room({ '2026-11-29': A('2026-11-29', '2026-12-01', ['nA4', 'bA4']), '2026-12-02': A('2026-12-02', '2026-12-04', ['nB4', 'bA4'], { ext: true }) }),
    // 1219: 한 칸 재실
    '1219': room({ '2026-11-30': A('2026-11-30', '2026-12-05', ['nA5', 'bA5']) }),
    // 1220: 이어지지 않은 두 칸 → 처음부터 퇴실·입실
    '1220': room({ '2026-11-29': A('2026-11-29', '2026-12-01', ['nA6', 'bA6']), '2026-12-02': A('2026-12-02', '2026-12-03', ['nB6', 'bB6']) }),
  } }, annex: { rooms: {} } };
};
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const pick = (day, no) => day['main-' + no] || {};
const M = { rooms: {} }; ['1215', '1216', '1217', '1218', '1219', '1220'].forEach(no => { M.rooms['main-' + no] = { b: 'main', no }; });

// 1) 확정 전
let day = OPS.Rooms.dayFrom(mk(), T);
rec('성함·예약번호가 다른 연장 칸 = 확인 필요(ask)', pick(day, '1215').stay === '연박' && pick(day, '1215').ask === 1 && pick(day, '1216').ask === 1, JSON.stringify({ 1215: pick(day, '1215').stay + '/' + pick(day, '1215').ask, 1216: pick(day, '1216').ask }));
rec('진짜 연장 · 같은 예약번호 · 한 칸 재실 · 퇴실→입실은 묻지 않음', !pick(day, '1217').ask && !pick(day, '1218').ask && !pick(day, '1219').ask && !pick(day, '1220').ask && pick(day, '1220').stay === '퇴실·입실', ['1217', '1218', '1219', '1220'].map(n => n + ':' + pick(day, n).stay + (pick(day, n).ask ? '?' : '')).join(' '));
let rows = OPS.Svc.rows(M, id => day[id], {});
rec('확정 전에는 정비 목록(청소 줄)에 없음', !rows.some(x => /1215|1216/.test(x.id)) && rows.some(x => x.id === 'main-1217' && x.type === 'stay') && rows.some(x => x.id === 'main-1220' && x.type === 'out'), rows.map(x => x.id.slice(5) + ':' + x.type).join(' '));
const span = (sp, no) => JSON.stringify((sp['main-' + no] || []).map(x => x.slice(0, 2)));

// 2) "실제 퇴실"로 확정한 뒤 예약표를 다시 올림(breaks) — 그날은 퇴실·입실, 다음 날은 새 손님 1일째
const st2 = mk(), brk = { 'main-1215': [T] };
day = OPS.Rooms.dayFrom(st2, T, null, null, null, brk);
rec('실제 퇴실 확정 뒤 다시 올림: 그날 퇴실→입실(당일 입실) · 끊어 읽은 표시(cut)', pick(day, '1215').stay === '퇴실·입실' && pick(day, '1215').sameDayIn === true && pick(day, '1215').cut === 1 && !pick(day, '1215').ask, JSON.stringify(pick(day, '1215')).slice(0, 120));
rec('확정하지 않은 방은 그대로 확인 필요', pick(day, '1216').ask === 1 && pick(day, '1216').stay === '연박', pick(day, '1216').stay);
rows = OPS.Svc.rows(M, id => day[id], {});
rec('확정 뒤에는 퇴실 청소 줄(당일 입실)로 올라옴', rows.some(x => x.id === 'main-1215' && x.type === 'out' && x.sameDayIn === true), rows.filter(x => /1215/.test(x.id)).map(x => x.type + '/' + x.sameDayIn).join(','));
const d1 = OPS.Rooms.dayFrom(mk(), T1), d1b = OPS.Rooms.dayFrom(st2, T1, null, null, null, brk);
rec('다음 날 숙박 일수: 끊기 전 = 앞 손님 입실일부터(5일째) → 끊은 뒤 = 새 손님 입실일부터(1일째)', pick(d1, '1215').day === 5 && pick(d1b, '1215').day === 1 && pick(d1b, '1215').stay === '연박' && !pick(d1b, '1215').cut, `끊기 전 ${pick(d1, '1215').day}일째 → 끊은 뒤 ${pick(d1b, '1215').day}일째`);
const spA = OPS.Rooms.spansFrom(mk(), null, '2026-11-01', '2026-12-31'), spB = OPS.Rooms.spansFrom(st2, null, '2026-11-01', '2026-12-31');
rec('투숙 기간: 끊기 전 한 숙박(11/28~12/5) → 끊은 뒤 두 숙박', span(spA, '1215') === '[["2026-11-28","2026-12-05"]]' && span(spB, '1215') === '[["2026-11-28","2026-12-02"],["2026-12-02","2026-12-05"]]', span(spA, '1215') + ' → ' + span(spB, '1215'));
// 3) 예약표에서 그 칸이 없어지면(날짜가 바뀜) 끊기는 조용히 무시
const st3 = mk(); delete st3.main.rooms['1215'].cells['2026-12-02'];
day = OPS.Rooms.dayFrom(st3, T, null, null, null, brk);
rec('확정한 칸이 예약표에서 사라지면 끊기를 쓰지 않음(오류 없음)', pick(day, '1215').stay === '퇴실' && !pick(day, '1215').cut, pick(day, '1215').stay);
console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
process.exit(R.every(Boolean) ? 0 : 1);
