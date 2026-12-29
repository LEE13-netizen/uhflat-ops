// 무작위 시험(대표 결정 597)에서 찾은 놓침 ① ② — 지어낸 값. ③(청소표 「Studio Double」)은 clean-settle-test ⑨
//   쓰는 법: node settle-fix597-test.js <저장소> <xlsx 모듈>
const ROOT = process.argv[2], X = require(process.argv[3] || 'xlsx'), L = require('./settle-case-lib.js')(ROOT, X), { AG, memo, file } = L;
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const go = (book, f) => { const s = L.sync(book), w = L.scr(), r = w.SettleDaily.run([f], 0, s), w2 = L.scr(); w2.SettleMonth.load([f], s); return { r, m: w2.SettleMonth.month('2026-12', 0) }; }, st = y => y.r.status + ' / ' + y.m.status;
// ① 플랫폼을 잘못 적음 + 달을 넘김 + 그 날짜들에 다른 예약
const N = i => '180000000' + i, base = [[501, '2026-12-10', 1, 100000, AG, memo(N(1))], [503, '2026-12-30', 1, 90000, AG, memo(N(3))], [504, '2027-01-01', 1, 90000, AG, memo(N(4))]], f1 = file('아고다.xlsx', [[N(1), 100000, '2026-12-10', '2026-12-11'], [N(3), 90000, '2026-12-30', '2026-12-31'], [N(4), 90000, '2027-01-01', '2027-01-02'], [N(2), 300000, '2026-12-30', '2027-01-02']]);
const cr = (ch, a, b) => base.concat([[502, '2026-12-30', 2, a, AG, memo(N(2), ch)], [502, '2027-01-01', 1, b, AG, memo(N(2), ch)]]);
['쿠팡', 'B2B'].forEach(ch => { const y = go({ main: cr(ch, 200000, 100000) }, f1); ok(y.r.status === '불일치 있음' && y.r.problems.length === 1 && y.r.problems[0].soft && y.r.problems[0].resNo && y.m.status === '불일치 있음', `① 「${ch}」로 잘못 적은 달 넘김 예약: 일일도 찾음(돈은 맞음) — ${st(y)} ${y.r.problems.length}건`); });
{ const y = go({ main: cr('쿠팡', 210000, 90000) }, f1); ok(y.r.status === '불일치 있음' && y.r.problems.length === 1 && !y.r.problems[0].diff, '① 달 나눔까지 틀려도 일일에는 이름 문제만(없는 금액 차이를 만들지 않음) — ' + st(y)); }
{ const y = go({ main: cr('아고다', 200000, 100000) }, f1); ok(y.r.status === '정상 완료' && y.m.status === '정상 완료', '① 맞게 적은 달 넘김 예약은 그대로 정상 — ' + st(y)); }
{ const y = go({ main: cr('아고다', 210000, 90000) }, f1); ok(y.r.status === '정상 완료' && y.m.status === '불일치 있음', '① 달 나눔만 틀린 것은 예전처럼 월에서만 — ' + st(y)); }
{ const y = go({ main: cr('야놀자', 200000, 100000) }, f1), n = new Set(y.r.problems.map(p => p.date + p.roomText)); ok(n.size === y.r.problems.length && y.r.status === '불일치 있음', '① 일일이 이미 찾던 이름은 두 번 나오지 않음 — ' + y.r.problems.length + '줄'); }
// ② 에어비앤비 동
const H = ['날짜', '유형', '확인 코드', '게스트', '시작일', '종료일', '숙박 일수', '숙소', '금액', '통화'], A = L.COL['에어비앤비'], air = rows => file('에어비앤비.xlsx', rows.map(([no, a, ci, co, rm]) => ({ raw: [ci, '예약', no, 'KIM TEST', ci, co, 1, rm, a, 'KRW'] })), H);
const air2 = rm => go({ main: [[501, '2026-12-10', 1, 100000, A, memo('HMQAX11111', '에어비앤비')]], annex: [[305, '2026-12-12', 1, 120000, A, memo('HMQAX22222', '에어비앤비')]] }, air([['HMQAX11111', 100000, '2026-12-10', '2026-12-11', '디럭스'], ['HMQAX22222', 120000, '2026-12-12', '2026-12-13', rm]]));
{ const y = air2('[본관] 디럭스'); ok([y.r, y.m].every(x => x.status === '불일치 있음' && x.problems.length === 1 && x.problems[0].soft), '② 파일은 본관, 예약표는 신관: 일일 · 월 모두 찾음(돈은 맞음) — ' + st(y)); }
['[신관] 디럭스', '디럭스', '', '서초 본관 · 신관 공용 이름'].forEach(rm => { const y = air2(rm); ok(y.r.status === '정상 완료' && y.m.status === '정상 완료', `② 숙소 이름 「${rm}」: 맞거나 가릴 수 없으면 그대로 정상 — ` + st(y)); });
{ const inf = rm => { const w = L.scr(), s = L.sync({ main: [[501, '2026-12-10', 1, 100000, A, memo('HMQAX11111', '에어비앤비')]] }), r = w.SettleDaily.run([air([['HMQAX11111', 100000, '2026-12-10', '2026-12-11', rm]])], 0, s); return [r.status, w.SettleInfile.html(r.files[0].inf)]; }, a = inf('디럭스'), b = inf('[본관] 디럭스'); ok(a[0] === '정상 완료' && /에어비앤비 1건은 파일의 숙소 이름에 본관 · 신관이 없어 동을 확인하지 못했습니다/.test(a[1]) && !/동을 확인하지/.test(b[1]), '② 숙소 이름으로 동을 못 가리면 파일 줄에 「동을 확인하지 못했습니다」를 보임(판정은 그대로)'); }
console.log(bad ? 'SOME FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
